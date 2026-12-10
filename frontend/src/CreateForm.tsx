import { useState, type FormEvent } from "react";

import { explorerUrl, keyHashOf, send, type Session } from "./lib/chain";
import { creating, dealId, encodeDeal, setPendingLock, type Deal, type Template } from "./lib/deal";
import { registerAndLock } from "./lib/lock";
import { Timeline } from "./Timeline";

const MINUTE = 60_000;
const UNITS = { minutos: MINUTE, horas: 60 * MINUTE, días: 24 * 60 * MINUTE };
type Unit = keyof typeof UNITS;

type Props = {
  session: Session | null;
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

export function CreateForm({ session, onCreated, onDone }: Props) {
  const [template, setTemplate] = useState<Template>("campaign");
  const [title, setTitle] = useState("");
  const [claimant, setClaimant] = useState("");
  const [authority, setAuthority] = useState("");
  const [ada, setAda] = useState("100");
  const [duration, setDuration] = useState("30");
  const [unit, setUnit] = useState<Unit>("minutos");
  const [required, setRequired] = useState("1");
  const [grace, setGrace] = useState("10");
  const [progress, setProgress] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const campaign = template === "campaign";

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

      const seed = await session.rewards.selectSeed();
      const now = Date.now();
      const deal: Deal = {
        title: title.trim() || TEMPLATES[template].name,
        template,
        params: {
          seed,
          nftName: campaign ? "milestones" : "checkin",
          authority: campaign ? keyHashOf(authority) : session.keyHash,
          claimant: keyHashOf(claimant),
          locker: session.keyHash,
          rule: campaign
            ? { kind: "milestones", required: Number(required) }
            : { kind: "inactivity", graceMs: Number(grace) * UNITS[unit] },
        },
        terms: {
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
      onCreated(deal);

      const last = await registerAndLock(session, deal, log);
      log(`Fondos bloqueados: ${explorerUrl(last)}`);
      log("Listo. Compartí el link de invitación desde “Mis acuerdos”.");
      // Not awaited: without focus the browser can leave this pending forever.
      void navigator.clipboard
        ?.writeText(`${location.origin}${location.pathname}#d=${encodeDeal(deal)}`)
        .catch(() => undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : JSON.stringify(err));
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
      <label>
        {campaign ? "Dirección del participante" : "Dirección de tu heredero"}
        <input value={claimant} onChange={(e) => setClaimant(e.target.value)} required placeholder="addr_test1…" />
      </label>
      {campaign && (
        <label>
          Dirección del verificador (quien atestigua los hitos)
          <input value={authority} onChange={(e) => setAuthority(e.target.value)} required placeholder="addr_test1…" />
        </label>
      )}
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
        <label>
          Hitos necesarios para cobrar
          <input type="number" min="1" value={required} onChange={(e) => setRequired(e.target.value)} required />
        </label>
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

      {error && <p className="alert">{error}</p>}
      {progress.length > 0 && (
        <ul className="progress">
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
      </div>
    </form>
  );
}
