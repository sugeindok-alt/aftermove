/* A round accuracy meter: the ring fills to the accuracy, coloured by how good it was. */
export function accuracyTone(value: number) {
  return value >= 90 ? "great" : value >= 80 ? "good" : value >= 65 ? "ok" : "poor";
}

export function AccuracyRing({ value, size = 56 }: { value: number; size?: number }) {
  const r = 22,
    c = 2 * Math.PI * r,
    v = Math.max(0, Math.min(100, value));
  return (
    <span
      className={`accuracy-ring tone-${accuracyTone(v)}`}
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 52 52" aria-hidden="true">
        <circle className="ring-track" cx="26" cy="26" r={r} />
        <circle
          className="ring-fill"
          cx="26"
          cy="26"
          r={r}
          strokeDasharray={`${(v / 100) * c} ${c}`}
        />
      </svg>
      <b>{v.toFixed(v >= 99.95 ? 0 : 1)}</b>
    </span>
  );
}
