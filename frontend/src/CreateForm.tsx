import { useEffect, useState, type FormEvent } from "react";

import { explorerUrl, keyHashOf, send, type Session } from "./lib/chain";
import {
  creating, dealId, encodeDeal, MAX_MILESTONES, MAX_TRANCHES, MIN_TRANCHE, MAX_VERIFIERS, setPendingLock,
  type Deal, type Template,
} from "./lib/deal";
import { registerAndLock } from "./lib/lock";
import { deserializeAddress } from "@meshsdk/core";

import { AddressInput } from "./AddressInput";
import { TokenPicker } from "./TokenPicker";
import { clearDraft, loadDraft, saveDraft } from "./lib/draft";
import { friendly } from "./lib/friendly";
import { Timeline } from "./Timeline";

const MINUTE = 60_000;
const UNITS = { minutos: MINUTE, horas: 60 * MINUTE, días: 24 * 60 * MINUTE };
type Unit = keyof typeof UNITS;

type Props = {
  session: Session | null;
  /** Wallets that can be connected from here when there is no session. */
  wallets: { id: string; name: string }[];
  onConnect: (id: string) => void;
  onCreated: (deal: Deal) => void;
  onDone: () => void;
};

const TEMPLATES: Record<Template, { name: string; pitch: string }> = {
  campaign: {
    name: "Recompensas por hitos",
    pitch: "Se libera de a poco, y solo se puede cobrar cuando un verificador atestigua los hitos.",
  },
  inheritance: {
    name: "Herencia en cuotas",
    pitch: "Se libera de a poco desde que bloqueás los fondos. Tu heredero solo cobra si dejás de dar señales de vida.",
  },
};

export function CreateForm({ session, wallets, onConnect, onCreated, onDone }: Props) {
  const [saved] = useState(() => loadDraft());
  const [template, setTemplate] = useState<Template>(saved?.template ?? "campaign");
  const [title, setTitle] = useState(saved?.title ?? "");
  const [claimant, setClaimant] = useState(saved?.claimant ?? "");
  // One verifier, or several of whom `threshold` have to sign.
  const [verifiers, setVerifiers] = useState(saved?.verifiers ?? [""]);
  const [threshold, setThreshold] = useState(saved?.threshold ?? "2");
  const [ada, setAda] = useState(saved?.ada ?? "100");
  const [duration, setDuration] = useState(saved?.duration ?? "30");
  const [tokens, setTokens] = useState<Record<string, string>>({});
  const [staking, setStaking] = useState(saved?.staking ?? true);
  const [tranches, setTranches] = useState(saved?.tranches ?? false);
  const [moved, setMoved] = useState("");
  const [unit, setUnit] = useState<Unit>(saved?.unit ?? "minutos");
  const [milestones, setMilestones] = useState(saved?.milestones ?? [{ name: "", criteria: "" }]);
  const [grace, setGrace] = useState(saved?.grace ?? "10");
  const [progress, setProgress] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const campaign = template === "campaign";

  // Kept in this browser, so a reload or a wallet switch does not lose the form.
  useEffect(() => {
    saveDraft({ template, title, claimant, verifiers, threshold, ada, duration, unit, grace, milestones, staking, tranches });
  }, [template, title, claimant, verifiers, threshold, ada, duration, unit, grace, milestones, staking, tranches]);

  /** Swap a milestone with its neighbour and say where it went. */
  const move = (from: number, by: -1 | 1) => {
    const to = from + by;
    const next = [...milestones];
    [next[from], next[to]] = [next[to]!, next[from]!];
    setMilestones(next);
    setMoved(`«${next[to]!.name.trim() || `Hito ${from + 1}`}» ahora es el hito ${to + 1} de ${next.length}.`);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!session) return;
    setError("");
    setProgress([]);
    setBusy(true);
    const log = (line: string) => setProgress((p) => [...p, line]);
    let inProgress = "";
    try {
      const lovelace = BigInt(Math.round(Number(ada) * 1_000_000));
      if (lovelace < 5_000_000n) throw new Error("El monto mínimo es 5 ADA.");
      const length = Number(duration) * UNITS[unit];
      if (!(length > 0)) throw new Error("La duración tiene que ser mayor que cero.");
      if (!campaign && Number(grace) >= Number(duration)) {
        throw new Error("El plazo sin señales tiene que ser menor que la duración.");
      }

      const members = campaign ? verifiers.map(keyHashOf) : [];
      if (new Set(members).size !== members.length) throw new Error("Hay un verificador repetido.");
      const needed = Math.min(Number(threshold), members.length);
      const named = milestones.map((m, i) => ({
        name: m.name.trim() || `Hito ${i + 1}`,
        criteria: m.criteria.trim(),
      }));

      const locked = Object.entries(tokens).map(([unit, quantity]) => {
        if (!/^[1-9][0-9]*$/.test(quantity)) throw new Error("Revisá las cantidades de los tokens.");
        return { policyId: unit.slice(0, 56), assetName: unit.slice(56), total: BigInt(quantity) };
      });

      const inTranches = campaign && tranches;
      if (inTranches) {
        if (named.length < 2 || named.length > MAX_TRANCHES) {
          throw new Error(`Para pagar por tramos hacen falta de 2 a ${MAX_TRANCHES} hitos.`);
        }
        if (members.length > 1) throw new Error("El pago por tramos usa un solo verificador por ahora.");
        if (locked.length > 0) throw new Error("El pago por tramos es solo en ADA por ahora.");
        if (lovelace / BigInt(named.length) < MIN_TRANCHE) {
          throw new Error("Cada tramo tiene que ser de al menos 5 ADA.");
        }
      }

      // The stake key travels in the wallet's own address.
      const stake = staking ? deserializeAddress(session.address).stakeCredentialHash : "";
      if (staking && !stake) {
        throw new Error("Tu dirección no tiene clave de staking: destildá la opción para seguir.");
      }

      const seed = await session.rewards.selectSeed();
      const now = Date.now();
      const deal: Deal = {
        ...(campaign && { milestones: named }),
        title: title.trim() || TEMPLATES[template].name,
        template,
        ...(inTranches && { tranches: true }),
        params: {
          seed,
          nftName: campaign ? "milestones" : "checkin",
          authority: campaign ? members[0]! : session.keyHash,
          ...(members.length > 1 && { committee: { members, threshold: needed } }),
          claimant: keyHashOf(claimant),
          ...(stake && { stake }),
          locker: session.keyHash,
          rule: campaign
            ? { kind: "milestones", required: named.length }
            : { kind: "inactivity", graceMs: Number(grace) * UNITS[unit] },
        },
        terms: {
          ...(locked.length > 0 && { tokens: locked }),
          lovelace,
          startTime: now,
          endTime: now + length,
          // The remainder stays claimable for as long again before it returns.
          recoveryTime: now + 2 * length,
        },
      };

      log("1 de 3 · Creando la condición (firmá en tu wallet)…");
      const first = await send(
        session,
        await session.rewards.createCondition(
          deal.params,
          campaign ? { kind: "attested", count: 0 } : { kind: "heartbeat", lastCheckin: Date.now() },
        ),
      );
      log(`Condición creada: ${explorerUrl(first)}`);
      // Saved from here on, so nothing is lost if a later step fails.
      inProgress = dealId(deal);
      creating.add(inProgress);
      setPendingLock(inProgress, "");
      clearDraft();
      onCreated(deal);

      const last = await registerAndLock(session, deal, log);
      log(`Fondos bloqueados: ${explorerUrl(last)}`);
      log("Listo. Compartí el link de invitación desde “Mis acuerdos”.");
      // Not awaited: without focus the browser can leave this pending forever.
      void navigator.clipboard
        ?.writeText(`${location.origin}${location.pathname}#d=${encodeDeal(deal)}`)
        .catch(() => undefined);
    } catch (err) {
      setError(friendly(err));
    } finally {
      creating.delete(inProgress);
      setBusy(false);
    }
  };

  return (
    <form className={`card ${template}`} onSubmit={submit}>
      <div className="templates">
        {(Object.keys(TEMPLATES) as Template[]).map((key) => (
          <button
            type="button"
            key={key}
            className={template === key ? "template active" : "template"}
            onClick={() => setTemplate(key)}
          >
            <strong>{TEMPLATES[key].name}</strong>
            <span>{TEMPLATES[key].pitch}</span>
          </button>
        ))}
      </div>

      <label>
        Nombre
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80}
          placeholder={campaign ? "Beca de formación 2027" : "Para mi hija"} />
      </label>
      <AddressInput label={campaign ? "Dirección del participante" : "Dirección de tu heredero"}
        value={claimant} onChange={setClaimant} />
      {campaign && (
        <fieldset>
          <legend>Quién atestigua los hitos</legend>
          {verifiers.map((value, i) => (
            <div key={i}>
              <AddressInput label={verifiers.length > 1 ? `Verificador ${i + 1}` : "Dirección del verificador"}
                value={value} mine={session?.address}
                onChange={(next) => setVerifiers(verifiers.map((v, j) => (j === i ? next : v)))} />
              {verifiers.length > 1 && (
                <button type="button" className="link" onClick={() => setVerifiers(verifiers.filter((_, j) => j !== i))}>
                  Quitar verificador {i + 1}
                </button>
              )}
            </div>
          ))}
          {verifiers.length < MAX_VERIFIERS && (
            <button type="button" className="link" onClick={() => setVerifiers([...verifiers, ""])}>
              + Sumar otro verificador (opcional)
            </button>
          )}
          {verifiers.length > 1 && (
            <label>
              Firmas necesarias para cada hito
              <select value={Math.min(Number(threshold), verifiers.length)} onChange={(e) => setThreshold(e.target.value)}>
                {verifiers.map((_, i) => (
                  <option key={i} value={i + 1}>{i + 1} de {verifiers.length}</option>
                ))}
              </select>
            </label>
          )}
        </fieldset>
      )}
      <TokenPicker session={session} chosen={tokens} onChange={setTokens} />
      <label className="check">
        <input type="checkbox" checked={staking} onChange={(e) => setStaking(e.target.checked)} />
        <span>
          Que mis ADA sigan haciendo staking mientras están bloqueados. Las recompensas son mías, si mi
          wallet ya delega a un pool.
        </span>
      </label>
      <div className="row">
        <label>
          Monto (ADA)
          <input type="number" min="5" step="1" value={ada} onChange={(e) => setAda(e.target.value)} required />
        </label>
        <label>
          Se libera durante
          <input type="number" min="1" value={duration} onChange={(e) => setDuration(e.target.value)} required />
        </label>
        <label>
          Unidad
          <select value={unit} onChange={(e) => setUnit(e.target.value as Unit)}>
            {Object.keys(UNITS).map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="chips">
        {([["Demo rápida", "10", "minutos", "3"], ["1 semana", "7", "días", "2"], ["3 meses", "90", "días", "30"]] as const).map(
          ([name, length, u, silence]) => (
            <button type="button" key={name} onClick={() => { setDuration(length); setUnit(u); setGrace(silence); }}>
              {name}
            </button>
          ),
        )}
      </div>
      {campaign ? (
        <fieldset>
          <legend>Hitos a cumplir para poder cobrar</legend>
          <label className="check">
            <input type="checkbox" checked={tranches} onChange={(e) => setTranches(e.target.checked)} />
            <span>
              Pagar por tramos: cada hito libera su parte, sin esperar a los demás (de 2 a {MAX_TRANCHES} hitos,
              2 ADA de depósito por cada uno).
            </span>
          </label>
          {milestones.map((m, i) => {
            const change = (part: Partial<typeof m>) =>
              setMilestones(milestones.map((old, j) => (j === i ? { ...old, ...part } : old)));
            return (
              <div className="line" key={i}>
                <input value={m.name} maxLength={60} placeholder={`Hito ${i + 1}: nombre`} aria-label={`Nombre del hito ${i + 1}`}
                  onChange={(e) => change({ name: e.target.value })} />
                <input value={m.criteria} maxLength={240} placeholder="Qué hay que entregar" aria-label={`Criterio del hito ${i + 1}`}
                  onChange={(e) => change({ criteria: e.target.value })} />
                {milestones.length > 1 && (
                  <button type="button" aria-label={`Subir el hito ${i + 1}`} disabled={i === 0}
                    onClick={() => move(i, -1)}>↑</button>
                )}
                {milestones.length > 1 && (
                  <button type="button" aria-label={`Bajar el hito ${i + 1}`} disabled={i === milestones.length - 1}
                    onClick={() => move(i, 1)}>↓</button>
                )}
                {milestones.length > 1 && (
                  <button type="button" aria-label={`Quitar hito ${i + 1}`}
                    onClick={() => setMilestones(milestones.filter((_, j) => j !== i))}>Quitar</button>
                )}
              </div>
            );
          })}
          <p className="muted" aria-live="polite">{moved}</p>
          {milestones.length < MAX_MILESTONES && (
            <button type="button" className="link" onClick={() => setMilestones([...milestones, { name: "", criteria: "" }])}>
              + Agregar hito
            </button>
          )}
        </fieldset>
      ) : (
        <label>
          Se abre si no das señales durante ({unit})
          <input type="number" min="1" value={grace} onChange={(e) => setGrace(e.target.value)} required />
        </label>
      )}

      {!campaign && (
        <p className="muted">
          El calendario empieza ahora, no cuando faltes: si ya terminó, tu heredero cobra todo junto.
        </p>
      )}

      <Timeline campaign={campaign} length={Number(duration) * UNITS[unit]} grace={Number(grace) * UNITS[unit]} />

      <p className="muted">
        Lo que nadie cobre vuelve a vos pasado el doble de la duración. Tu wallet necesita colateral
        configurado.
      </p>

      {error && <p className="alert" role="alert">{error}</p>}
      {progress.length > 0 && (
        <ul className="progress" aria-live="polite">
          {progress.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}

      <div className="row">
        <button type="submit" className="primary" disabled={busy || !session}>
          {busy ? "Procesando…" : session ? "Crear y bloquear" : "Conectá tu wallet primero"}
        </button>
        {!busy && progress.length > 0 && !error && (
          <button type="button" onClick={onDone}>Ver mis acuerdos</button>
        )}
        <button type="button" className="link"
          onClick={() => {
            clearDraft();
            window.location.reload();
          }}>
          Borrar lo escrito
        </button>
        {!session && (
          wallets.length > 0 ? (
            wallets.map((w) => (
              <button type="button" key={w.id} onClick={() => onConnect(w.id)}>Conectar {w.name}</button>
            ))
          ) : (
            <span className="muted">Instalá Eternl o Lace en preprod para poder crear.</span>
          )
        )}
      </div>
    </form>
  );
}
