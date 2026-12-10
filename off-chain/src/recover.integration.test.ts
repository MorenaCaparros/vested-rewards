import { describe, expect, it } from "vitest";

import { hasBundledBlueprint } from "./contract.js";
import { indexerUrl, testkit, wait } from "./devnet.testkit.js";
import { waitUntil } from "./node.js";
import { isAlreadyRegistered } from "./vested.js";

// The locker takes back what was never claimed, after `recoveryTime`.
(indexerUrl !== "" && hasBundledBlueprint() ? describe : describe.skip)(
  "Recovering the remainder on a Yaci devnet",
  () => {
    const { provider, send, balance, campaign, terms: makeTerms } = testkit();

    it("only the locker recovers, only after recoveryTime, and takes the whole remainder", async () => {
      const { owner, participant, params } = await campaign(0);
      await send(await owner.rewards.registerGate(params));
      // Finishing a half-made deal must recognise a gate that is already registered.
      const again = await (async () => {
        await send(await owner.rewards.registerGate(params));
      })().then(() => undefined, (error: unknown) => error);
      expect(again).toBeDefined();
      expect(isAlreadyRegistered(again), String(again)).toBe(true);
      const terms = makeTerms(60_000, 90_000);
      await send(await owner.rewards.lock(params, terms));

      // The participant takes part of it first.
      const condition = (await participant.rewards.findConditionUtxo(params))!;
      const [locked] = await participant.rewards.findVestingUtxos(params, terms);
      await send(await participant.rewards.claim(params, terms, locked!, condition, Date.now() - 5_000));
      const [rest] = await owner.rewards.findVestingUtxos(params, terms);
      const remainder = BigInt(rest!.output.amount[0]!.quantity);
      expect(remainder).toBeGreaterThan(0n);
      expect(remainder).toBeLessThan(terms.lovelace);

      // Too early: the library refuses to build it.
      await expect(
        owner.rewards.recover(params, terms, rest!, Date.now() - 2_000),
      ).rejects.toThrow(/before recoveryTime/);

      await waitUntil(provider, terms.recoveryTime + 5_000);
      await wait(3_000);

      // Someone else cannot take it: the locker's signature is missing.
      await expect(
        (async () => {
          const attempt = await participant.rewards.recover(params, terms, rest!, Date.now() - 3_000);
          await attempt.sign();
          await attempt.submit();
        })(),
      ).rejects.toThrow();

      const before = await balance(owner.address);
      await send(await owner.rewards.recover(params, terms, rest!, Date.now() - 3_000));
      const gained = (await balance(owner.address)) - before;
      expect(gained).toBeGreaterThan(remainder - 2_000_000n); // minus the fee
      expect(gained).toBeLessThan(remainder);
      expect(await owner.rewards.findVestingUtxos(params, terms)).toEqual([]);
    }, 600_000);
  },
);
