import { existsSync } from "node:fs";

import { config as loadDotenv } from "dotenv";
import { deserializeAddress, MeshWallet, YaciProvider } from "@meshsdk/core";
import type { BuiltTx, UTxO } from "@meshsdk/core";
import { describe, expect, it } from "vitest";

import { hasBundledBlueprint } from "./contract.js";
import { resolveNetwork, waitForTx } from "./node.js";
import { VestedRewards, type VestedParams, type VestingTerms } from "./vested.js";

// End-to-end test of the conditional vesting gate on a real local devnet
// (Yaci DevKit): the gate, the condition UTxO and the contracts-library linear
// vesting working together. It runs only when a devnet is live (INDEXER_URL)
// and the on-chain blueprint is built; otherwise it skips, so `just test`
// stays green without a devnet.

for (const path of ["../.env", ".env.local", ".env"]) {
  if (existsSync(path)) loadDotenv({ path, override: false });
}

const indexerUrl = (process.env.INDEXER_URL ?? "").trim();
const adminUrl = (process.env.YACI_ADMIN_URL ?? "http://localhost:10000").trim();
const canRun = indexerUrl !== "" && hasBundledBlueprint();

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function poll<T>(
  fn: () => Promise<T>,
  ok: (v: T) => boolean,
  tries = 60,
  ms = 1000,
): Promise<T> {
  let last!: T;
  for (let i = 0; i < tries; i++) {
    last = await fn();
    if (ok(last)) return last;
    await wait(ms);
  }
  throw new Error("timed out waiting for the devnet to reach the expected state");
}

(canRun ? describe : describe.skip)("Conditional vesting gate on a Yaci devnet", () => {
  const provider = new YaciProvider(indexerUrl, adminUrl);

  async function actor(name: string) {
    const brewed = MeshWallet.brew();
    const words = Array.isArray(brewed) ? brewed : String(brewed).split(" ");
    const wallet = new MeshWallet({
      networkId: 0,
      fetcher: provider,
      submitter: provider,
      key: { type: "mnemonic", words },
    });
    await wallet.init();
    const address = await wallet.getChangeAddress();
    // Yaci's topup amount is in ADA. A small UTxO serves as collateral.
    await provider.addressTopup(address, "10");
    await provider.addressTopup(address, "10000");
    await provider.addressTopup(address, "10000");
    await poll(
      () => provider.fetchAddressUTxOs(address),
      (utxos) => utxos.length >= 3,
    );
    const network = await resolveNetwork(
      {
        network: "preview",
        networkId: 0,
        provider: { kind: "yaci", url: indexerUrl, adminUrl },
        mnemonic: words,
      },
      provider,
    );
    const rewards = new VestedRewards({ provider, network, networkId: 0, wallet });
    const keyHash = deserializeAddress(address).pubKeyHash;
    return { name, wallet, address, keyHash, rewards };
  }

  async function send(built: BuiltTx, address?: string): Promise<string> {
    await built.sign();
    await built.submit();
    await waitForTx(provider, built.txHash, address);
    return built.txHash;
  }

  const lovelaceAt = async (address: string) =>
    (await provider.fetchAddressUTxOs(address)).reduce(
      (sum, u) =>
        sum + BigInt(u.output.amount.find((a) => a.unit === "lovelace")?.quantity ?? "0"),
      0n,
    );

  async function vestingUtxo(
    rewards: VestedRewards,
    params: VestedParams,
    terms: VestingTerms,
  ): Promise<UTxO> {
    const found = await poll(
      () => rewards.findVestingUtxos(params, terms),
      (u) => u.length > 0,
    );
    return found[0]!;
  }

  it("a rewards campaign pays only after the verifier attests the milestone", async () => {
    const owner = await actor("owner");
    const verifier = await actor("verifier");
    const participant = await actor("participant");

    const seed = await verifier.rewards.selectSeed();
    const params: VestedParams = {
      seed,
      nftName: "milestones",
      authority: verifier.keyHash,
      claimant: participant.keyHash,
      locker: owner.keyHash,
      rule: { kind: "milestones", required: 1 },
    };
    const scripts = owner.rewards.getScripts(params);

    // 1. The verifier creates the condition: zero milestones attested.
    await send(
      await verifier.rewards.createCondition(params, { kind: "attested", count: 0 }),
      scripts.conditionAddress,
    );
    // 2. The owner registers the gate and locks 100 ADA that vest over 60 s.
    await send(await owner.rewards.registerGate(params));
    const now = Date.now();
    const terms: VestingTerms = {
      lovelace: 100_000_000n,
      startTime: now,
      endTime: now + 60_000,
      recoveryTime: now + 90_000,
    };
    await send(await owner.rewards.lock(params, terms), scripts.vestingAddress);

    const locked = await vestingUtxo(participant.rewards, params, terms);
    const condition0 = await participant.rewards.findConditionUtxo(params);
    expect(condition0, "the condition UTxO should exist").toBeDefined();
    await wait(20_000); // let some of it vest

    // Nothing attested yet: the gate refuses the claim.
    await expect(
      participant.rewards.claim(params, terms, locked, condition0!, Date.now() - 2_000),
    ).rejects.toThrow();

    // 3. The verifier attests the first milestone.
    await send(
      await verifier.rewards.updateCondition(
        params,
        condition0!,
        { kind: "attested", count: 1 },
        { untilMs: Date.now() + 300_000 },
      ),
      scripts.conditionAddress,
    );
    const condition1 = await poll(
      () => participant.rewards.findConditionUtxo(params),
      (u) => u !== undefined && u.input.txHash !== condition0!.input.txHash,
    );

    // 4. Now the participant can claim what has vested so far.
    const before = await lovelaceAt(participant.address);
    const claimTx = await send(
      await participant.rewards.claim(params, terms, locked, condition1!, Date.now() - 2_000),
    );
    expect(claimTx).toMatch(/^[0-9a-f]{64}$/);
    expect(await lovelaceAt(participant.address)).toBeGreaterThan(before);

    // 5. A different wallet cannot claim, even with the milestone attested. The
    // transaction can be built (it names the participant as required signer),
    // but the network refuses it: the participant's signature is missing.
    const stranger = await actor("stranger");
    const rest = await vestingUtxo(participant.rewards, params, terms);
    await expect(
      (async () => {
        const attempt = await stranger.rewards.claim(
          params,
          terms,
          rest,
          condition1!,
          Date.now() - 2_000,
        );
        await attempt.sign();
        await attempt.submit();
      })(),
    ).rejects.toThrow();
  }, 900_000);

  it("an inheritance opens only after the owner stops checking in", async () => {
    const owner = await actor("owner");
    const heir = await actor("heir");

    const seed = await owner.rewards.selectSeed();
    const graceMs = 30_000;
    const params: VestedParams = {
      seed,
      nftName: "checkin",
      authority: owner.keyHash,
      claimant: heir.keyHash,
      locker: owner.keyHash,
      rule: { kind: "inactivity", graceMs },
    };
    const scripts = owner.rewards.getScripts(params);

    await send(
      await owner.rewards.createCondition(params, {
        kind: "heartbeat",
        lastCheckin: Date.now(),
      }),
      scripts.conditionAddress,
    );
    await send(await owner.rewards.registerGate(params));
    const now = Date.now();
    const terms: VestingTerms = {
      lovelace: 100_000_000n,
      startTime: now,
      endTime: now + 600_000,
      recoveryTime: now + 900_000,
    };
    await send(await owner.rewards.lock(params, terms), scripts.vestingAddress);

    const locked = await vestingUtxo(heir.rewards, params, terms);
    const condition0 = (await heir.rewards.findConditionUtxo(params))!;

    // The owner checked in a moment ago: the heir has to wait.
    await expect(
      heir.rewards.claim(params, terms, locked, condition0, Date.now() - 2_000),
    ).rejects.toThrow();

    // Once the grace period has passed with no check-in, the heir can claim.
    await wait(graceMs + 15_000);
    const before = await lovelaceAt(heir.address);
    await send(await heir.rewards.claim(params, terms, locked, condition0, Date.now() - 2_000));
    expect(await lovelaceAt(heir.address)).toBeGreaterThan(before);

    // The owner comes back and checks in: the gate closes again.
    await send(
      await owner.rewards.updateCondition(
        params,
        condition0,
        { kind: "heartbeat", lastCheckin: Date.now() },
        { untilMs: Date.now() + 300_000 },
      ),
      scripts.conditionAddress,
    );
    const condition1 = await poll(
      () => heir.rewards.findConditionUtxo(params),
      (u) => u !== undefined && u.input.txHash !== condition0.input.txHash,
    );
    const rest = await vestingUtxo(heir.rewards, params, terms);
    await expect(
      heir.rewards.claim(params, terms, rest, condition1!, Date.now() - 2_000),
    ).rejects.toThrow();
  }, 900_000);
});
