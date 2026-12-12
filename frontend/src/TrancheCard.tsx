import type { UTxO } from "@meshsdk/core";
import { conditionFromUtxo, tranchesOf, type ConditionState } from "@offchain/vested";
import { useCallback, useEffect, useState } from "react";

import { Celebration } from "./Celebration";
import { DealTerms } from "./DealTerms";
import { Icon } from "./Icon";
import { Loading } from "./Loading";
import { Milestones } from "./Milestones";
import { OnChain } from "./OnChain";
import { explorerUrl, probe, refreshFromChain, send, type Session } from "./lib/chain";
import {
  claimableAda, creating, dealId, encodeDeal, pendingLock, rolesOf, setPendingLock, type Deal,
} from "./lib/deal";
import { friendly } from "./lib/friendly";
import { locale, t } from "./lib/i18n";
import { registerAndLock } from "./lib/lock";
import { inTurn, readOrFail } from "./lib/reliable";

/** Validity bounds are set a little in the past to absorb clock differences. */
const CLOCK_MARGIN = 90_000;

const ada = (lovelace: bigint) =>
  `${(Number(lovelace) / 1_000_000).toLocaleString(locale(), { maximumFractionDigits: 2 })} ADA`;

type State = { conditionUtxo?: UTxO; condition?: ConditionState; funds: (UTxO | undefined)[] };

type Props = {
  deal: Deal;
  session: Session | null;
  onRemove: () => void;
  onTodo: (id: string, todo: string | null) => void;
};

const lovelaceIn = (utxo?: UTxO) =>
  BigInt(utxo?.output.amount.find((a) => a.unit === "lovelace")?.quantity ?? "0");

/** A campaign paid in tranches: one gate and one lock per milestone. */
export function TrancheCard({ deal, session, onRemove, onTodo }: Props) {
  const [chain, setChain] = useState<State | null>(null);
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [readError, setReadError] = useState("");
  const [receipt, setReceipt] = useState("");
  const [sure, setSure] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [celebrate, setCelebrate] = useState("");

  const id = dealId(deal);
  const split = tranchesOf(deal.params, deal.terms);

  const load = useCallback(async () => {
    if (!session) return;
    try {
      const parts = tranchesOf(deal.params, deal.terms);
      const scripts = session.rewards.getScripts(deal.params);
      const [conditionUtxo] = await readOrFail(async () => {
        const found = await session.rewards.findConditionUtxo(deal.params);
        return found ? [found] : [];
      }, probe(session.provider, scripts.conditionAddress));
      // One after the other, to stay under the provider's rate limit.
      const funds: (UTxO | undefined)[] = [];
      for (const part of parts) {
        const [utxo] = await readOrFail(
          () => session.rewards.findVestingUtxos(part.params, part.terms),
          probe(session.provider, scripts.vestingAddress),
        );
        funds.push(utxo);
      }
      if (funds.some(Boolean) && pendingLock(dealId(deal))) setPendingLock(dealId(deal), null);
      setChain({ conditionUtxo, condition: conditionUtxo && conditionFromUtxo(conditionUtxo), funds });
      setReadError("");
    } catch (err) {
      setReadError(err instanceof Error ? err.message : String(err));
    }
  }, [deal, session]);

  const refresh = useCallback(() => inTurn(load), [load]);

  useEffect(() => {
    void refresh();
    const clock = setInterval(() => setNow(Date.now()), 1000);
    const poll = setInterval(() => document.hidden || void refresh(), 120_000);
    return () => {
      clearInterval(clock);
      clearInterval(poll);
    };
  }, [refresh]);

  const run = async (label: string, action: () => Promise<string>) => {
    setBusy(label);
    setError("");
    setMessage("");
    setCelebrate("");
    try {
      setMessage(explorerUrl(await action()));
      await refresh();
      return true;
    } catch (err) {
      setError(friendly(err));
    } finally {
      setBusy("");
    }
  };

  const roles = session ? rolesOf(deal, session.keyHash) : [];
  const attested = chain?.condition?.kind === "attested" ? chain.condition.count : 0;
  const expired = now - CLOCK_MARGIN > deal.terms.recoveryTime;
  const rows = split.map((part, i) => {
    const utxo = chain?.funds[i];
    const remaining = lovelaceIn(utxo);
    const open = attested > i;
    return {
      ...part,
      utxo,
      remaining,
      open,
      claimable: utxo ? claimableAda(part.terms, remaining, now - CLOCK_MARGIN) : 0n,
      name: deal.milestones?.[i]?.name ?? t(`Hito ${i + 1}`, `Milestone ${i + 1}`),
    };
  });
  const funded = rows.some((r) => r.utxo);
  const locked = rows.reduce((sum, r) => sum + r.remaining, 0n);
  const canFinish = roles.includes("locker") && !!chain?.conditionUtxo && !funded &&
    pendingLock(id) === "" && !creating.has(id);

  let todo: string | null = null;
  if (roles.includes("claimant") && rows.some((r) => r.open && r.claimable > 0n)) todo = t("tenés un cobro disponible", "you have something to collect");
  else if (roles.includes("authority") && funded && attested < split.length) todo = t("hay hitos por revisar", "there are milestones to review");
  else if (roles.includes("locker") && expired && funded) todo = t("podés recuperar lo no cobrado", "you can recover what was not collected");
  useEffect(() => {
    onTodo(id, todo);
    return () => onTodo(id, null);
  }, [id, todo, onTodo]);

  const attest = () =>
    run(t("Atestiguando…", "Attesting…"), async () =>
      send(session!, await session!.rewards.updateCondition(
        deal.params, chain!.conditionUtxo!, { kind: "attested", count: attested + 1 },
        { untilMs: Date.now() + 10 * 60_000 }, undefined, receipt)),
    ).then((done) => {
      if (done) setReceipt("");
      setSure(false);
    });

  // Without a link nothing public says what was delivered: ask once more.
  const attestOrAsk = () => (receipt.trim() || sure ? void attest() : setSure(true));

  return (
    <article className={`card ${deal.template}`}>
      <header>
        <div>
          <h2>{deal.title}</h2>
          <p className="muted">
            <Icon name="target" /> {t("Recompensas por tramos", "Rewards paid in tranches")}
          </p>
        </div>
        <div className="row">
          {roles.map((r) => (
            <span className="badge" key={r}>
              {r === "locker" ? t("Financiás", "You fund") : r === "authority" ? t("Verificás", "You verify") : t("Participás", "You take part")}
            </span>
          ))}
        </div>
      </header>

      <p className="amount">
        <small>{t(`Total en ${split.length} tramos`, `Total in ${split.length} tranches`)}</small>
        {ada(deal.terms.lovelace)}
      </p>

      {!session ? (
        <p>{t("Conectá tu wallet para ver el estado en la cadena.", "Connect your wallet to see the state on chain.")}</p>
      ) : !chain ? (
        readError ? null : <Loading text={t("Consultando la cadena…", "Reading the chain…")} />
      ) : (
        <>
          <Milestones done={attested} required={split.length} names={rows.map((r) => r.name)} />
          <p className="muted">
            {funded ? t(`Quedan ${ada(locked)} bloqueados`, `${ada(locked)} still locked`) : t("Sin fondos bloqueados: ya se cobró todo o falta confirmar.", "No locked funds: everything was collected or is waiting for confirmation.")}
          </p>
          <ul className="tranches">
            {rows.map((r, i) => (
              <li key={i}>
                <span>
                  <strong>{r.name}</strong> · {ada(r.terms.lovelace)}
                  <small>
                    {!r.utxo ? t("Sin fondos en este tramo", "No funds in this tranche") :
                      r.open ? t(`Abierto · se puede cobrar ${ada(r.claimable)}`, `Open · ${ada(r.claimable)} can be collected`) : t("Cerrado hasta que se atestigüe", "Closed until it is attested")}
                  </small>
                </span>
                {roles.includes("claimant") && r.utxo && r.open && (
                  <button className="primary" disabled={!!busy || r.claimable === 0n}
                    onClick={async () => {
                      const done = await run(t("Cobrando…", "Claiming…"), async () =>
                        send(session, await session.rewards.claim(
                          r.params, r.terms, r.utxo!, chain.conditionUtxo!, Date.now() - CLOCK_MARGIN)));
                      if (done) setCelebrate(ada(r.claimable));
                    }}>
                    {t("Cobrar", "Collect")}
                  </button>
                )}
                {roles.includes("locker") && r.utxo && expired && (
                  <button disabled={!!busy}
                    onClick={() => run(t("Recuperando…", "Recovering…"), async () =>
                      send(session, await session.rewards.recover(
                        r.params, r.terms, r.utxo!, Date.now() - CLOCK_MARGIN)))}>
                    {t("Recuperar", "Recover")}
                  </button>
                )}
              </li>
            ))}
          </ul>
          {roles.includes("authority") && chain.conditionUtxo && attested < split.length && (
            <div className="row">
              <input value={receipt} maxLength={200} onChange={(e) => { setReceipt(e.target.value); setSure(false); }}
                aria-label={t("Link o referencia de lo entregado", "Link or reference to what was delivered")}
                placeholder={t("Link de lo entregado (queda público para siempre)", "Link to what was delivered (public forever)")} />
              <button disabled={!!busy} onClick={attestOrAsk}>
                {sure ? t("Atestiguar sin constancia", "Attest without a receipt") : `${t("Atestiguar", "Attest")}: ${rows[attested]!.name}`}
              </button>
            </div>
          )}
          {sure && (
            <p className="alert" role="alert">
              {t("No pusiste el link de lo entregado, así que no va a quedar constancia pública de por qué se pagó este tramo. Pegá el link, o tocá de nuevo para atestiguar igual.", "You did not add a link to what was delivered, so there will be no public record of why this tranche was paid. Paste the link, or tap again to attest anyway.")}
            </p>
          )}
          {canFinish && (
            <button disabled={!!busy}
              onClick={() => run(t("Terminando de crear…", "Finishing creation…"), () => registerAndLock(session, deal, setBusy))}>
              {t("Terminar de crear (registrar y bloquear)", "Finish creating (register and lock)")}
            </button>
          )}
        </>
      )}

      <details>
        <summary>{t("Ver las condiciones completas", "See the full terms")}</summary>
        <DealTerms deal={deal} keyHash={session?.keyHash} />
      </details>
      {session && split.map((part, i) => (
        <OnChain key={i} title={t(`Verificar en la cadena: tramo ${i + 1}`, `Verify on chain: tranche ${i + 1}`)}
          scripts={session.rewards.getScripts(part.params)} />
      ))}

      {celebrate && <Celebration amount={celebrate} />}
      <div aria-live="polite">
        {busy && (
          <p className="busy">
            <span className="hourglass"><Icon name="hourglass" /></span>
            {busy} {t("firmá en tu wallet y esperá la confirmación.", "sign in your wallet and wait for confirmation.")}
          </p>
        )}
      </div>
      {message && <p><a href={message} target="_blank" rel="noreferrer">{t("Ver la transacción", "See the transaction")}</a></p>}
      {error && <p className="alert" role="alert">{error}</p>}
      {readError && <p className="alert">{readError}</p>}

      <div className="row">
        <button className="link"
          onClick={async () => {
            await navigator.clipboard.writeText(`${location.origin}${location.pathname}#d=${encodeDeal(deal)}`);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}>
          {copied ? t("Link copiado", "Link copied") : t("Copiar link de invitación", "Copy invitation link")}
        </button>
        <button className="link" onClick={() => { refreshFromChain(); void refresh(); }}>{t("Actualizar", "Refresh")}</button>
        <button className="link" onClick={() => (confirmRemove ? onRemove() : setConfirmRemove(true))}>
          {confirmRemove ? t("Confirmar: quitar (se pierde el link)", "Confirm: remove (the link is lost)") : t("Quitar de este navegador", "Remove from this browser")}
        </button>
      </div>
    </article>
  );
}
