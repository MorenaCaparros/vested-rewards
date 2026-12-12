// Spanish and English side by side: `t("texto", "text")`. The language follows the
// browser (English unless it asks for Spanish), can be switched on screen, and is
// remembered. Tests run in Spanish so their messages do not move.

import { useSyncExternalStore } from "react";

export type Lang = "es" | "en";

const KEY = "vested-rewards.lang";

function initial(): Lang {
  if (import.meta.env.MODE === "test") return "es";
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "es" || saved === "en") return saved;
  } catch {
    // Blocked storage: follow the browser.
  }
  return typeof navigator !== "undefined" && navigator.language?.toLowerCase().startsWith("es") ? "es" : "en";
}

let lang: Lang = initial();
const listeners = new Set<() => void>();

export const getLang = (): Lang => lang;

export function setLang(next: Lang): void {
  lang = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // The choice just is not remembered.
  }
  if (typeof document !== "undefined") document.documentElement.lang = next;
  listeners.forEach((l) => l());
}

export const t = (es: string, en: string): string => (lang === "en" ? en : es);

/** Number and date formats that match the language. */
export const locale = (): string => (lang === "en" ? "en-US" : "es-AR");

/** Re-renders the component that calls it whenever the language changes. */
export function useLang(): Lang {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => lang,
  );
}

if (typeof document !== "undefined") document.documentElement.lang = lang;
