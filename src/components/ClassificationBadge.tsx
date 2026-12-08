import type { CSSProperties } from "react";
import { BookOpen } from "lucide-react";
import type { Classification } from "../review/config";

// Presentation only: scoring and classification thresholds remain in src/review.
export const CLASS_ORDER: Classification[] = [
  "Brilliant",
  "Great",
  "Best",
  "Excellent",
  "Good",
  "Book",
  "Forced",
  "Inaccuracy",
  "Mistake",
  "Miss",
  "Blunder",
];
const symbols: Record<Classification, string> = {
  Brilliant: "!!",
  Great: "!",
  Best: "★",
  Excellent: "✓",
  Good: "✓",
  Book: "",
  Forced: "→",
  Inaccuracy: "?!",
  Mistake: "?",
  Miss: "✕",
  Blunder: "??",
};
export function classColor(value: Classification) {
  return `var(--class-${value.toLowerCase()})`;
}
export function ClassificationBadge({
  value,
  size = "normal",
}: {
  value: Classification;
  size?: "normal" | "small" | "tiny";
}) {
  return (
    <span
      className={`classification-badge badge-${size}`}
      style={{ "--badge-color": classColor(value) } as CSSProperties}
      title={value}
      aria-label={value}
    >
      {value === "Book" ? (
        <BookOpen aria-hidden="true" />
      ) : (
        <span aria-hidden="true">{symbols[value]}</span>
      )}
    </span>
  );
}
