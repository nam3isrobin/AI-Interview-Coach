"use client";

import { useState, useEffect, useCallback } from "react";
import styles from "./admin.module.css";

interface Submission {
  id: string;
  created_at: string;
  file_name: string;
  file_path: string;
  file_size: number;
  job_description: string | null;
  overall_score: number;
  strengths: string[];
  weaknesses: string[];
  question_count: number;
  transcript: Array<{
    questionId: string;
    question: string;
    answer: string;
    score: number;
    feedback: string;
    improvement: string;
  }>;
  download_url: string;
}

export default function AdminPage() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [password, setPassword] = useState("");
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loginError, setLoginError] = useState("");
  const [activeSubmission, setActiveSubmission] = useState<Submission | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState<number | null>(null);

  const loadSubmissions = useCallback(async (targetPage = page) => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/admin/submissions?page=${targetPage}&limit=15`);
      if (res.ok) {
        const data = await res.json();
        setSubmissions(data.submissions || []);
        setIsAuthenticated(true);
        if (data.pagination) {
          setTotalPages(data.pagination.totalPages || 1);
          setTotalCount(data.pagination.total ?? (data.submissions?.length || 0));
        }
      } else if (res.status === 401) {
        setIsAuthenticated(false);
      }
    } catch (err) {
      console.error("Failed to load submissions:", err);
    } finally {
      setIsLoading(false);
    }
  }, [page]);

  useEffect(() => {
    let ignore = false;
    async function init() {
      try {
        const res = await fetch("/api/admin/submissions?page=1&limit=15");
        if (ignore) return;
        if (res.ok) {
          const data = await res.json();
          if (ignore) return;
          setSubmissions(data.submissions || []);
          setIsAuthenticated(true);
          if (data.pagination) {
            setTotalPages(data.pagination.totalPages || 1);
            setTotalCount(data.pagination.total ?? (data.submissions?.length || 0));
          }
        } else if (res.status === 401) {
          setIsAuthenticated(false);
        }
      } catch (err) {
        if (!ignore) {
          console.error("Failed to load submissions:", err);
        }
      } finally {
        if (!ignore) {
          setIsLoading(false);
        }
      }
    }

    init();
    return () => {
      ignore = true;
    };
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError("");
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });

      if (res.ok) {
        setIsAuthenticated(true);
        setPassword("");
        loadSubmissions(1);
      } else {
        const data = await res.json();
        setLoginError(data.error || "Authentication failed");
      }
    } catch {
      setLoginError("An unexpected error occurred during login.");
    }
  };

  const handleLogout = async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    setIsAuthenticated(false);
    setSubmissions([]);
  };

  const handleDeleteSubmission = async (id: string, fileName: string) => {
    if (!confirm(`Are you sure you want to delete submission "${fileName}" and its stored resume?`)) {
      return;
    }

    try {
      const res = await fetch(`/api/admin/submissions?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });

      if (res.ok) {
        setSubmissions((prev) => prev.filter((s) => s.id !== id));
        if (totalCount !== null) setTotalCount((prev) => Math.max(0, (prev || 1) - 1));
        if (activeSubmission?.id === id) setActiveSubmission(null);
      } else {
        const data = await res.json();
        alert(data.error || "Failed to delete submission");
      }
    } catch {
      alert("An unexpected error occurred while deleting submission.");
    }
  };

  if (!isAuthenticated && !isLoading) {
    return (
      <div className="container center-content">
        <div className={styles.loginCard}>
          <h2 style={{ textAlign: "center" }}>Administrator Portal</h2>
          <p style={{ textAlign: "center", fontSize: "0.9rem" }}>
            Enter your root administrative credentials to review interview session records.
          </p>

          {loginError && <div className={styles.errorMsg}>{loginError}</div>}

          <form onSubmit={handleLogin} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            <div>
              <label style={{ display: "block", marginBottom: "0.5rem", fontSize: "0.85rem" }} htmlFor="adminPassword">
                Master Password
              </label>
              <input
                id="adminPassword"
                type="password"
                className={styles.inputField}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                required
              />
            </div>
            <button type="submit" className="btn btn-primary btn-block">
              Authenticate
            </button>
          </form>
        </div>
      </div>
    );
  }

  const avgScore =
    submissions.length > 0
      ? Math.round(submissions.reduce((acc, curr) => acc + (curr.overall_score || 0), 0) / submissions.length)
      : 0;

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <h1 className={styles.title}>
          Interview Submissions
          <span className={styles.badge}>Admin Dashboard</span>
        </h1>
        <button onClick={handleLogout} className={styles.logoutBtn}>
          Logout
        </button>
      </div>

      <div className={styles.statsGrid}>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>Total Interviews</span>
          <span className={styles.statValue}>{totalCount ?? submissions.length}</span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>Page Average Score</span>
          <span className={styles.statValue}>{avgScore}/100</span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>Database Status</span>
          <span className={styles.statValue} style={{ color: "var(--accent-emerald)", fontSize: "1.3rem" }}>
            Connected
          </span>
        </div>
      </div>

      <div className={styles.tableCard}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Date</th>
              <th>Candidate Resume</th>
              <th>Score</th>
              <th>Questions</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={5} style={{ textAlign: "center", padding: "2rem" }}>
                  Loading interview submissions...
                </td>
              </tr>
            ) : submissions.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ textAlign: "center", padding: "2rem" }}>
                  No interview submissions found yet.
                </td>
              </tr>
            ) : (
              submissions.map((sub) => (
                <tr key={sub.id}>
                  <td>{new Date(sub.created_at).toLocaleString()}</td>
                  <td>
                    <strong>{sub.file_name}</strong>
                    {sub.file_size ? (
                      <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                        {(sub.file_size / 1024).toFixed(1)} KB
                      </div>
                    ) : null}
                  </td>
                  <td>
                    <span
                      style={{
                        color:
                          sub.overall_score >= 80
                            ? "var(--accent-emerald)"
                            : sub.overall_score >= 60
                            ? "var(--accent-amber)"
                            : "var(--accent-crimson)",
                        fontWeight: 700,
                      }}
                    >
                      {sub.overall_score}/100
                    </span>
                  </td>
                  <td>{sub.question_count || sub.transcript?.length || 0} questions</td>
                  <td>
                    <button
                      onClick={() => setActiveSubmission(sub)}
                      className={styles.actionBtn}
                    >
                      View Report
                    </button>
                    <button
                      onClick={() => handleDeleteSubmission(sub.id, sub.file_name)}
                      className={styles.deleteBtn}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className={styles.pagination}>
          <button
            onClick={() => {
              const newPage = Math.max(1, page - 1);
              setPage(newPage);
              loadSubmissions(newPage);
            }}
            disabled={page <= 1 || isLoading}
            className={styles.paginationBtn}
          >
            Previous
          </button>
          <span>
            Page {page} of {totalPages}
          </span>
          <button
            onClick={() => {
              const newPage = Math.min(totalPages, page + 1);
              setPage(newPage);
              loadSubmissions(newPage);
            }}
            disabled={page >= totalPages || isLoading}
            className={styles.paginationBtn}
          >
            Next
          </button>
        </div>
      )}

      {/* Report Modal */}
      {activeSubmission && (
        <div className={styles.modalOverlay} onClick={() => setActiveSubmission(null)}>
          <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <div>
                <h2>{activeSubmission.file_name}</h2>
                <span style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>
                  Overall Score: {activeSubmission.overall_score}/100 • {new Date(activeSubmission.created_at).toLocaleString()}
                </span>
              </div>
              <button onClick={() => setActiveSubmission(null)} className={styles.closeBtn}>
                &times;
              </button>
            </div>

            {activeSubmission.job_description && (
              <div>
                <h4 style={{ color: "var(--accent-crimson)" }}>Job Description Target</h4>
                <p style={{ fontSize: "0.85rem", whiteSpace: "pre-wrap" }}>
                  {activeSubmission.job_description.slice(0, 300)}...
                </p>
              </div>
            )}

            <div>
              <h4 style={{ color: "var(--accent-crimson)", marginBottom: "0.75rem" }}>
                Transcript & Evaluated Answers ({activeSubmission.transcript?.length || 0})
              </h4>
              <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                {activeSubmission.transcript?.map((item, idx) => (
                  <div
                    key={idx}
                    style={{
                      background: "rgba(0,0,0,0.3)",
                      padding: "1rem",
                      borderRadius: "8px",
                      border: "1px solid var(--glass-border)",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.5rem" }}>
                      <strong>Q{idx + 1}: {item.question}</strong>
                      <span style={{ color: item.score >= 75 ? "var(--accent-emerald)" : "var(--accent-amber)" }}>
                        {item.score}/100
                      </span>
                    </div>
                    <p style={{ fontStyle: "italic", fontSize: "0.85rem", color: "var(--text-color)" }}>
                      &ldquo;{item.answer}&rdquo;
                    </p>
                    <div style={{ marginTop: "0.5rem", fontSize: "0.8rem", color: "var(--text-muted)" }}>
                      <div><strong>Feedback:</strong> {item.feedback}</div>
                      <div style={{ marginTop: "0.25rem" }}><strong>Improvement:</strong> {item.improvement}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
