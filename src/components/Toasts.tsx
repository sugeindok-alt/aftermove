import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { syncAchievements } from "../profile/achievements";
import { EVENT as ACTIVITY_EVENT } from "../train/daily";
import { RECORDS_EVENT } from "../profile/records";
import { CAREER_EVENT } from "../train/career";
import { BadgeIcon } from "./BadgeIcon";
import { DAILY_EVENT } from "../puzzles/daily";

type Toast = { id: string; title: string; text: string; icon: string; page?: string };

/** Badge unlocks and the Monday weekly-report nudge. */
export function Toasts({ onNavigate }: { onNavigate: (page: string) => void }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  useEffect(() => {
    // Badges earned before this feature existed unlock quietly the first time.
    const KEY = "aftermove.achievements.v1";
    const firstRun = !localStorage.getItem(KEY);
    syncAchievements();
    try {
      localStorage.setItem(KEY, localStorage.getItem(KEY) || "{}");
    } catch {
      /* Toasts still work for this visit. */
    }
    const check = () => {
      const { fresh } = syncAchievements();
      if (!fresh.length) return;
      setToasts((t) => [
        ...t,
        ...fresh.slice(0, 3).map((a) => ({
          id: a.id + Date.now(),
          title: `Badge unlocked: ${a.name}`,
          text: a.description,
          icon: a.icon,
          page: "profile",
        })),
      ]);
    };
    if (!firstRun) check();
    const events = ["aftermove-history", "aftermove-puzzles", ACTIVITY_EVENT, RECORDS_EVENT, CAREER_EVENT, DAILY_EVENT];
    events.forEach((e) => window.addEventListener(e, check));
    return () => events.forEach((e) => window.removeEventListener(e, check));
  }, []);
  useEffect(() => {
    if (!toasts.length) return;
    const id = setTimeout(() => setToasts((t) => t.slice(1)), 7000);
    return () => clearTimeout(id);
  }, [toasts]);
  if (!toasts.length) return null;
  return (
    <div className="toasts" aria-live="polite">
      {toasts.slice(0, 3).map((t) => (
        <div key={t.id} className="toast">
          <button
            className="toast-body"
            onClick={() => {
              if (t.page) onNavigate(t.page);
              setToasts((all) => all.filter((x) => x.id !== t.id));
            }}
          >
            <strong>
              <BadgeIcon name={t.icon} size={16} /> {t.title}
            </strong>
            <small>{t.text}</small>
          </button>
          <button
            className="icon-button"
            aria-label="Dismiss"
            onClick={() => setToasts((all) => all.filter((x) => x.id !== t.id))}
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
