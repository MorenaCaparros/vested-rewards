import { describe, expect, it } from "vitest";

import { friendly } from "./friendly";

describe("error messages", () => {
  it("explain what to do for the usual failures", () => {
    expect(friendly(new Error("user declined to sign tx"))).toMatch(/Cancelaste/);
    expect(friendly({ code: 2, info: "User rejected" })).toMatch(/Cancelaste/);
    expect(friendly(new Error("No collateral found"))).toMatch(/colateral/);
  });

  it("keep unknown errors as they are", () => {
    expect(friendly(new Error("algo raro"))).toBe("algo raro");
  });
});
