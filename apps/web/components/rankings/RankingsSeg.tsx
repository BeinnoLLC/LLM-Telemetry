// T-24: the rankings window chooser as a real radio group (LST-196): buttons
// with aria-checked, one tab stop, arrow-key movement — ported from the
// legacy .seg keydown handler. Choosing a window updates ?span= in the URL,
// which the server render honours, so links restore the window.
"use client";

import { useRouter } from "next/navigation";

const KEYS_RIGHT = ["ArrowRight", "ArrowDown"];

export default function RankingsSeg({
  wins,
  current,
}: {
  wins: string[];
  current: string;
}) {
  const router = useRouter();
  const move = (dir: 1 | -1) => {
    const i = wins.indexOf(current);
    const next = wins[(i + dir + wins.length) % wins.length];
    router.push(next === "week" ? "/rankings" : `/rankings?span=${next}`);
  };
  return (
    <div className="seg" role="radiogroup" aria-label="Ranking window">
      {wins.map((k) => (
        <button
          key={k}
          type="button"
          className={`seg-btn${k === current ? " on" : ""}`}
          role="radio"
          aria-checked={k === current}
          tabIndex={k === current ? 0 : -1}
          data-rk-window={k}
          onKeyDown={(e) => {
            if (KEYS_RIGHT.includes(e.key)) {
              e.preventDefault();
              move(1);
            } else if (["ArrowLeft", "ArrowUp"].includes(e.key)) {
              e.preventDefault();
              move(-1);
            }
          }}
        >
          {k === "day" ? "Day" : k === "week" ? "Week" : k === "month" ? "Month" : k}
        </button>
      ))}
    </div>
  );
}
