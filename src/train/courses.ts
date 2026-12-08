/* Opening courses: a main line with the idea behind every move, the plans to
   remember, and (for some) a classic trap. Learn → practise from memory →
   review on a spaced schedule until mastered. */
import { Chess } from "chess.js";

export type Step = { san: string; note: string };
export type Course = {
  id: string;
  name: string;
  side: "w" | "b";
  level: "Beginner" | "Intermediate";
  blurb: string;
  /** The book family in the drill trainer, for "practise every line". */
  family?: string;
  line: Step[];
  ideas: string[];
  trap?: { name: string; lesson: string; moves: Step[] };
};

export const COURSES: Course[] = [
  {
    id: "icbm",
    name: "ICBM Gambit",
    side: "w",
    level: "Beginner",
    blurb: "The Tennison Gambit's famous trap: give up two pawns, and if Black kicks your knight with ...h6, win the queen.",
    family: "Tennison Gambit",
    line: [
      { san: "e4", note: "Take the centre. Black answers with the Scandinavian." },
      { san: "d5", note: "The Scandinavian: Black attacks your e4 pawn straight away." },
      { san: "Nf3", note: "The Tennison Gambit: instead of taking on d5, offer the e4 pawn and develop." },
      { san: "dxe4", note: "Black grabs the pawn. Engines rate this as about a pawn up for Black (-0.9)." },
      { san: "Ng5", note: "Hit the e4 pawn and aim at f7, the weakest square near Black's king." },
      { san: "Nf6", note: "Black defends e4 with the knight. Natural and good." },
      { san: "d3", note: "The ICBM idea: offer a second pawn to open the diagonal for your light-squared bishop." },
      { san: "exd3", note: "Black takes again. Now you're two pawns down, so the trap has to work." },
      { san: "Bxd3", note: "The bishop now eyes g6 and h7, right next to Black's king." },
      { san: "h6", note: "The mistake you're hoping for: Black kicks the knight. Natural, but it loses the queen." },
      { san: "Nxf7", note: "Sacrifice the knight on f7. It forks the queen on d8 and the rook on h8." },
      { san: "Kxf7", note: "Black takes the knight. Anything else just loses material." },
      { san: "Bg6+", note: "The missile: a bishop check that also clears the d-file between your queen and theirs." },
      { san: "Kxg6", note: "Taking the bishop is the most natural reply, and it walks into the finish." },
      { san: "Qxd8", note: "Your queen takes theirs on d8. You've won the queen for two minor pieces: clearly winning (+3.6)." },
    ],
    ideas: [
      "It's a trap opening, not a sound one: if Black doesn't play ...h6, you're simply a pawn or two down.",
      "The trap needs three things: the knight on g5, your bishop on the b1–h7 diagonal, and an open d-file to Black's queen.",
      "If Black plays 5...Nc6 or 5...e6 instead of ...h6, castle, develop fast and look for pressure on f7.",
      "Safer try: 4.Bc4 instead of 4.d3 keeps the game close to equal while still aiming at f7.",
    ],
  },
  {
    id: "italian",
    name: "Italian Game",
    side: "w",
    level: "Beginner",
    blurb: "Quick development, a bishop aimed at f7, and a slow, solid build-up in the centre.",
    family: "Italian Game",
    line: [
      { san: "e4", note: "Grab the centre and open lines for the queen and the light-squared bishop." },
      { san: "e5", note: "Black claims an equal share of the centre." },
      { san: "Nf3", note: "Develop with a threat: the knight attacks e5." },
      { san: "Nc6", note: "Black defends e5 and develops at the same time." },
      { san: "Bc4", note: "The Italian bishop: it eyes f7, the weakest square near Black's king." },
      { san: "Bc5", note: "Black mirrors you and aims at your f2 square." },
      { san: "c3", note: "Preparing d4 one day, and giving the bishop a retreat on b3 or c2." },
      { san: "Nf6", note: "Black attacks e4 and gets ready to castle." },
      { san: "d3", note: "Calmly protect e4. This 'Giuoco Pianissimo' keeps everything solid." },
      { san: "d6", note: "Black also strengthens the centre and opens the c8 bishop." },
      { san: "O-O", note: "King safety first. The rook comes closer to the centre." },
      { san: "O-O", note: "Both kings are tucked away." },
      { san: "Re1", note: "The rook backs up e4 and prepares Nbd2–f1–g3, a typical knight route." },
      { san: "a6", note: "Black makes room for the bishop to retreat to a7." },
      { san: "Bb3", note: "Step away from a possible ...b5 or ...Na5 with tempo." },
      { san: "Ba7", note: "Both bishops keep their long diagonals." },
      { san: "h3", note: "Stop ...Bg4 pinning your knight. Now Nbd2–f1–g3 and d3–d4 when ready." },
    ],
    ideas: [
      "Your bishop on c4/b3 and knight on f3 pressure f7. Watch for tactics there.",
      "The slow plan: Nbd2–f1–g3, then d4 or a kingside push with Nh4–f5.",
      "Play a4 to gain space if Black plays ...b5.",
    ],
    trap: {
      name: "Fried Liver Attack",
      lesson: "If Black plays 3...Nf6 and later recaptures 5...Nxd5?, Nxf7! drags the king out. Black should play 5...Na5.",
      moves: [
        { san: "e4", note: "" },
        { san: "e5", note: "" },
        { san: "Nf3", note: "" },
        { san: "Nc6", note: "" },
        { san: "Bc4", note: "" },
        { san: "Nf6", note: "The Two Knights Defence: Black counter-attacks e4." },
        { san: "Ng5", note: "Attack f7 twice, with knight and bishop." },
        { san: "d5", note: "Black blocks the bishop's diagonal." },
        { san: "exd5", note: "Take back." },
        { san: "Nxd5", note: "The natural recapture, and a mistake. 5...Na5 was correct." },
        { san: "Nxf7", note: "Sacrifice the knight to pull the king out!" },
        { san: "Kxf7", note: "Forced." },
        { san: "Qf3+", note: "Check, and the d5 knight is pinned and attacked." },
        { san: "Ke6", note: "The king must defend the knight itself." },
        { san: "Nc3", note: "Pile up on d5. Black's king is stuck in the middle of the board." },
      ],
    },
  },
  {
    id: "ruy",
    name: "Ruy Lopez",
    side: "w",
    level: "Intermediate",
    blurb: "The Spanish Game: pressure on the knight that guards e5, and a long, strategic fight.",
    family: "Ruy Lopez",
    line: [
      { san: "e4", note: "Take the centre." },
      { san: "e5", note: "Black does the same." },
      { san: "Nf3", note: "Attack e5." },
      { san: "Nc6", note: "Defend it." },
      { san: "Bb5", note: "Attack the defender of e5. Not a direct threat yet, but lasting pressure." },
      { san: "a6", note: "The Morphy Defence: ask the bishop what it wants." },
      { san: "Ba4", note: "Keep the pin-like pressure on c6 instead of trading." },
      { san: "Nf6", note: "Counter-attack e4." },
      { san: "O-O", note: "Castle. e4 is 'defended' by tactics: if ...Nxe4, Re1 wins it back." },
      { san: "Be7", note: "The Closed Ruy: Black develops quietly and prepares to castle." },
      { san: "Re1", note: "Now e4 is really defended, so Bxc6 and Nxe5 becomes a threat." },
      { san: "b5", note: "Black kicks the bishop away from c6." },
      { san: "Bb3", note: "The bishop now aims at f7 instead." },
      { san: "d6", note: "Black solidifies e5." },
      { san: "c3", note: "Prepare d4, and give the bishop a home on c2 later." },
      { san: "O-O", note: "Black's king is safe." },
      { san: "h3", note: "Stop ...Bg4 before playing d4. A key move in this opening." },
    ],
    ideas: [
      "The bishop's pressure on c6 makes e5 hard to hold. Bxc6 and Nxe5 is always in the air.",
      "Main plan: h3, d4, then Nbd2–f1–g3 and play on the kingside.",
      "Watch out for the Noah's Ark trap: don't let your b3 bishop get trapped by ...c5–c4.",
    ],
    trap: {
      name: "Noah's Ark Trap",
      lesson: "Grabbing on d4 with the queen lets Black trap the b3 bishop with ...c5 and ...c4. Recapture with c3 instead.",
      moves: [
        { san: "e4", note: "" },
        { san: "e5", note: "" },
        { san: "Nf3", note: "" },
        { san: "Nc6", note: "" },
        { san: "Bb5", note: "" },
        { san: "a6", note: "" },
        { san: "Ba4", note: "" },
        { san: "d6", note: "" },
        { san: "d4", note: "White strikes in the centre." },
        { san: "b5", note: "Kick the bishop first." },
        { san: "Bb3", note: "" },
        { san: "Nxd4", note: "Black swaps off the d4 pawn." },
        { san: "Nxd4", note: "" },
        { san: "exd4", note: "" },
        { san: "Qxd4", note: "Natural, but a mistake." },
        { san: "c5", note: "Hit the queen and start building the cage." },
        { san: "Qd5", note: "The queen attacks a8." },
        { san: "Be6", note: "Block, and attack the queen again." },
        { san: "Qc6+", note: "" },
        { san: "Bd7", note: "" },
        { san: "Qd5", note: "" },
        { san: "c4", note: "The bishop on b3 is trapped. Black wins a piece." },
      ],
    },
  },
  {
    id: "london",
    name: "London System",
    side: "w",
    level: "Beginner",
    blurb: "One easy setup against almost anything: d4, Bf4, e3, c3 and a solid pyramid.",
    family: "Queen's Pawn Game",
    line: [
      { san: "d4", note: "Take the centre with the queen's pawn." },
      { san: "d5", note: "Black mirrors you." },
      { san: "Bf4", note: "The London bishop: develop it before you play e3 and lock it in." },
      { san: "Nf6", note: "Black develops." },
      { san: "e3", note: "Support d4 and open the other bishop." },
      { san: "e6", note: "Black builds a solid centre too." },
      { san: "Nf3", note: "Develop and guard e5, a key square for later." },
      { san: "c5", note: "Black challenges your centre straight away." },
      { san: "c3", note: "The pyramid c3–d4–e3: very hard to break." },
      { san: "Nc6", note: "More pressure on d4." },
      { san: "Nbd2", note: "Keep c3 free for the pawn; the knight may go to e5 later." },
      { san: "Bd6", note: "Black offers a bishop trade." },
      { san: "Bg3", note: "Keep your good bishop. If Black takes, your h-pawn opens the h-file." },
      { san: "O-O", note: "Black castles, so your bishop and queen have a target." },
      { san: "Bd3", note: "Aim at Black's king. Next: O-O, Ne5 and maybe Qf3 or f4." },
    ],
    ideas: [
      "The same setup every game: d4, Bf4, e3, Nf3, c3, Nbd2, Bd3, O-O.",
      "Ne5 is the dream square for your knight, often followed by f4.",
      "If Black plays ...Qb6 attacking b2, Qb3 or Qc2 usually holds everything.",
    ],
  },
  {
    id: "qgd",
    name: "Queen's Gambit",
    side: "w",
    level: "Intermediate",
    blurb: "Offer a pawn to pull Black's centre apart, then build classic pressure.",
    family: "Queen's Gambit Declined",
    line: [
      { san: "d4", note: "Central pawn." },
      { san: "d5", note: "Black mirrors you and stakes a claim in the centre." },
      { san: "c4", note: "The gambit: offer the c-pawn to deflect Black's d5 pawn." },
      { san: "e6", note: "The Declined: Black keeps a firm grip on d5." },
      { san: "Nc3", note: "More pressure on d5." },
      { san: "Nf6", note: "Defend d5 and develop." },
      { san: "Bg5", note: "Pin the knight that defends d5." },
      { san: "Be7", note: "Break the pin." },
      { san: "e3", note: "Open your light-squared bishop." },
      { san: "O-O", note: "Black castles early: the safest choice." },
      { san: "Nf3", note: "Develop the last minor piece toward the centre." },
      { san: "Nbd7", note: "Black prepares ...c5 or ...c6 and ...dxc4." },
      { san: "Rc1", note: "The rook belongs on the half-open c-file." },
      { san: "c6", note: "Solidify d5." },
      { san: "Bd3", note: "Develop toward Black's king." },
      { san: "dxc4", note: "Black gives up the centre to free their game." },
      { san: "Bxc4", note: "Recapture with tempo-free development. You keep a pleasant space edge." },
    ],
    ideas: [
      "Pressure d5 with c4, Nc3, Bg5 and later cxd5.",
      "The minority attack: b4–b5 against Black's queenside pawns.",
      "Beware the Elephant Trap: Nxd5?? can lose your queen.",
    ],
    trap: {
      name: "Elephant Trap",
      lesson: "Grabbing d5 with the knight when the d7 knight 'hangs' the queen loses a piece: ...Nxd5! and ...Bb4+ win it back with interest.",
      moves: [
        { san: "d4", note: "" },
        { san: "d5", note: "" },
        { san: "c4", note: "" },
        { san: "e6", note: "" },
        { san: "Nc3", note: "" },
        { san: "Nf6", note: "" },
        { san: "Bg5", note: "" },
        { san: "Nbd7", note: "Looks like it leaves the d5 pawn weak. It's bait." },
        { san: "cxd5", note: "" },
        { san: "exd5", note: "" },
        { san: "Nxd5", note: "White grabs the pawn, thinking the f6 knight is pinned." },
        { san: "Nxd5", note: "It isn't really pinned: Black sacrifices the queen!" },
        { san: "Bxd8", note: "White takes the queen." },
        { san: "Bb4+", note: "Check! White must block with the queen." },
        { san: "Qd2", note: "" },
        { san: "Bxd2+", note: "" },
        { san: "Kxd2", note: "" },
        { san: "Kxd8", note: "Black is a whole knight up." },
      ],
    },
  },
  {
    id: "scotch",
    name: "Scotch Game",
    side: "w",
    level: "Beginner",
    blurb: "Open the centre at once with d4 and play with free, active pieces.",
    family: "Scotch Game",
    line: [
      { san: "e4", note: "Take the centre and free your bishop and queen." },
      { san: "e5", note: "Black meets you in the middle." },
      { san: "Nf3", note: "Attack e5." },
      { san: "Nc6", note: "Black defends e5 by developing." },
      { san: "d4", note: "The Scotch: blow the centre open straight away." },
      { san: "exd4", note: "Black takes." },
      { san: "Nxd4", note: "A beautiful central knight." },
      { san: "Nf6", note: "Black attacks e4." },
      { san: "Nxc6", note: "Trade, so Black must recapture toward the side." },
      { san: "bxc6", note: "Black gets a pawn centre but doubled pawns." },
      { san: "e5", note: "Kick the knight from f6." },
      { san: "Qe7", note: "Pin the e5 pawn against your king." },
      { san: "Qe2", note: "Break the pin." },
      { san: "Nd5", note: "The knight jumps to the centre." },
      { san: "c4", note: "Kick it again and gain more space." },
    ],
    ideas: [
      "Open lines suit fast development: get your pieces out before Black does.",
      "Against ...bxc6 structures, aim at the weak c6/c7 pawns.",
      "If Black plays 4...Bc5, Be3 or Nb3 both keep a clear game.",
    ],
  },
  {
    id: "sicilian",
    name: "Sicilian Najdorf",
    side: "b",
    level: "Intermediate",
    blurb: "The fighting answer to 1.e4: unbalance the game and play for a win with Black.",
    family: "Sicilian Defense",
    line: [
      { san: "e4", note: "White opens." },
      { san: "c5", note: "The Sicilian: fight for d4 from the side and avoid symmetry." },
      { san: "Nf3", note: "White develops and prepares d4." },
      { san: "d6", note: "Control e5 and open the c8 bishop." },
      { san: "d4", note: "White opens the centre." },
      { san: "cxd4", note: "Trade a flank pawn for a central one: a long-term plus for Black." },
      { san: "Nxd4", note: "White recaptures and has a lead in development; you have the extra central pawn." },
      { san: "Nf6", note: "Develop with a threat to e4." },
      { san: "Nc3", note: "White defends." },
      { san: "a6", note: "The Najdorf move: keeps knights out of b5 and prepares ...e5 or ...b5." },
      { san: "Be3", note: "The English Attack setup." },
      { san: "e5", note: "Kick the d4 knight and grab space." },
      { san: "Nb3", note: "The knight retreats to keep an eye on d4 and c5." },
      { san: "Be6", note: "Control d5, the key square." },
      { san: "f3", note: "White prepares Qd2, O-O-O and g4." },
      { san: "Be7", note: "Develop and get ready to castle." },
      { san: "Qd2", note: "White lines up Bh6 ideas and queenside castling." },
      { san: "O-O", note: "Black castles kingside; White usually goes long. Race of attacks!" },
    ],
    ideas: [
      "d5 is the most important square: control it with ...Be6, ...Nbd7 and ...Rc8.",
      "Counter-attack on the queenside with ...b5–b4 and the half-open c-file.",
      "If you ever get ...d5 in safely, Black usually equalises or better.",
    ],
  },
  {
    id: "french",
    name: "French Defence",
    side: "b",
    level: "Beginner",
    blurb: "A solid wall with ...e6 and ...d5, then hit White's centre from the side.",
    family: "French Defense",
    line: [
      { san: "e4", note: "White takes the centre." },
      { san: "e6", note: "Prepare ...d5 with a pawn ready to recapture." },
      { san: "d4", note: "White builds a broad pawn centre." },
      { san: "d5", note: "Challenge e4 straight away." },
      { san: "Nc3", note: "White defends e4." },
      { san: "Nf6", note: "The Classical: pressure on e4 again." },
      { san: "e5", note: "White grabs space and kicks the knight." },
      { san: "Nfd7", note: "The knight retreats but heads for b6 or supports ...c5." },
      { san: "f4", note: "White props up e5 with another pawn." },
      { san: "c5", note: "The French lever: always attack the base of White's chain." },
      { san: "Nf3", note: "White develops and defends d4." },
      { san: "Nc6", note: "Pile on d4." },
      { san: "Be3", note: "White props up d4 again." },
      { san: "cxd4", note: "Open the c-file." },
      { san: "Nxd4", note: "White recaptures with a centralised knight." },
      { san: "Bc5", note: "Pin-like pressure on the d4 knight and the e3 bishop." },
    ],
    ideas: [
      "Always attack White's pawn chain at the base: ...c5, and sometimes ...f6.",
      "Your light-squared bishop is the problem piece. Trade it or bring it out via ...b6–Ba6.",
      "Queen on b6 often hits b2 and d4 at the same time.",
    ],
  },
  {
    id: "caro",
    name: "Caro-Kann Defence",
    side: "b",
    level: "Beginner",
    blurb: "Rock-solid against 1.e4: ...c6 and ...d5, with the light bishop developed outside the chain.",
    family: "Caro-Kann Defense",
    line: [
      { san: "e4", note: "White takes the centre." },
      { san: "c6", note: "Prepare ...d5 while keeping the c8 bishop free (unlike the French)." },
      { san: "d4", note: "White grabs a second central pawn." },
      { san: "d5", note: "Strike the centre." },
      { san: "Nc3", note: "White defends e4 by developing." },
      { san: "dxe4", note: "Take, and develop the bishop next." },
      { san: "Nxe4", note: "White recaptures with a centralised knight." },
      { san: "Bf5", note: "The Classical: the bishop comes out with tempo on the knight." },
      { san: "Ng3", note: "White chases the bishop... but it has a safe square." },
      { san: "Bg6", note: "Keep the bishop on the diagonal." },
      { san: "h4", note: "White threatens h5 to trap the bishop." },
      { san: "h6", note: "Give the bishop the h7 square." },
      { san: "Nf3", note: "White develops and eyes e5." },
      { san: "Nd7", note: "Stop Ne5 and prepare ...Ngf6." },
      { san: "h5", note: "White grabs space and pushes the bishop back." },
      { san: "Bh7", note: "Safe." },
      { san: "Bd3", note: "White offers to trade light bishops." },
      { san: "Bxd3", note: "Swap off White's best attacker." },
      { san: "Qxd3", note: "White recaptures, with a lead in development but no real targets." },
      { san: "e6", note: "Solid. Next ...Ngf6, ...Be7 or ...Qc7 and castle." },
    ],
    ideas: [
      "Get the c8 bishop out before playing ...e6.",
      "Don't rush: a sound structure means White's early attacks often fizzle out.",
      "In the Advance (3.e5), play ...Bf5 then ...e6 and ...c5.",
    ],
    trap: {
      name: "The smothered mate",
      lesson: "After 4...Nd7, the natural-looking 5...Ngf6?? loses on the spot to Nd6#. Develop the bishop or knight another way.",
      moves: [
        { san: "e4", note: "" },
        { san: "c6", note: "" },
        { san: "d4", note: "" },
        { san: "d5", note: "" },
        { san: "Nc3", note: "" },
        { san: "dxe4", note: "" },
        { san: "Nxe4", note: "" },
        { san: "Nd7", note: "Fine so far." },
        { san: "Qe2", note: "A sneaky queen move: it lines up on the e-file." },
        { san: "Ngf6", note: "The natural move, and a blunder." },
        { san: "Nd6#", note: "Smothered mate! The king is boxed in by its own pieces and the e7 pawn is pinned." },
      ],
    },
  },
  {
    id: "scandi",
    name: "Scandinavian Defence",
    side: "b",
    level: "Beginner",
    blurb: "Hit e4 on move one. Simple, active and easy to learn.",
    family: "Scandinavian Defense",
    line: [
      { san: "e4", note: "White takes the centre." },
      { san: "d5", note: "Challenge e4 at once." },
      { san: "exd5", note: "White accepts the challenge." },
      { san: "Qxd5", note: "Take back with the queen. Yes, it can be chased, but it has good squares." },
      { san: "Nc3", note: "Develop with tempo on the queen." },
      { san: "Qa5", note: "The queen sits safely on a5 and pins the c3 knight." },
      { san: "d4", note: "White takes the centre with tempo-free development." },
      { san: "Nf6", note: "Develop." },
      { san: "Nf3", note: "White develops." },
      { san: "c6", note: "Give the queen a retreat on c7 and the pawn on d5 support later." },
      { san: "Bc4", note: "White develops aggressively toward f7." },
      { san: "Bf5", note: "The bishop comes out before ...e6, like in the Caro-Kann." },
      { san: "Bd2", note: "White breaks the pin on c3." },
      { san: "e6", note: "Solid. Castle next and the opening is a success." },
    ],
    ideas: [
      "The queen on a5 (or d6/d8) is safe as long as you develop quickly.",
      "Use the same setup as the Caro-Kann: ...c6, ...Bf5, ...e6, ...Nbd7.",
      "Watch for Nd5 or Bd2 tricks against the queen on a5.",
    ],
  },
  {
    id: "kid",
    name: "King's Indian Defence",
    side: "b",
    level: "Intermediate",
    blurb: "Let White build a big centre, then attack it, and their king, with ...e5 and ...f5.",
    family: "King's Indian Defense",
    line: [
      { san: "d4", note: "White takes the centre." },
      { san: "Nf6", note: "Control e4 without committing a pawn." },
      { san: "c4", note: "White grabs space on the queenside." },
      { san: "g6", note: "Prepare the fianchetto." },
      { san: "Nc3", note: "White supports e4." },
      { san: "Bg7", note: "A monster bishop on the long diagonal." },
      { san: "e4", note: "White takes the full centre." },
      { san: "d6", note: "Stop e5 and prepare ...e5 yourself." },
      { san: "Nf3", note: "White develops calmly." },
      { san: "O-O", note: "King safety before the fight." },
      { san: "Be2", note: "The Classical Variation." },
      { san: "e5", note: "Strike the centre." },
      { san: "O-O", note: "White castles, before deciding how to deal with your centre." },
      { san: "Nc6", note: "More pressure on d4." },
      { san: "d5", note: "White closes the centre." },
      { san: "Ne7", note: "Re-route the knight and prepare ...Nd7 (or ...Ne8) and ...f5: the kingside attack." },
    ],
    ideas: [
      "When White closes the centre with d5, attack on the kingside with ...f5–f4 and ...g5.",
      "The g7 bishop is your best piece. Don't trade it lightly.",
      "White will attack on the queenside with c5. It's a race: be faster.",
    ],
  },
  {
    id: "slav",
    name: "Slav Defence",
    side: "b",
    level: "Intermediate",
    blurb: "Hold d5 with ...c6, keep the c8 bishop free, and get a very solid game against 1.d4.",
    family: "Slav Defense",
    line: [
      { san: "d4", note: "White takes the centre." },
      { san: "d5", note: "Black matches you in the centre." },
      { san: "c4", note: "The Queen's Gambit." },
      { san: "c6", note: "The Slav: defend d5 without blocking the c8 bishop." },
      { san: "Nf3", note: "White develops and guards d4." },
      { san: "Nf6", note: "Develop and defend d5 a second time." },
      { san: "Nc3", note: "White adds pressure on d5." },
      { san: "dxc4", note: "Take the pawn now that b5 is supported by c6." },
      { san: "a4", note: "White stops ...b5." },
      { san: "Bf5", note: "The bishop comes out before ...e6." },
      { san: "e3", note: "White prepares to take back on c4 with the bishop." },
      { san: "e6", note: "Open the f8 bishop. Your c8 bishop is already outside the pawn chain." },
      { san: "Bxc4", note: "White wins the pawn back." },
      { san: "Bb4", note: "Pin the knight and fight for e4." },
      { san: "O-O", note: "White tucks the king away." },
      { san: "O-O", note: "A comfortable, solid position for Black." },
    ],
    ideas: [
      "Develop the c8 bishop before ...e6.",
      "Fight for e4: ...Bb4, ...Nbd7 and ...Bg4 or ...Bf5 all help.",
      "Later, ...c5 or ...e5 frees your game completely.",
    ],
  },
];

/** Every course line must be legal; checked in tests too. */
export function validateCourse(c: Course) {
  for (const steps of [c.line, c.trap?.moves ?? []]) {
    const g = new Chess();
    for (const s of steps) g.move(s.san);
  }
}
export function positionAfter(steps: Step[], n: number) {
  const g = new Chess();
  steps.slice(0, n).forEach((s) => g.move(s.san));
  return g;
}

/* ——— progress: learn once, then spaced practice until mastered ——— */
export type CourseProgress = {
  learned?: boolean;
  /** 0–3; 3 means mastered. */
  level: number;
  /** When it should be practised again (ms). */
  due?: number;
  runs: number;
  clean: number;
};
const KEY = "aftermove.openings-learn.v1";
const DAY = 86400000;
export const INTERVALS = [0, DAY, 3 * DAY, 7 * DAY];
export function loadCourses(): Record<string, CourseProgress> {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}");
  } catch {
    return {};
  }
}
function save(all: Record<string, CourseProgress>) {
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
    window.dispatchEvent(new Event("aftermove-activity"));
  } catch {
    /* Progress is a nicety. */
  }
}
export function markLearned(id: string, now = Date.now()) {
  const all = loadCourses();
  const prev: Partial<CourseProgress> = all[id] ?? {};
  all[id] = { level: prev.level ?? 0, runs: prev.runs ?? 0, clean: prev.clean ?? 0, learned: true, due: prev.due ?? now };
  save(all);
  return all;
}
/** A practice run: clean runs step up, sloppy ones step down. */
export function recordPractice(id: string, mistakes: number, now = Date.now()) {
  const all = loadCourses();
  const prev: Partial<CourseProgress> = all[id] ?? {};
  const p = { level: prev.level ?? 0, runs: prev.runs ?? 0, clean: prev.clean ?? 0, due: prev.due, learned: true };
  const ok = mistakes === 0;
  // Only a clean run that's due (or the first ones) moves you up a level.
  const level = ok ? (!p.due || p.due <= now ? Math.min(3, p.level + 1) : p.level) : Math.max(0, p.level - 1);
  all[id] = { ...p, level, runs: p.runs + 1, clean: p.clean + (ok ? 1 : 0), due: now + INTERVALS[level] };
  save(all);
  return all[id];
}
export function courseStatus(p?: CourseProgress, now = Date.now()) {
  if (!p?.learned) return "new" as const;
  if (p.level >= 3) return p.due && p.due <= now ? ("review" as const) : ("mastered" as const);
  return p.due && p.due > now ? ("learning" as const) : ("due" as const);
}
