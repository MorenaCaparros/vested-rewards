import { describe, expect, it } from "vitest";

import { NO_ANSWER, readOrFail } from "./reliable";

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
