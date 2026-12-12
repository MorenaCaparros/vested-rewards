import { useEffect, useState } from "react";

import { t } from "./lib/i18n";
import type { Session } from "./lib/chain";
import { MAX_TOKENS } from "./lib/deal";
import { heldTokens, shortPolicy, tokenName, type Held } from "./lib/tokens";

/** Which tokens or NFTs of the wallet to lock along with the ada. */
export function TokenPicker({ session, chosen, onChange }: {
  session: Session | null;
  /** Quantity typed per unit (policy id + asset name). */
  chosen: Record<string, string>;
  onChange: (chosen: Record<string, string>) => void;
}) {
  const [held, setHeld] = useState<Held[] | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open || !session) return;
    session.wallet.getBalance().then((assets) => setHeld(heldTokens(assets)), () => setHeld([]));
  }, [open, session]);

  const full = Object.keys(chosen).length >= MAX_TOKENS;
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{t("Sumar tokens o NFT (opcional)", "Add tokens or NFTs (optional)")}</summary>
      {!session ? (
        <p className="help">{t("Conectá tu wallet para ver tus tokens.", "Connect your wallet to see your tokens.")}</p>
      ) : !held ? (
        <p className="help">{t("Leyendo tu wallet…", "Reading your wallet…")}</p>
      ) : held.length === 0 ? (
        <p className="help">{t("Esta cuenta no tiene tokens ni NFT.", "This account has no tokens or NFTs.")}</p>
      ) : (
        <>
          <p className="help">{t(`Hasta ${MAX_TOKENS}. Un NFT se entrega entero recién al final del plazo.`, `Up to ${MAX_TOKENS}. An NFT is delivered whole only at the end of the schedule.`)}</p>
          {held.slice(0, 50).map((token) => {
            const unit = token.policyId + token.assetName;
            const picked = unit in chosen;
            return (
              <div className="token" key={unit}>
                <label className="check">
                  <input type="checkbox" checked={picked} disabled={!picked && full}
                    onChange={() => {
                      const next = { ...chosen };
                      if (picked) delete next[unit];
                      else next[unit] = token.quantity.toString();
                      onChange(next);
                    }} />
                  <span>
                    <strong>{tokenName(token.assetName)}</strong> <small>{shortPolicy(token.policyId)}</small>
                  </span>
                </label>
                {picked && token.quantity > 1n && (
                  <input type="number" min="1" max={token.quantity.toString()} step="1" required
                    aria-label={t(`Cantidad de ${tokenName(token.assetName)}`, `Amount of ${tokenName(token.assetName)}`)} value={chosen[unit]}
                    onChange={(e) => onChange({ ...chosen, [unit]: e.target.value })} />
                )}
              </div>
            );
          })}
        </>
      )}
    </details>
  );
}
