import { describe, expect, it } from "vitest";

import { hasBundledBlueprint } from "./contract.js";
import { indexerUrl, testkit } from "./devnet.testkit.js";

// The service fee is one more output of the locking transaction: the project's address
// receives exactly that, and the vesting keeps the whole amount.
(indexerUrl !== "" && hasBundledBlueprint() ? describe : describe.skip)(
  "The service fee on a Yaci devnet",
  () => {
    const { actor, send, balance, campaign, terms: makeTerms } = testkit();

    it("pays the project address once and leaves the locked funds whole", async () => {
      const { owner, participant, params } = await campaign(1);
      const project = await actor();
      await send(await owner.rewards.registerGate(params));
      const terms = makeTerms(60_000, 120_000, 200_000_000n);
      const fee = 2_000_000n;

      const before = await balance(project.address);
      await send(await owner.rewards.lock(params, terms, { address: project.address, lovelace: fee }));

      expect((await balance(project.address)) - before).toBe(fee);
      const locked = await participant.rewards.findVestingUtxos(params, terms);
      expect(locked).toHaveLength(1);
      const lovelace = locked[0]!.output.amount.find((a) => a.unit === "lovelace")!.quantity;
      expect(BigInt(lovelace)).toBe(terms.lovelace);
    }, 300_000);
  },
);
