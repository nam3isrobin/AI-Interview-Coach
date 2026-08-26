"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function Home() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [jobDescription, setJobDescription] = useState("");
  const [resume, setResume] = useState<File | null>(null);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!resume) {
      setError("Please upload your resume.");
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
      formData.append("jobDescription", jobDescription);

      const res = await fetch("/api/generate-questions", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        let backendError = "Failed to generate questions. Please try again.";
        try {
          const errData = await res.json();
          if (errData.details) backendError = errData.details;
          else if (errData.error) backendError = errData.error;
        } catch {}
        throw new Error(backendError);
      }

      const data = await res.json();
      if (data && data.questions) {
        localStorage.setItem("interview_questions", JSON.stringify(data.questions));
      }
      
      // Navigating to interview page
      router.push("/interview");
    } catch (error: unknown) {
      setError(error instanceof Error ? error.message : "An error occurred.");
      setLoading(false);
    }
  };

  return (
    <div className="container center-content">
      <div className="glass-panel" style={{ maxWidth: "600px" }}>
        <h1>AI Interview Coach</h1>
        <p>Upload your resume and paste the job description to start your personalized interview session.</p>

        {error && <p style={{ color: "var(--accent-crimson)" }}>{error}</p>}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="resume">Resume (PDF)</label>
            <input
              id="resume"
              type="file"
              accept=".pdf"
              className="input-field"
              onChange={(e) => setResume(e.target.files?.[0] || null)}
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="jobDescription">Job Description</label>
            <textarea
              id="jobDescription"
              className="input-field"
              placeholder="Paste the job description here..."
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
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
