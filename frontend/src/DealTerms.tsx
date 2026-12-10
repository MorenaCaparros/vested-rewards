import type { Deal } from "./lib/deal";
import { durationText, WARNING_TEXT, warningsFor } from "./lib/terms";

const date = (ms: number) => new Date(ms).toLocaleString("es-AR", { hourCycle: "h23" });

/** Everything that decides who gets paid and when, with full key hashes. */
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
        <dd>{(Number(terms.lovelace) / 1_000_000).toLocaleString("es-AR")} ADA</dd>
        <dt>{campaign ? "Cobra (participante)" : "Cobra (heredero)"}</dt>
        <dd>{party(params.claimant)}</dd>
        <dt>{campaign ? "Verifica los hitos" : "Da señales de vida"}</dt>
        <dd>{party(params.authority)}</dd>
        <dt>Financia y recupera</dt>
        <dd>{party(params.locker)}</dd>
        <dt>Condición</dt>
        <dd>
          {rule.kind === "milestones"
            ? `${rule.required} hito(s) atestiguado(s)`
            : `${durationText(rule.graceMs)} sin señales de vida`}
        </dd>
        <dt>Se libera</dt>
        <dd>
          de {date(terms.startTime)} a {date(terms.endTime)}
        </dd>
        <dt>Lo no cobrado se puede recuperar desde</dt>
        <dd>{date(terms.recoveryTime)}</dd>
      </dl>
      {warningsFor(deal).map((warning) => (
        <p className="alert" key={warning}>
          {WARNING_TEXT[warning]}
        </p>
      ))}
    </>
  );
}
