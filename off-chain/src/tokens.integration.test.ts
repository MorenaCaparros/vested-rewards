import { ForgeScript, mint, resolveScriptHash, stringToHex } from "@meshsdk/core";
import { describe, expect, it } from "vitest";

import { hasBundledBlueprint } from "./contract.js";
import { indexerUrl, testkit, wait } from "./devnet.testkit.js";
import { waitUntil } from "./node.js";
import { holdingOf } from "./vested.js";

// A deal that locks a fungible token and an NFT along with the ada: claimed in
// part, then whole. The ledger checks the minimum ada of every output.
(indexerUrl !== "" && hasBundledBlueprint() ? describe : describe.skip)(
  "Vesting tokens and an NFT on a Yaci devnet",
  () => {
    const { provider, send, campaign, terms: makeTerms } = testkit();

    it("releases tokens over time and the NFT only at the end", async () => {
      const { owner, participant, params } = await campaign(0);
      const script = ForgeScript.withOneSignature(owner.address);
      const policyId = resolveScriptHash(script);
      const coin = { policyId, assetName: stringToHex("coin"), total: 1_000n };
      const nft = { policyId, assetName: stringToHex("art"), total: 1n };
      await send(
        await owner.builder().build(
          [mint.native({ script, assets: { [coin.assetName]: coin.total, [nft.assetName]: 1n } })],
          { payer: owner.wallet },
        ),
      );
      await send(await owner.rewards.registerGate(params));
      const terms = { ...makeTerms(60_000, 600_000, 10_000_000n), tokens: [coin, nft] };
      await send(await owner.rewards.lock(params, terms));

      const condition = (await participant.rewards.findConditionUtxo(params))!;
      const [locked] = await participant.rewards.findVestingUtxos(params, terms);
      expect(holdingOf(locked!, coin)).toBe(1_000n);
      await send(await participant.rewards.claim(params, terms, locked!, condition, Date.now() - 5_000));
      const [rest] = await participant.rewards.findVestingUtxos(params, terms);
      expect(holdingOf(rest!, coin)).toBeGreaterThan(0n);
      expect(holdingOf(rest!, coin)).toBeLessThan(1_000n);
      expect(holdingOf(rest!, nft)).toBe(1n);

      await waitUntil(provider, terms.endTime + 5_000);
      await wait(3_000);
      await send(await participant.rewards.claim(params, terms, rest!, condition, Date.now() - 3_000));
      expect(await participant.rewards.findVestingUtxos(params, terms)).toEqual([]);
    }, 600_000);
  },
);
