import { FLAVOR_INFO, setFlavor, useFlavor, type EngineFlavor } from "../engine/strength";

/** Standard (Lite) vs Max (full Stockfish 19) switch for analysis and reviews. */
export function EngineStrength() {
  const flavor = useFlavor();
  return (
    <div className="engine-strength" role="radiogroup" aria-label="Engine strength">
      {(Object.keys(FLAVOR_INFO) as EngineFlavor[]).map((f) => (
        <button
          key={f}
          role="radio"
          aria-checked={flavor === f}
          className={flavor === f ? "active" : ""}
          onClick={() => setFlavor(f)}
        >
          <strong>{FLAVOR_INFO[f].name}</strong>
          <small>{FLAVOR_INFO[f].detail}</small>
        </button>
      ))}
    </div>
  );
}
