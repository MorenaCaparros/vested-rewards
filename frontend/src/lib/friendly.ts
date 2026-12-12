// Wallet and ledger errors, said so that a person knows what to do next.

import { t } from "./i18n";

const known = (): [RegExp, string][] => [
  [/account changed/i,
    t("Cambiaste de cuenta en la wallet con la app abierta. Tocá «Reconectar» arriba a la derecha y probá de nuevo.",
      "You switched account in the wallet while the app was open. Tap “Reconnect” at the top right and try again.")],
  [/declin|refused to sign|user ?reject|cancell?ed/i,
    t("Cancelaste la firma en la wallet. No se envió nada: podés intentarlo de nuevo.",
      "You cancelled the signature in the wallet. Nothing was sent: you can try again.")],
  [/collateral/i,
    t("Tu wallet no tiene colateral. Configuralo en la wallet (alcanza con unos 5 ADA) y probá de nuevo.",
      "Your wallet has no collateral. Set it up in the wallet (about 5 ADA is enough) and try again.")],
  [/insufficient|not enough|UTxO Balance Insufficient|InsufficientFunds/i,
    t("No alcanzan los fondos de tu wallet para esta operación y su comisión.",
      "Your wallet does not have enough funds for this operation and its fee.")],
  [/BadInputs|ValueNotConserved|already been (spent|included)/i,
    t("Los datos cambiaron mientras firmabas. Tocá «Actualizar» y probá de nuevo.",
      "The data changed while you were signing. Tap “Refresh” and try again.")],
  [/OutsideValidityInterval/i,
    t("La firma llegó demasiado tarde. Volvé a intentar y firmá enseguida.",
      "The signature came too late. Try again and sign right away.")],
];

/** A short message for the screen; unknown errors are shown as they came. */
export function friendly(error: unknown): string {
  const raw = error instanceof Error ? error.message : JSON.stringify(error);
  return known().find(([pattern]) => pattern.test(raw))?.[1] ?? raw;
}
