import { useState } from "react";

const HIDE_KEY = "festive-hidden";

// Festive season: 20 December to 2 January, picked from the visitor's own date.
// Returns the year being welcomed in, or null outside the season.
function festiveYear(now: Date = new Date()): number | null {
  const month = now.getMonth();
  const day = now.getDate();
  if (month === 11 && day >= 20) return now.getFullYear() + 1;
  if (month === 0 && day <= 2) return now.getFullYear();
  return null;
}

function alreadyHidden(): boolean {
  try {
    return localStorage.getItem(HIDE_KEY) === "1";
  } catch {
    return false;
  }
}

// Snowflake positions are fixed, so the page does not shuffle on every render.
const FLAKES = Array.from({ length: 22 }, (_, i) => ({
  left: (i * 47) % 100,
  size: 4 + ((i * 5) % 7),
  delay: -((i * 1.7) % 14),
  duration: 11 + ((i * 3) % 9),
}));

export function Festive() {
  const year = festiveYear();
  const [hidden, setHidden] = useState(alreadyHidden);

  if (year === null || hidden) return null;

  const hide = () => {
    setHidden(true);
    try {
      localStorage.setItem(HIDE_KEY, "1");
    } catch {
      /* private mode: it just comes back next visit */
    }
  };

  return (
    <>
      <div className="snow" aria-hidden="true">
        {FLAKES.map((f, i) => (
          <span
            key={i}
            style={{
              left: `${f.left}%`,
              width: f.size,
              height: f.size,
              animationDelay: `${f.delay}s`,
              animationDuration: `${f.duration}s`,
            }}
          />
        ))}
      </div>
      <div className="festive-bar" role="status">
        <span aria-hidden="true">🎄</span>
        <p>Merry Christmas and a Happy New Year {year}! Every tool here stays free.</p>
        <span aria-hidden="true">✨</span>
        <button type="button" onClick={hide} aria-label="Hide the festive message">
          ×
        </button>
      </div>
    </>
  );
}
