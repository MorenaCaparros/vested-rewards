import { useState } from "react";

import { Celebration } from "./Celebration";
import { Gate } from "./Gate";
import { Milestones } from "./Milestones";
import type { Template } from "./lib/deal";
import { locale, t } from "./lib/i18n";
import * as sim from "./lib/simulation";

const ada = (lovelace: bigint) =>
  `${(Number(lovelace) / 1_000_000).toLocaleString(locale(), { maximumFractionDigits: 2 })} ADA`;

const story = (template: Template) =>
  template === "campaign"
    ? t(
        "Una beca de 1.000 ADA que se libera en 90 días. Para cobrar, el verificador tiene que atestiguar 3 hitos.",
        "A 1,000 ADA grant released over 90 days. To collect, the verifier must attest 3 milestones.",
      )
    : t(
        "1.000 ADA para tu heredero, que se liberan en un año. Solo puede cobrar si pasás 90 días sin dar señales.",
        "1,000 ADA for your heir, released over a year. They can only collect if you go 90 days without checking in.",
      );

/** Both uses, with no wallet and no waiting. Nothing here touches a chain. */
export function Demo() {
  const [s, setS] = useState(() => sim.start("campaign"));
  const [paid, setPaid] = useState({ id: 0, amount: "" });

  const gate = sim.gateOf(s);
  const due = sim.claimable(s);
  const campaign = s.template === "campaign";
  const last = s.terms.recoveryTime + 30;
  const percent = Math.min(100, Math.round((s.day / s.terms.endTime) * 100));

  const restart = (template: Template) => {
    setS(sim.start(template));
    setPaid({ id: 0, amount: "" });
  };
  const act = (next: sim.Simulation) => {
    setS(next);
    setPaid((p) => ({ ...p, amount: "" }));
  };

  return (
    <>
      <p className="alert">{t("Simulación: nada de esto toca la cadena ni mueve fondos.", "Simulation: none of this touches the chain or moves funds.")}</p>
      <div className="templates">
        {(["campaign", "inheritance"] as const).map((kind) => (
          <button key={kind} className={s.template === kind ? "template active" : "template"} onClick={() => restart(kind)}>
            <strong>{kind === "campaign" ? t("Recompensas por hitos", "Milestone rewards") : t("Herencia", "Inheritance")}</strong>
          </button>
        ))}
      </div>

      <article className={`card ${s.template}`}>
        <p>{story(s.template)}</p>

        <label>
          {t("Adelantar el tiempo: día", "Fast-forward time: day")} {s.day}
          <input type="range" min="0" max={last} value={s.day}
            onChange={(e) => act(sim.advance(s, Number(e.target.value)))} />
        </label>
        <div className="bar" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
          <div style={{ width: `${percent}%` }} />
        </div>

        <div className="state">
          <Gate open={gate.open} />
          <p className={gate.open ? "gate open" : "gate"}>
            {gate.open ? t("Portón abierto", "Gate open") : t("Portón cerrado", "Gate closed")} · {gate.reason}
            {!gate.open && gate.opensAt !== undefined ? t(`. Se abre pasado el día ${gate.opensAt}.`, `. Opens after day ${gate.opensAt}.`) : ""}
          </p>
        </div>
        {s.rule.kind === "milestones" && s.condition.kind === "attested" && (
          <Milestones done={s.condition.count} required={s.rule.required}
            names={[t("Primer módulo", "First module"), t("Proyecto", "Project"), t("Presentación", "Presentation")]} />
        )}

        <p className="muted">
          {t("Bloqueado", "Locked")}: {ada(sim.locked(s))} · {t("cobrado", "claimed")}: {ada(s.claimed)}
          {s.recovered > 0n && ` · ${t("devuelto a quien financió", "returned to the funder")}: ${ada(s.recovered)}`}
        </p>

        <div className="row">
          <button className="primary" disabled={due === 0n}
            onClick={() => { setS(sim.claim(s)); setPaid({ id: paid.id + 1, amount: ada(due) }); }}>
            {t("Cobrar", "Claim")} {ada(due)}
          </button>
          {campaign ? (
            <button onClick={() => act(sim.attest(s))}
              disabled={s.condition.kind === "attested" && s.condition.count >= 3}>
              {t("Atestiguar un hito (verificador)", "Attest a milestone (verifier)")}
            </button>
          ) : (
            <button onClick={() => act(sim.checkIn(s))}>{t("Sigo acá (titular)", "I am still here (owner)")}</button>
          )}
          {sim.canRecover(s) && (
            <button onClick={() => act(sim.recover(s))}>{t("Recuperar (quien financió)", "Recover (funder)")}</button>
          )}
          <button className="link" onClick={() => restart(s.template)}>{t("Empezar de nuevo", "Start over")}</button>
        </div>

        {paid.amount && <Celebration key={paid.id} amount={paid.amount} note={t("Cobro simulado.", "Simulated claim.")} />}
      </article>
    </>
  );
}
