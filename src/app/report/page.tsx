"use client";

import { useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";

interface FeedbackItem {
  questionId: string;
  question: string;
  answer: string;
  score: number;
  feedback: string;
  improvement: string;
}

interface ReportData {
  overallScore: number;
  summary: string;
  details: FeedbackItem[];
}

function ReportContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const reportId = searchParams.get("id");
  
  const [report, setReport] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchReport() {
      try {
        // Mocking report fetch
        // In real app, we would fetch(`/api/report?id=${reportId}`)
        // Let's create mock data that looks nice
        setTimeout(() => {
          setReport({
            overallScore: 85,
            summary: "You demonstrated strong technical knowledge and good communication skills. However, some answers lacked specific examples from your past experience. Using the STAR method (Situation, Task, Action, Result) more consistently would elevate your responses.",
            details: [
              {
                questionId: "q1",
                question: "Can you tell me about a time you had to overcome a significant technical challenge?",
                answer: "I worked on a project where the database was very slow. I added some indexes and cached the results using Redis. This made it much faster.",
                score: 70,
                feedback: "Good identification of the solution (indexes and caching).",
                improvement: "Provide more context on the impact. How slow was it? What was the resulting speedup? Structure using STAR."
              },
              {
                questionId: "q2",
                question: "How do you handle disagreements with a team member about system architecture?",
                answer: "I usually try to discuss it with them and look at the pros and cons. If we can't agree, we bring in a senior engineer to help decide.",
                score: 90,
                feedback: "Excellent collaborative approach and good escalation strategy.",
                improvement: "Give a specific example of a time you did this to make the answer more compelling."
              }
            ]
          });
          setLoading(false);
        }, 1500);
      } catch (err) {
        console.error(err);
        setLoading(false);
      }
    }
    fetchReport();
  }, [reportId]);

  if (loading) {
    return (
      <div className="container center-content">
        <div className="spinner"></div>
        <p style={{ marginTop: "1rem" }}>Generating your detailed AI evaluation report...</p>
      </div>
    );
  }

  if (!report) {
    return (
      <div className="container center-content">
        <div className="glass-panel" style={{ maxWidth: "600px", textAlign: "center" }}>
          <h2>Report Not Found</h2>
          <p>We couldn&apos;t load your interview report.</p>
          <button className="btn btn-primary" onClick={() => router.push("/")} style={{ marginTop: "1rem" }}>
            Return Home
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="container" style={{ alignItems: "center" }}>
      <div className="glass-panel" style={{ maxWidth: "800px", width: "100%", marginBottom: "2rem" }}>
        <div style={{ textAlign: "center" }}>
          <h1>Interview Evaluation Report</h1>
          
          <div className="score-display">
            {report.overallScore}/100
          </div>
          
          <span className={`status-badge ${report.overallScore >= 80 ? "status-emerald" : "status-amber"}`}>
            {report.overallScore >= 80 ? "Excellent Performance" : "Needs Improvement"}
          </span>
          
          <p style={{ fontSize: "1.1rem", marginTop: "1rem", color: "var(--text-color)" }}>
            {report.summary}
          </p>
        </div>
      </div>

      <div style={{ maxWidth: "800px", width: "100%" }}>
        <h3 style={{ marginBottom: "1.5rem", color: "var(--accent-crimson)" }}>Detailed Feedback</h3>
        
        {report.details.map((item, idx) => (
          <div key={item.questionId || idx} className="feedback-item">
            <h4 style={{ color: "var(--text-color)", fontSize: "1.2rem", marginBottom: "1rem" }}>
              Q{idx + 1}: {item.question}
            </h4>
            
            <div style={{ marginBottom: "1.5rem" }}>
              <strong style={{ color: "var(--text-muted)", fontSize: "0.9rem", textTransform: "uppercase", letterSpacing: "1px" }}>Your Answer</strong>
              <p style={{ color: "var(--text-color)", marginTop: "0.5rem", padding: "1rem", background: "rgba(255,255,255,0.03)", borderRadius: "8px" }}>
                &quot;{item.answer}&quot;
              </p>
            </div>
            
            <div style={{ display: "flex", gap: "2rem", flexWrap: "wrap" }}>
              <div style={{ flex: "1 1 300px" }}>
                <strong style={{ color: "var(--accent-emerald)", fontSize: "0.9rem", textTransform: "uppercase", letterSpacing: "1px" }}>What went well</strong>
                <p style={{ marginTop: "0.5rem" }}>{item.feedback}</p>
              </div>
              
              <div style={{ flex: "1 1 300px" }}>
                <strong style={{ color: "var(--accent-amber)", fontSize: "0.9rem", textTransform: "uppercase", letterSpacing: "1px" }}>How to improve</strong>
                <p style={{ marginTop: "0.5rem" }}>{item.improvement}</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div style={{ marginTop: "2rem", marginBottom: "4rem", textAlign: "center" }}>
        <button className="btn btn-primary" onClick={() => router.push("/")}>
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
