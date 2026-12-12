// Native tokens and NFTs, as people read them.

import { t } from "./i18n";

export type Held = { policyId: string; assetName: string; quantity: bigint };

/**
 * The name a token's creator gave it. Anyone can pick any name, so it is always
 * shown next to the policy id, which cannot be copied.
 */
export function tokenName(assetName: string): string {
  // CIP-68 puts a four-byte label in front of the name.
  const hex = /^000(643b0|de140|14df10)/.test(assetName) ? assetName.slice(8) : assetName;
  const bytes = Uint8Array.from(hex.match(/../g) ?? [], (pair) => parseInt(pair, 16));
  const text = new TextDecoder().decode(bytes);
  if (text && /^[\p{L}\p{N} _.#()-]+$/u.test(text)) return text.slice(0, 32);
  return hex ? `${hex.slice(0, 12)}…` : t("(sin nombre)", "(no name)");
}

export const shortPolicy = (policyId: string) => `${policyId.slice(0, 8)}…${policyId.slice(-4)}`;

/** The tokens in a wallet's balance. */
export const heldTokens = (assets: { unit: string; quantity: string }[]): Held[] =>
  assets
    .filter((a) => a.unit !== "lovelace" && a.unit.length >= 56)
    .map((a) => ({
      policyId: a.unit.slice(0, 56),
      assetName: a.unit.slice(56),
      quantity: BigInt(a.quantity),
    }));
