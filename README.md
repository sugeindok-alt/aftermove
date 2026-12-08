# Aftermove

An original, browser-only chess studio: play a friend or Stockfish, explore variations, and review a whole game. Vite + React + strict TypeScript + Tailwind CSS. No account, API key, backend, telemetry, or external analysis service.

## Run locally

Use Node.js 20.19+ or 22.12+ (tested with Node 24).

```sh
npm install
npm run dev
```

Open the local URL printed by Vite. Installation copies the Stockfish workers and WebAssembly binaries from the pinned npm package into `public/engine`. Do not open `index.html` directly from disk.

```sh
npm test           # Vitest unit and integration tests
npm run build     # Type-check, package downloadable source, build dist/
npm run preview   # Serve the production build locally
```

## What you can do

- **Play:** six original illustrated bots (approximately 600–2300 Elo), or local pass-and-play; White, Black or random; unlimited, 3+2, 5+0, 10+0, 15+10 or custom clocks. Click or drag pieces, choose promotions, see legal moves, captures, material and check. Two-step hints, red threat arrows, premoves, optional move confirmation and configurable takebacks. Bot chat responds to strong moves. Finished games start a background review immediately. Sounds are synthesized with Web Audio.
- **Puzzles:** 3,600 bundled Lichess puzzles with theme/difficulty filters and local Elo; practice mistakes from reviewed games with spaced repetition; three-minute, three-strike Rush with a saved high score. Hints reveal the piece, then the destination. Analyze opens the current position in the studio.
- **Analysis:** White-perspective evaluation, up to five live SAN engine lines, depth limits or infinite search, best-move arrows, nested variations, import PGN/FEN, export annotated PGN with session variations, copy FEN. Right-drag to draw arrows. `←`/`→` step, `↑`/`↓` start/end, `F` flips. Text fields retain normal keyboard behavior.
- **Game review:** analyze every position at a chosen fixed depth (default 16), watch progress, cancel and resume using cached positions. Compare both players’ accuracy, estimated game ratings, phase accuracy and classification counts. Three cards show the largest evaluation swings. Position-based coach explanations describe the move and the best alternative. Click the evaluation graph or moves; jump to key moments, show the best continuation, or retry a position. Import/export and About are in the top bar.
- **Stats:** daily accuracy, results by color, bot win rates, best/worst openings, recurring mistake themes with direct practice links, phase accuracy and local-calendar activity streaks. Personal results exclude imported games; an explicit All reviews view includes them in learning statistics.
- **History:** finished games and completed imported reviews are stored locally. Search, reopen, review and delete them. A running game continues while switching pages; reloading closes an unfinished game.
- Sage, Walnut and Slate board palettes, responsive desktop/mobile layout, reduced-motion support, and no remotely loaded fonts or media.

Try **Import game → Try Morphy’s Opera Game**.

## Interface design

`src/design/tokens.css` is the shared source for colors, type, spacing, radii, dimensions and motion; `tailwind.config.js` maps utilities to those variables. `src/design/layout.css` contains the responsive layout. Desktop uses a 64px rail (200px from 1600px), a 56px top bar and a fixed-height review panel whose notation list scrolls independently. Below 900px the board and panel stack.

The 140px review graph is clamped to ±10 pawns for display only. A shared badge component supplies the same symbols and colors everywhere. Badge centers have a dark scrim so white symbols remain readable; empty summary rows dim their colored decoration to 40% while keeping text at the secondary-text contrast level. Coordinates retain opposite-square colors at 70% opacity with a dark outline for legibility. `src/design/features.css` adds the Round 3 layouts using the same tokens.

Cburnett pieces render at 88% of each square with a subtle shadow. SVG arrows sit above squares and below pieces: green for the best move, orange for annotations and red for immediate opponent threats. `K` advances to the next key moment. Full-width 44px navigation controls sit at the bottom of the review panel. Review screenshots and viewport measurements accompany the source delivery.

## Engine architecture

`src/engine/Engine.ts` owns a Stockfish Web Worker. A promise queue serializes UCI searches; cancellation invalidates pending requests and drains the old `bestmove` before sending a new position. UI request IDs suppress stale lines. Separate workers isolate bot play, live analysis and review.

`src/engine/protocol.ts` is the sole conversion point from Stockfish’s side-to-move scores to White-perspective scores. Mate scores are kept separately from centipawns.

The pinned **Stockfish 19 Lite** build loads about 1.7 MB instead of the full engine’s approximately 99 MB network. Isolated pages use up to two threads. When `crossOriginIsolated` is false, the wrapper selects the single-threaded WASM build automatically; it also retries that build if threaded initialization fails. WebAssembly and a modern browser are required.

Bot play uses fixed node budgets, from 1,000 nodes at level 400 to 1,000,000 at 2400, with ten MultiPV lines. It does not set UCI Elo, LimitStrength or Skill Level. `src/game/bot-config.ts` is the single rating table; intermediate levels interpolate its values. `src/game/human-bot.ts` samples a softmax of mover-side win probabilities. Its temperature falls with rating and with the slope of the win-probability curve, avoiding random choices caused by rounding in won/lost positions. Proven mating ties prefer the shortest mate. Personalities apply a small preference among candidates.

An explicit mistake/missed-opportunity branch compares a depth-two candidate with a deeper, node-limited search. Only moves that look plausible shallowly but lose material/evaluation deeply qualify. Above level 400, unforced early king wandering is excluded. The cosmetic think delay is 0.3–3 seconds after search, shorter for recaptures, obvious choices and lower levels. Cancellation also cancels that delay.

### Bot calibration

```sh
npm run calibrate-bots
# Short exploratory run (not a certification):
npm run calibrate-bots -- --games 4 --review-nodes 100000 --out calibration/pilot
```

The Node runner uses the same pinned Stockfish Lite WASM/network and the same move picker as the browser. By default it plays 20 games per anchor level, alternating colors against ±200 neighbors, then independently analyzes every position with a 250,000-node reference search. It prints ACPL (individual losses capped at 1,000 cp), blunders/game, review accuracy and neighbor scores. JSON, PGNs, settings and search evidence are saved under `calibration/`. Unfinished safety-limit games are explicitly excluded from result scores. Reusing an output directory with different settings is rejected. A full pass requires every ACPL within ±15% of its target, enough completed games, and a score of 0.65–0.85 against the lower neighbor. The script reports measured results even when targets fail. These are model-level calibration checks, not measured human Elo.

## Review method

`src/review/config.ts` contains the classification thresholds, colors and icons. The probability and move-accuracy formulas are exactly the requested logistic and exponential formulas. Game accuracy averages a local-volatility-weighted arithmetic mean and a harmonic mean. This is an original approximation of Lichess-style aggregation, not a reproduction of a proprietary review system.

The small JSON opening book contains 23 named opening lines. Delivered checkmate is always **Best**, followed by forced moves, book, brilliant/great, best and loss-based labels.

**Brilliant** requires a real net sacrifice of at least two points involving a minor piece or more. `src/review/see.ts` evaluates legal capture/recapture sequences with minimax, optional stopping, pins, x-rays, safe king captures, promotion and en passant. Material captured by the original move is deducted too: Opera 10.Nxb5 gives a knight for two pawns, so its SEE loss is one. Already-hanging unrelated pieces are excluded. SEE measures material, not the tactical merit of accepting an offer; a queen offer forcing mate can qualify.

The move must also be engine-best or within two win-percentage points, leave the mover at least 45%, and not be a recapture, sole legal move, mate-in-one, capture of a higher-value piece, or one of just one/two check replies. Following chess.com's published definition ("you shouldn't be completely winning even without the sacrifice"), the strongest non-sacrificing alternative must be below 95%. An exception allows a sacrifice forcing mate when no non-sacrificing move does; the engine searches the complete non-sacrificing root set to verify this. chess.com's exact algorithm is not public, so this follows its published rules rather than reproducing it. On the Opera Game this gives 13.Rxd7!! and 16.Qb8+!!. All thresholds live in `src/review/config.ts`. Version-five reviews invalidate older labels when reopened, preserving the saved game itself. In development, **Shift+D** opens the numbers and rule results behind the selected label; this panel is omitted from production.

A **great** must be the engine's best move, at least 15 win-percentage points better than the second-best; it cannot be a recapture, sole legal check escape, mate-in-one, or a move from a position above 90% winning chance. A **miss** follows an opponent mistake/blunder and gives back at least 5 points. These are transparent rules: labels can change with search depth and are not identical to chess.com’s. `npm run audit-brilliance` checks the Opera Game at depth 16 and audits all saved calibration games against the fewer-than-0.1-Brilliants/game target, saving the actual evidence under `calibration/labels/`.

Coach detectors use legal moves, attacked/defended pieces, line geometry and engine mate/PV data. All prose templates are in `src/review/templates.ts`. Explanations cover hanging pieces, missed captures, forks, pins, skewers, discovered attacks, back-rank weaknesses, missed/allowed mates, trades while ahead, king safety and promotion threats. Quiet moves use factual engine comparisons. These rules are deliberately limited; they do not claim complete strategic understanding.

The displayed **estimated game rating** is an uncalibrated accuracy proxy: `clamp(400 + 24 × accuracy, 400, 2800)`, rounded to 50. It is not measured Elo. Phase detection uses the first 20 plies for the opening, except low-material positions are endgames (N/B=1, R=2, Q=4; combined non-pawn force ≤6). Other positions are middlegames. Phase accuracy applies the normal game-accuracy method to each phase's moves.

`src/review/background.ts` shares a running review between the end screen, history and studio. Review game opens immediately and shows progress if analysis is still running; it does not invent instant completed evaluations. Completed reviews are saved with the game and feed puzzles and Stats. Background work stops on a browser reload; saved games can be reviewed again using the position cache.

Review positions are cached by exact FEN, engine version, depth and MultiPV. The latest 400 entries persist in localStorage; exact FEN includes the halfmove clock. Path-dependent draw states are checked while replaying the complete game. Checkmate, stalemate, threefold repetition, the 50-move rule and insufficient material are handled by chess.js. Claimable repetition/50-move draws are automatically adjudicated for casual play.

## Puzzle data and progress

`public/data/lichess-puzzles.json.gz` contains **3,600 real puzzles** from the [Lichess database](https://database.lichess.org/#puzzles), dedicated to the public domain under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). It is 214,060 bytes compressed. Every solution is replayed legally in the test suite. Source IDs and game URLs are retained. The source's first opponent move is applied before storing the solver's FEN. The manifest records the download URL, retrieval date, selection procedure, rating bins and SHA-256.

`node scripts/build-puzzle-pack.mjs` rebuilds the sample (Node 24 with zstd support and internet access). It streams only enough of the official archive to select 600 puzzles in each 400-point band from 400–2799, requiring popularity ≥80 and at least 100 plays. Normal app use fetches only the local compressed file, with no external puzzle API.

Training Elo starts at 1500, uses K=32 and the standard logistic expected score. Only the first unaided outcome per attempt changes rating. Hints, game-derived practice and Rush are unrated. Completing a previously failed attempt records a solve without reversing its rating loss. Alternative legal checkmates are accepted; other moves follow the supplied solution.

Game puzzles come from every Mistake, Blunder and Miss in saved full reviews. They use the position before the move and up to three solver moves from the engine PV, stopping early at terminal positions or a clear material gain. Failed or assisted attempts return in five minutes; unassisted successes use intervals of 1, 3, 9, 27, then 30 days. Rush starts near 700 puzzle Elo and raises its target by 75 per solve, up to 2700. It ends at three strikes or 180 seconds, and continues timing while browsing other app pages.

Local keys: `aftermove.games.v1`, `aftermove.engine-cache.v1`, `aftermove.puzzles.v1`, `aftermove.play-settings.v1`. The last 10,000 puzzle attempts are retained. Browser storage limits are reported to the user.

## Stats definitions

Personal games identify the human side explicitly, with a fallback for older non-imported games whose player is named You. Results and bot win rates use that side. Opening score is `(wins + 0.5 × draws) / games`, ranked by score and then average player accuracy; small samples are labeled provisional. The small opening book means some games remain unclassified.

Accuracy charts average reviewed games by local calendar day. All reviews includes imported games and displays White and Black separately; personal mode uses only the human side. Mistake counts include the coach's detected themes on Mistake/Blunder/Miss moves, with Calculation as the fallback. Phase summaries are move-weighted means of per-game phase accuracy. Days-played and puzzle-solved streaks count consecutive local dates ending today or yesterday. Imported games do not extend the playing streak. Screenshots from QA contain actual local test games and imported examples, not seeded performance metrics.

## Static deployment

Deploy the **contents of `dist/`** after `npm install && npm run build`. No server code or environment variables are needed. Serve `.wasm` as `application/wasm` and worker `.js` as JavaScript. The app does not use URL routing, so no SPA rewrite is required.

Both Vite dev and preview send:

```http
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

- **Netlify:** the included `netlify.toml` sets the build, publish folder and headers. `public/_headers` is also copied to `dist/`.
- **Vercel:** the included `vercel.json` sets the same headers and output directory. Select Vite if asked for a framework.
- **Other static hosts:** configure these response headers for the document and engine assets. Without them, the single-thread engine still works automatically. Use HTTPS outside localhost.
- **Subdirectory deployment:** set Vite’s `base` option to the deployment subdirectory, and adjust the favicon URL in `index.html`. Engine and source asset URLs use `BASE_URL`.

For Sites, `.openai/hosting.json` identifies this private hosted copy. Remove that identity file before registering an independent fork as a different Site.

## Project map

```text
src/game/         rules, PGN, variation tree, sound, local game history
src/engine/       UCI worker queue, score parsing and normalization
src/review/       formulas, thresholds, opening book, review pipeline/cache
src/puzzles/      compressed pack loader, training progress, spaced repetition
src/stats/        local outcome, trend, theme and streak aggregation
src/components/   board, notation, evaluation bar/graph, review panels
src/pages/        play, puzzles, analysis/review studio, stats, history
scripts/          engine installation and downloadable source packaging
```

Tests cover probability/mate conversion, accuracy bounds, every classification, opening lookup, rule outcomes, PGN and variation export, nonstandard FENs, review progress/terminal positions/cancellation, stale worker output, fallback selection and Elo options.

## Limitations

- Stockfish Lite has a smaller neural network than the full Stockfish build. No Syzygy tablebases. Deeper full-game reviews may take several minutes, especially on phones.
- Strength estimates below Stockfish’s minimum are deliberately approximate. Review labels and aggregated accuracy are explanatory heuristics.
- PGN import reads the main line through chess.js; pre-existing PGN side variations are not imported. Newly explored variations and review annotations are included in exports.
- Saved history and analysis cache are per browser/origin. No cloud synchronization, online multiplayer, or recovery after clearing browser storage. Export PGNs for durable backups.
- Retry exercises ask for the engine’s first choice; another strong move may still prompt you to try again.

## Licenses and attribution

The application source is **GPL-3.0-or-later**; see `LICENSE`. Keep the license and offer corresponding source when redistributing a build. The top-bar **⋯ → About** menu provides a downloadable source archive, and `public/THIRD_PARTY_NOTICES.txt` identifies the engine’s exact upstream source and build instructions.

- **Stockfish.js 19.0.1 / Stockfish 19:** GPLv3, Nathan Rugg, Chess.com LLC and the Stockfish contributors. Unmodified npm distribution. Source: https://github.com/nmrugg/stockfish.js/tree/v19.0.1 . Build instructions and network provenance are in that release’s README and engine file headers. https://stockfishchess.org/ and https://github.com/official-stockfish/Stockfish . No endorsement implied.
- **react-chessboard 4.7.3:** MIT, Clariity/react-chessboard contributors. https://github.com/Clariity/react-chessboard . Default chess piece SVG artwork by **Cburnett**, **CC BY-SA 3.0**, unmodified except display size: https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces and https://creativecommons.org/licenses/by-sa/3.0/ . Artwork remains under its own license.
- **chess.js:** BSD-2-Clause, Jeff Hlywa and contributors. React, Vite and Tailwind: MIT. Lucide: ISC. Dependency notices are retained in the npm packages; runtime license copies are served in `licenses/`.
- Original Aftermove wordmark and knight mark; UI icons from Lucide. All sounds generated with Web Audio; no copyrighted audio recordings, chess.com branding, screenshots or text are included.
- Original SVG bot characters are included in the application source. Lichess puzzle data is CC0. The gzip decoder, fflate, is MIT licensed; its license is served alongside the other runtime licenses.

## Verification record

The app is checked stage by stage with TypeScript production builds and Vitest. Browser verification includes real threaded Stockfish analysis, a full depth-16 Opera Game review, click-to-move, bot replies, paired undo, retry success, game completion/history, promotion, annotated PGN export and responsive layout. See the final delivery notes for any environment-specific verification limitations.
