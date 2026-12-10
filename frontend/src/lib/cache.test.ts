import { describe, expect, it } from "vitest";

import { cached } from "./cache";

const counter = (answer: (call: number) => number[]) => {
  let calls = 0;
  return { read: async (_address: string) => answer(++calls), calls: () => calls };
};

describe("shared reads", () => {
  it("asks once for the same address until the answer expires", async () => {
    let time = 0;
    const source = counter((n) => [n]);
    const read = cached(source.read, 100, () => time);
    await Promise.all([read("a"), read("a")]);
    expect(source.calls()).toBe(1);
    time = 100;
    await expect(read("a")).resolves.toEqual([2]);
  });

  it("never keeps an empty answer", async () => {
    const source = counter((n) => (n === 1 ? [] : [n]));
    const read = cached(source.read, 100, () => 0);
    await expect(read("a")).resolves.toEqual([]);
    await expect(read("a")).resolves.toEqual([2]);
  });

  it("forgets everything when cleared", async () => {
    const source = counter((n) => [n]);
    const read = cached(source.read, 100, () => 0);
    await read("a");
    read.clear();
    await expect(read("a")).resolves.toEqual([2]);
  });
});
