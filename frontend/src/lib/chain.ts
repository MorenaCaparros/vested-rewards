import {
  BlockfrostProvider,
  BrowserWallet,
  deserializeAddress,
  KoiosProvider,
  type BuiltTx,
} from "@meshsdk/core";
import { VestedRewards, type VestedProvider } from "@offchain/vested";

import { cached } from "./cache";
import { t } from "./i18n";
import { savedKey } from "./userKey";

export type NetworkName = "preprod" | "preview";

export const NETWORK: NetworkName =
  import.meta.env.VITE_NETWORK === "preview" ? "preview" : "preprod";

/** Koios through the dev server's proxy (see vite.config.ts). The token is optional. */
const koiosProvider = (token: string) =>
  // Mesh's types list the URL form without a token, though it accepts one.
  new KoiosProvider(`${location.origin}/koios/api/v1` as never, token);

function configuredProvider(): VestedProvider | null {
  const url = (import.meta.env.VITE_BLOCKFROST_URL ?? "").trim();
  const projectId = (import.meta.env.VITE_BLOCKFROST_PROJECT_ID ?? "").trim();
  const koios = (import.meta.env.VITE_KOIOS_TOKEN ?? "").trim();
  const demeter = (import.meta.env.VITE_DEMETER_API_KEY ?? "").trim();
  // The one-line switch to the fallback. Koios also answers without a token.
  if (import.meta.env.VITE_DATA_PROVIDER === "koios") {
    return koiosProvider(koios);
  }
  // A Blockfrost-compatible URL (such as a Demeter endpoint) wins.
  if (url !== "") return new BlockfrostProvider(url);
  // Demeter's Blockfrost-compatible API takes the key in the hostname.
  if (demeter !== "") {
    return new BlockfrostProvider(
      `https://${demeter}.cardano-${NETWORK}.blockfrost-m1.demeter.run/api/v0`,
    );
  }
  if (projectId !== "") return new BlockfrostProvider(projectId);
  if (koios !== "") return koiosProvider(koios);
  // A key pasted on the published page.
  const pasted = savedKey();
  if (pasted !== "") {
    return new BlockfrostProvider(`https://${pasted}.cardano-${NETWORK}.blockfrost-m1.demeter.run/api/v0`);
  }
  return null;
}

let clearCache = () => {};

/** Forget shared answers, so the next read goes to the chain. */
export const refreshFromChain = () => clearCache();

/** The configured chain provider, or null when no key is set in .env.local. */
export function createProvider(): VestedProvider | null {
  const provider = configuredProvider();
  if (provider === null) return null;
  const read = cached(provider.fetchAddressUTxOs.bind(provider), 30_000);
  provider.fetchAddressUTxOs = read;
  clearCache = read.clear;
  return provider;
}

/** A request that throws when the provider is not answering (see reliable.ts). */
export function probe(provider: VestedProvider, address: string): () => Promise<unknown> {
  const api = provider as unknown as { get(path: string): Promise<unknown> };
  const path = provider instanceof KoiosProvider ? "tip" : `addresses/${address}/utxos?count=1`;
  return () => api.get(path);
}

export type Session = {
  wallet: BrowserWallet;
  walletName: string;
  address: string;
  keyHash: string;
  provider: VestedProvider;
  rewards: VestedRewards;
};

export async function connect(walletName: string, provider: VestedProvider): Promise<Session> {
  const wallet = await BrowserWallet.enable(walletName);
  if ((await wallet.getNetworkId()) !== 0) {
    throw new Error(t("La wallet está en mainnet. Cambiala a una testnet (preprod).", "The wallet is on mainnet. Switch it to a testnet (preprod)."));
  }
  const address = await wallet.getChangeAddress();
  return {
    wallet,
    walletName,
    address,
    keyHash: deserializeAddress(address).pubKeyHash,
    provider,
    rewards: new VestedRewards({ provider, network: NETWORK, networkId: 0, wallet }),
  };
}

/** An address a person typed that cannot be used; its message says why. */
export class AddressProblem extends Error {}

/** Key hash of a testnet payment address typed by a person. */
export function keyHashOf(address: string): string {
  const clean = address.trim();
  if (!clean.startsWith("addr_test1")) {
    throw new AddressProblem(t("Tiene que ser una dirección de testnet (empieza con addr_test1).", "It must be a testnet address (it starts with addr_test1)."));
  }
  const { pubKeyHash } = deserializeAddress(clean);
  if (!pubKeyHash) throw new AddressProblem(t("Esa dirección es de un script, no de una wallet.", "That address belongs to a script, not a wallet."));
  return pubKeyHash;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Sign with the connected wallet, submit, and wait until the chain has it. */
export async function send(
  session: Session,
  built: BuiltTx,
  onSubmitted?: (txHash: string) => void,
): Promise<string> {
  // The wallet may have been switched since it connected.
  if ((await session.wallet.getNetworkId()) !== 0) {
    throw new Error(t("La wallet está en mainnet. Cambiala a preprod.", "The wallet is on mainnet. Switch it to preprod."));
  }
  // A co-signed attestation arrives with every signature already on it.
  if (built.missing.length > 0) await built.sign();
  await built.submit();
  onSubmitted?.(built.txHash);
  const deadline = Date.now() + 5 * 60_000;
  while (Date.now() < deadline) {
    try {
      if ((await session.provider.fetchUTxOs(built.txHash)).length > 0) {
        // Give the wallet extension a moment to see its new UTxOs.
        await wait(5000);
        refreshFromChain();
        return built.txHash;
      }
    } catch {
      // not indexed yet
    }
    await wait(4000);
  }
  throw new Error(t(`La transacción ${built.txHash} se envió pero todavía no se confirma.`, `Transaction ${built.txHash} was sent but is not confirmed yet.`));
}

export const explorerUrl = (txHash: string) =>
  `https://${NETWORK}.cardanoscan.io/transaction/${txHash}`;
