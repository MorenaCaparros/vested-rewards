import { describe, expect, it } from "vitest";

import { feeFor, serviceFee } from "./fee";

const ada = (n: number) => BigInt(n) * 1_000_000n;

describe("service fee", () => {
  it("is free for small deals", () => {
    expect(feeFor(ada(5))).toBe(0n);
    expect(feeFor(ada(99))).toBe(0n);
  });
  it("is half a percent with a minimum of 2 ada", () => {
    expect(feeFor(ada(100))).toBe(ada(2));
    expect(feeFor(ada(1_000))).toBe(ada(5));
    expect(feeFor(ada(100_000))).toBe(ada(500));
  });
  it("charges nothing without an address, and exactly the fee with one", () => {
    expect(serviceFee(ada(1_000), "")).toBeUndefined();
    expect(serviceFee(ada(50), "addr_test1xyz")).toBeUndefined();
    expect(serviceFee(ada(1_000), "addr_test1xyz")).toEqual({ address: "addr_test1xyz", lovelace: ada(5) });
  });
});
