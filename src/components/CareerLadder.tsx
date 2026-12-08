import { useEffect, useState } from "react";
import { Check, Clock3, Lock, Play, Trophy } from "lucide-react";
import { BOTS } from "../game/bots";
import { BotAvatar } from "./BotAvatar";
import { DogAvatar } from "./DogCoach";
import {
  attemptsAt,
  CAREER_EVENT,
  loadCareer,
  roundColor,
  roundIntro,
  seasonTime,
  type Career,
} from "../train/career";

export function useCareer() {
  const [career, setCareer] = useState<Career>(loadCareer);
  useEffect(() => {
    const update = () => setCareer(loadCareer());
    window.addEventListener(CAREER_EVENT, update);
    return () => window.removeEventListener(CAREER_EVENT, update);
  }, []);
  return career;
}

/** The career ladder: beaten bots, the next opponent, and what's locked. */
export function CareerLadder({ onPlay }: { onPlay: () => void }) {
  const career = useCareer();
  const next = BOTS[career.round],
    color = roundColor(career.round);
  return (
    <div className="career">
      <div className="career-head">
        <div>
          <span className="eyebrow">SEASON {career.season}</span>
          <strong>
            Round {career.round + 1} of {BOTS.length}
          </strong>
        </div>
        <span className="career-meta">
          <Clock3 size={14} /> {seasonTime(career.season).replace("+", " + ")}
          {career.championships > 0 && (
            <span title="Championships">
              <Trophy size={14} /> {career.championships}
            </span>
          )}
        </span>
      </div>
      <ol className="career-ladder">
        {BOTS.map((b, i) => {
          const state = i < career.round ? "beaten" : i === career.round ? "current" : "locked";
          return (
            <li key={b.id} className={`career-step ${state}`}>
              <span className="career-index">{i + 1}</span>
              <BotAvatar bot={b} />
              <span className="career-name">
                <strong>{b.name}</strong>
                <small>{b.elo}</small>
              </span>
              <span className="career-state" aria-label={state}>
                {state === "beaten" ? <Check size={16} /> : state === "locked" ? <Lock size={14} /> : "Next"}
              </span>
            </li>
          );
        })}
      </ol>
      <div className="dog-coach career-dog">
        <DogAvatar mood="happy" />
        <div className="dog-bubble">
          <p>{roundIntro(career)}</p>
        </div>
      </div>
      <button className="primary full" onClick={onPlay}>
        <Play size={17} fill="currentColor" />
        Play {next.name} as {color === "w" ? "White" : "Black"}
      </button>
      <small className="subtle career-note">
        Win to climb. Draws and losses mean a rematch
        {attemptsAt(career) ? ` · attempt ${attemptsAt(career) + 1}` : ""}.
      </small>
    </div>
  );
}
