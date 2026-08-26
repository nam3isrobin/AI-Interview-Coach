import { NextRequest, NextResponse } from "next/server";
import { CHAT_MODEL, groq } from "@/utils/groqClient";
import { parsePDF } from "@/utils/pdfParser";
import { rateLimit } from "@/utils/rateLimit";
import { validateResumeFile, validateTextField } from "@/utils/validation";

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
    const jd = formData.get("jd") || formData.get("jobDescription");

    const resumeError = validateResumeFile(resume);
    if (resumeError) {
      return NextResponse.json({ error: resumeError }, { status: 400 });
    }

    const jdError = validateTextField(jd, "Job description", 20_000);
    if (jdError) {
      return NextResponse.json({ error: jdError }, { status: 400 });
    }

    const buffer = await (resume as File).arrayBuffer();
    const jdText = jd as string;
    
    // Parse PDF
    const pdfText: string = await parsePDF(buffer);

    // Call Groq
    const prompt = `You are an expert AI interview coach. Based on the following resume and job description, generate 15 relevant interview questions. Return a JSON object with a single key "questions" containing an array of strings, where each string is a question.

Job Description:
${jdText}

Resume:
${pdfText}`;

    const completion = await groq.chat.completions.create({
      messages: [{ role: "user", content: prompt }],
      model: CHAT_MODEL,
      temperature: 0.7,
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
    } catch {
      // Fallback if parsing fails, split by newline and clean
      questions = content.split('\n').filter(q => q.trim().length > 0).map(q => q.replace(/^\d+\.\s*/, '').trim());
    }

    // Ensure we send back an array
    if (!Array.isArray(questions)) {
      questions = [];
    }

    return NextResponse.json({ questions: questions.slice(0, 15) });
  } catch (error: unknown) {
    console.error("Error generating questions:", error);
    return NextResponse.json(
      {
        error: "Failed to generate questions",
        details: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}
