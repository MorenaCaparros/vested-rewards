// What a person is agreeing to, spelled out. An invite link is written by
// someone else, so everything that decides who gets paid, and when, is shown.

import type { Deal } from "./deal";
import { locale, t } from "./i18n";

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

export const warningText = (warning: Warning): string =>
  ({
    "recovery-before-opening": t(
      "Quien financia puede recuperar los fondos antes de que el heredero llegue a cobrar.",
      "The funder can take the funds back before the heir is able to collect.",
    ),
    "short-recovery-window": t(
      "Queda muy poco tiempo para cobrar entre el final del calendario y la devolución.",
      "There is very little time to collect between the end of the schedule and the return.",
    ),
    "verifier-is-funder": t(
      "Quien financia es también quien verifica: puede no atestiguar nunca los hitos.",
      "The funder is also the verifier: they could simply never attest the milestones.",
    ),
  })[warning];

export function durationText(ms: number): string {
  const units: [number, string, string][] = [
    [86_400_000, t("día", "day"), t("días", "days")],
    [3_600_000, t("hora", "hour"), t("horas", "hours")],
    [60_000, t("minuto", "minute"), t("minutos", "minutes")],
    [1000, t("segundo", "second"), t("segundos", "seconds")],
  ];
  const [size, one, many] = units.find(([size]) => ms >= size) ?? units[3]!;
  const amount = Math.round((ms / size) * 10) / 10;
  return `${amount.toLocaleString(locale())} ${amount === 1 ? one : many}`;
}
