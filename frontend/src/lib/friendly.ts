// Wallet and ledger errors, said so that a person knows what to do next.

const KNOWN: [RegExp, string][] = [
  [/account changed/i,
    "Cambiaste de cuenta en la wallet con la app abierta. Tocá «Reconectar» arriba a la derecha y probá de nuevo."],
  [/declin|refused to sign|user ?reject|cancell?ed/i,
    "Cancelaste la firma en la wallet. No se envió nada: podés intentarlo de nuevo."],
  [/collateral/i,
    "Tu wallet no tiene colateral. Configuralo en la wallet (alcanza con unos 5 ADA) y probá de nuevo."],
  [/insufficient|not enough|UTxO Balance Insufficient|InsufficientFunds/i,
    "No alcanzan los fondos de tu wallet para esta operación y su comisión."],
  [/BadInputs|ValueNotConserved|already been (spent|included)/i,
    "Los datos cambiaron mientras firmabas. Tocá «Actualizar» y probá de nuevo."],
  [/OutsideValidityInterval/i,
    "La firma llegó demasiado tarde. Volvé a intentar y firmá enseguida."],
];

/** A short message for the screen; unknown errors are shown as they came. */
export function friendly(error: unknown): string {
  const raw = error instanceof Error ? error.message : JSON.stringify(error);
  return KNOWN.find(([pattern]) => pattern.test(raw))?.[1] ?? raw;
}
