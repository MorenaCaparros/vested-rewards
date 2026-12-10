// The demo's pretend chain. Time is counted in days; the vesting curve and the
// gate rule are the same functions the real cards use.

import type { ConditionState, Rule, VestingTerms } from "@offchain/vested";

import { gateStatus, vestedAt, type Template } from "./deal";

export type Simulation = {
  template: Template;
  day: number;
  rule: Rule;
  condition: ConditionState;
  terms: VestingTerms;
  claimed: bigint;
  recovered: bigint;
};

export function start(template: Template): Simulation {
  const campaign = template === "campaign";
  return {
    template,
    day: 0,
    rule: campaign ? { kind: "milestones", required: 3 } : { kind: "inactivity", graceMs: 90 },
    condition: campaign ? { kind: "attested", count: 0 } : { kind: "heartbeat", lastCheckin: 0 },
    terms: {
      lovelace: 1_000_000_000n,
      startTime: 0,
      endTime: campaign ? 90 : 365,
      recoveryTime: campaign ? 120 : 540,
    },
    claimed: 0n,
    recovered: 0n,
  };
}

export const gateOf = (s: Simulation) => gateStatus(s.rule, s.condition, s.day);

export const locked = (s: Simulation) => s.terms.lovelace - s.claimed - s.recovered;

export function claimable(s: Simulation): bigint {
  const due = vestedAt(s.terms, s.day) - s.claimed;
  return gateOf(s).open && locked(s) > 0n && due > 0n ? due : 0n;
}

export const canRecover = (s: Simulation) => s.day > s.terms.recoveryTime && locked(s) > 0n;

/** Time only moves forward, as on chain. */
export const advance = (s: Simulation, day: number): Simulation => ({
  ...s,
  day: Math.max(s.day, day),
});

export const claim = (s: Simulation): Simulation => ({ ...s, claimed: s.claimed + claimable(s) });

export const attest = (s: Simulation): Simulation =>
  s.condition.kind === "attested"
    ? { ...s, condition: { kind: "attested", count: s.condition.count + 1 } }
    : s;

export const checkIn = (s: Simulation): Simulation =>
  s.condition.kind === "heartbeat"
    ? { ...s, condition: { kind: "heartbeat", lastCheckin: s.day } }
    : s;

export const recover = (s: Simulation): Simulation =>
  canRecover(s) ? { ...s, recovered: s.recovered + locked(s) } : s;
