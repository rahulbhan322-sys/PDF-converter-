interface ResultBoxProps {
  fileName: string;
  onDownload: () => void;
}

function ResultBox({
  fileName,
  onDownload,
}: ResultBoxProps) {
  return (
    <div className="done">
      <b>{fileName}</b>

      <span className="msg">is ready</span>

      <button onClick={onDownload}>
        Download
      </button>
    </div>
  );
}

export { ResultBox };