// A "deal" is everything needed to rebuild one vesting's scripts. The app has no
// server: a deal travels as an invite link and is kept in the browser. The link
// holds no secrets, and nothing in it is trusted: if it does not match what is
// on chain, the transactions simply fail.

import type { ConditionState, Rule, VestedParams, VestingTerms } from "@offchain/vested";

import { t } from "./i18n";

export type Template = "campaign" | "inheritance";

export type Deal = {
  title: string;
  template: Template;
  params: VestedParams;
  terms: VestingTerms;
  /**
   * What each milestone asks for. Agreed between people and shown before
   * accepting; the contract only counts them.
   */
  milestones?: { name: string; criteria: string }[];
  /** Each milestone releases its own share instead of all of them opening everything. */
  tranches?: boolean;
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
  m?: [string, string][];
  /** Paid in tranches: each milestone releases its own share. */
  p?: 1;
  /** Stake key hash the locked funds are delegated with. */
  w?: string;
  /** Tokens locked with the ada: policy id, asset name, quantity. */
  x?: [string, string, string][];
  /** Several verifiers: how many must sign, then their key hashes. */
  g?: [number, ...string[]];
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
    ...(params.stake && { w: params.stake }),
    ...(deal.tranches && { p: 1 as const }),
    ...(terms.tokens?.length && {
      x: terms.tokens.map((t) => [t.policyId, t.assetName, t.total.toString()] as [string, string, string]),
    }),
    ...(deal.milestones && { m: deal.milestones.map((m) => [m.name, m.criteria] as [string, string]) }),
    ...(params.committee && {
      g: [params.committee.threshold, ...params.committee.members] as [number, ...string[]],
    }),
  };
  return toBase64Url(JSON.stringify(wire));
}

const hex = (value: unknown, length: number): string => {
  if (typeof value !== "string" || !new RegExp(`^[0-9a-f]{${length}}$`).test(value)) {
    throw new Error(t("El link está incompleto o dañado.", "The link is incomplete or damaged."));
  }
  return value;
};

const count = (value: unknown): number => {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new Error(t("El link está incompleto o dañado.", "The link is incomplete or damaged."));
  }
  return value;
};

export const MAX_MILESTONES = 12;
export const MAX_TRANCHES = 5;
export const MIN_TRANCHE = 5_000_000n;

/** What a claim can take now from a lock of `total` ada still holding `remaining`. */
export function claimableAda(terms: VestingTerms, remaining: bigint, now: number, floor = 1_500_000n): bigint {
  if (now >= terms.endTime) return remaining;
  const unvested = terms.lovelace - vestedAt(terms, now);
  const keep = unvested > floor ? unvested : floor;
  return remaining > keep ? remaining - keep : 0n;
}
export const MAX_VERIFIERS = 5;
export const MAX_TOKENS = 3;

const damaged = () => new Error(t("El link está incompleto o dañado.", "The link is incomplete or damaged."));

function milestonesOf(wire: Wire): Deal["milestones"] {
  if (wire.m === undefined) return undefined;
  // One description per milestone the contract asks for, no more and no less.
  if (wire.k !== "campaign" || !Array.isArray(wire.m) || wire.m.length !== wire.r ||
    wire.m.length > MAX_MILESTONES) {
    throw damaged();
  }
  return wire.m.map((m) => ({ name: String(m?.[0]).slice(0, 60), criteria: String(m?.[1]).slice(0, 240) }));
}

function committeeOf(wire: Wire): VestedParams["committee"] {
  if (wire.g === undefined) return undefined;
  if (wire.k !== "campaign" || !Array.isArray(wire.g)) throw damaged();
  const [threshold, ...rest] = wire.g;
  const members = rest.map((member) => hex(member, 56));
  if (members.length > MAX_VERIFIERS || new Set(members).size !== members.length ||
    count(threshold) < 1 || count(threshold) > members.length) {
    throw damaged();
  }
  return { members, threshold: count(threshold) };
}

function tokensOf(wire: Wire): VestingTerms["tokens"] {
  if (wire.x === undefined) return undefined;
  if (!Array.isArray(wire.x) || wire.x.length < 1 || wire.x.length > MAX_TOKENS) throw damaged();
  const tokens = wire.x.map((entry) => {
    const [policyId, assetName, total] = Array.isArray(entry) ? entry : [];
    if (typeof assetName !== "string" || !/^(?:[0-9a-f]{2}){0,32}$/.test(assetName) ||
        typeof total !== "string" || !/^[1-9][0-9]{0,18}$/.test(total)) {
      throw damaged();
    }
    return { policyId: hex(policyId, 56), assetName, total: BigInt(total) };
  });
  if (new Set(tokens.map((t) => t.policyId + t.assetName)).size !== tokens.length) throw damaged();
  return tokens;
}

export function decodeDeal(code: string): Deal {
  let wire: Wire;
  try {
    wire = JSON.parse(fromBase64Url(code.trim())) as Wire;
  } catch {
    throw new Error(t("El link está incompleto o dañado.", "The link is incomplete or damaged."));
  }
  if (wire?.v !== 1 || (wire.k !== "campaign" && wire.k !== "inheritance")) {
    throw new Error(t("Este link no es de un acuerdo compatible.", "This link is not for a compatible deal."));
  }
  const rule: Rule =
    wire.k === "campaign"
      ? { kind: "milestones", required: count(wire.r) }
      : { kind: "inactivity", graceMs: count(wire.r) };
  const tokens = tokensOf(wire);
  const milestones = milestonesOf(wire);
  const committee = committeeOf(wire);
  // Tranches only make sense for the shape the app creates.
  if (wire.p !== undefined && (wire.p !== 1 || wire.k !== "campaign" || wire.g !== undefined || wire.x !== undefined ||
    count(wire.r) < 2 || wire.r > MAX_TRANCHES || BigInt(String(wire.q?.[0]).replace(/[^0-9]/g, "") || "0") / BigInt(wire.r) < MIN_TRANCHE)) {
    throw damaged();
  }
  return {
    ...(milestones && { milestones }),
    title: String(wire.t).slice(0, 80),
    ...(wire.p === 1 && { tranches: true }),
    template: wire.k,
    params: {
      seed: { txHash: hex(wire.s?.[0], 64), outputIndex: count(wire.s?.[1]) },
      nftName: String(wire.n).slice(0, 32),
      authority: hex(wire.a, 56),
      claimant: hex(wire.c, 56),
      locker: hex(wire.l, 56),
      rule,
      ...(committee && { committee }),
      ...(wire.w !== undefined && { stake: hex(wire.w, 56) }),
    },
    terms: {
      ...(tokens && { tokens }),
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

/** The stored links as they are, including any this version cannot read. */
function storedCodes(storage: Storage): string[] {
  try {
    const codes = JSON.parse(storage.getItem(STORAGE_KEY) ?? "[]") as unknown;
    return Array.isArray(codes) ? codes.filter((c): c is string => typeof c === "string") : [];
  } catch {
    return [];
  }
}

const readable = (code: string): Deal | undefined => {
  try {
    return decodeDeal(code);
  } catch {
    return undefined;
  }
};

/** One bad entry does not hide the others. */
export const loadDeals = (storage: Storage = localStorage): Deal[] =>
  storedCodes(storage).map(readable).filter((d): d is Deal => d !== undefined);

/** A saved deal with the same identifier but different terms, if there is one. */
export const conflictingDeal = (deal: Deal, storage: Storage = localStorage): Deal | undefined =>
  loadDeals(storage).find(
    (d) => dealId(d) === dealId(deal) && encodeDeal({ ...d, title: "" }) !== encodeDeal({ ...deal, title: "" }),
  );

/** Add a deal, newest first. A saved deal is never replaced by different terms. */
export function saveDeal(deal: Deal, storage: Storage = localStorage): Deal[] {
  if (conflictingDeal(deal, storage)) return loadDeals(storage);
  const others = storedCodes(storage).filter((code) => {
    const saved = readable(code);
    return !saved || dealId(saved) !== dealId(deal);
  });
  storage.setItem(STORAGE_KEY, JSON.stringify([encodeDeal(deal), ...others]));
  return loadDeals(storage);
}

export function removeDeal(id: string, storage: Storage = localStorage): Deal[] {
  const codes = storedCodes(storage).filter((code) => {
    const saved = readable(code);
    return !saved || dealId(saved) !== id;
  });
  storage.setItem(STORAGE_KEY, JSON.stringify(codes));
  return loadDeals(storage);
}

const pendingKey = (id: string) => `${STORAGE_KEY}.pending.${id}`;

/**
 * Where creating a deal stopped, if this browser started it and never saw its
 * funds get locked: "" before the lock was sent, then the lock's transaction
 * hash. `null` means nothing is pending. Only a pending deal may be locked from
 * its card: an empty answer from the provider is not proof that nothing is
 * locked, and locking twice moves real funds.
 */
export const pendingLock = (id: string, storage: Storage = localStorage): string | null => {
  const value = storage.getItem(pendingKey(id));
  return value === null ? null : /^[0-9a-f]{64}$/.test(value) ? value : "";
};

export function setPendingLock(id: string, value: string | null, storage: Storage = localStorage) {
  if (value === null) storage.removeItem(pendingKey(id));
  else storage.setItem(pendingKey(id), value);
}

/** Deals this page is creating right now: their card must not offer to lock. */
export const creating = new Set<string>();

export type Role = "locker" | "authority" | "claimant";

export function rolesOf(deal: Deal, keyHash: string): Role[] {
  const roles: Role[] = [];
  if (deal.params.claimant === keyHash) roles.push("claimant");
  const { committee, authority } = deal.params;
  if (committee ? committee.members.includes(keyHash) : authority === keyHash) roles.push("authority");
  if (deal.params.locker === keyHash) roles.push("locker");
  return roles;
}

/** How much of `total` has vested at `now`: linear between start and end. */
export function vestedAt(terms: VestingTerms, now: number, total = terms.lovelace): bigint {
  if (now <= terms.startTime) return 0n;
  if (now >= terms.endTime) return total;
  return (
    (total * BigInt(Math.floor(now - terms.startTime))) /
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
      ? { open: true, reason: t(`Hitos cumplidos: ${condition.count} de ${rule.required}`, `Milestones met: ${condition.count} of ${rule.required}`) }
      : { open: false, reason: t(`Hitos atestiguados: ${condition.count} de ${rule.required}`, `Milestones attested: ${condition.count} of ${rule.required}`) };
  }
  if (rule.kind === "inactivity" && condition.kind === "heartbeat") {
    const opensAt = condition.lastCheckin + rule.graceMs;
    return now > opensAt
      ? { open: true, reason: t("Venció el plazo sin señales de vida", "The grace period ran out with no check-in") }
      : { open: false, reason: t("El titular dio señales de vida hace poco", "The owner checked in recently"), opensAt };
  }
  return { open: false, reason: t("La condición no corresponde a esta regla", "The condition does not match this rule") };
}
