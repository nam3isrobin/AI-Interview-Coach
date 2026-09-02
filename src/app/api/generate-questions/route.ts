import { NextRequest, NextResponse } from "next/server";
import Groq from "groq-sdk";
import { parsePDF } from "@/utils/pdfParser";


export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const resume = formData.get("resume") as File | null;
    const jd = (formData.get("jd") || formData.get("jobDescription")) as string | null;

    if (!resume || !jd) {
      return NextResponse.json(
        { error: "Resume and job description are required" },
        { status: 400 }
      );
    }

    const buffer = await resume.arrayBuffer();
    
    // Parse PDF
    const pdfText: string = await parsePDF(buffer);

    // Call Groq
    const groq = new Groq({ apiKey: process.env.GROQ_API_KEY || "dummy" });
    const systemPrompt = `You are an expert AI interview coach. You must output valid JSON only.`;
    const prompt = `Based on the following resume and job description, generate 15 relevant interview questions.

Job Description:
${jd}

Resume:
${pdfText}

Return a valid JSON object strictly matching this format:
{
  "questions": [
    "question 1",
    "question 2"
  ]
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

    const content = completion.choices[0]?.message?.content || "[]";
    let questions = [];
    try {
      const parsed = JSON.parse(content);
      // Handle case where json_object wraps the array
      if (Array.isArray(parsed)) {
        questions = parsed;
      } else if (parsed.questions && Array.isArray(parsed.questions)) {
        questions = parsed.questions;
      } else {
        // Just extract values if it's an object
        questions = Object.values(parsed);
      }
    } catch (e) {
      // Fallback if parsing fails, split by newline and clean
      questions = content.split('\n').filter(q => q.trim().length > 0).map(q => q.replace(/^\d+\.\s*/, '').trim());
    }

    // Ensure we send back an array
    if (!Array.isArray(questions)) {
      questions = [];
    }

    return NextResponse.json({ questions: questions.slice(0, 15) });
  } catch (error: any) {
    console.error("Error generating questions:", error);
    return NextResponse.json(
      { error: "Failed to generate questions", details: error.message },
      { status: 500 }
    );
  }
}
