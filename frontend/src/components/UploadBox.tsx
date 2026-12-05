
import { useRef, useState } from "react";

interface UploadBoxProps {
  files: File[];
  setFiles: (files: File[]) => void;
  multiple?: boolean;
  maxMb?: number;
}

function UploadBox({
  files,
  setFiles,
  multiple = false,
  maxMb = 50,
}: UploadBoxProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");

  const handleFiles = (incoming?: FileList | null) => {
    if (!incoming || incoming.length === 0) return;

    const accepted: File[] = [];

    for (const file of Array.from(incoming)) {
      if (
        file.type !== "application/pdf" &&
        !file.name.toLowerCase().endsWith(".pdf")
      ) {
        setError("That file is not a PDF. Choose a .pdf file.");
        return;
      }

      if (file.size > maxMb * 1024 * 1024) {
        setError(`File size must be less than ${maxMb} MB.`);
        return;
      }

      accepted.push(file);
    }

    setError("");
    setFiles(multiple ? [...files, ...accepted] : [accepted[0]]);
  };

  const removeFile = (index: number) => {
    setFiles(files.filter((_, i) => i !== index));
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);

    handleFiles(event.dataTransfer.files);
  };

  const formatSize = (size: number) => {
    if (size >= 1024 * 1024) {
      return `${(size / (1024 * 1024)).toFixed(1)} MB`;
    }

    return `${Math.max(1, Math.round(size / 1024))} KB`;
  };

  return (
    <>
      <div
        className={`drop ${dragging ? "over" : ""}`}
        onClick={() => inputRef.current?.click()}
        onDragEnter={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
      >
        <div className="upload-icon">↑</div>

        <b>{multiple ? "Drop your PDFs here" : "Drop your PDF here"}</b>

        <span>
          or click to browse. Files up to {maxMb} MB.
        </span>

        <input
          ref={inputRef}
          type="file"
          accept="application/pdf"
          multiple={multiple}
          hidden
          onChange={(event) => {
            handleFiles(event.target.files);
            event.target.value = "";
          }}
        />
      </div>

      {error && <div className="error">{error}</div>}

      {files.map((file, index) => (
        <div className="file on" key={`${file.name}-${index}`}>
          <i>PDF</i>

          <span>{file.name}</span>

          <em>{formatSize(file.size)}</em>

          {multiple && (
            <button
              type="button"
              aria-label={`Remove ${file.name}`}
              onClick={() => removeFile(index)}
            >
              ×
            </button>
          )}
        </div>
      ))}
    </>
  );
}

export { UploadBox };