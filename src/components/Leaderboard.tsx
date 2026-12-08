/* Online leaderboard: all-time rating, this week's climbers, and your friends. */
import { useEffect, useState } from "react";
import { Crown, TrendingUp, Trophy, Users } from "lucide-react";
import { requestLeaderboard, type OnlineState } from "../online/client";
import type { LeaderRow } from "../online/protocol";
import { PlayerAvatar, RankPiece } from "../online/rank";

type Tab = "top" | "weekly" | "friends";
const TABS: { id: Tab; label: string; Icon: typeof Trophy }[] = [
  { id: "top", label: "All time", Icon: Trophy },
  { id: "weekly", label: "This week", Icon: TrendingUp },
  { id: "friends", label: "Friends", Icon: Users },
];

export function Leaderboard({ state }: { state: OnlineState }) {
  const [tab, setTab] = useState<Tab>("top");
  useEffect(() => {
    requestLeaderboard();
    const t = setInterval(() => {
      if (document.visibilityState === "visible") requestLeaderboard();
    }, 60000);
    return () => clearInterval(t);
  }, []);
  const board = state.leaderboard,
    meId = state.me?.id;
  const rows: LeaderRow[] = board ? board[tab] : [];
  const meShown = rows.some((r) => r.id === meId);
  return (
    <section className="online-card ol-leaders">
      <div className="online-card-head">
        <h2>
          <Crown size={19} /> Leaderboard
        </h2>
        {board && <span className="online-count">{board.players} rated players</span>}
      </div>
      <div className="ol-leader-tabs" role="tablist">
        {TABS.map(({ id, label, Icon }) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            className={tab === id ? "active" : ""}
            onClick={() => setTab(id)}
          >
            <Icon size={14} /> {label}
          </button>
        ))}
      </div>
      {!board ? (
        <p className="subtle">Loading the rankings…</p>
      ) : !rows.length ? (
        <p className="subtle">
          {tab === "weekly"
            ? "Nobody has played a rated game this week yet. Be the first!"
            : tab === "friends"
              ? "Add friends to see how you compare."
              : "No rated games yet. Play one to get on the board."}
        </p>
      ) : (
        <ol className="ol-leader-list">
          {rows.map((r) => (
            <Row key={r.id} r={r} me={r.id === meId} weekly={tab === "weekly"} />
          ))}
          {tab === "top" && !meShown && board.me && (
            <>
              <li className="ol-leader-gap" aria-hidden="true">
                ⋯
              </li>
              <Row r={board.me} me weekly={false} />
            </>
          )}
        </ol>
      )}
    </section>
  );
}

function Row({ r, me, weekly }: { r: LeaderRow; me: boolean; weekly: boolean }) {
  const medal = r.rank === 1 ? "gold" : r.rank === 2 ? "silver" : r.rank === 3 ? "bronze" : "";
  return (
    <li className={`ol-leader ${me ? "is-me" : ""} ${r.rank <= 3 ? "podium" : ""}`}>
      <span className={`ol-leader-rank ${medal}`}>{r.rank}</span>
      <PlayerAvatar name={r.name} size={32} status={r.playing ? "playing" : r.online ? "online" : undefined} />
      <span className="ol-leader-name">
        <strong>
          {r.name}
          {me && <em> you</em>}
        </strong>
        <small>
          {r.games} {r.games === 1 ? "game" : "games"}
        </small>
      </span>
      {weekly && r.weekGain !== undefined ? (
        <b className={`ol-leader-gain ${r.weekGain >= 0 ? "up" : "down"}`}>
          {r.weekGain >= 0 ? "+" : "−"}
          {Math.abs(r.weekGain)}
        </b>
      ) : (
        <b className="ol-leader-rating">
          <RankPiece rating={r.rating} size={16} /> {r.rating}
        </b>
      )}
    </li>
  );
}
