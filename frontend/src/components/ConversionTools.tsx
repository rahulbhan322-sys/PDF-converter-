
export type ConversionType =
  | "docx"
  | "xlsx"
  | "pptx"
  | "jpg"
  | "jpg2pdf"
  | "word2pdf"
  | "compress"
  | "merge";

interface Tool {
  id: ConversionType;
  label: string;
  icon: string;
  color: string;
}

const tools: Tool[] = [
  {
    id: "docx",
    label: "PDF to Word",
    icon: "W",
    color: "#2b6cf0",
  },
  {
    id: "xlsx",
    label: "PDF to Excel",
    icon: "X",
    color: "#17935a",
  },
  {
    id: "pptx",
    label: "PDF to PowerPoint",
    icon: "P",
    color: "#e2582b",
  },
  {
    id: "jpg",
    label: "PDF to JPG",
    icon: "J",
    color: "#d6397f",
  },
  {
    id: "jpg2pdf",
    label: "JPG to PDF",
    icon: "J",
    color: "#8a4fd6",
  },
  {
    id: "word2pdf",
    label: "Word to PDF",
    icon: "W",
    color: "#1f4fbf",
  },
  {
    id: "compress",
    label: "Shrink size",
    icon: "S",
    color: "#c98a00",
  },
  {
    id: "merge",
    label: "Merge PDFs",
    icon: "M",
    color: "#0e8fa8",
  },
];

interface ConversionToolsProps {
  selectedTool: ConversionType;
  setSelectedTool: (tool: ConversionType) => void;
}

function ConversionTools({
  selectedTool,
  setSelectedTool,
}: ConversionToolsProps) {
  return (
    <div className="tools">
      {tools.map((tool) => (
        <button
          key={tool.id}
          className={`tool ${
            selectedTool === tool.id ? "selected" : ""
          }`}
          onClick={() => setSelectedTool(tool.id)}
        >
          <u style={{ background: tool.color }}>
            {tool.icon}
          </u>

          {tool.label}
        </button>
      ))}
    </div>
  );
}

export { ConversionTools };