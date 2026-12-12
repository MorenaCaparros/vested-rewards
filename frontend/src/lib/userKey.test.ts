import { describe, expect, it } from "vitest";

import { forgetKey, isValidKey, savedKey, saveKey } from "./userKey";

const memory = (): Storage => {
  const data = new Map<string, string>();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  } as Storage;
};

describe("pasted provider key", () => {
  it("accepts a plain host name and nothing that could change the server", () => {
    expect(isValidKey("abc123def456")).toBe(true);
    for (const bad of ["", "a.b", "evil.com/", "a b", "x@y", "a/b", "-abc", "https://x", "a".repeat(64)]) {
      expect(isValidKey(bad)).toBe(false);
    }
  });

  it("saves, reads back and forgets", () => {
    const storage = memory();
    expect(savedKey(storage)).toBe("");
    saveKey(" abc123 ", storage);
    expect(savedKey(storage)).toBe("abc123");
    forgetKey(storage);
    expect(savedKey(storage)).toBe("");
  });

  it("ignores a stored value that is not valid", () => {
    const storage = memory();
    storage.setItem("vested-rewards.provider-key", "evil.com/x");
    expect(savedKey(storage)).toBe("");
    expect(() => saveKey("evil.com/x", storage)).toThrow();
  });
});
