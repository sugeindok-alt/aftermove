import { useEffect, useRef } from "react";
import { Check, Swords, X } from "lucide-react";
import { send, useOnline } from "../online/client";
import { sound } from "../game/sound";

/** Challenges from friends pop up on any page; a started game opens the Online page. */
export function OnlineInvites({
  page,
  muted,
  onNavigate,
}: {
  page: string;
  muted: boolean;
  onNavigate: (page: string) => void;
}) {
  const { challenges, game } = useOnline();
  const seen = useRef(new Set<string>());
  useEffect(() => {
    const fresh = challenges.incoming.filter((c) => !seen.current.has(c.id));
    fresh.forEach((c) => seen.current.add(c.id));
    if (fresh.length) sound("bark", !muted);
  }, [challenges.incoming]);
  const started = game && !game.result ? game.id : undefined;
  useEffect(() => {
    if (started) onNavigate("online");
  }, [started]);
  if (page === "online" || !challenges.incoming.length) return null;
  return (
    <div className="online-invites" aria-live="polite">
      {challenges.incoming.slice(0, 2).map((c) => (
        <div key={c.id} className="toast invite">
          <Swords size={20} />
          <div className="toast-body">
            <strong>{c.from.name} challenges you</strong>
            <small>
              {c.time.replace("+", " + ")} · rated {c.from.rating}
            </small>
          </div>
          <button className="primary" onClick={() => send({ t: "challenge.accept", id: c.id })}>
            <Check size={15} /> Play
          </button>
          <button
            className="icon-button"
            aria-label="Decline"
            onClick={() => send({ t: "challenge.decline", id: c.id })}
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
