import { useState } from "react";
import { UploadBox } from "./UploadBox";
import { API_URL, friendlyError, readError } from "../api";

type Issue = {
  severity: "high" | "medium" | "low";
  category: string;
  title: string;
  detail: string;
};

type Suggestion = { original: string; improved: string; reason: string };

type Review = {
  score: number;
  summary: string;
  strengths: string[];
  issues: Issue[];
  suggestions: Suggestion[];
};

type Tailoring = {
  matchScore: number;
  summary: string;
  matchedKeywords: string[];
  missingKeywords: string[];
  suggestions: Suggestion[];
  gaps: string[];
  tips: string[];
};

type ChatMessage = { role: "user" | "assistant"; content: string };

const STARTERS = [
  "Make my summary stronger",
  "Which bullet points should I fix first?",
  "How can I add numbers to my achievements?",
];

function scoreLabel(score: number): string {
  if (score >= 80) return "Strong";
  if (score >= 60) return "Good, with room to grow";
  if (score >= 40) return "Needs work";
  return "Needs a rewrite";
}

function ResumeReview() {
  const [files, setFiles] = useState<File[]>([]);
  const [reviewing, setReviewing] = useState(false);
  const [error, setError] = useState("");

  const [review, setReview] = useState<Review | null>(null);
  const [resumeText, setResumeText] = useState("");
  const [readByOcr, setReadByOcr] = useState(false);

  const [jobText, setJobText] = useState("");
  const [tailoring, setTailoring] = useState<Tailoring | null>(null);
  const [tailoringBusy, setTailoringBusy] = useState(false);
  const [tailorError, setTailorError] = useState("");

  const [improving, setImproving] = useState(false);
  const [copied, setCopied] = useState<number | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [chatting, setChatting] = useState(false);
  const [chatError, setChatError] = useState("");

  const handleFiles = (next: File[]) => {
    setFiles(next);
    // A new file means the old review no longer applies.
    setReview(null);
    setResumeText("");
    setReadByOcr(false);
    setTailoring(null);
    setTailorError("");
    setMessages([]);
    setError("");
  };

  const runReview = async () => {
    const file = files[0];
    if (!file) {
      setError("Choose your resume PDF first.");
      return;
    }

    setReviewing(true);
    setError("");
    setReview(null);
    setReadByOcr(false);
    setTailoring(null);
    setTailorError("");
    setMessages([]);

    try {
      const body = new FormData();
      body.append("file", file);

      const response = await fetch(`${API_URL}/api/resume/review`, {
        method: "POST",
        body,
      });

      if (!response.ok) {
        throw new Error(await readError(response, "The review failed."));
      }

      const data = await response.json();
      setReview(data.review);
      setResumeText(data.resumeText);
      setReadByOcr(Boolean(data.readByOcr));
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setReviewing(false);
    }
  };

  const downloadImproved = async () => {
    setImproving(true);
    setError("");

    try {
      const response = await fetch(`${API_URL}/api/resume/improve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resumeText }),
      });

      if (!response.ok) {
        throw new Error(await readError(response, "Could not build the improved resume."));
      }

      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = "improved-resume.docx";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setImproving(false);
    }
  };

  const sendMessage = async (text: string) => {
    const content = text.trim();
    if (!content || chatting) return;

    const next: ChatMessage[] = [...messages, { role: "user", content }];
    setMessages(next);
    setDraft("");
    setChatError("");
    setChatting(true);

    try {
      const response = await fetch(`${API_URL}/api/resume/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resumeText, messages: next }),
      });

      if (!response.ok) {
        throw new Error(await readError(response, "The chat failed."));
      }

      const data = await response.json();
      setMessages([...next, { role: "assistant", content: data.reply }]);
    } catch (e) {
      setChatError(friendlyError(e));
    } finally {
      setChatting(false);
    }
  };

  const runTailor = async () => {
    if (jobText.trim().length < 40) {
      setTailorError("Paste the job description first (the role and its requirements).");
      return;
    }

    setTailoringBusy(true);
    setTailorError("");
    setTailoring(null);

    try {
      const response = await fetch(`${API_URL}/api/resume/tailor`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resumeText, jobDescription: jobText }),
      });

      if (!response.ok) {
        throw new Error(await readError(response, "Could not compare with this job."));
      }

      const data = await response.json();
      setTailoring(data.tailoring);
    } catch (e) {
      setTailorError(friendlyError(e));
    } finally {
      setTailoringBusy(false);
    }
  };

  const copy = async (text: string, index: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(index);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      // Clipboard can be blocked; the text is still selectable on screen.
    }
  };

  return (
    <main>
      <h1>Fix your resume before you send it</h1>

      <p className="sub">
        Upload your resume and get a score, the mistakes to fix, stronger
        wording for weak lines, and a chat to work through the rest.
      </p>

      <section className="card">
        <UploadBox files={files} setFiles={handleFiles} maxMb={10} />

        <div className="go go-spaced">
          <button
            className="cta"
            onClick={runReview}
            disabled={reviewing}
          >
            {reviewing ? "Reading your resume..." : "Review my resume"}
          </button>

          <span className="msg">
            {error ||
              (reviewing
                ? "This takes about 15 seconds. A scanned resume can take up to a minute."
                : "Your resume is sent to an AI service (Groq, or Google Gemini as a backup) for analysis. This site does not store it.")}
          </span>
        </div>
      </section>

      {review && (
        <>
          {readByOcr && (
            <section className="card result-card ocr-note">
              <p>
                <b>This looks like a scan or a photo.</b> We read it with text
                recognition (OCR), which can make small mistakes. If a
                spelling problem below looks wrong, check it against your
                original before changing anything.
              </p>
            </section>
          )}
          <section className="card result-card">
            <div className="score-row">
              <div className="score" aria-label={`Score ${review.score} out of 100`}>
                <b>{review.score}</b>
                <span>/ 100</span>
              </div>

              <div>
                <h2>{scoreLabel(review.score)}</h2>
                <p>{review.summary}</p>
              </div>
            </div>

            {review.strengths.length > 0 && (
              <ul className="chips">
                {review.strengths.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            )}

            <button
              className="cta"
              onClick={downloadImproved}
              disabled={improving}
            >
              {improving ? "Rewriting..." : "Download improved resume (Word)"}
            </button>

            <p className="fineprint">
              The rewrite uses only what is in your resume. Where a number
              would help, it leaves a placeholder like [X%] for you to fill
              in, so search the file for square brackets before sending it.
            </p>
          </section>

          {review.issues.length > 0 && (
            <section className="card result-card">
              <h2>What to fix</h2>

              <ul className="issues">
                {review.issues.map((issue, i) => (
                  <li key={i}>
                    <span className={`sev ${issue.severity}`}>
                      {issue.severity}
                    </span>

                    <div>
                      <b>{issue.title}</b>
                      <p>{issue.detail}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {review.suggestions.length > 0 && (
            <section className="card result-card">
              <h2>Stronger wording</h2>

              <ul className="suggestions">
                {review.suggestions.map((s, i) => (
                  <li key={i}>
                    <p className="was">{s.original}</p>
                    <p className="now">{s.improved}</p>
                    <p className="why">{s.reason}</p>

                    <button
                      className="mini"
                      onClick={() => copy(s.improved, i)}
                    >
                      {copied === i ? "Copied" : "Copy"}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="card result-card">
            <h2>Tailor it to a job</h2>

            <p className="fineprint">
              Paste the job description. You get a match score, the keywords
              you already show, the ones that are missing, and lines reworded
              for that job. It never suggests claiming skills you do not have.
            </p>

            <textarea
              className="job-box"
              value={jobText}
              onChange={(event) => setJobText(event.target.value)}
              placeholder="Paste the job description here"
              maxLength={8000}
              rows={7}
              aria-label="Job description"
            />

            <div className="go go-spaced">
              <button className="cta" onClick={runTailor} disabled={tailoringBusy}>
                {tailoringBusy ? "Comparing..." : "Compare with this job"}
              </button>

              <span className="msg">
                {tailorError || "The job text is sent to the same AI service. It is not stored."}
              </span>
            </div>

            {tailoring && (
              <div className="tailoring">
                <div className="score-row">
                  <div className="score" aria-label={`Match ${tailoring.matchScore} out of 100`}>
                    <b>{tailoring.matchScore}</b>
                    <span>/ 100</span>
                  </div>

                  <div>
                    <h2>Match with this job</h2>
                    <p>{tailoring.summary}</p>
                  </div>
                </div>

                {tailoring.matchedKeywords.length > 0 && (
                  <>
                    <h3>Already in your resume</h3>
                    <ul className="chips">
                      {tailoring.matchedKeywords.map((k) => (
                        <li key={k}>{k}</li>
                      ))}
                    </ul>
                  </>
                )}

                {tailoring.missingKeywords.length > 0 && (
                  <>
                    <h3>Missing from your resume</h3>
                    <ul className="chips missing">
                      {tailoring.missingKeywords.map((k) => (
                        <li key={k}>{k}</li>
                      ))}
                    </ul>
                    <p className="fineprint">
                      Add one only if you really have that skill.
                    </p>
                  </>
                )}

                {tailoring.suggestions.length > 0 && (
                  <>
                    <h3>Lines reworded for this job</h3>
                    <ul className="suggestions">
                      {tailoring.suggestions.map((t, i) => (
                        <li key={i}>
                          <p className="was">{t.original}</p>
                          <p className="now">{t.improved}</p>
                          <p className="why">{t.reason}</p>

                          <button className="mini" onClick={() => copy(t.improved, 1000 + i)}>
                            {copied === 1000 + i ? "Copied" : "Copy"}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </>
                )}

                {tailoring.gaps.length > 0 && (
                  <>
                    <h3>Requirements you may not meet yet</h3>
                    <ul className="plain-list">
                      {tailoring.gaps.map((g) => (
                        <li key={g}>{g}</li>
                      ))}
                    </ul>
                  </>
                )}

                {tailoring.tips.length > 0 && (
                  <>
                    <h3>Tips</h3>
                    <ul className="plain-list">
                      {tailoring.tips.map((t) => (
                        <li key={t}>{t}</li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            )}
          </section>

          <section className="card result-card">
            <h2>Ask about your resume</h2>

            {messages.length === 0 && (
              <div className="starters">
                {STARTERS.map((s) => (
                  <button
                    key={s}
                    className="mini"
                    onClick={() => sendMessage(s)}
                    disabled={chatting}
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}

            <div className="chat" aria-live="polite">
              {messages.map((m, i) => (
                <div key={i} className={`bubble ${m.role}`}>
                  {m.content}
                </div>
              ))}

              {chatting && <div className="bubble assistant">Thinking...</div>}
            </div>

            {chatError && <div className="error">{chatError}</div>}

            <form
              className="chat-form"
              onSubmit={(event) => {
                event.preventDefault();
                sendMessage(draft);
              }}
            >
              <input
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Ask anything, e.g. tailor this for a QA role"
                maxLength={2000}
                aria-label="Your question"
              />

              <button className="cta" disabled={chatting || !draft.trim()}>
                Send
              </button>
            </form>
          </section>
        </>
      )}
    </main>
  );
}

export { ResumeReview };
