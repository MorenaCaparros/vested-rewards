import { useEffect, useState, type FormEvent } from "react";

import { explorerUrl, keyHashOf, send, type Session } from "./lib/chain";
import {
  creating, dealId, encodeDeal, MAX_MILESTONES, MAX_TRANCHES, MIN_TRANCHE, MAX_VERIFIERS, setPendingLock,
  type Deal, type Template,
} from "./lib/deal";
import { serviceFee } from "./lib/fee";
import { registerAndLock } from "./lib/lock";
import { deserializeAddress } from "@meshsdk/core";

import { AddressInput } from "./AddressInput";
import { TokenPicker } from "./TokenPicker";
import { clearDraft, loadDraft, saveDraft } from "./lib/draft";
import { friendly } from "./lib/friendly";
import { t } from "./lib/i18n";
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

const templates = (): Record<Template, { name: string; pitch: string }> => ({
  campaign: {
    name: t("Recompensas por hitos", "Milestone rewards"),
    pitch: t(
      "Se libera de a poco, y solo se puede cobrar cuando un verificador atestigua los hitos.",
      "Released little by little, and only collectable once a verifier attests the milestones.",
    ),
  },
  inheritance: {
    name: t("Herencia con señales de vida", "Inheritance with check-ins"),
    pitch: t(
      "Se libera de a poco desde que bloqueás los fondos. Tu heredero solo cobra si dejás de dar señales de vida.",
      "Released little by little from the moment you lock the funds. Your heir can only collect if you stop checking in.",
    ),
  },
});

const UNIT_NAME: Record<Unit, () => string> = {
  minutos: () => t("minutos", "minutes"),
  horas: () => t("horas", "hours"),
  días: () => t("días", "days"),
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
    {
      const name = next[to]!.name.trim() || t(`Hito ${from + 1}`, `Milestone ${from + 1}`);
      setMoved(t(`«${name}» ahora es el hito ${to + 1} de ${next.length}.`, `“${name}” is now milestone ${to + 1} of ${next.length}.`));
    }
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
      if (lovelace < 5_000_000n) throw new Error(t("El monto mínimo es 5 ADA.", "The minimum amount is 5 ADA."));
      const length = Number(duration) * UNITS[unit];
      if (!(length > 0)) throw new Error(t("La duración tiene que ser mayor que cero.", "The duration must be greater than zero."));
      if (!campaign && Number(grace) >= Number(duration)) {
        throw new Error(t("El plazo sin señales tiene que ser menor que la duración.", "The no-check-in period must be shorter than the duration."));
      }

      const members = campaign ? verifiers.map(keyHashOf) : [];
      if (new Set(members).size !== members.length) throw new Error(t("Hay un verificador repetido.", "A verifier is listed twice."));
      const needed = Math.min(Number(threshold), members.length);
      const named = milestones.map((m, i) => ({
        name: m.name.trim() || t(`Hito ${i + 1}`, `Milestone ${i + 1}`),
        criteria: m.criteria.trim(),
      }));

      const locked = Object.entries(tokens).map(([unit, quantity]) => {
        if (!/^[1-9][0-9]*$/.test(quantity)) throw new Error(t("Revisá las cantidades de los tokens.", "Check the token amounts."));
        return { policyId: unit.slice(0, 56), assetName: unit.slice(56), total: BigInt(quantity) };
      });

      const inTranches = campaign && tranches;
      if (inTranches) {
        if (named.length < 2 || named.length > MAX_TRANCHES) {
          throw new Error(t(`Para pagar por tramos hacen falta de 2 a ${MAX_TRANCHES} hitos.`, `Paying in tranches needs 2 to ${MAX_TRANCHES} milestones.`));
        }
        if (members.length > 1) throw new Error(t("El pago por tramos usa un solo verificador por ahora.", "Paying in tranches uses a single verifier for now."));
        if (locked.length > 0) throw new Error(t("El pago por tramos es solo en ADA por ahora.", "Paying in tranches is ADA only for now."));
        if (lovelace / BigInt(named.length) < MIN_TRANCHE) {
          throw new Error(t("Cada tramo tiene que ser de al menos 5 ADA.", "Each tranche must be at least 5 ADA."));
        }
      }

      // The stake key travels in the wallet's own address.
      const stake = staking ? deserializeAddress(session.address).stakeCredentialHash : "";
      if (staking && !stake) {
        throw new Error(t("Tu dirección no tiene clave de staking: destildá la opción para seguir.", "Your address has no staking key: untick the option to continue."));
      }

      const seed = await session.rewards.selectSeed();
      const now = Date.now();
      const deal: Deal = {
        ...(campaign && { milestones: named }),
        title: title.trim() || templates()[template].name,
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

      log(t("1 de 3 · Creando la condición (firmá en tu wallet)…", "1 of 3 · Creating the condition (sign in your wallet)…"));
      const first = await send(
        session,
        await session.rewards.createCondition(
          deal.params,
          campaign ? { kind: "attested", count: 0 } : { kind: "heartbeat", lastCheckin: Date.now() },
        ),
      );
      log(`${t("Condición creada", "Condition created")}: ${explorerUrl(first)}`);
      // Saved from here on, so nothing is lost if a later step fails.
      inProgress = dealId(deal);
      creating.add(inProgress);
      setPendingLock(inProgress, "");
      clearDraft();
      onCreated(deal);

      const last = await registerAndLock(session, deal, log);
      log(`${t("Fondos bloqueados", "Funds locked")}: ${explorerUrl(last)}`);
      log(t("Listo. Compartí el link de invitación desde “Mis acuerdos”.", "Done. Share the invitation link from “My deals”."));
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

  const amount = Number(ada);
  const fee = Number.isFinite(amount) && amount > 0 ? serviceFee(BigInt(Math.round(amount * 1_000_000))) : undefined;

  return (
    <form className={`card ${template}`} onSubmit={submit}>
      <div className="templates">
        {(["campaign", "inheritance"] as Template[]).map((key) => (
          <button
            type="button"
            key={key}
            className={template === key ? "template active" : "template"}
            onClick={() => setTemplate(key)}
          >
            <strong>{templates()[key].name}</strong>
            <span>{templates()[key].pitch}</span>
          </button>
        ))}
      </div>

      <label>
        {t("Nombre", "Name")}
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80}
          placeholder={campaign ? t("Beca de formación 2027", "Training grant 2027") : t("Para mi hija", "For my daughter")} />
      </label>
      <AddressInput label={campaign ? t("Dirección del participante", "Participant address") : t("Dirección de tu heredero", "Your heir's address")}
        value={claimant} onChange={setClaimant} />
      {campaign && (
        <fieldset>
          <legend>{t("Quién atestigua los hitos", "Who attests the milestones")}</legend>
          {verifiers.map((value, i) => (
            <div key={i}>
              <AddressInput label={verifiers.length > 1 ? t(`Verificador ${i + 1}`, `Verifier ${i + 1}`) : t("Dirección del verificador", "Verifier address")}
                value={value} mine={session?.address}
                onChange={(next) => setVerifiers(verifiers.map((v, j) => (j === i ? next : v)))} />
              {verifiers.length > 1 && (
                <button type="button" className="link" onClick={() => setVerifiers(verifiers.filter((_, j) => j !== i))}>
                  {t(`Quitar verificador ${i + 1}`, `Remove verifier ${i + 1}`)}
                </button>
              )}
            </div>
          ))}
          {verifiers.length < MAX_VERIFIERS && (
            <button type="button" className="link" onClick={() => setVerifiers([...verifiers, ""])}>
              {t("+ Sumar otro verificador (opcional)", "+ Add another verifier (optional)")}
            </button>
          )}
          {verifiers.length > 1 && (
            <label>
              {t("Firmas necesarias para cada hito", "Signatures needed for each milestone")}
              <select value={Math.min(Number(threshold), verifiers.length)} onChange={(e) => setThreshold(e.target.value)}>
                {verifiers.map((_, i) => (
                  <option key={i} value={i + 1}>{i + 1} {t("de", "of")} {verifiers.length}</option>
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
          {t("Que mis ADA sigan haciendo staking mientras están bloqueados. Las recompensas son mías, si mi wallet ya delega a un pool.", "Keep my ADA staking while locked. The rewards are mine, if my wallet already delegates to a pool.")}
        </span>
      </label>
      <div className="row">
        <label>
          {t("Monto (ADA)", "Amount (ADA)")}
          <input type="number" min="5" step="1" value={ada} onChange={(e) => setAda(e.target.value)} required />
        </label>
        <label>
          {t("Se libera durante", "Released over")}
          <input type="number" min="1" value={duration} onChange={(e) => setDuration(e.target.value)} required />
        </label>
        <label>
          {t("Unidad", "Unit")}
          <select value={unit} onChange={(e) => setUnit(e.target.value as Unit)}>
            {Object.keys(UNITS).map((u) => (
              <option key={u} value={u}>{UNIT_NAME[u as Unit]()}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="chips">
        {([[t("Demo rápida", "Quick demo"), "10", "minutos", "3"], [t("1 semana", "1 week"), "7", "días", "2"], [t("3 meses", "3 months"), "90", "días", "30"]] as const).map(
          ([name, length, u, silence]) => (
            <button type="button" key={name} onClick={() => { setDuration(length); setUnit(u); setGrace(silence); }}>
              {name}
            </button>
          ),
        )}
      </div>
      {campaign ? (
        <fieldset>
          <legend>{t("Hitos a cumplir para poder cobrar", "Milestones to meet before collecting")}</legend>
          <label className="check">
            <input type="checkbox" checked={tranches} onChange={(e) => setTranches(e.target.checked)} />
            <span>
              {t(`Pagar por tramos: cada hito libera su parte, sin esperar a los demás (de 2 a ${MAX_TRANCHES} hitos, 2 ADA de depósito por cada uno).`, `Pay in tranches: each milestone releases its own share without waiting for the others (2 to ${MAX_TRANCHES} milestones, 2 ADA deposit each).`)}
            </span>
          </label>
          {milestones.map((m, i) => {
            const change = (part: Partial<typeof m>) =>
              setMilestones(milestones.map((old, j) => (j === i ? { ...old, ...part } : old)));
            return (
              <div className="line" key={i}>
                <input value={m.name} maxLength={60} placeholder={t(`Hito ${i + 1}: nombre`, `Milestone ${i + 1}: name`)} aria-label={t(`Nombre del hito ${i + 1}`, `Name of milestone ${i + 1}`)}
                  onChange={(e) => change({ name: e.target.value })} />
                <input value={m.criteria} maxLength={240} placeholder={t("Qué hay que entregar", "What must be delivered")} aria-label={t(`Criterio del hito ${i + 1}`, `Criteria of milestone ${i + 1}`)}
                  onChange={(e) => change({ criteria: e.target.value })} />
                {milestones.length > 1 && (
                  <button type="button" aria-label={t(`Subir el hito ${i + 1}`, `Move milestone ${i + 1} up`)} disabled={i === 0}
                    onClick={() => move(i, -1)}>↑</button>
                )}
                {milestones.length > 1 && (
                  <button type="button" aria-label={t(`Bajar el hito ${i + 1}`, `Move milestone ${i + 1} down`)} disabled={i === milestones.length - 1}
                    onClick={() => move(i, 1)}>↓</button>
                )}
                {milestones.length > 1 && (
                  <button type="button" aria-label={t(`Quitar hito ${i + 1}`, `Remove milestone ${i + 1}`)}
                    onClick={() => setMilestones(milestones.filter((_, j) => j !== i))}>{t("Quitar", "Remove")}</button>
                )}
              </div>
            );
          })}
          <p className="muted" aria-live="polite">{moved}</p>
          {milestones.length < MAX_MILESTONES && (
            <button type="button" className="link" onClick={() => setMilestones([...milestones, { name: "", criteria: "" }])}>
              {t("+ Agregar hito", "+ Add milestone")}
            </button>
          )}
        </fieldset>
      ) : (
        <label>
          {t("Se abre si no das señales durante", "Opens if you do not check in for")} ({UNIT_NAME[unit]()})
          <input type="number" min="1" value={grace} onChange={(e) => setGrace(e.target.value)} required />
        </label>
      )}

      {!campaign && (
        <p className="muted">
          {t("El calendario empieza ahora, no cuando faltes: si ya terminó, tu heredero cobra todo junto.", "The schedule starts now, not when you are gone: if it has already ended, your heir collects everything at once.")}
        </p>
      )}

      <Timeline campaign={campaign} length={Number(duration) * UNITS[unit]} grace={Number(grace) * UNITS[unit]} />

      {fee && (
        <p className="muted" id="service-fee">
          {t(
            `Tarifa del servicio: ${Number(fee.lovelace) / 1_000_000} ADA (0,5 %, mínimo 2). Se paga una sola vez, en la misma firma que bloquea los fondos. Tus ADA siguen haciendo staking y esas recompensas son tuyas. Menos de 100 ADA no paga.`,
            `Service fee: ${Number(fee.lovelace) / 1_000_000} ADA (0.5%, minimum 2). Paid once, in the same signature that locks the funds. Your ADA keeps staking and those rewards are yours. Under 100 ADA there is no fee.`,
          )}
        </p>
      )}

      <p className="muted">
        {t("Lo que nadie cobre vuelve a vos pasado el doble de la duración. Tu wallet necesita colateral configurado.", "What nobody collects comes back to you after twice the duration. Your wallet needs collateral set up.")}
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
          {busy ? t("Procesando…", "Processing…") : session ? t("Crear y bloquear", "Create and lock") : t("Conectá tu wallet primero", "Connect your wallet first")}
        </button>
        {!busy && progress.length > 0 && !error && (
          <button type="button" onClick={onDone}>{t("Ver mis acuerdos", "See my deals")}</button>
        )}
        <button type="button" className="link"
          onClick={() => {
            clearDraft();
            window.location.reload();
          }}>
          {t("Borrar lo escrito", "Clear the form")}
        </button>
        {!session && (
          wallets.length > 0 ? (
            wallets.map((w) => (
              <button type="button" key={w.id} onClick={() => onConnect(w.id)}>{t("Conectar", "Connect")} {w.name}</button>
            ))
          ) : (
            <span className="muted">{t("Instalá Eternl en preprod para poder crear (es la wallet que probamos).", "Install Eternl on preprod to create (it is the wallet we tested).")}</span>
          )
        )}
      </div>
    </form>
  );
}
