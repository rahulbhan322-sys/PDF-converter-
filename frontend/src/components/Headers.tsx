import Logo from "./Logo";

type Design = "paper" | "pop";
export type View = "convert" | "resume" | "privacy";

interface HeaderProps {
  design: Design;
  setDesign: (design: Design) => void;
  view: View;
  setView: (view: View) => void;
}

function Header({ design, setDesign, view, setView }: HeaderProps) {
  return (
    <header>
      <div className="logo">
        <Logo />
        <span>PDF Toolbox</span>
      </div>

      <nav className="nav" aria-label="Sections">
        <button
          className={view === "convert" ? "active" : ""}
          onClick={() => setView("convert")}
        >
          Converter
        </button>

        <button
          className={view === "resume" ? "active" : ""}
          onClick={() => setView("resume")}
        >
          Resume check
        </button>
      </nav>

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
