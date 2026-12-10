import { output } from "@meshsdk/core";
import { describe, expect, it } from "vitest";

import { hasBundledBlueprint } from "./contract.js";
import { indexerUrl, testkit } from "./devnet.testkit.js";
import { conditionFromUtxo, type VestedParams } from "./vested.js";

// Two of three verifiers have to sign each attestation, each from their wallet.
(indexerUrl !== "" && hasBundledBlueprint() ? describe : describe.skip)(
  "A campaign with several verifiers on a Yaci devnet",
  () => {
    const { actor, send, terms: makeTerms } = testkit();

    it("needs two signatures to attest, and then pays the participant", async () => {
      const owner = await actor();
      const participant = await actor();
      const [ana, beto, caro] = [await actor(), await actor(), await actor()];
      const params: VestedParams = {
        seed: await owner.rewards.selectSeed(),
        nftName: "milestones",
        authority: ana.keyHash,
        claimant: participant.keyHash,
        locker: owner.keyHash,
        rule: { kind: "milestones", required: 1 },
        committee: { members: [ana.keyHash, beto.keyHash, caro.keyHash], threshold: 2 },
      };
      await send(await owner.rewards.createCondition(params, { kind: "attested", count: 0 }));
      await send(await owner.rewards.registerGate(params));
      const terms = makeTerms(600_000, 900_000);
      await send(await owner.rewards.lock(params, terms));

      const condition = (await ana.rewards.findConditionUtxo(params))!;
      const attest = (signers: string[], count = 1) =>
        ana.rewards.updateCondition(
          params, condition, { kind: "attested", count }, { untilMs: Date.now() + 5 * 60_000 }, signers,
        );

      // One signature is not enough, and a milestone cannot be skipped.
      await expect(attest([ana.keyHash])).rejects.toThrow();
      await expect(attest([ana.keyHash, caro.keyHash], 5)).rejects.toThrow();

      const started = await attest([ana.keyHash, caro.keyHash]);
      await started.sign();

      // The second verifier checks the code before signing it.
      const received = await caro.rewards.coSignAttestation(params, condition, started.partialTx);
      expect(received.missing).toEqual([]);
      await send(received);

      const updated = (await participant.rewards.findConditionUtxo(params))!;
      expect(conditionFromUtxo(updated)).toEqual({ kind: "attested", count: 1 });

      // The same code does not pass for the new state of the deal.
      await expect(
        caro.rewards.coSignAttestation(params, updated, started.partialTx),
      ).rejects.toThrow(/Refusing/);
      // Nor does a payment of the co-signer's money dressed up as an attestation.
      const drain = await caro.builder().build(
        [output({ address: ana.address, value: [{ unit: "lovelace", quantity: "5000000" }] })],
        { payer: caro.wallet },
      );
      await expect(
        caro.rewards.coSignAttestation(params, updated, drain.tx),
      ).rejects.toThrow(/funds from your wallet/);

      const [locked] = await participant.rewards.findVestingUtxos(params, terms);
      await send(
        await participant.rewards.claim(params, terms, locked!, updated, Date.now() - 5_000),
      );
    }, 600_000);
  },
);
