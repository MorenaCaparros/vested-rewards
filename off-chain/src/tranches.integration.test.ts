import { describe, expect, it } from "vitest";

import { hasBundledBlueprint } from "./contract.js";
import { indexerUrl, testkit, wait } from "./devnet.testkit.js";
import { tranchesOf, type Tranche } from "./vested.js";

// Partial payment per milestone with no new validator: several gates read the
// same condition, the k-th one opening at k milestones, each over its own share.
(indexerUrl !== "" && hasBundledBlueprint() ? describe : describe.skip)(
  "Paying a campaign in tranches on a Yaci devnet",
  () => {
    const { send, campaign, terms: makeTerms } = testkit();

    it("each milestone opens its own share and no other", async () => {
      const { owner, verifier, participant, params } = await campaign(0);
      // Already vested in full, so only the gates decide.
      const split = tranchesOf(
        { ...params, rule: { kind: "milestones", required: 2 } },
        makeTerms(-5_000, 600_000, 30_000_000n),
      );
      const [first, second] = split as [Tranche, Tranche];
      const scripts = split.map((t) => owner.rewards.getScripts(t.params));
      expect(scripts[0]!.gateHash).not.toBe(scripts[1]!.gateHash);
      expect(scripts[0]!.conditionAddress).toBe(scripts[1]!.conditionAddress);
      expect(scripts[0]!.nftUnit).toBe(scripts[1]!.nftUnit);

      // One transaction for all the gates and one for all the locks.
      await send(await owner.rewards.registerGates(split.map((t) => t.params)));
      await send(await owner.rewards.lockMany(split));

      const claim = async ({ params: p, terms }: Tranche) => {
        const condition = (await participant.rewards.findConditionUtxo(p))!;
        const [locked] = await participant.rewards.findVestingUtxos(p, terms);
        await send(await participant.rewards.claim(p, terms, locked!, condition, Date.now() - 3_000));
      };
      const attest = async (count: number) => {
        const condition = (await verifier.rewards.findConditionUtxo(params))!;
        await send(
          await verifier.rewards.updateCondition(
            params, condition, { kind: "attested", count }, { untilMs: Date.now() + 300_000 },
            undefined,
            `Entrega ${count}: https://example.org/informe-final-del-participante-${count}`,
          ),
        );
        await wait(2_000);
      };

      await expect(claim(first)).rejects.toThrow();
      await attest(1);
      await expect(claim(second)).rejects.toThrow();
      await claim(first);
      expect(await participant.rewards.findVestingUtxos(first.params, first.terms)).toEqual([]);
      expect(await participant.rewards.findVestingUtxos(second.params, second.terms)).toHaveLength(1);
      await attest(2);
      await claim(second);
      expect(await participant.rewards.findVestingUtxos(second.params, second.terms)).toEqual([]);
    }, 600_000);
  },
);
