import {
  BlockfrostProvider,
  BrowserWallet,
  deserializeAddress,
  KoiosProvider,
  type BuiltTx,
} from "@meshsdk/core";
import { VestedRewards, type VestedProvider } from "@offchain/vested";

export type NetworkName = "preprod" | "preview";

export const NETWORK: NetworkName =
  import.meta.env.VITE_NETWORK === "preview" ? "preview" : "preprod";

/** The configured chain provider, or null when no key is set in .env.local. */
export function createProvider(): VestedProvider | null {
  const url = (import.meta.env.VITE_BLOCKFROST_URL ?? "").trim();
  const projectId = (import.meta.env.VITE_BLOCKFROST_PROJECT_ID ?? "").trim();
  const koios = (import.meta.env.VITE_KOIOS_TOKEN ?? "").trim();
  const demeter = (import.meta.env.VITE_DEMETER_API_KEY ?? "").trim();
  // A Blockfrost-compatible URL (such as a Demeter endpoint) wins.
  if (url !== "") return new BlockfrostProvider(url);
  // Demeter's Blockfrost-compatible API takes the key in the hostname.
  if (demeter !== "") {
    return new BlockfrostProvider(
      `https://${demeter}.cardano-${NETWORK}.blockfrost-m1.demeter.run/api/v0`,
    );
  }
  if (projectId !== "") return new BlockfrostProvider(projectId);
  if (koios !== "") return new KoiosProvider(NETWORK, koios);
  return null;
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
    throw new Error("La wallet está en mainnet. Cambiala a una testnet (preprod).");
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

/** Key hash of a testnet payment address typed by a person. */
export function keyHashOf(address: string): string {
  const clean = address.trim();
  if (!clean.startsWith("addr_test1")) {
    throw new Error("Tiene que ser una dirección de testnet (empieza con addr_test1).");
  }
  const { pubKeyHash } = deserializeAddress(clean);
  if (!pubKeyHash) throw new Error("Esa dirección es de un script, no de una wallet.");
  return pubKeyHash;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Sign with the connected wallet, submit, and wait until the chain has it. */
export async function send(session: Session, built: BuiltTx): Promise<string> {
  await built.sign();
  await built.submit();
  const deadline = Date.now() + 5 * 60_000;
  while (Date.now() < deadline) {
    try {
      if ((await session.provider.fetchUTxOs(built.txHash)).length > 0) {
        // Give the wallet extension a moment to see its new UTxOs.
        await wait(5000);
        return built.txHash;
      }
    } catch {
      // not indexed yet
    }
    await wait(4000);
  }
  throw new Error(`La transacción ${built.txHash} se envió pero todavía no se confirma.`);
}

export const explorerUrl = (txHash: string) =>
  `https://${NETWORK}.cardanoscan.io/transaction/${txHash}`;
