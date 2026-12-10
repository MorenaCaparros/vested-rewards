// Shared helpers for the devnet integration tests.
import { deserializeAddress, MeshWallet, TxBuilder, YaciProvider } from "@meshsdk/core";
import type { BuiltTx } from "@meshsdk/core";

import { resolveNetwork, waitForTx } from "./node.js";
import { VestedRewards, type VestedParams, type VestingTerms } from "./vested.js";

export const indexerUrl = (process.env.INDEXER_URL ?? "").trim();
export const adminUrl = (process.env.YACI_ADMIN_URL ?? "http://localhost:10000").trim();
export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function testkit() {
  const provider = new YaciProvider(indexerUrl, adminUrl);

  async function actor() {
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
    await provider.addressTopup(address, "10");
    await provider.addressTopup(address, "10000");
    await provider.addressTopup(address, "10000");
    for (let i = 0; (await provider.fetchAddressUTxOs(address)).length < 3; i++) {
      if (i > 60) throw new Error("faucet timed out");
      await wait(1000);
    }
    const network = await resolveNetwork(
      { network: "preview", networkId: 0, provider: { kind: "yaci", url: indexerUrl, adminUrl }, mnemonic: words },
      provider,
    );
    const rewards = new VestedRewards({ provider, network, networkId: 0, wallet });
    const builder = () => new TxBuilder({ network, provider });
    const keyHash = deserializeAddress(address).pubKeyHash;
    return { wallet, address, keyHash, rewards, builder };
  }

  async function send(built: BuiltTx): Promise<string> {
    // A co-signed transaction arrives complete.
    if (built.missing.length > 0) await built.sign();
    await built.submit();
    await waitForTx(provider, built.txHash);
    await wait(2000); // let the address index catch up
    return built.txHash;
  }

  const balance = async (address: string) =>
    (await provider.fetchAddressUTxOs(address)).reduce(
      (sum, u) => sum + BigInt(u.output.amount.find((a) => a.unit === "lovelace")?.quantity ?? "0"),
      0n,
    );

  /** A rewards campaign with its condition created. `required: 0` leaves the gate open. */
  async function campaign(required = 0) {
    const owner = await actor();
    const verifier = await actor();
    const participant = await actor();
    const params: VestedParams = {
      seed: await verifier.rewards.selectSeed(),
      nftName: "milestones",
      authority: verifier.keyHash,
      claimant: participant.keyHash,
      locker: owner.keyHash,
      rule: { kind: "milestones", required },
    };
    await send(await verifier.rewards.createCondition(params, { kind: "attested", count: 0 }));
    return { owner, verifier, participant, params, scripts: owner.rewards.getScripts(params) };
  }

  const terms = (endIn: number, recoveryIn: number, lovelace = 100_000_000n): VestingTerms => {
    const now = Date.now();
    return { lovelace, startTime: now - 30_000, endTime: now + endIn, recoveryTime: now + recoveryIn };
  };

  return { provider, actor, send, balance, campaign, terms };
}
