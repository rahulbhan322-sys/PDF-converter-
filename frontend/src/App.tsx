
import { useState } from "react";

import Header from "./components/Headers";
import { UploadBox } from "./components/UploadBox";
import { ConversionTools } from "./components/ConversionTools";
import type { ConversionType } from "./components/ConversionTools";
import { ResultBox } from "./components/ResultBox";

const API_URL =
  import.meta.env.VITE_API_URL ?? "http://localhost:5000";

type Design = "paper" | "pop";

type ConversionResult = {
  fileName: string;
  downloadUrl: string;
};

function App() {
  const [design, setDesign] = useState<Design>("paper");
  const [files, setFiles] = useState<File[]>([]);
  const [selectedTool, setSelectedTool] =
    useState<ConversionType>("docx");
  const [note, setNote] = useState("");

  const isMerge = selectedTool === "merge";
  const selectedFile = files[0] ?? null;

  const handleToolChange = (tool: ConversionType) => {
    setSelectedTool(tool);
    setErrorMessage("");
    setNote("");
    // Only merge keeps multiple files; otherwise keep just the first.
    if (tool !== "merge" && files.length > 1) {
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
      case "xlsx":
        return "Convert to Excel";
      case "pptx":
        return "Convert to PowerPoint";
      case "jpg":
        return "Convert to JPG";
      default:
        return "Convert to Word";
    }
  };

  const handleConvert = async () => {
    if (files.length === 0) {
      setErrorMessage("Please select a PDF first.");
      return;
    }

    if (
      selectedTool !== "docx" &&
      selectedTool !== "merge" &&
      selectedTool !== "compress"
    ) {
      setErrorMessage(
        "This tool is not connected yet. PDF to Word, Merge and Shrink are available."
      );
      return;
    }

    if (isMerge && files.length < 2) {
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

    const endpoint =
      selectedTool === "merge"
        ? "merge"
        : selectedTool === "compress"
          ? "compress"
          : "pdf-to-word";

    const failureMessage =
      selectedTool === "merge"
        ? "Merging failed."
        : selectedTool === "compress"
          ? "Compression failed."
          : "PDF to Word conversion failed.";

    try {
      const formData = new FormData();

      if (isMerge) {
        files.forEach((file) => formData.append("files", file));
      } else {
        formData.append("file", files[0]);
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

      const baseName = files[0].name.replace(/\.pdf$/i, "");
      const fileName =
        selectedTool === "merge"
          ? "merged.pdf"
          : selectedTool === "compress"
            ? `${baseName}-compressed.pdf`
            : `${baseName}.docx`;

      if (selectedTool === "compress") {
        const before = Number(response.headers.get("X-Original-Size"));
        const after = Number(response.headers.get("X-New-Size"));
        const kb = (n: number) => `${Math.max(1, Math.round(n / 1024))} KB`;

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
        error instanceof Error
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
        <Header design={design} setDesign={setDesign} />

        <main>
          <h1>Change any PDF into what you need</h1>

          <p className="sub">
            Drop in a file, pick the format you want,
            and download the result. No sign-up.
          </p>

          <section className="card">
            <UploadBox
              files={files}
              setFiles={setFiles}
              multiple={isMerge}
            />

            <ConversionTools
              selectedTool={selectedTool}
              setSelectedTool={handleToolChange}
            />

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
                    ? "Converting your PDF..."
                    : resultFile
                      ? note || "Conversion complete. Your file is ready."
                      : !selectedFile
                        ? "Add a PDF to begin."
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
        </main>
      </div>
    </div>
  );
}

export default App;
