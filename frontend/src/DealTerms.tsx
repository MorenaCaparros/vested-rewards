import type { Deal } from "./lib/deal";
import { durationText, WARNING_TEXT, warningsFor } from "./lib/terms";

const date = (ms: number) => new Date(ms).toLocaleString("es-AR", { hourCycle: "h23" });

/** Everything that decides who gets paid and when, with full key hashes. */import { tokenName } from "./lib/tokens";

export function DealTerms({ deal, keyHash }: { deal: Deal; keyHash?: string }) {
  const { params, terms } = deal;
  const { rule } = params;
  const campaign = rule.kind === "milestones";
  const party = (hash: string) => (
    <>
      <code>{hash}</code>
      {hash === keyHash && <strong> (vos)</strong>}
    </>
  );
  return (
    <>
      <dl className="terms">
        <dt>Monto</dt>
        <dd>
          {(Number(terms.lovelace) / 1_000_000).toLocaleString("es-AR")} ADA
          {terms.tokens?.map((t) => (
            <div key={t.policyId + t.assetName}>
              {t.total.toString()} × {tokenName(t.assetName)} <small>policy {t.policyId}</small>
            </div>
          ))}
          {terms.tokens && (
            <small>El nombre de un token lo elige quien lo crea: compará el policy id.</small>
          )}
        </dd>
        {deal.tranches && params.rule.kind === "milestones" && (
          <>
            <dt>Pago por tramos</dt>
            <dd>
              Cada hito libera una de {params.rule.required} partes iguales. No hace falta cumplirlos todos para
              cobrar las primeras.
            </dd>
          </>
        )}
        {params.stake && (
          <>
            <dt>Staking de lo bloqueado</dt>
            <dd>
              <code>{params.stake}</code>
              <small>Las recompensas van a quien tiene esta clave de staking.</small>
            </dd>
          </>
        )}
        <dt>{campaign ? "Cobra (participante)" : "Cobra (heredero)"}</dt>
        <dd>{party(params.claimant)}</dd>
        <dt>{campaign ? "Verifica los hitos" : "Da señales de vida"}</dt>
        <dd>
          {params.committee ? (
            <>
              Cada hito necesita {params.committee.threshold} de estas {params.committee.members.length} firmas:
              {params.committee.members.map((member) => (
                <div key={member}>{party(member)}</div>
              ))}
            </>
          ) : (
            party(params.authority)
          )}
        </dd>
        <dt>Financia y recupera</dt>
        <dd>{party(params.locker)}</dd>
        <dt>Condición</dt>
        <dd>
          {rule.kind === "milestones"
            ? deal.tranches
              ? `Cada tramo se abre con su hito: el 1.º con 1 atestiguado, el último con ${rule.required}`
              : `${rule.required} hito(s) atestiguado(s)`
            : `${durationText(rule.graceMs)} sin señales de vida`}
        </dd>
        <dt>Se libera</dt>
        <dd>
          de {date(terms.startTime)} a {date(terms.endTime)}
        </dd>
        <dt>Lo no cobrado se puede recuperar desde</dt>
        <dd>{date(terms.recoveryTime)}</dd>
      </dl>
      {deal.milestones && (
        <>
          <ol className="criteria">
            {deal.milestones.map((m, i) => (
              <li key={i}>
                <strong>{m.name}</strong>
                {m.criteria && <span> — {m.criteria}</span>}
              </li>
            ))}
          </ol>
          <p className="muted">Los criterios los escribió quien creó el acuerdo; el contrato solo cuenta hitos.</p>
        </>
      )}
      {warningsFor(deal).map((warning) => (
        <p className="alert" key={warning}>
          {WARNING_TEXT[warning]}
        </p>
      ))}
    </>
  );
}
