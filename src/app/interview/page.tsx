"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

interface Question {
  id: string;
  text: string;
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

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  // Fetch questions on mount from localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem("interview_questions");
      if (stored) {
        const parsed: unknown = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          // LLM returns an array of strings, map them to Question objects
          const formatted = parsed.map((q: unknown, i: number) => {
            const text = typeof q === "string"
              ? q
              : q && typeof q === "object" && "text" in q && typeof q.text === "string"
                ? q.text
                : JSON.stringify(q);
            return { id: `q${i + 1}`, text };
          });
          // This effect initializes state from persisted client-side data.
          // eslint-disable-next-line react-hooks/set-state-in-effect
          setQuestions(formatted);
          setLoading(false);
          return;
        }
      }
      throw new Error("No questions found");
    } catch {
      // Fallback
      const mockQ = Array.from({ length: 15 }, (_, i) => ({
        id: `q${i + 1}`,
        text: `Could you tell me about your experience regarding mock topic ${i + 1}?`,
      }));
      setQuestions(mockQ);
      setLoading(false);
    }
  }, []);

  const handleNext = () => {
    // Save current answer
    setAnswers((prev) => ({ ...prev, [currentIdx]: currentText }));
    
    if (currentIdx < 14) {
      setCurrentIdx((prev) => prev + 1);
      setCurrentText(answers[currentIdx + 1] || "");
      setError("");
    } else {
      submitInterview();
    }
  };

  const submitInterview = async () => {
    setSubmitting(true);
    setError("");
    const finalAnswers = { ...answers, [currentIdx]: currentText };
    
    try {
      const payload = {
        questions,
        answers: finalAnswers
      };
      
      const res = await fetch("/api/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        throw new Error("Failed to evaluate the interview.");
      }
      
      // Store result somewhere or pass via query/session
      const data = await res.json().catch(() => null);
      if (data && data.reportId) {
        router.push(`/report?id=${data.reportId}`);
      } else {
        router.push("/report");
      }
    } catch (error: unknown) {
      setError(error instanceof Error ? error.message : "Something went wrong.");
      setSubmitting(false);
    }
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: "audio/webm" });
        await transcribeAudio(audioBlob);
        stream.getTracks().forEach((track) => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
    } catch {
      setError("Microphone access denied or not available.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const transcribeAudio = async (audioBlob: Blob) => {
    setTranscribing(true);
    try {
      const formData = new FormData();
      formData.append("audio", audioBlob, "recording.webm");

      const res = await fetch("/api/transcribe", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) throw new Error("Transcription failed.");

      const data = await res.json();
      if (data.text) {
        setCurrentText((prev) => (prev ? prev + " " + data.text : data.text));
      }
    } catch (error: unknown) {
      setError(error instanceof Error ? error.message : "Transcription error.");
    } finally {
      setTranscribing(false);
    }
  };

  if (loading) {
    return (
      <div className="container center-content">
        <div className="spinner"></div>
        <p style={{ marginTop: "1rem" }}>Preparing your questions...</p>
      </div>
    );
  }

  const currentQuestion = questions[currentIdx];

  return (
    <div className="container center-content">
      <div className="glass-panel" style={{ maxWidth: "800px" }}>
        <div className="question-container">
          <span className="question-number">Question {currentIdx + 1} of 15</span>
          <h2 className="question-text">{currentQuestion?.text}</h2>
        </div>

        {error && <p style={{ color: "var(--accent-crimson)", marginBottom: "1rem" }}>{error}</p>}

        <div className="form-group">
          <textarea
            className="input-field"
            placeholder="Type your answer here or use voice recording..."
            value={currentText}
            onChange={(e) => setCurrentText(e.target.value)}
            disabled={isRecording || transcribing || submitting}
            style={{ minHeight: "150px" }}
          />
        </div>

        <div className="answer-controls">
          <button
            type="button"
            className={`btn ${isRecording ? "btn-record recording" : "btn-secondary"}`}
            onClick={isRecording ? stopRecording : startRecording}
            disabled={transcribing || submitting}
          >
            {isRecording ? "Stop Recording" : "Record Voice"}
          </button>
          
          {transcribing && <span style={{ alignSelf: "center", color: "var(--accent-emerald)" }}>Transcribing...</span>}

          <div style={{ flex: 1 }}></div>

          <button
            type="button"
            className="btn btn-primary"
            onClick={handleNext}
            disabled={isRecording || transcribing || submitting}
          >
            {submitting ? <div className="spinner"></div> : (currentIdx === 14 ? "Submit Interview" : "Next Question")}
          </button>
        </div>
      </div>
    </div>
  );
}
