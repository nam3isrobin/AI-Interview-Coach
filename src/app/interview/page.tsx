"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { safeStorage } from "@/utils/storage";

interface Question {
  id: string;
  text: string;
}

const DEFAULT_QUESTIONS = [
  "Can you walk me through your background and your most impactful software engineering achievements?",
  "Describe a challenging technical problem you diagnosed and resolved recently in production.",
  "How do you design scalable system architectures and select appropriate database technologies?",
  "Can you give an example of optimizing system latency, caching, or memory efficiency?",
  "How do you approach automated testing, continuous integration, and safe deployments?",
  "Describe a time when you experienced a technical disagreement with a teammate. How did you resolve it?",
  "How do you prioritize technical debt against rapid product feature delivery under tight deadlines?",
  "Can you explain a complex distributed system concept or algorithm in simple terms?",
  "What is your approach to securing APIs and managing authentication, rate limiting, and input validation?",
  "Walk me through a past production incident or bug triage process and your post-mortem analysis.",
  "How do you foster code quality, clean architecture, and constructive code reviews in your team?",
  "Tell me about a time you had to master a new technology stack quickly to deliver a critical project.",
  "How do you handle observability, distributed tracing, and metrics alerts across modern services?",
  "What architectural trade-offs have you made recently between simplicity, speed, and maintainability?",
  "Where do you see your engineering leadership and technical growth evolving over the next few years?"
];

function parseStoredQuestions(): Question[] {
  const stored = safeStorage.getItem("interview_questions");
  if (stored) {
    try {
      const parsed = JSON.parse(stored);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((q: unknown, i: number) => {
          if (typeof q === "string") {
            return { id: `q${i + 1}`, text: q };
          }
          if (q && typeof q === "object" && "text" in q && typeof (q as { text: unknown }).text === "string") {
            return { id: `q${i + 1}`, text: (q as { text: string }).text };
          }
          return { id: `q${i + 1}`, text: JSON.stringify(q) };
        });
      }
    } catch {
      // Fall through to defaults
    }
  }

  return DEFAULT_QUESTIONS.map((text, i) => ({
    id: `q${i + 1}`,
    text
  }));
}

function parseStoredAnswers(): Record<number, string> {
  const savedAnswers = safeStorage.getItem("interview_answers");
  if (savedAnswers) {
    try {
      const parsedAnswers = JSON.parse(savedAnswers);
      if (parsedAnswers && typeof parsedAnswers === "object" && !Array.isArray(parsedAnswers)) {
        return parsedAnswers as Record<number, string>;
      }
    } catch {
      // Fall through to empty
    }
  }
  return {};
}

export default function InterviewPage() {
  const router = useRouter();
  
  const [questions, setQuestions] = useState<Question[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [currentText, setCurrentText] = useState("");
  const [loading, setLoading] = useState(true);
  const [isRecording, setIsRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  // Initialize client state after mount
  useEffect(() => {
    const timer = setTimeout(() => {
      const loadedQuestions = parseStoredQuestions();
      const loadedAnswers = parseStoredAnswers();
      setQuestions(loadedQuestions);
      setAnswers(loadedAnswers);
      if (loadedAnswers[0]) {
        setCurrentText(loadedAnswers[0]);
      }
      setLoading(false);
    }, 0);

    return () => {
      clearTimeout(timer);
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((track) => track.stop());
        mediaStreamRef.current = null;
      }
    };
  }, []);

  const handleTextChange = (text: string) => {
    setCurrentText(text);
    setAnswers((prev) => {
      const updated = { ...prev, [currentIdx]: text };
      safeStorage.setItem("interview_answers", JSON.stringify(updated));
      return updated;
    });
  };

  const goToQuestion = useCallback((targetIdx: number) => {
    if (targetIdx < 0 || targetIdx >= questions.length || targetIdx === currentIdx) return;
    const updatedAnswers = { ...answers, [currentIdx]: currentText };
    setAnswers(updatedAnswers);
    safeStorage.setItem("interview_answers", JSON.stringify(updatedAnswers));

    setCurrentIdx(targetIdx);
    setCurrentText(updatedAnswers[targetIdx] || "");
    setError("");
  }, [answers, currentIdx, currentText, questions.length]);

  const handlePrev = () => {
    if (currentIdx > 0) {
      goToQuestion(currentIdx - 1);
    }
  };

  const transcribeAudio = useCallback(async (audioBlob: Blob, mimeType?: string) => {
    setTranscribing(true);
    try {
      const ext = mimeType && mimeType.includes("mp4") ? "mp4" : "webm";
      const formData = new FormData();
      formData.append("audio", audioBlob, `recording.${ext}`);

      const res = await fetch("/api/transcribe", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        throw new Error("Transcription service was unable to process the recording.");
      }

      const data = (await res.json()) as { text?: string };
      if (data.text) {
        const transcribed = data.text.trim();
        setCurrentText((prev) => {
          const combined = prev && prev.trim() ? `${prev.trim()} ${transcribed}` : transcribed;
          setAnswers((prevAnswers) => {
            const updated = { ...prevAnswers, [currentIdx]: combined };
            safeStorage.setItem("interview_answers", JSON.stringify(updated));
            return updated;
          });
          return combined;
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Transcription error.";
      setError(msg);
    } finally {
      setTranscribing(false);
    }
  }, [currentIdx]);

  const startRecording = async () => {
    setError("");
    try {
      if (typeof navigator === "undefined" || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setError("Microphone access is not supported in this browser. You can type your response instead.");
        return;
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      let mimeType = "";
      if (typeof MediaRecorder !== "undefined") {
        if (MediaRecorder.isTypeSupported("audio/webm;codecs=opus")) {
          mimeType = "audio/webm;codecs=opus";
        } else if (MediaRecorder.isTypeSupported("audio/webm")) {
          mimeType = "audio/webm";
        } else if (MediaRecorder.isTypeSupported("audio/mp4")) {
          mimeType = "audio/mp4";
        }
      }

      const options = mimeType ? { mimeType } : undefined;
      const mediaRecorder = new MediaRecorder(stream, options);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        try {
          const audioBlob = new Blob(audioChunksRef.current, { type: mimeType || "audio/webm" });
          if (audioBlob.size > 300) {
            await transcribeAudio(audioBlob, mimeType);
          } else {
            setError("Voice recording was too short. Please speak clearly into your microphone.");
          }
        } finally {
          if (mediaStreamRef.current) {
            mediaStreamRef.current.getTracks().forEach((track) => track.stop());
            mediaStreamRef.current = null;
          }
        }
      };

      mediaRecorder.start();
      setIsRecording(true);
    } catch {
      setError("Microphone access was denied or not found. You can type your response instead.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const submitInterview = useCallback(async () => {
    setSubmitting(true);
    setError("");
    const finalAnswers = { ...answers, [currentIdx]: currentText };
    setAnswers(finalAnswers);
    safeStorage.setItem("interview_answers", JSON.stringify(finalAnswers));

    try {
      const transcript = questions.map((q, idx) => ({
        questionId: q.id,
        question: q.text,
        answer: finalAnswers[idx] || ""
      }));

      const jd = safeStorage.getItem("interview_job_description") || "";
      const resumeText = safeStorage.getItem("interview_resume_text") || "";
      const fileName = safeStorage.getItem("interview_resume_name") || "resume.pdf";
      const filePath = safeStorage.getItem("interview_resume_path") || "";
      const rawFileSize = safeStorage.getItem("interview_resume_size") || "0";
      const fileSize = parseInt(rawFileSize, 10) || 0;

      const payload = {
        jobDescription: jd,
        resumeText: resumeText,
        fileName: fileName,
        filePath: filePath,
        fileSize: fileSize,
        questions: questions.map((q) => q.text),
        answers: finalAnswers,
        transcript: transcript
      };

      const res = await fetch("/api/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        let errorMsg = "Failed to evaluate the interview.";
        try {
          const errData = (await res.json()) as { details?: string; error?: string };
          if (errData.details) errorMsg = errData.details;
          else if (errData.error) errorMsg = errData.error;
        } catch {
          // Fallback to generic message
        }
        throw new Error(errorMsg);
      }

      const data = (await res.json()) as Record<string, unknown>;
      if (data) {
        safeStorage.setItem("interview_report", JSON.stringify(data));
      }

      router.push("/report");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "An error occurred while evaluating your interview. Please try again.";
      setError(msg);
      setSubmitting(false);
    }
  }, [answers, currentIdx, currentText, questions, router]);

  const handleNext = useCallback(() => {
    if (currentIdx < questions.length - 1) {
      goToQuestion(currentIdx + 1);
    } else {
      submitInterview();
    }
  }, [currentIdx, questions.length, goToQuestion, submitInterview]);

  // Keyboard shortcut: Ctrl/Cmd + Enter to proceed or submit
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        if (!submitting && !isRecording && !transcribing) {
          handleNext();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleNext, submitting, isRecording, transcribing]);

  if (loading) {
    return (
      <div className="container center-content">
        <div className="spinner"></div>
        <p style={{ marginTop: "1rem" }}>Preparing your tailored interview questions...</p>
      </div>
    );
  }

  const currentQuestion = questions[currentIdx];
  const answeredCount = Object.values({ ...answers, [currentIdx]: currentText }).filter(
    (a) => a && a.trim().length > 0
  ).length;

  return (
    <div className="container center-content">
      <div className="glass-panel" style={{ maxWidth: "860px", width: "100%" }}>
        {/* Header & Progress Bar */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
          <span className="question-number">
            Question {currentIdx + 1} of {questions.length}
          </span>
          <span style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>
            {answeredCount} of {questions.length} Answered
          </span>
        </div>

        {/* Visual Progress Track */}
        <div style={{ width: "100%", height: "6px", background: "rgba(255, 255, 255, 0.08)", borderRadius: "999px", overflow: "hidden", marginBottom: "1.5rem" }}>
          <div
            style={{
              height: "100%",
              width: `${((currentIdx + 1) / questions.length) * 100}%`,
              background: "linear-gradient(90deg, var(--accent-crimson), #ff6b8b)",
              transition: "width 0.3s ease"
            }}
          />
        </div>

        {/* Question Selector Chips */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem", marginBottom: "1.5rem", justifyContent: "center" }}>
          {questions.map((_, i) => {
            const isCurrent = i === currentIdx;
            const hasAnswer = Boolean(
              (i === currentIdx ? currentText : answers[i])?.trim()
            );
            return (
              <button
                key={i}
                type="button"
                aria-label={`Jump to Question ${i + 1}`}
                onClick={() => goToQuestion(i)}
                disabled={isRecording || transcribing || submitting}
                style={{
                  width: "32px",
                  height: "32px",
                  borderRadius: "8px",
                  fontSize: "0.8rem",
                  fontWeight: 600,
                  cursor: "pointer",
                  border: isCurrent
                    ? "2px solid var(--accent-crimson)"
                    : "1px solid rgba(255,255,255,0.1)",
                  backgroundColor: isCurrent
                    ? "rgba(255, 59, 92, 0.25)"
                    : hasAnswer
                    ? "rgba(16, 185, 129, 0.15)"
                    : "rgba(0,0,0,0.2)",
                  color: isCurrent
                    ? "var(--text-color)"
                    : hasAnswer
                    ? "var(--accent-emerald)"
                    : "var(--text-muted)",
                  transition: "all 0.2s ease"
                }}
              >
                {i + 1}
              </button>
            );
          })}
        </div>

        {/* Question Card */}
        <div className="question-container">
          <h2 className="question-text">{currentQuestion?.text}</h2>
        </div>

        {error && (
          <div style={{
            padding: "0.75rem 1rem",
            backgroundColor: "rgba(255, 59, 92, 0.1)",
            border: "1px solid var(--accent-crimson)",
            borderRadius: "8px",
            color: "var(--accent-crimson)",
            marginBottom: "1rem",
            textAlign: "left"
          }}>
            {error}
          </div>
        )}

        {/* Answer Input */}
        <div className="form-group">
          <textarea
            className="input-field"
            placeholder="Type your response here or click 'Record Voice' to answer verbally with speech-to-text... (Ctrl+Enter to proceed)"
            value={currentText}
            onChange={(e) => handleTextChange(e.target.value)}
            disabled={isRecording || transcribing || submitting}
            style={{ minHeight: "180px", lineHeight: "1.6" }}
          />
        </div>

        {/* Controls Bar */}
        <div className="answer-controls" style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "0.75rem" }}>
          <button
            type="button"
            className={`btn ${isRecording ? "btn-record recording" : "btn-secondary"}`}
            onClick={isRecording ? stopRecording : startRecording}
            disabled={transcribing || submitting}
          >
            {isRecording ? "Stop Recording" : "Record Voice"}
          </button>
          
          {transcribing && (
            <span style={{ color: "var(--accent-emerald)", fontSize: "0.9rem", display: "inline-flex", alignItems: "center", gap: "0.4rem" }}>
              <div className="spinner" style={{ width: "16px", height: "16px" }} /> Transcribing audio...
            </span>
          )}

          <div style={{ flex: 1 }} />

          <button
            type="button"
            className="btn btn-secondary"
            onClick={handlePrev}
            disabled={currentIdx === 0 || isRecording || transcribing || submitting}
          >
            Previous
          </button>

          {currentIdx < questions.length - 1 ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleNext}
              disabled={isRecording || transcribing || submitting}
            >
              Next Question
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              onClick={submitInterview}
              disabled={isRecording || transcribing || submitting}
              style={{ minWidth: "160px" }}
            >
              {submitting ? (
                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <div className="spinner" style={{ width: "18px", height: "18px" }} /> Evaluating...
                </div>
              ) : (
                "Submit Interview"
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

