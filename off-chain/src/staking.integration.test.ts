import { deserializeAddress } from "@meshsdk/core";
import { describe, expect, it } from "vitest";

import { hasBundledBlueprint } from "./contract.js";
import { indexerUrl, testkit, wait } from "./devnet.testkit.js";
import { waitUntil } from "./node.js";

// Funds locked at an address that carries the funder's stake key: what stays
// after a claim keeps that key, and claiming and recovering work as before.
(indexerUrl !== "" && hasBundledBlueprint() ? describe : describe.skip)(
  "Locking with the funder's stake key on a Yaci devnet",
  () => {
    const { provider, send, campaign, terms: makeTerms } = testkit();

    it("keeps the stake key on the remainder, and lets the funder recover it", async () => {
      const { owner, participant, params: plain } = await campaign(0);
      const [reward] = await owner.wallet.getRewardAddresses();
      const stake = deserializeAddress(reward!).stakeCredentialHash;
      expect(stake).toMatch(/^[0-9a-f]{56}$/);
      const params = { ...plain, stake };
      const { vestingAddress } = owner.rewards.getScripts(params);
      expect(vestingAddress).not.toBe(owner.rewards.getScripts(plain).vestingAddress);
      expect(deserializeAddress(vestingAddress).stakeCredentialHash).toBe(stake);

      await send(await owner.rewards.registerGate(params));
      const terms = makeTerms(60_000, 90_000);
      await send(await owner.rewards.lock(params, terms));
      const condition = (await participant.rewards.findConditionUtxo(params))!;
      const [locked] = await participant.rewards.findVestingUtxos(params, terms);
      expect(locked!.output.address).toBe(vestingAddress);
      await send(await participant.rewards.claim(params, terms, locked!, condition, Date.now() - 5_000));
      const [rest] = await participant.rewards.findVestingUtxos(params, terms);
      expect(rest!.output.address).toBe(vestingAddress);

      await waitUntil(provider, terms.recoveryTime + 5_000);
      await wait(3_000);
      await send(await owner.rewards.recover(params, terms, rest!, Date.now() - 3_000));
      expect(await owner.rewards.findVestingUtxos(params, terms)).toEqual([]);
    }, 600_000);
  },
);
