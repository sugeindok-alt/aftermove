/* This week's goals, the weekly streak, and what finishing them unlocks. */
import { useEffect, useState } from "react";
import { CalendarCheck, Check, ChevronRight, Flame } from "lucide-react";
import { EVENT, loadActivity, weeklySummary } from "../train/daily";
import { navigate } from "../router";

export function WeeklyGoals() {
  const [summary, setSummary] = useState(() => weeklySummary(loadActivity()));
  useEffect(() => {
    const bump = () => setSummary(weeklySummary(loadActivity()));
    window.addEventListener(EVENT, bump);
    window.addEventListener("aftermove-synced", bump);
    return () => {
      window.removeEventListener(EVENT, bump);
      window.removeEventListener("aftermove-synced", bump);
    };
  }, []);
  const total = summary.goals.reduce((s, g) => s + Math.min(g.count, g.target) / g.target, 0) / summary.goals.length;
  return (
    <section className={`weekly-goals ${summary.allDone ? "complete" : ""}`}>
      <div className="weekly-head">
        <span className="weekly-ring" style={{ "--p": `${Math.round(total * 100)}%` } as React.CSSProperties}>
          {summary.allDone ? <Check size={22} /> : <b>{summary.done}/4</b>}
        </span>
        <div>
          <h3>
            <CalendarCheck size={18} /> Weekly goals
          </h3>
          <small>
            {summary.allDone
              ? "All done this week."
              : `${summary.daysLeft} day${summary.daysLeft === 1 ? "" : "s"} left · finish all four for a badge and the Lavender board`}
          </small>
        </div>
        <span className={`weekly-streak ${summary.weekStreak ? "hot" : ""}`} title="Weeks in a row with every goal done">
          <Flame size={15} /> {summary.weekStreak} week{summary.weekStreak === 1 ? "" : "s"}
        </span>
      </div>
      <div className="weekly-list">
        {summary.goals.map((g) => (
          <button key={g.type} className={g.done ? "done" : ""} onClick={() => navigate(g.page)}>
            <span className="weekly-label">
              {g.done ? <Check size={14} /> : null} {g.label}
            </span>
            <span className="weekly-bar">
              <i style={{ width: `${Math.min(100, (g.count / g.target) * 100)}%` }} />
            </span>
            <span className="weekly-count">
              {Math.min(g.count, g.target)}/{g.target}
            </span>
            <ChevronRight size={15} />
          </button>
        ))}
      </div>
    </section>
  );
}
