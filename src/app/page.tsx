"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { safeStorage } from "@/utils/storage";

export default function Home() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [jobDescription, setJobDescription] = useState("");
  const [resume, setResume] = useState<File | null>(null);
  const [error, setError] = useState("");

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError("");
    const file = e.target.files?.[0] || null;
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        setError("Resume file exceeds 10MB limit. Please upload a smaller PDF.");
        setResume(null);
        e.target.value = "";
        return;
      }
      if (file.type && file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
        setError("Please upload a valid PDF document.");
        setResume(null);
        e.target.value = "";
        return;
      }
    }
    setResume(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!resume) {
      setError("Please upload your resume (PDF).");
      return;
    }
    if (!jobDescription.trim()) {
      setError("Please provide a job description.");
      return;
    }

    setLoading(true);

    try {
      const formData = new FormData();
      formData.append("resume", resume);
      formData.append("jobDescription", jobDescription.trim());

      const res = await fetch("/api/generate-questions", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        let backendError = "Failed to generate questions. Please try again.";
        try {
          const errData = (await res.json()) as { details?: string; error?: string };
          if (errData.details) backendError = errData.details;
          else if (errData.error) backendError = errData.error;
        } catch {
          // Keep default message
        }
        throw new Error(backendError);
      }

      const data = (await res.json()) as {
        questions?: unknown[];
        resumeText?: string;
        fileName?: string;
        filePath?: string;
        fileSize?: number;
      };
      if (data && Array.isArray(data.questions)) {
        safeStorage.setItem("interview_questions", JSON.stringify(data.questions));
        safeStorage.setItem("interview_job_description", jobDescription.trim());
        safeStorage.setItem("interview_resume_text", data.resumeText || "");
        if (data.fileName) safeStorage.setItem("interview_resume_name", data.fileName);
        if (data.filePath) safeStorage.setItem("interview_resume_path", data.filePath);
        if (data.fileSize) safeStorage.setItem("interview_resume_size", String(data.fileSize));
        safeStorage.removeItem("interview_report");
        safeStorage.removeItem("interview_answers");
      }
      
      router.push("/interview");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "An error occurred.";
      setError(msg);
      setLoading(false);
    }
  };

  return (
    <div className="container center-content">
      <div className="glass-panel" style={{ maxWidth: "600px" }}>
        <h1>AI Interview Coach</h1>
        <p>Upload your resume and paste the job description to start your personalized interview session.</p>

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

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="resume">Resume (PDF)</label>
            <input
              id="resume"
              type="file"
              accept=".pdf"
              className="input-field"
              onChange={handleFileChange}
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="jobDescription">Job Description</label>
            <textarea
              id="jobDescription"
              className="input-field"
              placeholder="Paste the job description here..."
              value={jobDescription}
              onChange={(e) => {
                setError("");
                setJobDescription(e.target.value);
              }}
            />
          </div>

          <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
            {loading ? <div className="spinner"></div> : "Start Interview"}
          </button>
        </form>
      </div>
    </div>
  );
}

