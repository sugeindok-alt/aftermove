import { useEffect, useMemo, useState } from "react";
import { Crown, Lock } from "lucide-react";
import { usePlan } from "../plan/plan";
import type { BoardTheme } from "../components/Board";
import type { SavedGame } from "../game/history";
import { EVENT as ACTIVITY_EVENT } from "../train/daily";
import { loadContext, syncAchievements } from "../profile/achievements";
import { weekStart } from "../profile/weekly";
import { RECORDS_EVENT, updateRecords } from "../profile/records";
import { localDay } from "../stats/model";
import { AccountCard } from "../components/AccountSync";
import { WeeklyGoals } from "../components/WeeklyGoals";
import { ReminderCard } from "../components/Reminders";
import { BadgeIcon } from "../components/BadgeIcon";

const fmt = (day: string) =>
  new Date(day + "T12:00:00").toLocaleDateString(undefined, { day: "numeric", month: "short" });

export function ProfilePage(_props: {
  theme: BoardTheme;
  onOpenGame: (game: SavedGame, ply: number) => void;
  onPractice: (tag: string) => void;
}) {
  const plan = usePlan();
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const bump = () => setRevision((n) => n + 1);
    const events = ["aftermove-history", "aftermove-puzzles", ACTIVITY_EVENT, RECORDS_EVENT];
    events.forEach((e) => window.addEventListener(e, bump));
    return () => events.forEach((e) => window.removeEventListener(e, bump));
  }, []);
  const context = useMemo(loadContext, [revision]);
  const achievements = useMemo(() => syncAchievements(context).all, [context]);
  const unlocked = achievements.filter((a) => a.unlocked);
  useEffect(() => {
    updateRecords((r) => ({ ...r, weeklySeen: localDay(weekStart(new Date())) }));
  }, []);
  const solved = context.puzzles.attempts.filter((a) => a.correct || a.solvedAt).length;
  const played = context.games.filter((g) => g.reason !== "Imported review" && g.moves.length).length;
  return (
    <section className="profile-page">
      <div className="profile-hero">
        <div>
          <h2>
            Profile
            {plan.plan === "pro" && (
              <span className="pro-badge" title="Aftermove Pro">
                <Crown size={14} /> {plan.until === null ? "Lifetime" : "Pro"}
              </span>
            )}
          </h2>
          <div className="profile-numbers">
            <span><strong>{played}</strong> games</span>
            <span><strong>{solved}</strong> puzzles</span>
            <span><strong>{context.bestStreak}</strong> best streak</span>
            <span><strong>{unlocked.length}/{achievements.length}</strong> badges</span>
          </div>
        </div>
      </div>

      <AccountCard />
      <WeeklyGoals />
      <ReminderCard />

      <article className="stats-card badges-card">
        <div className="stats-card-title">
          <h3>Badges</h3>
          <span className="stat-caption">{unlocked.length} of {achievements.length}</span>
        </div>
        <div className="badge-grid">
          {[...achievements]
            .sort((a, b) => Number(b.unlocked) - Number(a.unlocked))
            .map((a) => (
              <div key={a.id} className={`badge-card ${a.tier} ${a.unlocked ? "unlocked" : ""}`}>
                <span className="badge-icon" aria-hidden="true">{a.unlocked ? <BadgeIcon name={a.icon} /> : <Lock size={18} />}</span>
                <strong>{a.name}</strong>
                <small>{a.description}</small>
                {a.unlocked ? (
                  <span className="badge-date">
                    {a.unlockedAt ? `Unlocked ${fmt(localDay(a.unlockedAt))}` : "Unlocked"}
                  </span>
                ) : (
                  <span className="badge-progress" aria-label={`${a.value} of ${a.target}`}>
                    <i style={{ width: `${(a.value / a.target) * 100}%` }} />
                  </span>
                )}
              </div>
            ))}
        </div>
      </article>
    </section>
  );
}
