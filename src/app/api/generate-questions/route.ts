import { NextRequest, NextResponse } from "next/server";
import Groq from "groq-sdk";
import PDFParser from "pdf2json";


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
    const pdfParser = new (PDFParser as any)(null, 1);
    
    const pdfText: string = await new Promise((resolve, reject) => {
      pdfParser.on("pdfParser_dataError", (errData: any) => reject(errData.parserError));
      pdfParser.on("pdfParser_dataReady", () => {
        resolve(pdfParser.getRawTextContent());
      });
      pdfParser.parseBuffer(Buffer.from(buffer));
    });

    // Call Groq
    const groq = new Groq({ apiKey: process.env.GROQ_API_KEY || "dummy" });
    const prompt = `You are an expert AI interview coach. Based on the following resume and job description, generate 15 relevant interview questions. Return a JSON object with a single key "questions" containing an array of strings, where each string is a question.

Job Description:
${jd}

Resume:
${pdfText}`;

    const completion = await groq.chat.completions.create({
      messages: [{ role: "user", content: prompt }],
      model: "llama-3.3-70b-versatile",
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
