import { useEffect, useState } from "react";
import type { ReviewedMove } from "../review/review";

export function LabelDebug({ move }: { move?: ReviewedMove }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const toggle = (event: KeyboardEvent) => {
      if (
        event.shiftKey &&
        event.key.toLowerCase() === "d" &&
        !(event.target as HTMLElement)?.closest(
          "input,textarea,select,[contenteditable=true]",
        )
      ) {
        event.preventDefault();
        setOpen((value) => !value);
      }
    };
    window.addEventListener("keydown", toggle);
    return () => window.removeEventListener("keydown", toggle);
  }, []);
  if (!open) return null;
  const d = move?.diagnostics;
  return (
    <aside className="label-debug" aria-label="Why this label?">
      <div>
        <strong>Why this label?</strong>
        <button
          onClick={() => setOpen(false)}
          aria-label="Close label diagnostics"
        >
          ×
        </button>
      </div>
      {move && d ? (
        <>
          <p>
            {move.ply}. {move.san} · {move.classification}
          </p>
          <dl>
            <dt>Win before / after</dt>
            <dd>
              {move.winBefore.toFixed(2)}% / {move.winAfter.toFixed(2)}%
            </dd>
            <dt>Win% loss</dt>
            <dd>{move.loss.toFixed(2)}</dd>
            <dt>SEE net sacrifice</dt>
            <dd>
              {d.see.loss.toFixed(1)} points ({d.see.grossGain.toFixed(1)} −{" "}
              {d.see.immediateGain.toFixed(1)})
            </dd>
            <dt>Opponent capture</dt>
            <dd>{d.see.capture || "No profitable new capture"}</dd>
            <dt>Best non-sacrificing alternative</dt>
            <dd>
              {d.alternativesVerified
                ? `${d.alternativeSan || "None"} · ${d.alternativeWin?.toFixed(2)}%${d.alternativeMate ? " · forced mate" : ""}`
                : "Not searched: another Brilliant rule already fails"}
            </dd>
          </dl>
          <ul>
            {d.rules.map((rule) => (
              <li key={rule.rule} data-pass={rule.passed}>
                {rule.passed ? "✓" : "×"} {rule.rule}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p>Select a reviewed move.</p>
      )}
      <small>Development only · Shift+D</small>
    </aside>
  );
}
