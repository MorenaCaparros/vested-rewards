// The service fee: paid once, when a deal is locked, as one more output of the same
// transaction (so still three signatures). It is not enforced by the contracts, which
// stay open: whoever uses the libraries directly does not pay it. Small deals are free.

import type { ServiceFee } from "@offchain/vested";

export const FEE_RATE_BPS = 50n; // 0.5 %
export const FEE_MIN = 2_000_000n; // 2 ada
export const FEE_FREE_BELOW = 100_000_000n; // 100 ada

/** What the service charges for locking `lovelace`; 0 under the free threshold. */
export function feeFor(lovelace: bigint): bigint {
  if (lovelace < FEE_FREE_BELOW) return 0n;
  const rate = (lovelace * FEE_RATE_BPS) / 10_000n;
  return rate > FEE_MIN ? rate : FEE_MIN;
}

const clean = (value: string | undefined) => (value ?? "").trim();

/** The address that receives the fee, from the build. Without one nothing is charged. */
export const feeAddress = clean(import.meta.env.VITE_FEE_ADDRESS);

/** The fee to add to a lock, or undefined when there is none to charge. */
export function serviceFee(lovelace: bigint, address: string = feeAddress): ServiceFee | undefined {
  const amount = feeFor(lovelace);
  return address && amount > 0n ? { address, lovelace: amount } : undefined;
}
