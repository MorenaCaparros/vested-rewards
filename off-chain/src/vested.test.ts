import { serializeData, type UTxO } from "@meshsdk/core";
import { describe, expect, it } from "vitest";

import { conditionFromUtxo, conditionToData, type ConditionState } from "./vested.js";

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
