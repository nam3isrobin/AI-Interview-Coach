import { NextRequest, NextResponse } from "next/server";
import { CHAT_MODEL, groq } from "@/utils/groqClient";
import { parsePDF } from "@/utils/pdfParser";
import {
  validateResumeFile,
  validateTextField,
} from "@/utils/validation";
import { rateLimit } from "@/utils/rateLimit";

export async function POST(req: NextRequest) {
  const limit = rateLimit(req);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Please try again later." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } }
    );
  }

  try {
    const formData = await req.formData();
    const resume = formData.get("resume");
    const jd = formData.get("jd");
    const questions = formData.get("questions");
    const transcript = formData.get("transcript");

    const resumeError = validateResumeFile(resume);
    if (resumeError) {
      return NextResponse.json({ error: resumeError }, { status: 400 });
    }

    const jdError = validateTextField(jd, "Job description", 20_000);
    if (jdError) {
      return NextResponse.json({ error: jdError }, { status: 400 });
    }

    const questionsError = validateTextField(questions, "Questions", 20_000);
    if (questionsError) {
      return NextResponse.json({ error: questionsError }, { status: 400 });
    }

    const transcriptError = validateTextField(transcript, "Transcript", 50_000);
    if (transcriptError) {
      return NextResponse.json({ error: transcriptError }, { status: 400 });
    }

    const buffer = await (resume as File).arrayBuffer();
    const jdText = jd as string;
    const questionsText = questions as string;
    const transcriptText = transcript as string;
    
    // Parse PDF
    const pdfText: string = await parsePDF(buffer);

    const prompt = `You are an expert AI interview coach. Please evaluate the user's interview performance based on the following context.
Job Description:
${jdText}

Resume:
${pdfText}

Interview Questions Asked:
${questionsText}

User's Answers (Transcript):
${transcriptText}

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
      messages: [{ role: "user", content: prompt }],
      model: CHAT_MODEL,
      temperature: 0.7,
      response_format: { type: "json_object" }
    });

    const content = completion.choices[0]?.message?.content || "{}";
    const evaluation = JSON.parse(content);

    return NextResponse.json(evaluation);
  } catch (error: unknown) {
    console.error("Evaluation error:", error);
    return NextResponse.json(
      {
        error: "Failed to evaluate interview",
        details: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}
