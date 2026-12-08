import { useEffect, useState } from "react";
import { Check, Flame } from "lucide-react";
import { dailySummary, EVENT, STREAK_GOALS } from "../train/daily";

function useDaily() {
  const [summary, setSummary] = useState(() => dailySummary());
  useEffect(() => {
    const refresh = () => setSummary(dailySummary());
    window.addEventListener(EVENT, refresh);
    window.addEventListener("focus", refresh);
    // Roll over at midnight without a reload.
    const id = setInterval(refresh, 60000);
    return () => {
      window.removeEventListener(EVENT, refresh);
      window.removeEventListener("focus", refresh);
      clearInterval(id);
    };
  }, []);
  return summary;
}

/** Today's goals, the streak and the last seven days. */
export function DailyGoals({
  onNavigate,
  compact,
}: {
  onNavigate: (page: string) => void;
  compact?: boolean;
}) {
  const s = useDaily();
  return (
    <section className={`daily-goals ${compact ? "compact" : ""}`} aria-label="Daily goals">
      <div className="daily-head">
        <span className={`streak-flame ${s.todayMet ? "lit" : ""}`}>
          <Flame size={20} />
          <strong>{s.streak}</strong>
        </span>
        <span>
          <strong>{s.streak === 1 ? "1 day streak" : `${s.streak} day streak`}</strong>
          <small>
            {s.todayMet
              ? "Today counts. Nice."
              : `Finish ${STREAK_GOALS - Math.min(STREAK_GOALS, s.done)} more goal${STREAK_GOALS - s.done === 1 ? "" : "s"} to keep it alive`}
            {s.best > s.streak ? ` · best ${s.best}` : ""}
          </small>
        </span>
      </div>
      <ul className="daily-list">
        {s.goals.map((g) => (
          <li key={g.type}>
            <button className={g.done ? "done" : ""} onClick={() => onNavigate(g.page)}>
              <i aria-hidden="true">{g.done ? <Check size={13} /> : null}</i>
              <span>{g.label}</span>
              <small>
                {Math.min(g.count, g.target)}/{g.target}
              </small>
            </button>
          </li>
        ))}
      </ul>
      {!compact && (
        <div className="daily-week" aria-label="Last seven days">
          {s.week.map((d) => (
            <span
              key={d.day}
              className={d.met ? "met" : d.active ? "active" : ""}
              title={d.day}
            >
              {new Date(d.day + "T12:00:00").toLocaleDateString(undefined, { weekday: "narrow" })}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}

/** Flame + streak count in the top bar, opening today's goals. */
export function StreakChip({ onNavigate }: { onNavigate: (page: string) => void }) {
  const s = useDaily();
  return (
    <details className="streak-chip theme-picker">
      <summary
        className={`icon-button ${s.todayMet ? "lit" : ""}`}
        aria-label={`${s.streak} day streak, ${s.done} of ${s.goals.length} goals today`}
        title="Daily goals"
      >
        <Flame size={18} />
        <b>{s.streak}</b>
      </summary>
      <div className="theme-menu streak-menu">
        <DailyGoals
          compact
          onNavigate={(page) => {
            document.querySelector(".streak-chip")?.removeAttribute("open");
            onNavigate(page);
          }}
        />
      </div>
    </details>
  );
}
