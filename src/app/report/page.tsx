"use client";

import { useEffect, useState, Suspense } from "react";
import { useRouter } from "next/navigation";
import { safeStorage } from "@/utils/storage";

interface FeedbackItem {
  questionId: string;
  question: string;
  answer: string;
  score: number;
  feedback: string;
  improvement: string;
}

interface ReportData {
  reportId?: string;
  overallScore: number;
  summary: string;
  strengths: string[];
  weaknesses: string[];
  details: FeedbackItem[];
}

function parseScore(val: unknown): number | null {
  if (typeof val === "number" && !isNaN(val)) {
    return val <= 10 ? Math.round(val * 10) : Math.min(100, Math.max(0, Math.round(val)));
  }
  if (typeof val === "string") {
    const trimmed = val.trim();
    const match = trimmed.match(/(\d+(?:\.\d+)?)(?:\s*\/\s*(\d+))?/);
    if (match) {
      const num = parseFloat(match[1]);
      const denom = match[2] ? parseFloat(match[2]) : null;
      if (!isNaN(num)) {
        if (denom && denom > 0) {
          return Math.min(100, Math.max(0, Math.round((num / denom) * 100)));
        }
        return num <= 10 ? Math.round(num * 10) : Math.min(100, Math.max(0, Math.round(num)));
      }
    }
  }
  return null;
}

function parseStoredReport(): ReportData | null {
  const stored = safeStorage.getItem("interview_report");
  if (!stored) return null;

  try {
    const parsed = JSON.parse(stored);
    if (parsed && typeof parsed === "object") {
      const parsedObj = parsed as Record<string, unknown>;
      const rawDetails = Array.isArray(parsedObj.details)
        ? (parsedObj.details as Array<Record<string, unknown>>)
        : Array.isArray(parsedObj.feedback)
        ? (parsedObj.feedback as Array<Record<string, unknown>>)
        : [];

      const formattedDetails: FeedbackItem[] = rawDetails.map((item: Record<string, unknown>, idx: number) => {
        const parsedItemScore = parseScore(item.score);
        return {
          questionId: String(item.questionId || `q${idx + 1}`),
          question: String(item.question || `Question ${idx + 1}`),
          answer: String(item.answer || "(No answer provided)"),
          score: parsedItemScore !== null ? parsedItemScore : 70,
          feedback: String(item.feedback || item.critique || "Answer evaluated."),
          improvement: String(item.improvement || item.suggestions || "Follow the STAR framework to structure technical and behavioral responses.")
        };
      });

      const parsedOverall = parseScore(parsedObj.overallScore);
      let overallScore = 0;
      if (parsedOverall !== null) {
        overallScore = parsedOverall;
      } else if (formattedDetails.length > 0) {
        const sum = formattedDetails.reduce((acc, curr) => acc + curr.score, 0);
        overallScore = Math.round(sum / formattedDetails.length);
      }

      const strengths = Array.isArray(parsedObj.strengths)
        ? (parsedObj.strengths as unknown[]).map(String).filter((s) => s.trim().length > 0)
        : [];

      const weaknesses = Array.isArray(parsedObj.weaknesses)
        ? (parsedObj.weaknesses as unknown[]).map(String).filter((w) => w.trim().length > 0)
        : [];

      return {
        reportId: typeof parsedObj.reportId === "string" ? parsedObj.reportId : `report_${Date.now()}`,
        overallScore,
        summary: typeof parsedObj.summary === "string" ? parsedObj.summary : "Interview evaluation complete.",
        strengths,
        weaknesses,
        details: formattedDetails
      };
    }
  } catch {
    // Ignore invalid JSON in storage
  }

  return null;
}

function ReportContent() {
  const router = useRouter();
  
  const [report, setReport] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      const loadedReport = parseStoredReport();
      setReport(loadedReport);
      setLoading(false);
    }, 0);

    return () => clearTimeout(timer);
  }, []);

  const handleRetake = () => {
    safeStorage.removeItem("interview_report");
    safeStorage.removeItem("interview_answers");
    router.push("/interview");
  };

  const handleStartNew = () => {
    safeStorage.removeItem("interview_report");
    safeStorage.removeItem("interview_answers");
    safeStorage.removeItem("interview_questions");
    safeStorage.removeItem("interview_job_description");
    safeStorage.removeItem("interview_resume_text");
    router.push("/");
  };

  const handlePrint = () => {
    if (typeof window !== "undefined") {
      window.print();
    }
  };

  if (loading) {
    return (
      <div className="container center-content">
        <div className="spinner"></div>
        <p style={{ marginTop: "1rem" }}>Loading your evaluation report...</p>
      </div>
    );
  }

  if (!report) {
    return (
      <div className="container center-content">
        <div className="glass-panel" style={{ maxWidth: "600px", textAlign: "center" }}>
          <h2>No Evaluation Report Found</h2>
          <p>Please complete an interview session to generate your AI-powered evaluation report.</p>
          <button className="btn btn-primary" onClick={() => router.push("/")} style={{ marginTop: "1rem" }}>
            Start an Interview
          </button>
        </div>
      </div>
    );
  }

  const getScoreBadgeClass = (score: number) => {
    if (score >= 80) return "status-emerald";
    if (score >= 65) return "status-amber";
    return "status-crimson";
  };

  const getScoreBadgeText = (score: number) => {
    if (score >= 80) return "Exceptional Performance • Strong Hire";
    if (score >= 65) return "Proficient Performance • Meets Standard";
    return "Needs Improvement • Further Preparation Recommended";
  };

  const getScoreDisplayClass = (score: number) => {
    if (score >= 80) return "score-display";
    if (score >= 65) return "score-display score-display-amber";
    return "score-display score-display-crimson";
  };

  const getPillClass = (score: number) => {
    if (score >= 80) return "score-pill score-pill-emerald";
    if (score >= 65) return "score-pill score-pill-amber";
    return "score-pill score-pill-crimson";
  };

  return (
    <div className="container" style={{ alignItems: "center" }}>
      {/* Top Action Bar */}
      <div style={{ width: "100%", maxWidth: "860px", display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem", flexWrap: "wrap", gap: "0.5rem" }}>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => router.push("/")}
          style={{ fontSize: "0.9rem", padding: "0.5rem 1rem" }}
        >
          ← Home
        </button>
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handlePrint}
            style={{ fontSize: "0.9rem", padding: "0.5rem 1rem" }}
          >
            Export / Print PDF
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleRetake}
            style={{ fontSize: "0.9rem", padding: "0.5rem 1rem" }}
          >
            Practice Again
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleStartNew}
            style={{ fontSize: "0.9rem", padding: "0.5rem 1rem" }}
          >
            New Interview
          </button>
        </div>
      </div>

      {/* Hero Score Card */}
      <div className="glass-panel" style={{ maxWidth: "860px", width: "100%", marginBottom: "2rem" }}>
        <div style={{ textAlign: "center" }}>
          <span className="question-number">AI Evaluation Summary</span>
          <h1>Interview Performance Report</h1>
          
          <div className={getScoreDisplayClass(report.overallScore)}>
            {report.overallScore}/100
          </div>
          
          <div>
            <span className={`status-badge ${getScoreBadgeClass(report.overallScore)}`}>
              {getScoreBadgeText(report.overallScore)}
            </span>
          </div>
          
          <p style={{ fontSize: "1.05rem", marginTop: "1rem", color: "var(--text-color)", maxWidth: "700px", margin: "1rem auto 0 auto", lineHeight: "1.7" }}>
            {report.summary}
          </p>
        </div>
      </div>

      {/* Key Strengths & Areas for Improvement Grid */}
      <div style={{ maxWidth: "860px", width: "100%" }}>
        <div className="strengths-weaknesses-grid">
          {/* Strengths Card */}
          <div className="insights-card insights-card-emerald">
            <h3 style={{ color: "var(--accent-emerald)", fontSize: "1.15rem", marginBottom: "1rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
              Key Strengths
            </h3>
            {report.strengths.length > 0 ? (
              <ul className="insights-list">
                {report.strengths.map((s, i) => (
                  <li key={i} className="insights-item insights-item-emerald">
                    {s}
                  </li>
                ))}
              </ul>
            ) : (
              <p style={{ fontSize: "0.95rem" }}>Strong foundational performance demonstrated throughout the interview.</p>
            )}
          </div>

          {/* Weaknesses Card */}
          <div className="insights-card insights-card-amber">
            <h3 style={{ color: "var(--accent-amber)", fontSize: "1.15rem", marginBottom: "1rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
              Target Improvement Areas
            </h3>
            {report.weaknesses.length > 0 ? (
              <ul className="insights-list">
                {report.weaknesses.map((w, i) => (
                  <li key={i} className="insights-item insights-item-amber">
                    {w}
                  </li>
                ))}
              </ul>
            ) : (
              <p style={{ fontSize: "0.95rem" }}>Continue practicing with quantifiable metrics and STAR framing.</p>
            )}
          </div>
        </div>
      </div>

      {/* Detailed Question-by-Question Feedback */}
      <div style={{ maxWidth: "860px", width: "100%" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem" }}>
          <h2 style={{ fontSize: "1.4rem", margin: 0 }}>
            Question-by-Question Breakdown
          </h2>
          <span style={{ fontSize: "0.9rem", color: "var(--text-muted)" }}>
            {report.details.length} Questions Evaluated
          </span>
        </div>
        
        {report.details.map((item, idx) => (
          <div key={item.questionId || idx} className="feedback-item">
            {/* Question Header & Score */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "1rem", marginBottom: "1rem" }}>
              <h3 style={{ color: "var(--text-color)", fontSize: "1.15rem", lineHeight: "1.4", margin: 0 }}>
                <span style={{ color: "var(--accent-crimson)", marginRight: "0.5rem" }}>Q{idx + 1}:</span>
                {item.question}
              </h3>
              <span className={getPillClass(item.score)}>
                {item.score}/100
              </span>
            </div>
            
            {/* Candidate's Answer */}
            <div style={{ marginBottom: "1.25rem" }}>
              <strong style={{ color: "var(--text-muted)", fontSize: "0.8rem", textTransform: "uppercase", letterSpacing: "1px", display: "block", marginBottom: "0.4rem" }}>
                Candidate Response
              </strong>
              <div style={{
                color: item.answer && !item.answer.includes("No answer") ? "var(--text-color)" : "var(--text-muted)",
                fontStyle: item.answer && !item.answer.includes("No answer") ? "normal" : "italic",
                padding: "0.85rem 1rem",
                background: "rgba(0, 0, 0, 0.3)",
                border: "1px solid rgba(255, 255, 255, 0.05)",
                borderRadius: "8px",
                fontSize: "0.95rem",
                lineHeight: "1.6"
              }}>
                {item.answer ? `"${item.answer}"` : "(No answer provided / Question skipped)"}
              </div>
            </div>
            
            {/* Feedback Breakdown */}
            <div style={{ display: "flex", gap: "1.5rem", flexWrap: "wrap" }}>
              <div style={{ flex: "1 1 340px" }}>
                <strong style={{ color: "var(--accent-emerald)", fontSize: "0.85rem", textTransform: "uppercase", letterSpacing: "0.8px", display: "flex", alignItems: "center", gap: "0.4rem", marginBottom: "0.4rem" }}>
                  <span>✓</span> What went well
                </strong>
                <p style={{ fontSize: "0.95rem", color: "var(--text-color)", margin: 0, lineHeight: "1.5" }}>
                  {item.feedback}
                </p>
              </div>
              
              <div style={{ flex: "1 1 340px" }}>
                <strong style={{ color: "var(--accent-amber)", fontSize: "0.85rem", textTransform: "uppercase", letterSpacing: "0.8px", display: "flex", alignItems: "center", gap: "0.4rem", marginBottom: "0.4rem" }}>
                  <span>→</span> Actionable improvement
                </strong>
                <p style={{ fontSize: "0.95rem", color: "var(--text-color)", margin: 0, lineHeight: "1.5" }}>
                  {item.improvement}
                </p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Bottom CTA */}
      <div style={{ marginTop: "2rem", marginBottom: "4rem", textAlign: "center", display: "flex", gap: "1rem", justifyContent: "center", flexWrap: "wrap" }}>
        <button className="btn btn-secondary" onClick={handlePrint}>
          Print / Save PDF
        </button>
        <button className="btn btn-secondary" onClick={handleRetake}>
          Practice Again
        </button>
        <button className="btn btn-primary" onClick={handleStartNew}>
          Start New Interview
        </button>
      </div>
    </div>
  );
}

export default function ReportPage() {
  return (
    <Suspense fallback={<div className="container center-content"><div className="spinner"></div></div>}>
      <ReportContent />
    </Suspense>
  );
}

