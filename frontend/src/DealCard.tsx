import type { UTxO } from "@meshsdk/core";
import { conditionFromUtxo, holdingOf, minAdaFor, type ConditionState } from "@offchain/vested";
import { useCallback, useEffect, useState } from "react";

import { Celebration } from "./Celebration";
import { DealTerms } from "./DealTerms";
import { OnChain } from "./OnChain";
import { shortPolicy, tokenName } from "./lib/tokens";
import { Gate } from "./Gate";
import { HeirSheet } from "./HeirSheet";
import { Icon } from "./Icon";
import { Loading } from "./Loading";
import { Milestones } from "./Milestones";
import { explorerUrl, probe, refreshFromChain, send, type Session } from "./lib/chain";
import {
  creating,
  dealId,
  encodeDeal,
  gateStatus,
  pendingLock,
  rolesOf,
  setPendingLock,
  vestedAt,
  type Deal,
  type Role,
} from "./lib/deal";
import { friendly } from "./lib/friendly";
import { registerAndLock } from "./lib/lock";
import { Ring } from "./Ring";
import { Signatures } from "./Signatures";
import { durationText } from "./lib/terms";
import { inTurn, readOrFail } from "./lib/reliable";
import { calendarFile, download } from "./lib/reminders";

/** Validity bounds are set a little in the past to absorb clock differences. */
const CLOCK_MARGIN = 90_000;

const ROLE_NAMES: Record<Deal["template"], Record<Role, string>> = {
  campaign: { locker: "Financiás", authority: "Verificás", claimant: "Participás" },
  inheritance: { locker: "Titular", authority: "Titular", claimant: "Heredás" },
};

type OnChain = {
  conditionUtxo?: UTxO;
  condition?: ConditionState;
  vestingUtxo?: UTxO;
  remaining: bigint;
  remainingTokens: bigint[];
  deposits: number;
};

const ada = (lovelace: bigint) =>
  `${(Number(lovelace) / 1_000_000).toLocaleString("es-AR", { maximumFractionDigits: 2 })} ADA`;

const date = (ms: number) => new Date(ms).toLocaleString("es-AR", { hourCycle: "h23" });

type Props = {
  deal: Deal;
  session: Session | null;
  onRemove: () => void;
  /** What this wallet can do on the deal right now, for the summary on top. */
  onTodo: (id: string, todo: string | null) => void;
};

export function DealCard({ deal, session, onRemove, onTodo }: Props) {
  const [chain, setChain] = useState<OnChain | null>(null);
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [readError, setReadError] = useState("");
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [celebrate, setCelebrate] = useState("");
  const [request, setRequest] = useState({ code: "", missing: 0 });

  const load = useCallback(async () => {
    if (!session) return;
    try {
      const scripts = session.rewards.getScripts(deal.params);
      // One after the other, to stay under the provider's rate limit.
      const [conditionUtxo] = await readOrFail(async () => {
        const found = await session.rewards.findConditionUtxo(deal.params);
        return found ? [found] : [];
      }, probe(session.provider, scripts.conditionAddress));
      const vestings = await readOrFail(
        () => session.rewards.findVestingUtxos(deal.params, deal.terms),
        probe(session.provider, scripts.vestingAddress),
      );
      const vestingUtxo = vestings[0];
      // The lock this browser sent has landed.
      if (vestingUtxo && pendingLock(dealId(deal))) setPendingLock(dealId(deal), null);
      setChain({
        conditionUtxo,
        condition: conditionUtxo && conditionFromUtxo(conditionUtxo),
        vestingUtxo,
        deposits: vestings.length,
        remaining: BigInt(
          vestingUtxo?.output.amount.find((a) => a.unit === "lovelace")?.quantity ?? "0",
        ),
        remainingTokens: (deal.terms.tokens ?? []).map((t) => (vestingUtxo ? holdingOf(vestingUtxo, t) : 0n)),
      });
      setReadError("");
    } catch (err) {
      // Keep showing the last good answer.
      setReadError(err instanceof Error ? err.message : String(err));
    }
  }, [deal, session]);

  const refresh = useCallback(() => inTurn(load), [load]);

  useEffect(() => {
    void refresh();
    const clock = setInterval(() => setNow(Date.now()), 1000);
    // Other people can change a deal, but not often; a hidden tab does not ask.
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
  const { terms, params } = deal;
  const vested = vestedAt(terms, now);
  const claimed = chain?.vestingUtxo ? terms.lovelace - chain.remaining : 0n;
  // What a claim sent now would pay: the transaction is dated CLOCK_MARGIN back.
  const payable = vestedAt(terms, now - CLOCK_MARGIN);
  // What stays locked after claiming: the unvested part, and never less than the
  // ada the output needs to exist. Nothing stays once the schedule has ended.
  const final = now - CLOCK_MARGIN >= terms.endTime;
  const floor = minAdaFor({ vesting: [{}, ...(terms.tokens ?? [])] } as never) ?? 1_500_000n;
  const unvested = terms.lovelace - payable;
  const keep = final ? 0n : unvested > floor ? unvested : floor;
  const claimable = chain?.vestingUtxo && chain.remaining > keep ? chain.remaining - keep : 0n;
  const tokens = (terms.tokens ?? []).map((t, i) => {
    const held = chain?.remainingTokens[i] ?? 0n;
    const locked = t.total - vestedAt(terms, now - CLOCK_MARGIN, t.total);
    return {
      ...t,
      held,
      claimable: chain?.vestingUtxo && held > locked ? held - locked : 0n,
      missing: !!chain?.vestingUtxo && held < t.total - vestedAt(terms, now, t.total),
    };
  });
  const tokensToClaim = tokens.filter((t) => t.claimable > 0n);
  const nothingToClaim = claimable === 0n && tokensToClaim.length === 0;
  // Claims never leave less than what is still unvested, so this was never funded in full.
  const underfunded = !!chain?.vestingUtxo &&
    (chain.remaining < terms.lovelace - vested || tokens.some((t) => t.missing));
  const pending = pendingLock(dealId(deal));
  const canFinish =
    roles.includes("locker") && !chain?.vestingUtxo && !!chain?.conditionUtxo &&
    pending !== null && !creating.has(dealId(deal));
  const gate = chain?.condition ? gateStatus(params.rule, chain.condition, now - CLOCK_MARGIN) : null;
  const percent = Number((vested * 100n) / (terms.lovelace || 1n));

  const claim = async () => {
    const amount = [ada(claimable), ...tokensToClaim.map((t) => `${t.claimable} ${tokenName(t.assetName)}`)]
      .join(" + ");
    const done = await run("Cobrando…", async () =>
      send(session!, await session!.rewards.claim(
        params, terms, chain!.vestingUtxo!, chain!.conditionUtxo!, Date.now() - CLOCK_MARGIN)),
    );
    if (done) setCelebrate(amount);
  };

  const whyNot = !roles.includes("claimant") || !chain?.vestingUtxo || busy ? "" :
    underfunded ? "No se puede cobrar: el acuerdo tiene menos fondos de los que dice." :
    !gate?.open ? "Todavía no podés cobrar: el portón está cerrado." :
    nothingToClaim ? "Ya cobraste todo lo liberado hasta ahora. Se libera más con el tiempo." : "";

  // What this wallet could do now, said once for the summary on top.
  let todo: string | null = null;
  if (chain?.vestingUtxo) {
    if (roles.includes("claimant") && gate?.open && !nothingToClaim && !underfunded) {
      todo = "tenés un cobro disponible";
    } else if (roles.includes("authority") && chain.condition?.kind === "heartbeat" && gate?.open) {
      todo = "venció tu check-in: tu heredero ya puede cobrar";
    } else if (
      roles.includes("authority") && chain.condition?.kind === "attested" &&
      params.rule.kind === "milestones" && chain.condition.count < params.rule.required
    ) {
      todo = "hay hitos por revisar";
    } else if (roles.includes("locker") && now - CLOCK_MARGIN > terms.recoveryTime) {
      todo = "podés recuperar lo no cobrado";
    }
  }
  const id = dealId(deal);
  useEffect(() => {
    onTodo(id, todo);
    return () => onTodo(id, null);
  }, [id, todo, onTodo]);

  const update = (label: string, next: ConditionState) =>
    run(label, async () =>
      send(session!, await session!.rewards.updateCondition(
        params, chain!.conditionUtxo!, next, { untilMs: Date.now() + 10 * 60_000 },
        committee ? [session!.keyHash] : undefined,
        next.kind === "attested" ? receipt : "")),
    );

  const { committee } = params;
  const attested = chain?.condition?.kind === "attested" ? chain.condition.count : 0;
  const nextMilestone = deal.milestones?.[attested];

  /** Start an attestation that others still have to sign. */
  const [receipt, setReceipt] = useState("");
  const [sure, setSure] = useState(false);

  const requestSignatures = async () => {
    setError("");
    setBusy("Preparando la atestiguación…");
    try {
      const others = committee!.members.filter((m) => m !== session!.keyHash);
      const signers = [session!.keyHash, ...others.slice(0, committee!.threshold - 1)];
      const built = await session!.rewards.updateCondition(
        params, chain!.conditionUtxo!, { kind: "attested", count: attested + 1 },
        { untilMs: Date.now() + 6 * 60 * 60_000 }, signers, receipt,
      );
      await built.sign();
      setRequest({ code: built.partialTx, missing: built.missing.length });
    } catch (err) {
      setError(friendly(err));
    } finally {
      setBusy("");
    }
  };

  /** Check a code another verifier started, sign it, and send it if it is complete. */
  const coSign = async (code: string) => {
    setError("");
    setBusy("Revisando el código…");
    try {
      const built = await session!.rewards.coSignAttestation(params, chain!.conditionUtxo!, code);
      if (built.missing.length > 0) {
        setRequest({ code: built.partialTx, missing: built.missing.length });
        setBusy("");
        return;
      }
      setRequest({ code: "", missing: 0 });
      await run("Enviando…", () => send(session!, built));
    } catch (err) {
      setError(friendly(err));
      setBusy("");
    }
  };

  const recover = () =>
    run("Recuperando…", async () =>
      send(session!, await session!.rewards.recover(
        params, terms, chain!.vestingUtxo!, Date.now() - CLOCK_MARGIN)),
    );

  const link = () => `${location.origin}${location.pathname}#d=${encodeDeal(deal)}`;

  // The next date this person should not miss, if there is one.
  const opensAt = gate && !gate.open ? gate.opensAt : undefined;
  const reminder =
    roles.includes("authority") && opensAt
      ? { at: opensAt - 60 * 60_000, title: `Dar señales de vida: ${deal.title}`,
          details: "Si no hacés check-in, tu heredero podrá cobrar." }
      : roles.includes("claimant") && now < terms.recoveryTime
        ? { at: terms.recoveryTime - 60 * 60_000, title: `Cobrar antes de que venza: ${deal.title}`,
            details: "Después de esta fecha, quien financió puede retirar lo no cobrado." }
        : null;

  const copyLink = async () => {
    await navigator.clipboard.writeText(link());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <article className={`card ${deal.template}`}>
      <header>
        <div>
          <h2>{deal.title}</h2>
          <p className="muted">
            <Icon name={deal.template === "campaign" ? "target" : "candle"} />{" "}
            {deal.template === "campaign" ? "Recompensas por hitos" : "Herencia"}
          </p>
        </div>
        <div className="row">
          {roles.map((r) => ROLE_NAMES[deal.template][r]).filter((v, i, a) => a.indexOf(v) === i)
            .map((name) => <span className="badge" key={name}>{name}</span>)}
        </div>
      </header>

      <div className="money">
        <Ring released={percent} claimed={Number((claimed * 100n) / (terms.lovelace || 1n))} label="liberado" />
        <div>
          {chain && !chain.vestingUtxo ? (
            <p className="amount">
              <small>En el contrato</small>
              Sin fondos
            </p>
          ) : (
          <p className="amount">
            <small>{roles.includes("claimant") ? "Podés cobrar ahora" : "Liberado por tiempo"}</small>
            {session && !chain
              ? "…"
              : ada(roles.includes("claimant") ? (gate?.open && !underfunded ? claimable : 0n) : vested)}
          </p>
          )}
          {tokens.map((t) => (
            <p className="muted" key={t.policyId + t.assetName}>
              + {t.total.toString()} × <strong>{tokenName(t.assetName)}</strong> ({shortPolicy(t.policyId)})
              {chain?.vestingUtxo && ` · quedan ${t.held}`}
              {roles.includes("claimant") && gate?.open && t.claimable > 0n && ` · podés cobrar ${t.claimable}`}
            </p>
          ))}
          <div className="stats">
            <div><small>Total</small>{ada(terms.lovelace)}</div>
            {chain?.vestingUtxo && <div><small>Bloqueado</small>{ada(chain.remaining)}</div>}
            {chain?.vestingUtxo && <div><small>Cobrado</small>{ada(claimed)}</div>}
          </div>
          {!(chain && !chain.vestingUtxo) && <p className="countdown">
            {now < terms.endTime ? (
              <>Termina de liberarse en <b>{durationText(terms.endTime - now)}</b></>
            ) : now < terms.recoveryTime ? (
              <>Todo liberado. Vuelve a quien financió en <b>{durationText(terms.recoveryTime - now)}</b></>
            ) : (
              <>Calendario terminado: quien financió ya puede recuperar lo no cobrado</>
            )}
          </p>}
        </div>
      </div>

      {!session ? (
        <p>Conectá tu wallet para ver el estado en la cadena.</p>
      ) : !chain ? (
        readError ? null : <Loading text="Consultando la cadena…" />
      ) : (
        <>
          {gate && (
            <div className="state">
              <Gate open={gate.open} />
              <p className={gate.open ? "gate open" : "gate"}>
                {gate.open ? "Portón abierto" : "Portón cerrado"} · {gate.reason}
                {!gate.open && gate.opensAt ? `. Se abre ${date(gate.opensAt)} si no hay un nuevo check-in.` : ""}
              </p>
            </div>
          )}
          {params.rule.kind === "milestones" && chain.condition?.kind === "attested" && (
            <Milestones done={chain.condition.count} required={params.rule.required}
              names={deal.milestones?.map((m) => m.name)} />
          )}
          <p className="muted">
            {chain.vestingUtxo
              ? `Quedan ${ada(chain.remaining)} bloqueados · ya cobrado ${ada(claimed)}`
              : celebrate
              ? "Cobraste todo: ya no queda nada en el contrato."
              : "No encontramos fondos bloqueados. Puede que no estén confirmados, que ya se hayan cobrado o que el proveedor no haya respondido: recargá en un momento."}
          </p>

          {underfunded && (
            <p className="alert">
              Hay menos fondos de los que dice este acuerdo. No cuentes con {ada(terms.lovelace)}.
            </p>
          )}
          {chain.deposits > 1 && (
            <p className="muted">
              Hay {chain.deposits} depósitos con estas condiciones; se muestra uno por vez.
            </p>
          )}

          <div className="row">
            {roles.includes("claimant") && chain.vestingUtxo && (
              <button className="primary" onClick={claim}
                disabled={!!busy || !gate?.open || nothingToClaim || underfunded}>
                {gate?.open ? `Cobrar ${ada(claimable)}${tokensToClaim.length ? " + tokens" : ""}` : "Cobrar"}
              </button>
            )}
            {roles.includes("authority") && chain.condition?.kind === "attested" && (
              <input value={receipt} maxLength={200} onChange={(e) => { setReceipt(e.target.value); setSure(false); }}
                aria-label="Link o referencia de lo entregado"
                placeholder="Link de lo entregado (queda público para siempre)" />
            )}
            {roles.includes("authority") && chain.condition?.kind === "attested" && (
              <button disabled={!!busy}
                onClick={() => {
                  // Without a link nothing public says what was delivered: ask once more.
                  if (!receipt.trim() && !sure) return setSure(true);
                  setSure(false);
                  if (committee && committee.threshold > 1) void requestSignatures();
                  else void update("Atestiguando…", { kind: "attested", count: attested + 1 });
                }}>
                {sure ? "Atestiguar sin constancia" : `Atestiguar: ${nextMilestone?.name ?? "un hito"}`}
              </button>
            )}
            {sure && (
              <p className="alert" role="alert">
                No pusiste el link de lo entregado, así que no va a quedar constancia pública de por qué se pagó.
                Pegá el link, o tocá de nuevo para atestiguar igual.
              </p>
            )}
            {roles.includes("authority") && chain.condition?.kind === "heartbeat" && (
              <button disabled={!!busy}
                onClick={() => update("Registrando…", { kind: "heartbeat", lastCheckin: Date.now() })}>
                Sigo acá (check-in)
              </button>
            )}
            {roles.includes("locker") && chain.vestingUtxo && now - CLOCK_MARGIN > terms.recoveryTime && (
              <button onClick={recover} disabled={!!busy}>Recuperar lo no cobrado</button>
            )}
            {canFinish && pending === "" && (
              <button disabled={!!busy}
                onClick={() => run("Terminando de crear…", () => registerAndLock(session, deal, setBusy))}>
                Terminar de crear (registrar y bloquear)
              </button>
            )}
          </div>
          {whyNot && <p className="why">{whyNot}</p>}
          {committee && committee.threshold > 1 && roles.includes("authority") && (
            <Signatures code={request.code} missing={request.missing} busy={!!busy} onSign={coSign} />
          )}
          {nextMilestone && (
            <p className="muted">
              Siguiente hito: <strong>{nextMilestone.name}</strong>
              {nextMilestone.criteria && ` — ${nextMilestone.criteria}`}
            </p>
          )}
          {canFinish && pending && (
            <p className="muted">
              El bloqueo ya se envió y falta confirmarlo:{" "}
              <a href={explorerUrl(pending)} target="_blank" rel="noreferrer">ver la transacción</a>.
              Si el explorador no la encuentra después de varios minutos,{" "}
              <button className="link" onClick={() => { setPendingLock(dealId(deal), ""); setNow(Date.now()); }}>
                reintentar
              </button>
            </p>
          )}
        </>
      )}

      <details>
        <summary>Ver las condiciones completas</summary>
        <DealTerms deal={deal} keyHash={session?.keyHash} />
      </details>
      {session && <OnChain scripts={session.rewards.getScripts(deal.params)} />}
      {deal.template === "inheritance" && <HeirSheet deal={deal} link={link} />}

      {celebrate && <Celebration amount={celebrate} />}
      <div aria-live="polite">
        {busy && (
          <p className="busy">
            <span className="hourglass"><Icon name="hourglass" /></span>
            {busy} firmá en tu wallet y esperá la confirmación.
          </p>
        )}
      </div>
      {message && <p><a href={message} target="_blank" rel="noreferrer">Ver la transacción</a></p>}
      {error && <p className="alert" role="alert">{error}</p>}
      {readError && <p className="alert">{readError}</p>}

      <div className="row">
        <button className="link" onClick={copyLink}>{copied ? "Link copiado" : "Copiar link de invitación"}</button>
        {reminder && reminder.at > now && (
          <button className="link"
            onClick={() => download("recordatorio.ics", calendarFile({ id, ...reminder }), "text/calendar")}>
            Agregar recordatorio al calendario
          </button>
        )}
        <button className="link" onClick={() => { refreshFromChain(); void refresh(); }}>Actualizar</button>
        <button className="link" onClick={() => (confirmRemove ? onRemove() : setConfirmRemove(true))}>
          {confirmRemove ? "Confirmar: quitar (se pierde el link)" : "Quitar de este navegador"}
        </button>
      </div>
    </article>
  );
}
