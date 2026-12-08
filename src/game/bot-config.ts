/** All strength/behaviour tuning lives here. Intermediate ratings interpolate rows.
 *
 * Calibrated so a bot's game accuracy matches what human players of that
 * rating typically score (see estimatedRating in review/summary.ts), measured
 * with `npm run tune-bots`. The old table played every bot 500–650 points above
 * its label: near-perfect moves with a rare blunder. Humans instead make
 * frequent small and medium mistakes, so temperature and mistake rates are higher
 * and the weaker levels search less. */
export type BotParameters = {
  rating: number;
  nodes: number;
  multiPv: number;
  temperature: number;
  blunderChance: number;
  missChance: number;
  targetCpl: number;
  shallowNodes: number;
  shallowDepth: number;
  shallowWindow: number;
  probeNodes: number;
  mistakeMinCp: number;
  mistakeTargetCp: number;
  thinkBaseMs: number;
  thinkComplexityMs: number;
  thinkMinMs: number;
  thinkMaxMs: number;
};
type Row = [
  rating: number,
  nodes: number,
  temperature: number,
  blunderChance: number,
  missChance: number,
  targetCpl: number,
  shallowWindow: number,
  probeNodes: number,
  mistakeMinCp: number,
  mistakeTargetCp: number,
  thinkBaseMs: number,
  thinkComplexityMs: number,
];
// prettier-ignore
const ROWS: Row[] = [
  //rating nodes    temp  blunder miss   cpl window probe    minCp target think complexity
  [200,    150,     60,   0.4,    0.4,   220, 200,   16000,   180,  500,   300,  500],
  [400,    200,     55,   0.34,   0.45,  170, 170,   24000,   160,  450,   320,  700],
  [800,    2500,    18,   0.16,   0.22,  110, 130,   32000,   140,  400,   350,  1100],
  [1200,   10000,   12,   0.1,    0.14,  75,  100,   48000,   120,  350,   380,  1500],
  [1600,   50000,   6.8,  0.045,  0.075, 52,  85,    120000,  110,  300,   400,  1900],
  [2000,   100000,  4.8,  0.03,   0.05,  37,  70,    300000,  100,  280,   450,  2200],
  [2400,   400000,  2.8,  0.012,  0.016, 24,  60,    600000,  100,  250,   500,  2400],
  [2600,   1000000, 1.2,  0.003,  0.004, 16,  50,    1000000, 100,  250,   500,  2400],
];
export const BOT_LEVELS: BotParameters[] = ROWS.map(
  ([
    rating,
    nodes,
    temperature,
    blunderChance,
    missChance,
    targetCpl,
    shallowWindow,
    probeNodes,
    mistakeMinCp,
    mistakeTargetCp,
    thinkBaseMs,
    thinkComplexityMs,
  ]) => ({
    rating,
    nodes,
    // Weak players consider (and play) moves far outside an engine's top ten.
    multiPv: rating <= 200 ? 30 : rating <= 400 ? 24 : rating <= 800 ? 16 : rating <= 1200 ? 12 : 10,
    temperature,
    blunderChance,
    missChance,
    targetCpl,
    shallowNodes: 12000,
    shallowDepth: 2,
    shallowWindow,
    probeNodes,
    mistakeMinCp,
    mistakeTargetCp,
    thinkBaseMs,
    thinkComplexityMs,
    thinkMinMs: 300,
    thinkMaxMs: 3000,
  }),
);
export function botParameters(rating: number): BotParameters {
  const clamped = Math.max(
    BOT_LEVELS[0].rating,
    Math.min(BOT_LEVELS.at(-1)!.rating, rating),
  );
  const upper = BOT_LEVELS.findIndex((p) => p.rating >= clamped);
  if (upper <= 0) return { ...BOT_LEVELS[0], rating: clamped };
  const a = BOT_LEVELS[upper - 1],
    b = BOT_LEVELS[upper],
    t = (clamped - a.rating) / (b.rating - a.rating);
  const value = Object.fromEntries(
    (Object.keys(a) as (keyof BotParameters)[]).map((key) => [
      key,
      a[key] + (b[key] - a[key]) * t,
    ]),
  ) as BotParameters;
  // Search effort grows multiplicatively with strength; a 600-level bot
  // should sit halfway between its neighbours on a logarithmic scale.
  for (const key of ["nodes", "probeNodes"] as const)
    value[key] = a[key] * (b[key] / a[key]) ** t;
  for (const key of [
    "nodes",
    "multiPv",
    "shallowNodes",
    "shallowDepth",
    "probeNodes",
  ] as const)
    value[key] = Math.round(value[key]);
  return value;
}
