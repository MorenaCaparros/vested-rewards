// Spot things that must never be written into a file for someone else to find:
// recovery phrases, private keys, passwords. A guard rail, not a guarantee.

import english from "bip39/src/wordlists/english.json";
import spanish from "bip39/src/wordlists/spanish.json";
import { t } from "./i18n";

const plain = (word: string) => word.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();

const LISTS = [english, spanish].map((list) => new Set(list.map(plain)));

/** Ordinary writing has short words that no list holds, so runs stay short. */
const PHRASE_RUN = 8;

export function secretIn(text: string): string | null {
  const words = plain(text).match(/[a-z]+/g) ?? [];
  for (const list of LISTS) {
    let run = 0;
    for (const word of words) {
      run = list.has(word) ? run + 1 : 0;
      if (run >= PHRASE_RUN) return t("Parece una frase de recuperación.", "This looks like a recovery phrase.");
    }
  }
  if (/\b(xprv|root_xsk|acct_xsk|addr_xsk|ed25519e?_sk)[0-9a-z]{20,}/i.test(text) ||
      /\b[0-9a-f]{64,}\b/i.test(text) || /\b[5KL][1-9A-HJ-NP-Za-km-z]{50,51}\b/.test(text)) {
    return t("Parece una clave privada.", "This looks like a private key.");
  }
  if (/(contrase[nñ]a|password|clave|pin|seed)\s*[:=]\s*\S+/i.test(text)) {
    return t("Parece una contraseña o clave.", "This looks like a password or key.");
  }
  return null;
}
