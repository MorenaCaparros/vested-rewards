import { describe, expect, it } from "vitest";

import { hasBundledBlueprint } from "./contract.js";
import { indexerUrl, testkit, wait } from "./devnet.testkit.js";
import type { VestedParams } from "./vested.js";

// Partial payment per milestone with no new validator: several gates read the
// same condition, the k-th one opening at k milestones, each over its own share.
(indexerUrl !== "" && hasBundledBlueprint() ? describe : describe.skip)(
  "Paying a campaign in tranches on a Yaci devnet",
  () => {
    const { send, campaign, terms: makeTerms } = testkit();

    it("each milestone opens its own share and no other", async () => {
      const { owner, verifier, participant, params } = await campaign(0);
      const tranche = (required: number): VestedParams => ({
        ...params,
        rule: { kind: "milestones", required },
      });
      const [first, second] = [tranche(1), tranche(2)];
      const scripts = [first, second].map((p) => owner.rewards.getScripts(p));
      expect(scripts[0]!.gateHash).not.toBe(scripts[1]!.gateHash);
      expect(scripts[0]!.conditionAddress).toBe(scripts[1]!.conditionAddress);
      expect(scripts[0]!.nftUnit).toBe(scripts[1]!.nftUnit);

      // Already vested in full, so only the gates decide.
      const terms = makeTerms(-5_000, 600_000, 30_000_000n);
      for (const p of [first, second]) {
        await send(await owner.rewards.registerGate(p));
        await send(await owner.rewards.lock(p, terms));
      }

      const claim = async (p: VestedParams) => {
        const condition = (await participant.rewards.findConditionUtxo(p))!;
        const [locked] = await participant.rewards.findVestingUtxos(p, terms);
        await send(await participant.rewards.claim(p, terms, locked!, condition, Date.now() - 3_000));
      };
      const attest = async (count: number) => {
        const condition = (await verifier.rewards.findConditionUtxo(params))!;
        await send(
          await verifier.rewards.updateCondition(
            params, condition, { kind: "attested", count }, { untilMs: Date.now() + 300_000 },
          ),
        );
        await wait(2_000);
      };

      await expect(claim(first)).rejects.toThrow();
      await attest(1);
      await expect(claim(second)).rejects.toThrow();
      await claim(first);
      expect(await participant.rewards.findVestingUtxos(first, terms)).toEqual([]);
      expect(await participant.rewards.findVestingUtxos(second, terms)).toHaveLength(1);
      await attest(2);
      await claim(second);
      expect(await participant.rewards.findVestingUtxos(second, terms)).toEqual([]);
    }, 600_000);
  },
);
