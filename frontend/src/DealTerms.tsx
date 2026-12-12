import type { Deal } from "./lib/deal";
import { locale, t } from "./lib/i18n";
import { durationText, warningText, warningsFor } from "./lib/terms";

const date = (ms: number) => new Date(ms).toLocaleString(locale(), { hourCycle: "h23" });

/** Everything that decides who gets paid and when, with full key hashes. */import { tokenName } from "./lib/tokens";

export function DealTerms({ deal, keyHash }: { deal: Deal; keyHash?: string }) {
  const { params, terms } = deal;
  const { rule } = params;
  const campaign = rule.kind === "milestones";
  const party = (hash: string) => (
    <>
      <code>{hash}</code>
      {hash === keyHash && <strong> {t("(vos)", "(you)")}</strong>}
    </>
  );
  return (
    <>
      <dl className="terms">
        <dt>{t("Monto", "Amount")}</dt>
        <dd>
          {(Number(terms.lovelace) / 1_000_000).toLocaleString(locale())} ADA
          {terms.tokens?.map((token) => (
            <div key={token.policyId + token.assetName}>
              {token.total.toString()} × {tokenName(token.assetName)} <small>policy {token.policyId}</small>
            </div>
          ))}
          {terms.tokens && (
            <small>{t("El nombre de un token lo elige quien lo crea: compará el policy id.", "A token's name is chosen by whoever created it: compare the policy id.")}</small>
          )}
        </dd>
        {deal.tranches && params.rule.kind === "milestones" && (
          <>
            <dt>{t("Pago por tramos", "Paid in tranches")}</dt>
            <dd>
              {t(`Cada hito libera una de ${params.rule.required} partes iguales. No hace falta cumplirlos todos para cobrar las primeras.`, `Each milestone releases one of ${params.rule.required} equal parts. You do not need all of them to collect the first ones.`)}
            </dd>
          </>
        )}
        {params.stake && (
          <>
            <dt>{t("Staking de lo bloqueado", "Staking of the locked funds")}</dt>
            <dd>
              <code>{params.stake}</code>
              <small>{t("Las recompensas van a quien tiene esta clave de staking.", "Rewards go to whoever holds this staking key.")}</small>
            </dd>
          </>
        )}
        <dt>{campaign ? t("Cobra (participante)", "Collects (participant)") : t("Cobra (heredero)", "Collects (heir)")}</dt>
        <dd>{party(params.claimant)}</dd>
        <dt>{campaign ? t("Verifica los hitos", "Verifies the milestones") : t("Da señales de vida", "Checks in")}</dt>
        <dd>
          {params.committee ? (
            <>
              {t(`Cada hito necesita ${params.committee.threshold} de estas ${params.committee.members.length} firmas:`, `Each milestone needs ${params.committee.threshold} of these ${params.committee.members.length} signatures:`)}
              {params.committee.members.map((member) => (
                <div key={member}>{party(member)}</div>
              ))}
            </>
          ) : (
            party(params.authority)
          )}
        </dd>
        <dt>{t("Financia y recupera", "Funds and recovers")}</dt>
        <dd>{party(params.locker)}</dd>
        <dt>{t("Condición", "Condition")}</dt>
        <dd>
          {rule.kind === "milestones"
            ? deal.tranches
              ? t(`Cada tramo se abre con su hito: el 1.º con 1 atestiguado, el último con ${rule.required}`, `Each tranche opens with its milestone: the 1st with 1 attested, the last with ${rule.required}`)
              : t(`${rule.required} hito(s) atestiguado(s)`, `${rule.required} milestone(s) attested`)
            : t(`${durationText(rule.graceMs)} sin señales de vida`, `${durationText(rule.graceMs)} without a check-in`)}
        </dd>
        <dt>{t("Se libera", "Released")}</dt>
        <dd>
          {t("de", "from")} {date(terms.startTime)} {t("a", "to")} {date(terms.endTime)}
        </dd>
        <dt>{t("Lo no cobrado se puede recuperar desde", "What is not collected can be recovered from")}</dt>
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
          <p className="muted">{t("Los criterios los escribió quien creó el acuerdo; el contrato solo cuenta hitos.", "The criteria were written by whoever created the deal; the contract only counts milestones.")}</p>
        </>
      )}
      {warningsFor(deal).map((warning) => (
        <p className="alert" key={warning}>
          {warningText(warning)}
        </p>
      ))}
    </>
  );
}
