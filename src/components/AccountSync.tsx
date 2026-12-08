/* Account backup and using the same account on another device. */
import { useEffect, useState } from "react";
import { Check, Cloud, CloudOff, KeyRound, Loader2, LogOut, Smartphone } from "lucide-react";
import {
  claimLinkCode,
  clearLinkCode,
  connect,
  createLinkCode,
  hasAccount,
  logOut,
  setPassword,
  useOnline,
  type OnlineState,
} from "../online/client";
import { syncNow, useSyncStatus } from "../sync/sync";

/** "Show a code" on a signed-in device, or "enter a code" on a new one. */
export function DeviceLink({ mode, state }: { mode: "show" | "claim"; state: OnlineState }) {
  const [code, setCode] = useState("");
  const [, tick] = useState(0);
  useEffect(() => {
    if (!state.link) return;
    const expires = state.link.expires;
    const t = setInterval(() => {
      if (Date.now() >= expires) clearLinkCode();
      else tick((n) => n + 1);
    }, 1000);
    return () => clearInterval(t);
  }, [state.link]);
  if (mode === "show") {
    const left = state.link ? Math.max(0, state.link.expires - Date.now()) : 0;
    return (
      <div className="device-link">
        <div className="device-link-head">
          <Smartphone size={18} />
          <div>
            <strong>Use your account on another device</strong>
            <small>Open Aftermove there, go to Online, and enter this code.</small>
          </div>
        </div>
        {state.link && left > 0 ? (
          <div className="device-code">
            <b aria-label={`Code ${state.link.code.split("").join(" ")}`}>
              {state.link.code.slice(0, 3)}
              <span>·</span>
              {state.link.code.slice(3)}
            </b>
            <small>
              Works once · {Math.floor(left / 60000)}:{String(Math.floor((left % 60000) / 1000)).padStart(2, "0")} left
            </small>
          </div>
        ) : (
          <button className="secondary" onClick={createLinkCode}>
            <KeyRound size={16} /> Get a sign-in code
          </button>
        )}
      </div>
    );
  }
  const busy = !!state.linking?.busy;
  return (
    <form
      className="device-link"
      onSubmit={(e) => {
        e.preventDefault();
        claimLinkCode(code);
      }}
    >
      <div className="device-link-head">
        <KeyRound size={18} />
        <div>
          <strong>Or sign in with a code</strong>
          <small>On a device where you're signed in: Profile → Get a sign-in code.</small>
        </div>
      </div>
      <div className="device-claim">
        <input
          aria-label="Sign-in code"
          placeholder="ABC·123"
          maxLength={8}
          autoComplete="one-time-code"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
        />
        <button className="primary" disabled={busy || code.replace(/[^a-z0-9]/gi, "").length !== 6}>
          {busy ? <Loader2 className="spin" size={16} /> : <Check size={16} />} Sign in
        </button>
      </div>
      {state.linking?.error && <small className="error-text">{state.linking.error}</small>}
      {busy && !state.linking?.error && <small className="subtle">Signing in and fetching your progress…</small>}
    </form>
  );
}

/** Profile card: backup status plus the device code. */
export function AccountCard() {
  const state = useOnline(),
    sync = useSyncStatus();
  const account = hasAccount();
  useEffect(() => {
    if (account) connect();
  }, [account]);
  return (
    <section className="profile-card account-card">
      <div className="account-head">
        <span className={`account-icon ${sync.state}`}>
          {sync.state === "error" || !account ? <CloudOff size={20} /> : <Cloud size={20} />}
        </span>
        <div>
          <h3>{account ? `Backed up as ${state.me?.name ?? "…"}` : "Back up your progress"}</h3>
          <small>
            {!account
              ? "Pick a username in Online and your games, puzzles and achievements are saved to your account."
              : sync.state === "syncing"
                ? "Syncing…"
                : sync.state === "error"
                  ? sync.message
                  : sync.at
                    ? `Last synced ${new Date(sync.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                    : "Games, puzzles, achievements and settings sync automatically."}
          </small>
        </div>
        {account && (
          <button className="secondary" disabled={sync.state === "syncing"} onClick={() => void syncNow()}>
            {sync.state === "syncing" ? <Loader2 className="spin" size={15} /> : <Cloud size={15} />} Sync now
          </button>
        )}
      </div>
      {account && state.me && <PasswordForm has={!!state.hasPassword} />}
      {account && state.notice && Date.now() - state.notice.at < 10000 && (
        <small className={state.notice.error ? "error-text" : "subtle"} role="status">
          {state.notice.text}
        </small>
      )}
      {account && state.me && <DeviceLink mode="show" state={state} />}
      {account && state.me && (
        <button
          className="text-button account-logout"
          onClick={() => {
            if (
              state.hasPassword ||
              confirm("This account has no password yet, so you can only get back in with a code from another device. Log out anyway?")
            )
              logOut();
          }}
        >
          <LogOut size={15} /> Log out
        </button>
      )}
      {!account && <DeviceLink mode="claim" state={state} />}
    </section>
  );
}

/** Set a password (older accounts) or change it. */
function PasswordForm({ has }: { has: boolean }) {
  const [open, setOpen] = useState(!has),
    [current, setCurrent] = useState(""),
    [next, setNext] = useState("");
  if (has && !open)
    return (
      <div className="device-link password-row">
        <div className="device-link-head">
          <KeyRound size={18} />
          <div>
            <strong>Password set</strong>
            <small>Log in on any device with your username and password.</small>
          </div>
        </div>
        <button className="secondary" onClick={() => setOpen(true)}>
          Change password
        </button>
      </div>
    );
  return (
    <form
      className="device-link password-row"
      onSubmit={(e) => {
        e.preventDefault();
        if (next.length < 6) return;
        setPassword(next, has ? current : undefined);
        setCurrent("");
        setNext("");
        if (has) setOpen(false);
      }}
    >
      <div className="device-link-head">
        <KeyRound size={18} />
        <div>
          <strong>{has ? "Change password" : "Set a password"}</strong>
          <small>
            {has
              ? "Type your current password and a new one."
              : "Then you can log in on any device with your username and password."}
          </small>
        </div>
      </div>
      <div className="device-claim">
        {has && (
          <input
            type="password"
            aria-label="Current password"
            placeholder="Current password"
            autoComplete="current-password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
          />
        )}
        <input
          type="password"
          aria-label="New password"
          placeholder="New password (6+ characters)"
          autoComplete="new-password"
          maxLength={128}
          value={next}
          onChange={(e) => setNext(e.target.value)}
        />
        <button className="primary" disabled={next.length < 6 || (has && !current)}>
          <Check size={16} /> Save
        </button>
      </div>
    </form>
  );
}