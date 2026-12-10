import { useState } from "react";

import { Celebration } from "./Celebration";
import { Gate } from "./Gate";
import { Milestones } from "./Milestones";
import type { Template } from "./lib/deal";
import * as sim from "./lib/simulation";

const ada = (lovelace: bigint) =>
  `${(Number(lovelace) / 1_000_000).toLocaleString("es-AR", { maximumFractionDigits: 2 })} ADA`;

const STORY: Record<Template, string> = {
  campaign:
    "Una beca de 1.000 ADA que se libera en 90 días. Para cobrar, el verificador tiene que atestiguar 3 hitos.",
  inheritance:
    "1.000 ADA para tu heredero, que se liberan en un año. Solo puede cobrar si pasás 90 días sin dar señales.",
};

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
      <p className="alert">Simulación: nada de esto toca la cadena ni mueve fondos.</p>
      <div className="templates">
        {(["campaign", "inheritance"] as const).map((t) => (
          <button key={t} className={s.template === t ? "template active" : "template"} onClick={() => restart(t)}>
            <strong>{t === "campaign" ? "Recompensas por hitos" : "Herencia"}</strong>
          </button>
        ))}
      </div>

      <article className={`card ${s.template}`}>
        <p>{STORY[s.template]}</p>

        <label>
          Adelantar el tiempo: día {s.day}
          <input type="range" min="0" max={last} value={s.day}
            onChange={(e) => act(sim.advance(s, Number(e.target.value)))} />
        </label>
        <div className="bar" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
          <div style={{ width: `${percent}%` }} />
        </div>

        <div className="state">
          <Gate open={gate.open} />
          <p className={gate.open ? "gate open" : "gate"}>
            {gate.open ? "Portón abierto" : "Portón cerrado"} · {gate.reason}
            {!gate.open && gate.opensAt !== undefined ? `. Se abre pasado el día ${gate.opensAt}.` : ""}
          </p>
        </div>
        {s.rule.kind === "milestones" && s.condition.kind === "attested" && (
          <Milestones done={s.condition.count} required={s.rule.required}
            names={["Primer módulo", "Proyecto", "Presentación"]} />
        )}

        <p className="muted">
          Bloqueado: {ada(sim.locked(s))} · cobrado: {ada(s.claimed)}
          {s.recovered > 0n && ` · devuelto a quien financió: ${ada(s.recovered)}`}
        </p>

        <div className="row">
          <button className="primary" disabled={due === 0n}
            onClick={() => { setS(sim.claim(s)); setPaid({ id: paid.id + 1, amount: ada(due) }); }}>
            Cobrar {ada(due)}
          </button>
          {campaign ? (
            <button onClick={() => act(sim.attest(s))}
              disabled={s.condition.kind === "attested" && s.condition.count >= 3}>
              Atestiguar un hito (verificador)
            </button>
          ) : (
            <button onClick={() => act(sim.checkIn(s))}>Sigo acá (titular)</button>
          )}
          {sim.canRecover(s) && (
            <button onClick={() => act(sim.recover(s))}>Recuperar (quien financió)</button>
          )}
          <button className="link" onClick={() => restart(s.template)}>Empezar de nuevo</button>
        </div>

        {paid.amount && <Celebration key={paid.id} amount={paid.amount} note="Cobro simulado." />}
      </article>
    </>
  );
}
