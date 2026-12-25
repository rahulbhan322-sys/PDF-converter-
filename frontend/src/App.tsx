
import { useEffect, useState } from "react";

import Header from "./components/Headers";
import type { View } from "./components/Headers";
import { Festive } from "./components/Festive";
import { ResumeReview } from "./components/ResumeReview";
import { Privacy } from "./components/Privacy";
import { API_URL } from "./api";
import { UploadBox } from "./components/UploadBox";
import type { UploadKind } from "./components/UploadBox";
import { ConversionTools } from "./components/ConversionTools";
import type { ConversionType } from "./components/ConversionTools";
import { ResultBox } from "./components/ResultBox";
import { PAGES, pageForPath, pathForTool } from "./pages";

type Design = "paper" | "pop";

const TOOL_API: Record<
  ConversionType,
  { endpoint: string; extension: string; failure: string }
> = {
  docx: { endpoint: "pdf-to-word", extension: "docx", failure: "PDF to Word conversion failed." },
  pptx: { endpoint: "pdf-to-pptx", extension: "pptx", failure: "PDF to PowerPoint conversion failed." },
  jpg: { endpoint: "pdf-to-jpg", extension: "jpg", failure: "PDF to JPG conversion failed." },
  jpg2pdf: { endpoint: "jpg-to-pdf", extension: "pdf", failure: "JPG to PDF conversion failed." },
  word2pdf: { endpoint: "word-to-pdf", extension: "pdf", failure: "Word to PDF conversion failed." },
  compress: { endpoint: "compress", extension: "pdf", failure: "Compression failed." },
  merge: { endpoint: "merge", extension: "pdf", failure: "Merging failed." },
};

// What each tool takes in, and whether it takes several files at once.
function inputKind(tool: ConversionType): UploadKind {
  if (tool === "jpg2pdf") return "image";
  if (tool === "word2pdf") return "word";
  return "pdf";
}

const takesMany = (tool: ConversionType) => tool === "merge" || tool === "jpg2pdf";

function filenameFromHeader(header: string | null): string | null {
  if (!header) return null;
  const match = /filename="?([^";]+)"?/i.exec(header);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

type ConversionResult = {
  fileName: string;
  downloadUrl: string;
};

function App() {
  const [design, setDesign] = useState<Design>("paper");
  const [files, setFiles] = useState<File[]>([]);
  const [note, setNote] = useState("");
  const [compressLevel, setCompressLevel] = useState<"recommended" | "strong">(
    "recommended"
  );

  // Every tool has its own address (for example /jpg-to-pdf), so the page and
  // the selected tool come from the address, not from hidden state.
  const [path, setPath] = useState(() => window.location.pathname);
  const page = pageForPath(path);
  const view: View = page.view;
  const selectedTool: ConversionType = page.tool ?? "docx";

  const navigate = (to: string) => {
    if (to !== window.location.pathname) window.history.pushState(null, "", to);
    setPath(to);
    window.scrollTo(0, 0);
  };

  useEffect(() => {
    const onPop = () => setPath(window.location.pathname);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // The server already puts the right title in the HTML; this keeps the tab
  // title and description right when someone clicks between tools.
  useEffect(() => {
    const title = document.querySelector("title");
    if (title) title.textContent = page.title;
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute("content", page.description);
  }, [page]);

  const setView = (next: View) =>
    navigate(next === "resume" ? "/resume-check" : next === "privacy" ? "/privacy" : "/");

  const isMulti = takesMany(selectedTool);
  const kind = inputKind(selectedTool);
  const selectedFile = files[0] ?? null;

  const handleToolChange = (tool: ConversionType) => {
    navigate(pathForTool(tool));
    setErrorMessage("");
    setNote("");
    if (inputKind(tool) !== kind) {
      // A PDF is not a valid Word file or picture, so start over.
      setFiles([]);
    } else if (!takesMany(tool) && files.length > 1) {
      // Only merge and JPG to PDF keep several files; otherwise keep the first.
      setFiles(files.slice(0, 1));
    }
  };

  const [converting, setConverting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [resultFile, setResultFile] =
    useState<ConversionResult | null>(null);
  const [errorMessage, setErrorMessage] = useState("");

  const getButtonText = () => {
    switch (selectedTool) {
      case "compress":
        return "Create smaller PDF";
      case "merge":
        return "Merge PDFs";
      case "pptx":
        return "Convert to PowerPoint";
      case "jpg":
        return "Convert to JPG";
      case "jpg2pdf":
        return "Create PDF";
      case "word2pdf":
        return "Convert to PDF";
      default:
        return "Convert to Word";
    }
  };

  const handleConvert = async () => {
    if (files.length === 0) {
      setErrorMessage(
        kind === "image"
          ? "Please select a picture first."
          : kind === "word"
            ? "Please select a Word file first."
            : "Please select a PDF first."
      );
      return;
    }

    if (selectedTool === "merge" && files.length < 2) {
      setErrorMessage("Add at least two PDFs to merge.");
      return;
    }

    setConverting(true);
    setProgress(10);
    setErrorMessage("");
    setNote("");

    if (resultFile) {
      URL.revokeObjectURL(resultFile.downloadUrl);
      setResultFile(null);
    }

    const { endpoint, extension, failure } = TOOL_API[selectedTool];
    const failureMessage = failure;

    try {
      const formData = new FormData();

      if (isMulti) {
        files.forEach((file) => formData.append("files", file));
      } else {
        formData.append("file", files[0]);
      }

      if (selectedTool === "compress") {
        formData.append("level", compressLevel);
      }

      setProgress(30);

      const response = await fetch(
        `${API_URL}/api/convert/${endpoint}`,
        {
          method: "POST",
          body: formData,
        }
      );

      if (!response.ok) {
        let message = failureMessage;

        try {
          const data = await response.json();
          if (data.message) {
            message = data.message;
          }
        } catch {
          // Keep the default error message if the response isn't JSON.
        }

        throw new Error(message);
      }

      setProgress(80);

      const blob = await response.blob();
      const downloadUrl = URL.createObjectURL(blob);

      // The server names the file (a multi-page JPG download is a .zip).
      const baseName = files[0].name.replace(/\.[^.]+$/, "");
      const fileName =
        filenameFromHeader(response.headers.get("Content-Disposition")) ??
        (selectedTool === "merge" ? "merged.pdf" : `${baseName}.${extension}`);

      if (selectedTool === "compress") {
        const before = Number(response.headers.get("X-Original-Size"));
        const after = Number(response.headers.get("X-New-Size"));
        const kb = (n: number) =>
          n >= 1024 * 1024
            ? `${(n / (1024 * 1024)).toFixed(1)} MB`
            : n >= 10 * 1024
              ? `${Math.round(n / 1024)} KB`
              : `${(n / 1024).toFixed(1)} KB`;

        if (before && after) {
          setNote(
            after >= before
              ? "This PDF is already as small as it can get here."
              : `Reduced from ${kb(before)} to ${kb(after)}.`
          );
        }
      }

      setResultFile({
        fileName,
        downloadUrl,
      });

      setProgress(100);
    } catch (error) {
      setErrorMessage(
        error instanceof TypeError
          ? "Could not reach the converter. Make sure the backend is running."
          : error instanceof Error
            ? error.message
            : "Something went wrong. Please try again."
      );
    } finally {
      setConverting(false);
    }
  };

  const handleDownload = () => {
    if (!resultFile) return;

    const link = document.createElement("a");
    link.href = resultFile.downloadUrl;
    link.download = resultFile.fileName;

    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <div className="app" data-d={design}>
      <div className="wrap">
        <Festive />
        <Header
          design={design}
          setDesign={setDesign}
          view={view}
          setView={setView}
        />

        {view === "privacy" ? (
          <Privacy />
        ) : view === "resume" ? (
          <ResumeReview />
        ) : (
        <main>
          <h1>{page.h1}</h1>

          <p className="sub">{page.intro}</p>

          <section className="card">
            <UploadBox
              files={files}
              setFiles={setFiles}
              multiple={isMulti}
              kind={kind}
            />

            <ConversionTools
              selectedTool={selectedTool}
              setSelectedTool={handleToolChange}
            />

            {selectedTool === "compress" && (
              <div className="level" role="group" aria-label="Compression level">
                <button
                  type="button"
                  className={compressLevel === "recommended" ? "on" : ""}
                  onClick={() => setCompressLevel("recommended")}
                >
                  Recommended
                  <small>Good quality, smaller file</small>
                </button>
                <button
                  type="button"
                  className={compressLevel === "strong" ? "on" : ""}
                  onClick={() => setCompressLevel("strong")}
                >
                  Strong
                  <small>Smallest file, softer images</small>
                </button>
              </div>
            )}

            <div className="go">
              <button
                className="cta"
                onClick={handleConvert}
                disabled={converting}
              >
                {converting ? "Converting..." : getButtonText()}
              </button>

              {converting && (
                <div className="bar on">
                  <div style={{ width: `${progress}%` }} />
                </div>
              )}

              <span className="msg">
                {errorMessage ||
                  (converting
                    ? "Converting your file..."
                    : resultFile
                      ? note || "Conversion complete. Your file is ready."
                      : !selectedFile
                        ? kind === "image"
                          ? "Add one or more pictures to begin."
                          : kind === "word"
                            ? "Add a Word file to begin."
                            : "Add a PDF to begin."
                        : "Ready to convert.")}
              </span>
            </div>

            {resultFile && (
              <ResultBox
                fileName={resultFile.fileName}
                onDownload={handleDownload}
              />
            )}
          </section>

          {page.steps && (
            <section className="info" aria-label={`About ${page.label}`}>
              <h2>How it works</h2>
              <ol>
                {page.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>

              {page.points && (
                <ul>
                  {page.points.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
              )}

              {page.faq && (
                <>
                  <h2>Questions</h2>
                  {page.faq.map(([question, answer]) => (
                    <div key={question} className="qa">
                      <h3>{question}</h3>
                      <p>{answer}</p>
                    </div>
                  ))}
                </>
              )}
            </section>
          )}
        </main>
        )}

        <footer className="foot">
          <nav aria-label="All tools">
            {PAGES.filter((p) => p.path !== "/" && p.view !== "privacy").map((p) => (
              <a
                key={p.path}
                href={p.path}
                aria-current={p.path === page.path ? "page" : undefined}
                onClick={(event) => {
                  event.preventDefault();
                  navigate(p.path);
                }}
              >
                {p.label}
              </a>
            ))}
          </nav>
          <a
            href="/privacy"
            onClick={(event) => {
              event.preventDefault();
              navigate("/privacy");
            }}
          >
            Privacy and terms
          </a>
        </footer>
      </div>
    </div>
  );
}

export default App;
