// What a person is agreeing to, spelled out. An invite link is written by
// someone else, so everything that decides who gets paid, and when, is shown.

import type { Deal } from "./deal";

export type Warning = "recovery-before-opening" | "short-recovery-window" | "verifier-is-funder";

/** Reasons to look twice before relying on a deal. */
export function warningsFor({ params, terms }: Deal): Warning[] {
  const warnings: Warning[] = [];
  const { rule } = params;
  if (rule.kind === "inactivity" && terms.recoveryTime <= terms.startTime + rule.graceMs) {
    warnings.push("recovery-before-opening");
  }
  if (terms.recoveryTime - terms.endTime < (terms.endTime - terms.startTime) / 10) {
    warnings.push("short-recovery-window");
  }
  const { committee } = params;
  // The funder alone can stop every attestation: the others cannot reach the minimum.
  const funderBlocks = committee
    ? committee.members.includes(params.locker) && committee.members.length - 1 < committee.threshold
    : params.authority === params.locker;
  if (rule.kind === "milestones" && funderBlocks) {
    warnings.push("verifier-is-funder");
  }
  return warnings;
}

export const WARNING_TEXT: Record<Warning, string> = {
  "recovery-before-opening":
    "Quien financia puede recuperar los fondos antes de que el heredero llegue a cobrar.",
  "short-recovery-window":
    "Queda muy poco tiempo para cobrar entre el final del calendario y la devolución.",
  "verifier-is-funder":
    "Quien financia es también quien verifica: puede no atestiguar nunca los hitos.",
};

export function durationText(ms: number): string {
  const units: [number, string, string][] = [
    [86_400_000, "día", "días"],
    [3_600_000, "hora", "horas"],
    [60_000, "minuto", "minutos"],
    [1000, "segundo", "segundos"],
  ];
  const [size, one, many] = units.find(([size]) => ms >= size) ?? units[3]!;
  const amount = Math.round((ms / size) * 10) / 10;
  return `${amount.toLocaleString("es-AR")} ${amount === 1 ? one : many}`;
}
