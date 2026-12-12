import { claimableAda } from "./deal";
import { describe, expect, it } from "vitest";

import {
  decodeDeal,
  encodeDeal,
  gateStatus,
  loadDeals,
  pendingLock,
  saveDeal,
  rolesOf,
  setPendingLock,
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

const memory = () => {
  const items = new Map<string, string>();
  return {
    getItem: (k: string) => items.get(k) ?? null,
    setItem: (k: string, v: string) => void items.set(k, v),
    removeItem: (k: string) => void items.delete(k),
  } as Storage;
};

describe("locking again", () => {
  it("remembers how far creating a deal got", () => {
    const storage = memory();
    expect(pendingLock("a", storage)).toBe(null);
    setPendingLock("a", "", storage);
    expect(pendingLock("a", storage)).toBe("");
    setPendingLock("a", "cd".repeat(32), storage);
    expect(pendingLock("a", storage)).toBe("cd".repeat(32));
    setPendingLock("a", null, storage);
    expect(pendingLock("a", storage)).toBe(null);
  });
});

describe("saved deals", () => {
  it("are never replaced by a link with different terms", () => {
    const storage = memory();
    saveDeal(deal, storage);
    const forged = { ...deal, params: { ...deal.params, claimant: "44".repeat(28) } };
    expect(saveDeal(forged, storage)).toEqual([deal]);
  });

  it("survive one unreadable entry, which is kept", () => {
    const storage = memory();
    storage.setItem("vested-rewards.deals", JSON.stringify(["roto", encodeDeal(deal)]));
    expect(loadDeals(storage)).toEqual([deal]);
    saveDeal(deal, storage);
    expect(storage.getItem("vested-rewards.deals")).toContain("roto");
  });
});

describe("milestones and committees in a link", () => {
  const members = ["11".repeat(28), "44".repeat(28), "55".repeat(28)];
  const rich: Deal = {
    ...deal,
    params: { ...deal.params, committee: { members, threshold: 2 } },
    milestones: [
      { name: "Módulo 1", criteria: "Entregar el repo" },
      { name: "Demo", criteria: "" },
    ],
  };

  it("round-trip", () => {
    expect(decodeDeal(encodeDeal(rich))).toEqual(rich);
  });

  it("refuse descriptions that do not match the rule", () => {
    expect(() => decodeDeal(encodeDeal({ ...rich, milestones: [rich.milestones![0]!] }))).toThrow();
  });

  it("refuse an impossible or padded committee", () => {
    const withCommittee = (list: string[], threshold: number) =>
      encodeDeal({ ...rich, params: { ...rich.params, committee: { members: list, threshold } } });
    expect(() => decodeDeal(withCommittee(members, 4))).toThrow();
    expect(() => decodeDeal(withCommittee(members, 0))).toThrow();
    expect(() => decodeDeal(withCommittee([members[0]!, members[0]!], 1))).toThrow();
  });

  it("make every member a verifier", () => {
    expect(rolesOf(rich, "55".repeat(28))).toEqual(["authority"]);
  });
});

describe("tokens in a link", () => {
  const token = { policyId: "cd".repeat(28), assetName: "636f696e", total: 500n };
  const rich: Deal = { ...deal, terms: { ...deal.terms, tokens: [token, { ...token, assetName: "", total: 1n }] } };

  it("round-trips", () => {
    expect(decodeDeal(encodeDeal(rich))).toEqual(rich);
  });

  it("refuses bad ids, amounts, repeats and too many", () => {
    const refused = (tokens: unknown[]) =>
      expect(() => decodeDeal(encodeDeal({ ...deal, terms: { ...deal.terms, tokens: tokens as never } }))).toThrow();
    refused([{ ...token, policyId: "zz" }]);
    refused([{ ...token, assetName: "abc" }]);
    refused([{ ...token, total: 0n }]);
    refused([{ ...token, total: -1n }]);
    refused([token, token]);
    refused([1, 2, 3, 4].map((n) => ({ ...token, assetName: `0${n}` })));
  });
});

describe("tranches", () => {
  const terms = { lovelace: 10_000_000n, startTime: 0, endTime: 100, recoveryTime: 200 };

  it("claims what is vested, keeping the output alive until the end", () => {
    expect(claimableAda(terms, 10_000_000n, 50)).toBe(5_000_000n);
    expect(claimableAda(terms, 10_000_000n, 99)).toBe(8_500_000n);
    expect(claimableAda(terms, 1_500_000n, 100)).toBe(1_500_000n);
  });
});
