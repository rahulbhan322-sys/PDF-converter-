

type Design = "paper" | "pop";

interface HeaderProps {
  design: Design;
  setDesign: (design: Design) => void;
}

function Header({ design, setDesign }: HeaderProps) {
  return (
    <header>
      <div className="logo">PDF Converter</div>

      <div className="switch" role="group" aria-label="Design direction">
        <button
          className={design === "paper" ? "active" : ""}
          onClick={() => setDesign("paper")}
        >
          Soft light
        </button>

        <button
          className={design === "pop" ? "active" : ""}
          onClick={() => setDesign("pop")}
        >
          Bold pop
        </button>
      </div>
    </header>
  );
}

export default Header;