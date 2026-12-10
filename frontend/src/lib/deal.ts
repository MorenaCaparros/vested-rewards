// A "deal" is everything needed to rebuild one vesting's scripts. The app has no
// server: a deal travels as an invite link and is kept in the browser. The link
// holds no secrets, and nothing in it is trusted: if it does not match what is
// on chain, the transactions simply fail.

import type { ConditionState, Rule, VestedParams, VestingTerms } from "@offchain/vested";

export type Template = "campaign" | "inheritance";

export type Deal = {
  title: string;
  template: Template;
  params: VestedParams;
  terms: VestingTerms;
};

type Wire = {
  v: 1;
  t: string;
  k: Template;
  s: [string, number];
  n: string;
  a: string;
  c: string;
  l: string;
  r: number;
  q: [string, number, number, number];
};

const toBase64Url = (text: string) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(text)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

const fromBase64Url = (code: string) =>
  new TextDecoder().decode(
    Uint8Array.from(atob(code.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)),
  );

export function encodeDeal(deal: Deal): string {
  const { params, terms } = deal;
  const wire: Wire = {
    v: 1,
    t: deal.title,
    k: deal.template,
    s: [params.seed.txHash, params.seed.outputIndex],
    n: params.nftName,
    a: params.authority,
    c: params.claimant,
    l: params.locker,
    r: params.rule.kind === "milestones" ? params.rule.required : params.rule.graceMs,
    q: [terms.lovelace.toString(), terms.startTime, terms.endTime, terms.recoveryTime],
  };
  return toBase64Url(JSON.stringify(wire));
}

const hex = (value: unknown, length: number): string => {
  if (typeof value !== "string" || !new RegExp(`^[0-9a-f]{${length}}$`).test(value)) {
    throw new Error("El link está incompleto o dañado.");
  }
  return value;
};

const count = (value: unknown): number => {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new Error("El link está incompleto o dañado.");
  }
  return value;
};

export function decodeDeal(code: string): Deal {
  let wire: Wire;
  try {
    wire = JSON.parse(fromBase64Url(code.trim())) as Wire;
  } catch {
    throw new Error("El link está incompleto o dañado.");
  }
  if (wire?.v !== 1 || (wire.k !== "campaign" && wire.k !== "inheritance")) {
    throw new Error("Este link no es de un acuerdo compatible.");
  }
  const rule: Rule =
    wire.k === "campaign"
      ? { kind: "milestones", required: count(wire.r) }
      : { kind: "inactivity", graceMs: count(wire.r) };
  return {
    title: String(wire.t).slice(0, 80),
    template: wire.k,
    params: {
      seed: { txHash: hex(wire.s?.[0], 64), outputIndex: count(wire.s?.[1]) },
      nftName: String(wire.n).slice(0, 32),
      authority: hex(wire.a, 56),
      claimant: hex(wire.c, 56),
      locker: hex(wire.l, 56),
      rule,
    },
    terms: {
      lovelace: BigInt(String(wire.q?.[0]).replace(/[^0-9]/g, "") || "0"),
      startTime: count(wire.q?.[1]),
      endTime: count(wire.q?.[2]),
      recoveryTime: count(wire.q?.[3]),
    },
  };
}

/** One deal per condition NFT. */
export const dealId = (deal: Deal) =>
  `${deal.params.seed.txHash}#${deal.params.seed.outputIndex}`;

const STORAGE_KEY = "vested-rewards.deals";

export function loadDeals(storage: Storage = localStorage): Deal[] {
  try {
    const codes = JSON.parse(storage.getItem(STORAGE_KEY) ?? "[]") as string[];
    return codes.map(decodeDeal);
  } catch {
    return [];
  }
}

/** Add or replace a deal, newest first. */
export function saveDeal(deal: Deal, storage: Storage = localStorage): Deal[] {
  const deals = [deal, ...loadDeals(storage).filter((d) => dealId(d) !== dealId(deal))];
  storage.setItem(STORAGE_KEY, JSON.stringify(deals.map(encodeDeal)));
  return deals;
}

export function removeDeal(id: string, storage: Storage = localStorage): Deal[] {
  const deals = loadDeals(storage).filter((d) => dealId(d) !== id);
  storage.setItem(STORAGE_KEY, JSON.stringify(deals.map(encodeDeal)));
  return deals;
}

const pendingKey = (id: string) => `${STORAGE_KEY}.pending.${id}`;

/**
 * Whether this browser started a deal and never saw its funds get locked. Only
 * then may it offer to lock again: an empty answer from the provider is not
 * proof that nothing is locked, and locking twice moves real funds.
 */
export function setLockPending(id: string, pending: boolean, storage: Storage = localStorage) {
  if (pending) storage.setItem(pendingKey(id), "1");
  else storage.removeItem(pendingKey(id));
}

export const isLockPending = (id: string, storage: Storage = localStorage) =>
  storage.getItem(pendingKey(id)) !== null;

export type Role = "locker" | "authority" | "claimant";

export function rolesOf(deal: Deal, keyHash: string): Role[] {
  const roles: Role[] = [];
  if (deal.params.claimant === keyHash) roles.push("claimant");
  if (deal.params.authority === keyHash) roles.push("authority");
  if (deal.params.locker === keyHash) roles.push("locker");
  return roles;
}

/** How much of `total` has vested at `now`: linear between start and end. */
export function vestedAt(terms: VestingTerms, now: number): bigint {
  if (now <= terms.startTime) return 0n;
  if (now >= terms.endTime) return terms.lovelace;
  return (
    (terms.lovelace * BigInt(Math.floor(now - terms.startTime))) /
    BigInt(terms.endTime - terms.startTime)
  );
}

export type GateStatus =
  | { open: true; reason: string }
  | { open: false; reason: string; opensAt?: number };

/** Would the gate let the claimant through at `now`? Mirrors the on-chain rule. */
export function gateStatus(rule: Rule, condition: ConditionState, now: number): GateStatus {
  if (rule.kind === "milestones" && condition.kind === "attested") {
    return condition.count >= rule.required
      ? { open: true, reason: `Hitos cumplidos: ${condition.count} de ${rule.required}` }
      : { open: false, reason: `Hitos atestiguados: ${condition.count} de ${rule.required}` };
  }
  if (rule.kind === "inactivity" && condition.kind === "heartbeat") {
    const opensAt = condition.lastCheckin + rule.graceMs;
    return now > opensAt
      ? { open: true, reason: "Venció el plazo sin señales de vida" }
      : { open: false, reason: "El titular dio señales de vida hace poco", opensAt };
  }
  return { open: false, reason: "La condición no corresponde a esta regla" };
}
