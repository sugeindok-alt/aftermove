/* Tiny hash router: #/page/extra/parts. Hash routes work on any static host
   and keep the back button, refresh and shared links working. */
import { useEffect, useState } from "react";

export type Route = { page: string; parts: string[] };

export function parseRoute(hash = location.hash): Route {
  const [page = "", ...parts] = hash.replace(/^#\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
  return { page, parts };
}

/** Go to a page. `replace` avoids a history entry (for redirects). */
export function navigate(page: string, parts: string[] = [], replace = false) {
  const hash = "#/" + [page, ...parts].map(encodeURIComponent).join("/");
  if (location.hash === hash) return;
  if (replace) history.replaceState(null, "", hash);
  else history.pushState(null, "", hash);
  window.dispatchEvent(new Event("aftermove-route"));
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute());
  useEffect(() => {
    const update = () => setRoute(parseRoute());
    window.addEventListener("hashchange", update);
    window.addEventListener("popstate", update);
    window.addEventListener("aftermove-route", update);
    return () => {
      window.removeEventListener("hashchange", update);
      window.removeEventListener("popstate", update);
      window.removeEventListener("aftermove-route", update);
    };
  }, []);
  return route;
}

/** Ask an always-mounted page to switch to one of its tabs (e.g. Career, Daily). */
export const TAB_EVENT = "aftermove-tab";
/* Pages load lazily, so a request can arrive before the page exists: it
   waits here until a page that knows the tab picks it up. */
let pendingTab: string | undefined;
export const openTab = (tab: string) => {
  pendingTab = tab;
  window.dispatchEvent(new CustomEvent(TAB_EVENT, { detail: tab }));
};
export function useTabRequest(handler: (tab: string) => boolean | void) {
  const take = (tab: string) => {
    if (handler(tab) !== false && pendingTab === tab) pendingTab = undefined;
  };
  useEffect(() => {
    if (pendingTab) take(pendingTab);
  }, []);
  useEffect(() => {
    const on = (e: Event) => take(String((e as CustomEvent).detail));
    window.addEventListener(TAB_EVENT, on);
    return () => window.removeEventListener(TAB_EVENT, on);
  });
}
