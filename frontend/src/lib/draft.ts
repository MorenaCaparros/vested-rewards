// The create form's fields, kept in this browser so a reload does not lose them.
// Only what the form asks for: public addresses, amounts and milestone texts.
// The app never asks for keys or seed phrases, so none can end up here.

export type Draft = {
  template: "campaign" | "inheritance";
  title: string;
  claimant: string;
  verifiers: string[];
  threshold: string;
  ada: string;
  duration: string;
  unit: "minutos" | "horas" | "días";
  grace: string;
  milestones: { name: string; criteria: string }[];
  staking: boolean;
  tranches: boolean;
};

const KEY = "vested-rewards.draft";
const text = (v: unknown, max: number, fallback = "") => (typeof v === "string" ? v.slice(0, max) : fallback);

export function loadDraft(storage: Storage = localStorage): Draft | null {
  try {
    const raw = JSON.parse(storage.getItem(KEY) ?? "null") as Partial<Draft> | null;
    if (!raw || typeof raw !== "object") return null;
    const milestones = Array.isArray(raw.milestones)
      ? raw.milestones.slice(0, 12).map((m) => ({ name: text(m?.name, 60), criteria: text(m?.criteria, 240) }))
      : [];
    const verifiers = Array.isArray(raw.verifiers) ? raw.verifiers.slice(0, 5).map((v) => text(v, 120)) : [];
    return {
      template: raw.template === "inheritance" ? "inheritance" : "campaign",
      title: text(raw.title, 80),
      claimant: text(raw.claimant, 120),
      verifiers: verifiers.length ? verifiers : [""],
      threshold: text(raw.threshold, 3, "2"),
      ada: text(raw.ada, 20, "100"),
      duration: text(raw.duration, 10, "30"),
      unit: raw.unit === "horas" || raw.unit === "días" ? raw.unit : "minutos",
      grace: text(raw.grace, 10, "10"),
      milestones: milestones.length ? milestones : [{ name: "", criteria: "" }],
      staking: raw.staking !== false,
      tranches: raw.tranches === true,
    };
  } catch {
    return null;
  }
}

export function saveDraft(draft: Draft, storage: Storage = localStorage): void {
  try {
    storage.setItem(KEY, JSON.stringify(draft));
  } catch {
    // Full or blocked storage: the form still works, it just forgets on reload.
  }
}

export function clearDraft(storage: Storage = localStorage): void {
  try {
    storage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
}
