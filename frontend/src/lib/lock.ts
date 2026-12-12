// The last two steps of creating a deal, shared by the form and by the card
// that finishes a creation that stopped half way.

import { isAlreadyRegistered, tranchesOf } from "@offchain/vested";

import { send, type Session } from "./chain";
import { dealId, setPendingLock, type Deal } from "./deal";

export async function registerAndLock(session: Session, deal: Deal, log: (line: string) => void) {
  const id = dealId(deal);
  const split = deal.tranches ? tranchesOf(deal.params, deal.terms) : null;
  log("2 de 3 · Registrando el portón (2 ADA de depósito por cada uno)…");
  try {
    await send(session, split
      ? await session.rewards.registerGates(split.map((t) => t.params))
      : await session.rewards.registerGate(deal.params));
  } catch (error) {
    // Someone else may have registered it; the lock can go ahead.
    if (!isAlreadyRegistered(error)) throw error;
  }
  log("3 de 3 · Bloqueando los fondos…");
  const hash = await send(
    session,
    split
      ? await session.rewards.lockMany(split)
      : await session.rewards.lock(deal.params, deal.terms),
    (submitted) => setPendingLock(id, submitted),
  );
  setPendingLock(id, null);
  return hash;
}
