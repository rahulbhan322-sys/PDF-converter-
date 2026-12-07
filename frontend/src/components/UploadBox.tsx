
import { useRef, useState } from "react";

export type UploadKind = "pdf" | "image" | "word";

const KINDS: Record<
  UploadKind,
  {
    accept: string;
    badge: string;
    one: string;
    many: string;
    wrong: string;
    matches: (file: File) => boolean;
  }
> = {
  pdf: {
    accept: "application/pdf",
    badge: "PDF",
    one: "PDF",
    many: "PDFs",
    wrong: "That file is not a PDF. Choose a .pdf file.",
    matches: (f) =>
      f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf"),
  },
  image: {
    accept: "image/jpeg,image/png,.jpg,.jpeg,.png",
    badge: "IMG",
    one: "picture",
    many: "pictures",
    wrong: "Only JPG and PNG pictures are supported.",
    matches: (f) => /\.(jpe?g|png)$/i.test(f.name),
  },
  word: {
    accept:
      ".docx,.doc,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword",
    badge: "DOC",
    one: "Word file",
    many: "Word files",
    wrong: "That is not a Word file. Choose a .docx or .doc file.",
    matches: (f) => /\.docx?$/i.test(f.name),
  },
};

interface UploadBoxProps {
  files: File[];
  setFiles: (files: File[]) => void;
  multiple?: boolean;
  maxMb?: number;
  kind?: UploadKind;
}

function UploadBox({
  files,
  setFiles,
  multiple = false,
  maxMb = 50,
  kind = "pdf",
}: UploadBoxProps) {
  const spec = KINDS[kind];
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");

  const handleFiles = (incoming?: FileList | null) => {
    if (!incoming || incoming.length === 0) return;

    const accepted: File[] = [];

    for (const file of Array.from(incoming)) {
      if (!spec.matches(file)) {
        setError(spec.wrong);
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

        <b>{`Drop your ${multiple ? spec.many : spec.one} here`}</b>

        <span>
          or click to browse. Files up to {maxMb} MB.
        </span>

        <input
          ref={inputRef}
          type="file"
          accept={spec.accept}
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
          <i>{spec.badge}</i>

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