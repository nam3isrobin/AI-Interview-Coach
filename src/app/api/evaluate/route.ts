import { NextRequest, NextResponse } from "next/server";
import Groq from "groq-sdk";
import { parsePDF } from "@/utils/pdfParser";

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY || "dummy" });

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const resume = formData.get("resume") as File | null;
    const jd = formData.get("jd") as string | null;
    const questions = formData.get("questions") as string | null;
    const transcript = formData.get("transcript") as string | null;

    if (!resume || !jd || !questions || !transcript) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const buffer = await resume.arrayBuffer();
    
    // Parse PDF
    const pdfText: string = await parsePDF(buffer);

    const systemPrompt = `You are an expert AI interview coach. You must output valid JSON only.`;
    const prompt = `Please evaluate the user's interview performance based on the following context.
Job Description:
${jd}

Resume:
${pdfText}

Interview Questions Asked:
${questions}

User's Answers (Transcript):
${transcript}

Provide a detailed evaluation in JSON format with the following structure:
{
  "overallScore": number (0-100),
  "feedback": [
    {
      "question": "The question asked",
      "score": number (0-10),
      "feedback": "Specific feedback for this answer"
    }
  ],
  "strengths": ["strength 1", "strength 2"],
  "weaknesses": ["weakness 1", "weakness 2"]
}`;

    const completion = await groq.chat.completions.create({
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: prompt }
      ],
      model: "qwen/qwen3.6-27b",
      temperature: 0.7,
      max_completion_tokens: 4096,
      response_format: { type: "json_object" }
    });

    const content = completion.choices[0]?.message?.content || "{}";
    const evaluation = JSON.parse(content);

    return NextResponse.json(evaluation);
  } catch (error: any) {
    console.error("Evaluation error:", error);
    return NextResponse.json(
      { error: "Failed to evaluate interview", details: error.message },
      { status: 500 }
    );
  }
}
