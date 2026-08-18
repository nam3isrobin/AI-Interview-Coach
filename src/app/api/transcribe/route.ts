import { NextRequest, NextResponse } from "next/server";
import { groq } from "@/utils/groqClient";
import { rateLimit } from "@/utils/rateLimit";
import { validateAudioFile } from "@/utils/validation";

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
    const audioFile = formData.get("audio");

    const audioError = validateAudioFile(audioFile);
    if (audioError) {
      return NextResponse.json({ error: audioError }, { status: 400 });
    }

    const transcription = await groq.audio.transcriptions.create({
      file: audioFile as File,
      model: "whisper-large-v3-turbo",
      response_format: "json",
    });

    return NextResponse.json({ text: transcription.text });
  } catch (error: unknown) {
    console.error("Transcription error:", error);
    return NextResponse.json(
      {
        error: "Failed to transcribe audio",
        details: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}
