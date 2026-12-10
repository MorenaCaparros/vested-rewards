import { describe, expect, it } from "vitest";

import {
  decodeDeal,
  encodeDeal,
  gateStatus,
  isLockPending,
  rolesOf,
  setLockPending,
  vestedAt,
  type Deal,
} from "./deal";

const deal: Deal = {
  title: "Programa de becas ñ",
  template: "campaign",
  params: {
    seed: { txHash: "ab".repeat(32), outputIndex: 1 },
    nftName: "cond-1",
    authority: "11".repeat(28),
    claimant: "22".repeat(28),
    locker: "33".repeat(28),
    rule: { kind: "milestones", required: 2 },
  },
  terms: { lovelace: 100_000_000n, startTime: 1000, endTime: 2000, recoveryTime: 3000 },
};

describe("invite links", () => {
  it("round-trip a deal, including non-ASCII titles", () => {
    expect(decodeDeal(encodeDeal(deal))).toEqual(deal);
  });

  it("refuse damaged links", () => {
    expect(() => decodeDeal("no-es-un-link")).toThrow();
    expect(() => decodeDeal(encodeDeal(deal).slice(0, 40))).toThrow();
  });
});

describe("roles", () => {
  it("follow the wallet's key hash", () => {
    expect(rolesOf(deal, "22".repeat(28))).toEqual(["claimant"]);
    expect(rolesOf(deal, "44".repeat(28))).toEqual([]);
  });
});

describe("vesting curve", () => {
  it("is linear and clamped", () => {
    expect(vestedAt(deal.terms, 500)).toBe(0n);
    expect(vestedAt(deal.terms, 1500)).toBe(50_000_000n);
    expect(vestedAt(deal.terms, 5000)).toBe(100_000_000n);
  });
});

describe("gate status", () => {
  it("needs enough milestones", () => {
    const rule = { kind: "milestones", required: 2 } as const;
    expect(gateStatus(rule, { kind: "attested", count: 1 }, 0).open).toBe(false);
    expect(gateStatus(rule, { kind: "attested", count: 2 }, 0).open).toBe(true);
  });

  it("opens strictly after the grace period", () => {
    const rule = { kind: "inactivity", graceMs: 100 } as const;
    const condition = { kind: "heartbeat", lastCheckin: 1000 } as const;
    expect(gateStatus(rule, condition, 1100).open).toBe(false);
    expect(gateStatus(rule, condition, 1101).open).toBe(true);
  });

  it("stays closed when the condition is of the wrong kind", () => {
    expect(
      gateStatus({ kind: "milestones", required: 0 }, { kind: "heartbeat", lastCheckin: 0 }, 1).open,
    ).toBe(false);
  });
});

describe("locking again", () => {
  it("is only offered while the lock is known to be unfinished", () => {
    const items = new Map<string, string>();
    const storage = {
      getItem: (k: string) => items.get(k) ?? null,
      setItem: (k: string, v: string) => void items.set(k, v),
      removeItem: (k: string) => void items.delete(k),
    } as Storage;
    expect(isLockPending("a", storage)).toBe(false);
    setLockPending("a", true, storage);
    expect(isLockPending("a", storage)).toBe(true);
    setLockPending("a", false, storage);
    expect(isLockPending("a", storage)).toBe(false);
  });
});
