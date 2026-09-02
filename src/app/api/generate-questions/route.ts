import { NextRequest, NextResponse } from "next/server";
import Groq from "groq-sdk";
import { parsePDF } from "@/utils/pdfParser";

function tryParseJSON(str: string): unknown {
  try {
    return JSON.parse(str);
  } catch {
    try {
      const cleaned = str.replace(/,\s*([\]}])/g, "$1");
      return JSON.parse(cleaned);
    } catch {
      // Ignore
    }
  }
  return null;
}

function extractJSON(text: string): unknown {
  if (!text || typeof text !== "string") return null;
  const stripped = text.replace(/<think>[\s\S]*?<\/think>/gi, "").replace(/<think>[\s\S]*/gi, "").trim();

  const direct = tryParseJSON(stripped);
  if (direct) return direct;

  const codeBlockMatch = stripped.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (codeBlockMatch && codeBlockMatch[1]) {
    const fromBlock = tryParseJSON(codeBlockMatch[1].trim());
    if (fromBlock) return fromBlock;
  }

  const firstBrace = stripped.indexOf("{");
  const lastBrace = stripped.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    const candidate = stripped.substring(firstBrace, lastBrace + 1);
    const fromBraces = tryParseJSON(candidate);
    if (fromBraces) return fromBraces;
  }

  const firstBracket = stripped.indexOf("[");
  const lastBracket = stripped.lastIndexOf("]");
  if (firstBracket !== -1 && lastBracket > firstBracket) {
    const candidate = stripped.substring(firstBracket, lastBracket + 1);
    const fromBrackets = tryParseJSON(candidate);
    if (fromBrackets) return fromBrackets;
  }

  return null;
}

export async function POST(req: NextRequest) {
  try {
    let resumeText = "";
    let jd = "";

    const contentType = req.headers.get("content-type") || "";

    if (contentType.includes("application/json")) {
      const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
      jd = typeof body.jd === "string" ? body.jd : typeof body.jobDescription === "string" ? body.jobDescription : "";
      resumeText = typeof body.resumeText === "string" ? body.resumeText : typeof body.resume === "string" ? body.resume : "";
      jd = jd.trim();
      resumeText = resumeText.trim();
    } else {
      const formData = await req.formData();
      const resume = formData.get("resume");
      const jdVal = (formData.get("jd") || formData.get("jobDescription")) as string | null;
      jd = (jdVal || "").trim();

      if (resume instanceof File) {
        try {
          const buffer = await resume.arrayBuffer();
          resumeText = await parsePDF(buffer);
        } catch (pdfErr) {
          console.warn("PDF parse error:", pdfErr);
          return NextResponse.json(
            { error: "Could not parse text from the uploaded PDF. Please ensure the file contains readable text." },
            { status: 400 }
          );
        }
      } else if (typeof resume === "string") {
        resumeText = resume.trim();
      }
    }

    if (!resumeText && !jd) {
      return NextResponse.json(
        { error: "Resume and job description are required" },
        { status: 400 }
      );
    }

    // Default fallbacks if one is missing but other is present
    if (!jd) jd = "General Technical / Software Engineering Position";
    if (!resumeText) resumeText = "General candidate profile with software engineering and problem-solving background";

    // Safe truncation budgeting for Groq TPM limit compliance
    const safeResume = resumeText.length > 4000
      ? `${resumeText.slice(0, 3500)}\n\n[... Resume truncated for prompt efficiency ...]`
      : resumeText;

    const safeJd = jd.length > 2500
      ? `${jd.slice(0, 2200)}\n\n[... Job description truncated for prompt efficiency ...]`
      : jd;

    // Call Groq
    const groq = new Groq({ apiKey: process.env.GROQ_API_KEY || "dummy" });
    const systemPrompt = `You are an expert AI interview coach. Generate insightful, realistic, and role-tailored interview questions covering technical fundamentals, system design, problem solving, behavioral scenarios (STAR method), and past experience. You must output valid JSON only.`;
    
    const prompt = `Based on the following resume and job description, generate exactly 15 tailored interview questions.

Job Description:
${safeJd}

Candidate Resume:
${safeResume}

Return a valid JSON object strictly matching this format:
{
  "questions": [
    "Question 1...",
    "Question 2...",
    "Question 3...",
    "Question 4...",
    "Question 5...",
    "Question 6...",
    "Question 7...",
    "Question 8...",
    "Question 9...",
    "Question 10...",
    "Question 11...",
    "Question 12...",
    "Question 13...",
    "Question 14...",
    "Question 15..."
  ]
}`;

    let content = "";
    try {
      const completion = await groq.chat.completions.create({
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: prompt }
        ],
        model: "qwen/qwen3.6-27b",
        temperature: 0.5,
        max_completion_tokens: 1500,
        response_format: { type: "json_object" }
      });
      content = completion.choices[0]?.message?.content || "";
    } catch (apiErr) {
      console.warn("Primary question generation call failed:", apiErr instanceof Error ? apiErr.message : apiErr);
      const isRateOrTPMLimit = apiErr instanceof Error && (apiErr.message.includes("413") || apiErr.message.includes("rate_limit") || apiErr.message.includes("TPM"));
      if (!isRateOrTPMLimit) {
        try {
          const fallbackCompletion = await groq.chat.completions.create({
            messages: [
              { role: "system", content: "You are an AI interview coach. Output only a raw JSON object with a 'questions' array containing 15 questions." },
              { role: "user", content: prompt }
            ],
            model: "qwen/qwen3.6-27b",
            temperature: 0.5,
            max_completion_tokens: 1200
          });
          content = fallbackCompletion.choices[0]?.message?.content || "";
        } catch (fbErr) {
          console.warn("Fallback question generation call also failed:", fbErr instanceof Error ? fbErr.message : fbErr);
        }
      }
    }

    let questions: string[] = [];
    const parsed = extractJSON(content);

    if (Array.isArray(parsed)) {
      questions = parsed.map((q: unknown) => {
        if (typeof q === "string") return q;
        if (q && typeof q === "object" && "text" in q && typeof (q as { text: unknown }).text === "string") {
          return (q as { text: string }).text;
        }
        return JSON.stringify(q);
      });
    } else if (parsed && typeof parsed === "object") {
      const parsedObj = parsed as Record<string, unknown>;
      if (Array.isArray(parsedObj.questions)) {
        questions = parsedObj.questions.map((q: unknown) => {
          if (typeof q === "string") return q;
          if (q && typeof q === "object" && "text" in q && typeof (q as { text: unknown }).text === "string") {
            return (q as { text: string }).text;
          }
          return JSON.stringify(q);
        });
      } else {
        questions = Object.values(parsedObj).map((q: unknown) => {
          if (typeof q === "string") return q;
          if (q && typeof q === "object" && "text" in q && typeof (q as { text: unknown }).text === "string") {
            return (q as { text: string }).text;
          }
          return JSON.stringify(q);
        });
      }
    }

    if (questions.length === 0 && content) {
      const cleanContent = content.replace(/<think>[\s\S]*?<\/think>/gi, "").replace(/<think>[\s\S]*/gi, "").trim();
      questions = cleanContent
        .split("\n")
        .map((q) => q.replace(/^\d+[\.\)]\s*/, "").replace(/^[\-*]\s*/, "").trim())
        .filter((q) => q.length > 5 && !q.startsWith("<think") && !q.includes("</think>"));
    }

    // Clean questions
    questions = questions
      .map((q) => (typeof q === "string" ? q.replace(/<think>[\s\S]*?<\/think>/gi, "").trim() : ""))
      .filter((q) => q.length > 5 && !q.startsWith("<think") && !q.includes("</think>") && !q.toLowerCase().startsWith("here are") && !q.toLowerCase().startsWith("json"));

    // Fallback if fewer than 15 questions generated
    const defaultFallbacks = [
      "Can you walk me through your background and the core technical achievements on your resume?",
      "Describe a challenging technical problem you encountered recently and how you diagnosed and resolved it.",
      "How do you approach system architecture and database design when building scalable services?",
      "Can you discuss a time when you had to optimize performance or latency in a critical production system?",
      "How do you handle testing, CI/CD pipelines, and ensuring zero-downtime deployments in your workflow?",
      "Describe a situation where you had a technical disagreement with a colleague and how you reached consensus.",
      "How do you prioritize technical debt versus shipping new product features under tight deadlines?",
      "Can you explain a complex distributed systems concept (like consensus or caching invalidation) simply?",
      "What is your approach to designing resilient APIs with proper error handling and rate limiting?",
      "Tell me about a production incident or outage you managed. What was your triage process and postmortem?",
      "How do you maintain code quality, security standards, and automated code review in a growing team?",
      "Describe a project where you had to quickly learn a new technology or framework to deliver a feature.",
      "How do you approach observability, metrics logging, and structured tracing across microservices?",
      "What architectural trade-offs have you made recently between simplicity and long-term scalability?",
      "Where do you see your engineering focus evolving over the next two to three years?"
    ];

    while (questions.length < 15) {
      const fallback = defaultFallbacks[questions.length] || `Describe your experience and best practices for core competency #${questions.length + 1}.`;
      questions.push(fallback);
    }

    return NextResponse.json({
      questions: questions.slice(0, 15),
      resumeText: resumeText
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to generate questions";
    console.error("Error generating questions:", error);
    return NextResponse.json(
      { error: "Failed to generate questions", details: message },
      { status: 500 }
    );
  }
}

