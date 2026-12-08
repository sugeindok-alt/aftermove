import { useEffect, useState } from "react";
import { Check, Crown, Gem, KeyRound, Loader2, Minus, Sparkles } from "lucide-react";
import {
  FREE_PUZZLES_PER_DAY,
  FREE_REVIEWS_PER_DAY,
  FREE_RUSH_PER_DAY,
  LIFETIME_PRICE,
  PRO_PRICE,
  puzzlesLeft,
  redeemCode,
  refreshPlan,
  reviewsLeft,
  rushLeft,
  usePlan,
} from "../plan/plan";

type Row = { label: string; free: string | boolean; pro: string | boolean };
const ROWS: Row[] = [
  { label: "Play bots and online games", free: "Unlimited", pro: "Unlimited" },
  { label: "Full game review", free: `${FREE_REVIEWS_PER_DAY} per day`, pro: "Unlimited" },
  { label: "Puzzles", free: `${FREE_PUZZLES_PER_DAY} per day`, pro: "Unlimited" },
  { label: "Puzzle Rush", free: `${FREE_RUSH_PER_DAY} run per day`, pro: "Unlimited" },
  { label: "Daily puzzle", free: true, pro: true },
  { label: "Analysis board with Stockfish 19", free: true, pro: true },
  { label: "Opening courses and endgame drills", free: true, pro: true },
  { label: "Stats, history and badges", free: true, pro: true },
  { label: "Pro badge", free: false, pro: true },
  { label: "Price", free: "0 kr", pro: `${PRO_PRICE}/mo or ${LIFETIME_PRICE} once` },
];

function Cell({ value }: { value: string | boolean }) {
  if (value === true) return <Check size={17} className="pl-yes" aria-label="Included" />;
  if (value === false) return <Minus size={17} className="pl-no" aria-label="Not included" />;
  return <span>{value}</span>;
}

function untilText(until: string | null) {
  if (until === null) return "Lifetime Pro";
  return `Pro until ${new Date(until).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}`;
}

export function PlansPage({ onNavigate }: { onNavigate: (page: string) => void }) {
  const plan = usePlan();
  const pro = plan.plan === "pro";
  const lifetime = pro && plan.until === null;
  const [code, setCode] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState<{ ok: boolean; text: string }>();
  useEffect(() => {
    void refreshPlan();
  }, []);
  async function redeem(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim() || busy) return;
    setBusy(true);
    setMessage(undefined);
    const r = await redeemCode(code);
    setBusy(false);
    if (r.ok) {
      setCode("");
      setMessage({ ok: true, text: `Welcome to Pro. ${untilText(r.plan.until)}.` });
    } else setMessage({ ok: false, text: r.error });
  }
  const left = [
    { label: "Game reviews", left: reviewsLeft(), of: FREE_REVIEWS_PER_DAY },
    { label: "Puzzles", left: puzzlesLeft(), of: FREE_PUZZLES_PER_DAY },
    { label: "Puzzle Rush", left: rushLeft(), of: FREE_RUSH_PER_DAY },
  ];
  return (
    <div className="plans-page">
      <header className="pl-hero">
        <span className="pl-kicker">{pro ? "You're on Pro" : "Plans"}</span>
        <h2>{pro ? "Thanks for supporting Aftermove." : "Get better faster with Pro."}</h2>
        <p>
          {pro
            ? `${untilText(plan.until)}. Every review and puzzle is unlimited.`
            : "Free covers everything you need to play and learn. Pro removes the daily limits on reviews and puzzles."}
        </p>
      </header>

      <div className="pl-cards">
        <section className={`pl-card ${!pro ? "is-current" : ""}`} aria-label="Free plan">
          <div className="pl-card-head">
            <h3>Free</h3>
            {!pro && <span className="pl-badge">Your plan</span>}
          </div>
          <div className="pl-price">
            <strong>0 kr</strong>
            <span>forever</span>
          </div>
          <ul>
            <li><Check size={16} /> Unlimited games against bots and people</li>
            <li><Check size={16} /> {FREE_REVIEWS_PER_DAY} full game review per day</li>
            <li><Check size={16} /> {FREE_PUZZLES_PER_DAY} puzzles and {FREE_RUSH_PER_DAY} Puzzle Rush per day</li>
            <li><Check size={16} /> All opening courses and endgame drills</li>
          </ul>
          {!pro && (
            <div className="pl-usage" aria-label="Left today">
              <small>Left today</small>
              {left.map((l) => (
                <div key={l.label} className="pl-meter">
                  <span>{l.label}</span>
                  <b>{l.left} / {l.of}</b>
                  <i><em style={{ width: `${(l.left / l.of) * 100}%` }} /></i>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className={`pl-card pl-pro ${pro && !lifetime ? "is-current" : ""}`} aria-label="Pro plan">
          <div className="pl-card-head">
            <h3><Crown size={20} /> Pro</h3>
            {pro && !lifetime ? <span className="pl-badge">Your plan</span> : <span className="pl-badge pl-popular">Most popular</span>}
          </div>
          <div className="pl-price">
            <strong>{PRO_PRICE}</strong>
            <span>per month</span>
          </div>
          <ul>
            <li><Sparkles size={16} /> Everything in Free</li>
            <li><Check size={16} /> Unlimited game reviews</li>
            <li><Check size={16} /> Unlimited puzzles and Puzzle Rush</li>
            <li><Check size={16} /> Pro badge on your profile</li>
          </ul>
          {pro && !lifetime && (
            <p className="pl-status"><Crown size={16} /> {untilText(plan.until)}</p>
          )}
        </section>

        <section className={`pl-card pl-life ${lifetime ? "is-current" : ""}`} aria-label="Lifetime plan">
          <div className="pl-card-head">
            <h3><Gem size={20} /> Lifetime</h3>
            {lifetime ? <span className="pl-badge">Your plan</span> : <span className="pl-badge pl-value">Best value</span>}
          </div>
          <div className="pl-price">
            <strong>{LIFETIME_PRICE}</strong>
            <span>once</span>
          </div>
          <ul>
            <li><Sparkles size={16} /> Everything in Pro</li>
            <li><Check size={16} /> Pay once, keep it forever</li>
            <li><Check size={16} /> Costs less than 5 months of Pro</li>
            <li><Check size={16} /> Lifetime badge on your profile</li>
          </ul>
          {lifetime && <p className="pl-status"><Gem size={16} /> Lifetime Pro</p>}
        </section>
      </div>

      {!lifetime && (
        <form className="pl-redeem pl-redeem-card" onSubmit={redeem}>
          <label htmlFor="pro-code">
            <KeyRound size={15} /> Have a Pro or Lifetime code?
          </label>
          <div>
            <input
              id="pro-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="PRO-XXXX-XXXX"
              autoComplete="off"
              spellCheck={false}
              maxLength={20}
            />
            <button className="primary" disabled={!code.trim() || busy}>
              {busy ? <Loader2 size={16} className="spin" /> : "Unlock"}
            </button>
          </div>
          {!plan.signedIn && (
            <small>
              You need an account to use a code.{" "}
              <button type="button" className="text-button" onClick={() => onNavigate("online")}>
                Create one or log in on the Online page
              </button>
            </small>
          )}
          {message && (
            <p role="status" className={message.ok ? "pl-ok" : "error"}>
              {message.text}
            </p>
          )}
        </form>
      )}
      {lifetime && message && (
        <p role="status" className="pl-ok pl-center">{message.text}</p>
      )}

      <section className="pl-compare" aria-label="Compare plans">
        <h3>Compare plans</h3>
        <table>
          <thead>
            <tr>
              <th scope="col">Feature</th>
              <th scope="col">Free</th>
              <th scope="col">Pro</th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map((r) => (
              <tr key={r.label}>
                <th scope="row">{r.label}</th>
                <td><Cell value={r.free} /></td>
                <td><Cell value={r.pro} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="pl-faq">
        <h3>How do I get Pro?</h3>
        <p>
          Pro costs {PRO_PRICE} a month, or {LIFETIME_PRICE} once for Lifetime. Pay the owner of this
          Aftermove site, get a code, and type it above. The code is tied to your account, so Pro follows you to every device you link.
        </p>
      </section>
    </div>
  );
}
