import { describe, expect, it } from "vitest";

import { clearDraft, loadDraft, saveDraft, type Draft } from "./draft";

const memory = (): Storage => {
  const data = new Map<string, string>();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  } as Storage;
};

const draft: Draft = {
  template: "campaign", title: "Beca", claimant: "addr_test1abc", verifiers: ["addr_test1xyz"], threshold: "2",
  ada: "30", duration: "10", unit: "minutos", grace: "10",
  milestones: [{ name: "Uno", criteria: "algo" }, { name: "Dos", criteria: "" }], staking: true, tranches: true,
};

describe("form draft", () => {
  it("comes back as it was saved, and goes away when cleared", () => {
    const storage = memory();
    expect(loadDraft(storage)).toBeNull();
    saveDraft(draft, storage);
    expect(loadDraft(storage)).toEqual(draft);
    clearDraft(storage);
    expect(loadDraft(storage)).toBeNull();
  });

  it("ignores damaged contents instead of breaking the form", () => {
    const storage = memory();
    storage.setItem("vested-rewards.draft", "{not json");
    expect(loadDraft(storage)).toBeNull();
    storage.setItem("vested-rewards.draft", JSON.stringify({ milestones: "x", unit: 7, ada: 5 }));
    expect(loadDraft(storage)).toMatchObject({ ada: "100", unit: "minutos", milestones: [{ name: "", criteria: "" }] });
  });
});
