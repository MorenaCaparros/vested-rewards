import { serializeData, type UTxO } from "@meshsdk/core";
import { describe, expect, it } from "vitest";

import { vestingDatumToData, type VestingDatum } from "@contracts-library/meshjs";

import {
  conditionFromUtxo,
  assertClaimable,
  conditionToData,
  matchVestingUtxos,
  messageLines,
  type ConditionState,
} from "./vested.js";

const utxoHolding = (state: ConditionState): UTxO => ({
  input: { txHash: "00".repeat(32), outputIndex: 0 },
  output: { address: "", amount: [], plutusData: serializeData(conditionToData(state)) },
});

describe("condition datum", () => {
  it.each<ConditionState>([
    { kind: "attested", count: 0 },
    { kind: "attested", count: 3 },
    { kind: "heartbeat", lastCheckin: 1_796_914_840_000 },
  ])("reads back $kind", (state) => {
    expect(conditionFromUtxo(utxoHolding(state))).toEqual(state);
  });
});

describe("picking a deal's vesting", () => {
  const datum: VestingDatum = {
    beneficiary: { kind: "script", hash: "11".repeat(28) },
    locker: { kind: "key", hash: "22".repeat(28) },
    vesting: [{ policyId: "", assetName: "", total: 20_000_000n }],
    startTime: 1_000,
    endTime: 2_000,
    recoveryTime: 3_000,
  };
  const holding = (d: VestingDatum, lovelace: string): UTxO => ({
    input: { txHash: "00".repeat(32), outputIndex: 0 },
    output: {
      address: "",
      amount: [{ unit: "lovelace", quantity: lovelace }],
      plutusData: serializeData(vestingDatumToData(d)),
    },
  });

  it("ignores funds that only name the same gate", () => {
    const planted = holding({ ...datum, recoveryTime: 9_999 }, "1000000");
    const real = holding(datum, "20000000");
    expect(matchVestingUtxos([planted, real], datum)).toEqual([real]);
  });

  it("prefers the real funds over a dust copy of the datum", () => {
    const dust = holding(datum, "1000000");
    const real = holding(datum, "13000000");
    const bigger = holding(datum, "50000000");
    expect(matchVestingUtxos([dust, bigger, real], datum)).toEqual([real, dust, bigger]);
  });

  it("skips UTxOs without a readable datum", () => {
    const bare = holding(datum, "1000000");
    delete bare.output.plutusData;
    expect(matchVestingUtxos([bare], datum)).toEqual([]);
  });
});

describe("claiming", () => {
  const terms = { lovelace: 100n, startTime: 0, endTime: 1000, recoveryTime: 2000 };
  const holding = (lovelace: string): UTxO => ({
    input: { txHash: "00".repeat(32), outputIndex: 0 },
    output: { address: "", amount: [{ unit: "lovelace", quantity: lovelace }] },
  });

  it("is refused when the UTxO holds no more than what is unvested", () => {
    expect(() => assertClaimable(holding("2"), terms, 500)).toThrow(/Nothing to claim/);
    expect(() => assertClaimable(holding("50"), terms, 500)).toThrow(/Nothing to claim/);
  });

  it("is allowed when something has vested out of it", () => {
    expect(() => assertClaimable(holding("100"), terms, 500)).not.toThrow();
    expect(() => assertClaimable(holding("2"), terms, 1000)).not.toThrow();
  });
});

describe("deals that hold tokens", () => {
  const policy = "ab".repeat(28);
  const terms = {
    lovelace: 10_000_000n,
    tokens: [{ policyId: policy, assetName: "746f6b656e", total: 100n }],
    startTime: 0,
    endTime: 1000,
    recoveryTime: 2000,
  };
  const datum: VestingDatum = {
    beneficiary: { kind: "script", hash: "11".repeat(28) },
    locker: { kind: "key", hash: "22".repeat(28) },
    vesting: [
      { policyId: "", assetName: "", total: terms.lovelace },
      ...terms.tokens,
    ],
    startTime: 0,
    endTime: 1000,
    recoveryTime: 2000,
  };
  const holding = (lovelace: string, tokens?: string): UTxO => ({
    input: { txHash: "00".repeat(32), outputIndex: 0 },
    output: {
      address: "",
      amount: [
        { unit: "lovelace", quantity: lovelace },
        ...(tokens ? [{ unit: policy + "746f6b656e", quantity: tokens }] : []),
      ],
      plutusData: serializeData(vestingDatumToData(datum)),
    },
  });

  it("is claimable once something vested, in ada or in tokens", () => {
    expect(() => assertClaimable(holding("10000000", "100"), terms, 500)).not.toThrow();
    expect(() => assertClaimable(holding("5000000", "100"), terms, 500)).not.toThrow();
  });

  it("is refused when a token is missing, so the claimant never makes it up", () => {
    expect(() => assertClaimable(holding("10000000"), terms, 500)).toThrow(/Nothing to claim/);
    expect(() => assertClaimable(holding("10000000", "10"), terms, 500)).toThrow(/Nothing to claim/);
    expect(() => assertClaimable(holding("5000000", "50"), terms, 500)).toThrow(/Nothing to claim/);
  });

  it("puts the funds with the tokens ahead of a copy without them", () => {
    const real = holding("6000000", "60");
    const noTokens = holding("10000000");
    expect(matchVestingUtxos([noTokens, real], datum)).toEqual([real, noTokens]);
  });
});

describe("receipt notes", () => {
  it("cuts by bytes, not characters, and keeps the text", () => {
    const text = "Entrega: https://example.org/informe — ñandú ".repeat(4);
    const lines = messageLines(text);
    expect(lines.join("")).toBe(text);
    for (const line of lines) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(64);
  });
});
