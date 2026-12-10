import { describe, expect, it } from "vitest";

import { inTurn, NO_ANSWER, readOrFail } from "./reliable";

const failure = (status: number) => async () => {
  throw JSON.stringify({ data: "", status });
};

describe("reading an address", () => {
  it("returns what it finds without probing", async () => {
    await expect(readOrFail(async () => [1], failure(429), [])).resolves.toEqual([1]);
  });

  it("does not take a rate limit for an empty address", async () => {
    await expect(readOrFail(async () => [], failure(429), [0, 0])).rejects.toThrow(NO_ANSWER);
  });

  it("believes empty when the provider says there is nothing", async () => {
    await expect(readOrFail(async () => [], failure(404), [])).resolves.toEqual([]);
  });

  it("recovers once the provider answers again", async () => {
    let calls = 0;
    const read = async () => (++calls < 2 ? [] : [calls]);
    await expect(readOrFail(read, async () => "ok", [])).resolves.toEqual([2]);
  });
});

describe("taking turns", () => {
  it("starts a task only after the previous one, even if it failed", async () => {
    const log: string[] = [];
    const first = inTurn(async () => {
      await new Promise((r) => setTimeout(r, 5));
      log.push("first");
      throw new Error("no");
    }, 0);
    const second = inTurn(async () => log.push("second"), 0);
    await expect(first).rejects.toThrow("no");
    await second;
    expect(log).toEqual(["first", "second"]);
  });
});
