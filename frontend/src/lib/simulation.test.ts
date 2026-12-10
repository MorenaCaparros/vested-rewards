import { describe, expect, it } from "vitest";

import { advance, attest, checkIn, claim, claimable, gateOf, locked, recover, start } from "./simulation";

describe("demo campaign", () => {
  it("pays only once the milestones are attested", () => {
    let s = advance(start("campaign"), 45);
    expect(claimable(s)).toBe(0n);
    s = attest(attest(attest(s)));
    expect(claimable(s)).toBe(500_000_000n);
    s = claim(s);
    expect(claimable(s)).toBe(0n);
    expect(locked(s)).toBe(500_000_000n);
  });

  it("returns the rest to the funder only after the recovery day", () => {
    const early = advance(start("campaign"), 120);
    expect(recover(early)).toBe(early);
    expect(locked(recover(advance(early, 121)))).toBe(0n);
  });
});

describe("demo inheritance", () => {
  it("opens after the silence and closes again on a check-in", () => {
    let s = advance(start("inheritance"), 91);
    expect(gateOf(s).open).toBe(true);
    s = checkIn(s);
    expect(gateOf(s).open).toBe(false);
    expect(claimable(s)).toBe(0n);
  });

  it("never goes back in time", () => {
    expect(advance(advance(start("inheritance"), 10), 3).day).toBe(10);
  });
});
