/* Opt-in streak reminders (Web Push). One nudge a day at the chosen hour,
   only on days you haven't played or trained yet. */
import { useEffect, useState } from "react";
import { Bell, BellOff, Loader2 } from "lucide-react";
import { hasAccount } from "../online/client";

const supported = () =>
  typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
const standalone = () =>
  matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
function token() {
  try {
    return JSON.parse(localStorage.getItem("aftermove.online.v1") || "{}").token as string | undefined;
  } catch {
    return undefined;
  }
}
const api = (path: string, init: RequestInit = {}) =>
  fetch(`${import.meta.env.BASE_URL}api/push/${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token()}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
function urlBase64ToUint8Array(base64: string) {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
}

export function ReminderCard() {
  const account = hasAccount();
  const [state, setState] = useState<{ on: boolean; hour: number; busy: boolean; error?: string }>({
    on: false,
    hour: 19,
    busy: false,
  });
  useEffect(() => {
    if (!account || !supported()) return;
    api("status")
      .then((r) => (r.ok ? r.json() : { on: false }))
      .then((s: { on: boolean; hour?: number }) => setState((x) => ({ ...x, on: s.on, hour: s.hour ?? x.hour })))
      .catch(() => {});
  }, [account]);
  async function enable(hour: number) {
    setState((s) => ({ ...s, busy: true, error: undefined }));
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") throw new Error("Notifications are blocked for this site in your browser settings.");
      const reg = await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
      await navigator.serviceWorker.ready;
      const { key } = (await fetch(`${import.meta.env.BASE_URL}api/push/key`).then((r) => r.json())) as { key: string };
      const subscription =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key) }));
      const res = await api("subscribe", {
        method: "POST",
        body: JSON.stringify({ subscription, hour, tz: new Date().getTimezoneOffset() }),
      });
      if (!res.ok) throw new Error("Couldn't turn reminders on. Try again.");
      setState({ on: true, hour, busy: false });
    } catch (e) {
      setState((s) => ({ ...s, busy: false, error: (e as Error).message }));
    }
  }
  async function disable() {
    setState((s) => ({ ...s, busy: true, error: undefined }));
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      await (await reg?.pushManager.getSubscription())?.unsubscribe();
      await api("unsubscribe", { method: "POST" });
      setState((s) => ({ ...s, on: false, busy: false }));
    } catch {
      setState((s) => ({ ...s, busy: false, error: "Couldn't turn reminders off. Try again." }));
    }
  }
  let note: string | undefined;
  if (!account) note = "Pick a username in Online first, so reminders know who you are.";
  else if (isIos() && !standalone()) note = "On iPhone: tap Share → Add to Home Screen, then open Aftermove from there to turn this on.";
  else if (!supported()) note = "This browser can't show reminders.";
  const can = !note;
  return (
    <section className="profile-card reminder-card">
      <span className={`account-icon ${state.on ? "" : "off"}`}>{state.on ? <Bell size={20} /> : <BellOff size={20} />}</span>
      <div className="reminder-text">
        <h3>Streak reminders</h3>
        <small>
          {note ??
            (state.on
              ? `On. One nudge at ${String(state.hour).padStart(2, "0")}:00 on days you haven't played yet.`
              : "Get one gentle nudge a day, only when your streak is at risk.")}
        </small>
        {state.error && <small className="error-text">{state.error}</small>}
      </div>
      {can && (
        <div className="reminder-actions">
          <select
            aria-label="Reminder time"
            value={state.hour}
            disabled={state.busy}
            onChange={(e) => {
              const hour = +e.target.value;
              setState((s) => ({ ...s, hour }));
              if (state.on) void enable(hour);
            }}
          >
            {Array.from({ length: 15 }, (_, i) => i + 8).map((h) => (
              <option key={h} value={h}>
                {String(h).padStart(2, "0")}:00
              </option>
            ))}
          </select>
          <button
            className={state.on ? "secondary" : "primary"}
            disabled={state.busy}
            onClick={() => (state.on ? void disable() : void enable(state.hour))}
          >
            {state.busy ? <Loader2 className="spin" size={15} /> : state.on ? <BellOff size={15} /> : <Bell size={15} />}
            {state.on ? "Turn off" : "Turn on"}
          </button>
        </div>
      )}
    </section>
  );
}
