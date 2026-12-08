/* The pre-game "versus" card shown over the board on the Play page. */
import { Clock3, Play, Trophy, Users } from "lucide-react";
import type { Bot } from "../game/bots";
import { styleName } from "../game/bots";
import { BotAvatar } from "./BotAvatar";
import { PlayerAvatar } from "../online/rank";
import { onlineState } from "../online/client";

type Record = { win: number; draw: number; loss: number };

export function Matchup({
  bot,
  local,
  career,
  color,
  time,
  rec,
  onStart,
}: {
  bot: Bot;
  local: boolean;
  career?: { round: number; rounds: number };
  color: string;
  time: string;
  rec: Record;
  onStart: () => void;
}) {
  const you = onlineState().me?.name ?? "You";
  const colorText = color === "w" ? "You play White" : color === "b" ? "You play Black" : "Random colours";
  const played = rec.win + rec.draw + rec.loss;
  if (local)
    return (
      <div className="matchup local" key="local">
        <span className="matchup-kicker">
          <Users size={14} /> Pass &amp; play
        </span>
        <div className="matchup-row">
          <div className="matchup-side">
            <span className="matchup-pawn white">♔</span>
            <strong>White</strong>
          </div>
          <div className="matchup-vs">VS</div>
          <div className="matchup-side">
            <span className="matchup-pawn black">♚</span>
            <strong>Black</strong>
          </div>
        </div>
        <p className="matchup-quote">Two players, one board. Take turns. No peeking at the engine.</p>
        <div className="matchup-chips">
          <span>
            <Clock3 size={13} /> {time}
          </span>
        </div>
        <button className="primary matchup-start" onClick={onStart}>
          <Play size={18} /> Start game
        </button>
      </div>
    );
  return (
    <div className={`matchup ${career ? "career" : ""}`} key={bot.id + (career ? "c" : "")}>
      <span className="matchup-kicker">
        {career ? (
          <>
            <Trophy size={13} /> Career · round {career.round} of {career.rounds}
          </>
        ) : (
          "Next opponent"
        )}
      </span>
      <div className="matchup-row">
        <div className="matchup-side you">
          <PlayerAvatar name={you} size={78} />
          <strong>{you === "You" ? "You" : you}</strong>
          <small>{played ? `${rec.win}W ${rec.draw}D ${rec.loss}L vs ${bot.name}` : "First meeting"}</small>
        </div>
        <div className="matchup-vs">VS</div>
        <div className="matchup-side bot">
          <span className="matchup-bot">
            <BotAvatar bot={bot} />
          </span>
          <strong>{bot.name}</strong>
          <small>
            {bot.elo} · {styleName(bot.style)}
          </small>
        </div>
      </div>
      <p className="matchup-quote">“{bot.start}”</p>
      <div className="matchup-chips">
        <span>{color === "w" ? "♔" : color === "b" ? "♚" : "◐"} {colorText}</span>
        <span>
          <Clock3 size={13} /> {time}
        </span>
        {played > 0 && rec.win === 0 && <span className="revenge">Revenge match</span>}
        {rec.win > 0 && rec.loss === 0 && <span className="streak">Undefeated</span>}
      </div>
      <button className="primary matchup-start" onClick={onStart}>
        <Play size={18} /> Play {bot.name}
      </button>
    </div>
  );
}
