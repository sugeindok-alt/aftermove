/* Share a key moment as a short video (WebM) or image (PNG): the moves
   leading up to it, the move itself with its badge, and the dog's verdict. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Chess, type Square } from "chess.js";
import { AFTERMOVE_PIECES } from "../components/pieces";
import { DogAvatar, moodFor } from "../components/DogCoach";
import { CLASSES, type Classification } from "../review/config";
import { roastFor } from "../review/roasts";
import type { GameData } from "../game/chess";
import type { ReviewedMove } from "../review/review";
import { currentSkin } from "../profile/skins";

export const W = 720,
  HEAD = 96,
  FOOT = 170,
  H = HEAD + W + FOOT,
  SQ = W / 8;
const BADGE: Record<Classification, string> = {
  Brilliant: "!!", Great: "!", Best: "★", Excellent: "✓", Good: "✓", Book: "B",
  Forced: "→", Inaccuracy: "?!", Mistake: "?", Miss: "✕", Blunder: "??",
};

function loadSvg(markup: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(markup);
  });
}
async function loadArt(mood: ReturnType<typeof moodFor>) {
  const pieces: Record<string, HTMLImageElement> = {};
  await Promise.all(
    Object.entries(AFTERMOVE_PIECES).map(async ([code, draw]) => {
      pieces[code] = await loadSvg(
        renderToStaticMarkup(draw({ squareWidth: 100, isDragging: false })),
      );
    }),
  );
  const dog = await loadSvg(
    renderToStaticMarkup(createElement(DogAvatar, { mood, skin: currentSkin() })),
  );
  return { pieces, dog };
}

export type Moment = {
  data: GameData;
  move: ReviewedMove;
  /** Board colours of the current theme. */
  colors: { light: string; dark: string };
  flipped?: boolean;
};

type Frame = {
  fen: string;
  /** Piece moving this frame (for the slide animation). */
  slide?: { from: string; to: string; t: number };
  key: boolean;
  last?: { from: string; to: string };
};

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number) {
  const words = text.split(" "),
    lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? line + " " + w : w;
    if (ctx.measureText(test).width > width && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

export async function createRenderer(m: Moment) {
  const art = await loadArt(moodFor(m.move.classification));
  const caption = roastFor(m.move.classification, m.move.san, m.move.ply);
  const white = m.data.headers.White || "White",
    black = m.data.headers.Black || "Black";
  const xy = (sq: string) => {
    const f = "abcdefgh".indexOf(sq[0]),
      r = 8 - Number(sq[1]);
    return m.flipped ? { x: (7 - f) * SQ, y: (7 - r) * SQ } : { x: f * SQ, y: r * SQ };
  };
  return function draw(ctx: CanvasRenderingContext2D, frame: Frame, progress: number) {
    ctx.fillStyle = "#1f1e1c";
    ctx.fillRect(0, 0, W, H);
    // Header
    ctx.fillStyle = "#f6f4ee";
    ctx.font = "600 30px Georgia, 'Iowan Old Style', serif";
    ctx.fillText(`${white} vs ${black}`, 28, 46, W - 200);
    ctx.font = "500 18px system-ui, sans-serif";
    ctx.fillStyle = "#a9a59a";
    ctx.fillText(
      `Move ${Math.ceil(m.move.ply / 2)}${m.move.color === "w" ? "." : "…"} ${m.move.san} · ${m.move.classification}`,
      28,
      76,
    );
    ctx.fillStyle = "#d97757";
    ctx.font = "700 20px system-ui, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText("aftermove.", W - 28, 46);
    ctx.textAlign = "left";
    // Board
    ctx.save();
    ctx.translate(0, HEAD);
    for (let r = 0; r < 8; r++)
      for (let f = 0; f < 8; f++) {
        ctx.fillStyle = (r + f) % 2 ? m.colors.dark : m.colors.light;
        ctx.fillRect(f * SQ, r * SQ, SQ, SQ);
      }
    if (frame.last)
      for (const sq of [frame.last.from, frame.last.to]) {
        const p = xy(sq);
        ctx.fillStyle = frame.key ? CLASSES[m.move.classification].color + "88" : "#f5d76e66";
        ctx.fillRect(p.x, p.y, SQ, SQ);
      }
    const board = new Chess(frame.fen).board();
    for (const row of board)
      for (const piece of row) {
        if (!piece) continue;
        let { x, y } = xy(piece.square);
        if (frame.slide && piece.square === frame.slide.to) {
          const a = xy(frame.slide.from),
            t = 1 - Math.pow(1 - frame.slide.t, 3);
          x = a.x + (x - a.x) * t;
          y = a.y + (y - a.y) * t;
        }
        ctx.drawImage(art.pieces[piece.color + piece.type.toUpperCase()], x + SQ * 0.05, y + SQ * 0.05, SQ * 0.9, SQ * 0.9);
      }
    if (frame.key) {
      // Badge on the destination square, popping in.
      const p = xy(m.move.uci.slice(2, 4) as Square);
      const s = Math.min(1, progress * 3);
      const rad = 26 * (0.6 + 0.4 * s);
      ctx.beginPath();
      ctx.arc(p.x + SQ - 14, p.y + 14, rad, 0, Math.PI * 2);
      ctx.fillStyle = CLASSES[m.move.classification].color;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#fff";
      ctx.stroke();
      ctx.fillStyle = "#fff";
      ctx.font = "800 24px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(BADGE[m.move.classification], p.x + SQ - 14, p.y + 22);
      ctx.textAlign = "left";
    }
    ctx.restore();
    // Footer: dog + speech bubble
    const fy = HEAD + W;
    ctx.drawImage(art.dog, 22, fy + 26, 110, 110);
    const bx = 150,
      by = fy + 22,
      bw = W - bx - 24,
      bh = FOOT - 44;
    ctx.fillStyle = "#fbfaf6";
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 18);
    ctx.moveTo(bx, by + 40);
    ctx.lineTo(bx - 14, by + 52);
    ctx.lineTo(bx, by + 62);
    ctx.fill();
    ctx.fillStyle = "#2b2a27";
    ctx.font = "600 21px system-ui, sans-serif";
    const text = frame.key ? caption : "Watch this…";
    const lines = wrap(ctx, text, bw - 36).slice(0, 4);
    const shown = frame.key ? Math.ceil(text.length * Math.min(1, progress * 1.6)) : text.length;
    let count = 0;
    lines.forEach((line, i) => {
      const part = line.slice(0, Math.max(0, shown - count));
      count += line.length + 1;
      ctx.fillText(part, bx + 18, by + 34 + i * 27);
    });
  };
}

/** The frames: a few moves of build-up, the key move, then a long hold. */
export function timeline(m: Moment) {
  const moves = m.data.moves,
    keyIndex = m.move.ply - 1,
    from = Math.max(0, keyIndex - 4);
  const game = new Chess(m.data.initialFen);
  moves.slice(0, from).forEach((x) => game.move(x));
  const steps: { at: number; dur: number; frame: (t: number) => Frame }[] = [];
  let at = 0;
  let last: Frame["last"];
  steps.push({ at, dur: 900, frame: () => ({ fen: game.fen(), key: false, last }) });
  at += 900;
  for (let i = from; i <= keyIndex; i++) {
    const mv = game.move(moves[i]);
    const fen = game.fen(),
      key = i === keyIndex,
      move = { from: mv.from, to: mv.to },
      prev = last;
    const slideDur = 420,
      hold = key ? 3600 : 380;
    steps.push({
      at,
      dur: slideDur,
      frame: (t) => ({ fen, slide: { ...move, t }, key: false, last: prev }),
    });
    at += slideDur;
    steps.push({ at, dur: hold, frame: () => ({ fen, key, last: move }) });
    at += hold;
    last = move;
  }
  return { steps, total: at };
}

export function frameAt(tl: ReturnType<typeof timeline>, ms: number) {
  const step =
    tl.steps.find((s) => ms >= s.at && ms < s.at + s.dur) ?? tl.steps.at(-1)!;
  const t = Math.min(1, Math.max(0, (ms - step.at) / step.dur));
  return { frame: step.frame(t), progress: t };
}

export function canRecordVideo() {
  return (
    typeof MediaRecorder !== "undefined" &&
    typeof HTMLCanvasElement.prototype.captureStream === "function"
  );
}
/** Plays the timeline on `canvas` and records it. Resolves with a WebM blob. */
export async function recordVideo(
  canvas: HTMLCanvasElement,
  m: Moment,
  signal?: AbortSignal,
) {
  const draw = await createRenderer(m);
  const tl = timeline(m);
  const ctx = canvas.getContext("2d")!;
  const stream = canvas.captureStream(30);
  const type = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"].find(
    (t) => MediaRecorder.isTypeSupported(t),
  );
  const recorder = new MediaRecorder(stream, type ? { mimeType: type, videoBitsPerSecond: 4_000_000 } : undefined);
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: "video/webm" }));
  });
  recorder.start(200);
  const start = performance.now();
  await new Promise<void>((resolve) => {
    const tick = () => {
      if (signal?.aborted) return resolve();
      const ms = performance.now() - start;
      const { frame, progress } = frameAt(tl, ms);
      draw(ctx, frame, progress);
      if (ms < tl.total + 300) requestAnimationFrame(tick);
      else resolve();
    };
    tick();
  });
  recorder.stop();
  stream.getTracks().forEach((t) => t.stop());
  return done;
}
/** A single still of the key moment. */
export async function renderImage(canvas: HTMLCanvasElement, m: Moment) {
  const draw = await createRenderer(m);
  const tl = timeline(m);
  draw(canvas.getContext("2d")!, frameAt(tl, tl.total - 1).frame, 1);
  return new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
}
