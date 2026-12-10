import { describe, expect, it } from "vitest";

import type { Deal } from "./deal";
import { durationText, warningsFor } from "./terms";

const deal = (over: Partial<Deal["params"]>, terms: Partial<Deal["terms"]> = {}): Deal => ({
  title: "t",
  template: "campaign",
  params: {
    seed: { txHash: "ab".repeat(32), outputIndex: 0 },
    nftName: "m",
    authority: "11".repeat(28),
    claimant: "22".repeat(28),
    locker: "33".repeat(28),
    rule: { kind: "milestones", required: 1 },
    ...over,
  },
  terms: { lovelace: 10n, startTime: 0, endTime: 1000, recoveryTime: 2000, ...terms },
});

describe("warnings", () => {
  it("are empty for an ordinary deal", () => {
    expect(warningsFor(deal({}))).toEqual([]);
  });

  it("catch a recovery date that beats the heir", () => {
    const rule = { kind: "inactivity", graceMs: 5000 } as const;
    expect(warningsFor(deal({ rule }))).toContain("recovery-before-opening");
  });

  it("catch a window too short to claim in", () => {
    expect(warningsFor(deal({}, { recoveryTime: 1001 }))).toEqual(["short-recovery-window"]);
  });

  it("say when the funder is also the verifier", () => {
    expect(warningsFor(deal({ authority: "33".repeat(28) }))).toEqual(["verifier-is-funder"]);
  });
});

describe("durations", () => {
  it("read naturally", () => {
    expect(durationText(180_000)).toBe("3 minutos");
    expect(durationText(86_400_000)).toBe("1 día");
  });
});
