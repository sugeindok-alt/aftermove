/* Original character art for the six bots, drawn for Aftermove (no external
   assets). Each bot has its own look and palette that grows bolder with
   strength: a young fox kit, a mossy owl, a little robot, a wise owl, a
   fierce fire fox, and a sleek star android. */
import { useId } from "react";
import type { Bot } from "../game/bots";

type Art = (id: string) => JSX.Element;

const PIP: Art = (id) => (
  <>
    <defs>
      <linearGradient id={`${id}bg`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#ffd9a8" />
        <stop offset="1" stopColor="#f5a65b" />
      </linearGradient>
    </defs>
    <rect width="100" height="100" rx="26" fill={`url(#${id}bg)`} />
    {/* ears */}
    <path d="M20 22 L36 40 L24 52 Z" fill="#e8742c" />
    <path d="M80 22 L64 40 L76 52 Z" fill="#e8742c" />
    <path d="M24 30 L32 40 L26 46 Z" fill="#3b2418" opacity=".55" />
    <path d="M76 30 L68 40 L74 46 Z" fill="#3b2418" opacity=".55" />
    {/* head */}
    <path d="M18 50 C18 34 34 30 50 30 C66 30 82 34 82 50 C82 66 66 82 50 84 C34 82 18 66 18 50 Z" fill="#f08a3c" />
    {/* cheeks / muzzle */}
    <path d="M26 58 C34 56 42 62 50 72 C58 62 66 56 74 58 C70 72 60 82 50 84 C40 82 30 72 26 58 Z" fill="#fff4e6" />
    {/* eyes: big and young */}
    <ellipse cx="38" cy="52" rx="6.5" ry="7.5" fill="#2a1a10" />
    <ellipse cx="62" cy="52" rx="6.5" ry="7.5" fill="#2a1a10" />
    <circle cx="40" cy="49" r="2.4" fill="#fff" />
    <circle cx="64" cy="49" r="2.4" fill="#fff" />
    <ellipse cx="50" cy="68" rx="4.5" ry="3.2" fill="#2a1a10" />
    <path d="M45 74 Q50 78 55 74" stroke="#2a1a10" strokeWidth="2" fill="none" strokeLinecap="round" />
    <circle cx="30" cy="62" r="3.5" fill="#ff9f8a" opacity=".6" />
    <circle cx="70" cy="62" r="3.5" fill="#ff9f8a" opacity=".6" />
  </>
);

const MOSS: Art = (id) => (
  <>
    <defs>
      <linearGradient id={`${id}bg`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#cfe6b4" />
        <stop offset="1" stopColor="#86b464" />
      </linearGradient>
    </defs>
    <rect width="100" height="100" rx="26" fill={`url(#${id}bg)`} />
    {/* leaf tuft */}
    <path d="M50 16 C44 22 44 28 50 32 C56 28 56 22 50 16 Z" fill="#4f8a35" />
    <path d="M50 22 L50 32" stroke="#2f5a1f" strokeWidth="1.5" />
    {/* round body */}
    <ellipse cx="50" cy="60" rx="32" ry="30" fill="#5d8f45" />
    <ellipse cx="50" cy="70" rx="20" ry="16" fill="#a9d18a" />
    {/* belly pattern */}
    <path d="M40 66 q5 4 10 0 q5 4 10 0" stroke="#7fae63" strokeWidth="2.5" fill="none" strokeLinecap="round" />
    <path d="M42 74 q4 3 8 0 q4 3 8 0" stroke="#7fae63" strokeWidth="2.5" fill="none" strokeLinecap="round" />
    {/* eye discs */}
    <circle cx="37" cy="50" r="12" fill="#f4f1e4" />
    <circle cx="63" cy="50" r="12" fill="#f4f1e4" />
    <circle cx="37" cy="51" r="5.5" fill="#2a2a1a" />
    <circle cx="63" cy="51" r="5.5" fill="#2a2a1a" />
    <circle cx="39" cy="49" r="1.8" fill="#fff" />
    <circle cx="65" cy="49" r="1.8" fill="#fff" />
    {/* sleepy, patient lids */}
    <path d="M25 46 Q37 38 49 46" fill="#5d8f45" />
    <path d="M51 46 Q63 38 75 46" fill="#5d8f45" />
    <path d="M46 58 L54 58 L50 64 Z" fill="#e3a93b" />
  </>
);

const SPARK: Art = (id) => (
  <>
    <defs>
      <linearGradient id={`${id}bg`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#a9dcff" />
        <stop offset="1" stopColor="#4c8fe0" />
      </linearGradient>
      <linearGradient id={`${id}body`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#f4f7fb" />
        <stop offset="1" stopColor="#c6d2e2" />
      </linearGradient>
    </defs>
    <rect width="100" height="100" rx="26" fill={`url(#${id}bg)`} />
    {/* lightning antenna */}
    <path d="M50 30 L50 22" stroke="#2c3e5c" strokeWidth="3" strokeLinecap="round" />
    <path d="M52 8 L44 20 L50 20 L46 28 L56 15 L50 15 Z" fill="#ffd23f" stroke="#c99a12" strokeWidth="1" strokeLinejoin="round" />
    {/* head */}
    <rect x="20" y="30" width="60" height="50" rx="16" fill={`url(#${id}body)`} />
    <rect x="14" y="48" width="8" height="16" rx="4" fill="#2c3e5c" />
    <rect x="78" y="48" width="8" height="16" rx="4" fill="#2c3e5c" />
    {/* screen face */}
    <rect x="28" y="40" width="44" height="28" rx="9" fill="#1d2b44" />
    <rect x="35" y="48" width="9" height="11" rx="3" fill="#5ee6ff" />
    <rect x="56" y="48" width="9" height="11" rx="3" fill="#5ee6ff" />
    <path d="M42 63 Q50 67 58 63" stroke="#5ee6ff" strokeWidth="2.5" fill="none" strokeLinecap="round" />
    {/* bolts */}
    <circle cx="27" cy="74" r="2" fill="#8aa0bd" />
    <circle cx="73" cy="74" r="2" fill="#8aa0bd" />
  </>
);

const ROOK: Art = (id) => (
  <>
    <defs>
      <linearGradient id={`${id}bg`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#c9ced6" />
        <stop offset="1" stopColor="#6e7888" />
      </linearGradient>
    </defs>
    <rect width="100" height="100" rx="26" fill={`url(#${id}bg)`} />
    {/* ear tufts */}
    <path d="M22 24 L34 38 L24 42 Z" fill="#4a505c" />
    <path d="M78 24 L66 38 L76 42 Z" fill="#4a505c" />
    {/* body */}
    <path d="M20 46 C20 30 34 26 50 26 C66 26 80 30 80 46 L80 62 C80 80 66 90 50 90 C34 90 20 80 20 62 Z" fill="#5c6472" />
    <path d="M32 66 C32 58 40 54 50 54 C60 54 68 58 68 66 C68 80 60 88 50 88 C40 88 32 80 32 66 Z" fill="#d9dde3" />
    <path d="M40 68 l4 3 l4 -3 M52 68 l4 3 l4 -3 M44 76 l4 3 l4 -3" stroke="#9aa3b0" strokeWidth="2" fill="none" strokeLinecap="round" />
    {/* spectacles */}
    <circle cx="37" cy="46" r="11" fill="#f2efe6" />
    <circle cx="63" cy="46" r="11" fill="#f2efe6" />
    <circle cx="38" cy="47" r="4.5" fill="#1f2329" />
    <circle cx="62" cy="47" r="4.5" fill="#1f2329" />
    <circle cx="37" cy="46" r="12" fill="none" stroke="#c9a24a" strokeWidth="2.5" />
    <circle cx="63" cy="46" r="12" fill="none" stroke="#c9a24a" strokeWidth="2.5" />
    <path d="M49 46 L51 46" stroke="#c9a24a" strokeWidth="2.5" />
    <path d="M46 54 L54 54 L50 60 Z" fill="#e0a83a" />
    {/* a tiny rook on the chest, his namesake */}
    <path d="M45 80 h10 v-2 h-2 v-6 h2 v-3 h-2 v2 h-2 v-2 h-2 v2 h-2 v-2 h-2 v3 h2 v6 h-2 z" fill="#5c6472" />
  </>
);

const EMBER: Art = (id) => (
  <>
    <defs>
      <linearGradient id={`${id}bg`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#ff9a5c" />
        <stop offset="1" stopColor="#b8281f" />
      </linearGradient>
    </defs>
    <rect width="100" height="100" rx="26" fill={`url(#${id}bg)`} />
    {/* flame crest */}
    <path d="M50 8 C56 18 64 20 60 30 C66 26 68 20 68 16 C76 26 72 36 62 40 L38 40 C28 36 24 26 32 16 C32 20 34 26 40 30 C36 20 44 18 50 8 Z" fill="#ffcf3f" />
    {/* sharp ears */}
    <path d="M16 18 L38 38 L22 52 Z" fill="#c8361f" />
    <path d="M84 18 L62 38 L78 52 Z" fill="#c8361f" />
    <path d="M22 26 L32 38 L25 45 Z" fill="#2a0f0a" opacity=".6" />
    <path d="M78 26 L68 38 L75 45 Z" fill="#2a0f0a" opacity=".6" />
    {/* angular head */}
    <path d="M16 48 L34 34 L66 34 L84 48 L72 74 L50 88 L28 74 Z" fill="#e0442a" />
    <path d="M24 58 L40 60 L50 74 L60 60 L76 58 L66 76 L50 88 L34 76 Z" fill="#fff1e6" />
    {/* narrowed, determined eyes */}
    <path d="M30 50 L44 54 L42 58 L30 54 Z" fill="#1f0c08" />
    <path d="M70 50 L56 54 L58 58 L70 54 Z" fill="#1f0c08" />
    <circle cx="40" cy="55" r="1.4" fill="#ffcf3f" />
    <circle cx="60" cy="55" r="1.4" fill="#ffcf3f" />
    <path d="M28 46 L44 50" stroke="#1f0c08" strokeWidth="2.5" strokeLinecap="round" />
    <path d="M72 46 L56 50" stroke="#1f0c08" strokeWidth="2.5" strokeLinecap="round" />
    <path d="M46 72 L54 72 L50 77 Z" fill="#1f0c08" />
    <path d="M44 80 Q50 76 56 80" stroke="#1f0c08" strokeWidth="2" fill="none" strokeLinecap="round" />
  </>
);

const NOVA: Art = (id) => (
  <>
    <defs>
      <linearGradient id={`${id}bg`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#3a2a7a" />
        <stop offset="1" stopColor="#120c2e" />
      </linearGradient>
      <linearGradient id={`${id}head`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#e9e4ff" />
        <stop offset="1" stopColor="#a99ce6" />
      </linearGradient>
      <linearGradient id={`${id}visor`} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#ff6ad5" />
        <stop offset="1" stopColor="#7c6bff" />
      </linearGradient>
    </defs>
    <rect width="100" height="100" rx="26" fill={`url(#${id}bg)`} />
    {/* stars */}
    <circle cx="16" cy="18" r="1.2" fill="#fff" />
    <circle cx="84" cy="22" r="1.6" fill="#fff" />
    <circle cx="80" cy="82" r="1.1" fill="#fff" />
    <circle cx="14" cy="76" r="1.4" fill="#fff" />
    <path d="M86 44 l1.5 3.5 3.5 1.5 -3.5 1.5 -1.5 3.5 -1.5 -3.5 -3.5 -1.5 3.5 -1.5 z" fill="#ffe27a" />
    {/* sleek helmet */}
    <path d="M22 54 C22 32 36 20 50 20 C64 20 78 32 78 54 C78 72 66 86 50 86 C34 86 22 72 22 54 Z" fill={`url(#${id}head)`} />
    <path d="M50 20 L50 34" stroke="#7c6bff" strokeWidth="3" strokeLinecap="round" />
    {/* glowing visor */}
    <rect x="26" y="44" width="48" height="18" rx="9" fill="#141033" />
    <rect x="29" y="47" width="42" height="12" rx="6" fill={`url(#${id}visor)`} opacity=".9" />
    <path d="M50 49 l1.6 2.6 3 .5 -2.2 2 .6 3 -3 -1.5 -3 1.5 .6 -3 -2.2 -2 3 -.5 z" fill="#fff" />
    {/* chin line */}
    <path d="M40 74 Q50 79 60 74" stroke="#7c6bff" strokeWidth="2.5" fill="none" strokeLinecap="round" />
  </>
);

const ART: Record<string, Art> = { pip: PIP, moss: MOSS, spark: SPARK, rook: ROOK, ember: EMBER, nova: NOVA };
const BY_SHAPE: Record<Bot["shape"], Art> = { fox: PIP, owl: MOSS, robot: SPARK };

export function BotAvatar({ bot }: { bot: Bot }) {
  const id = "bot" + useId().replace(/:/g, "");
  const draw = ART[bot.id] ?? BY_SHAPE[bot.shape];
  return (
    <svg viewBox="0 0 100 100" className={`bot-avatar avatar-${bot.shape} bot-${bot.id}`} aria-hidden="true">
      {draw(id)}
    </svg>
  );
}
