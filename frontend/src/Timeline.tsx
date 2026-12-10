import { Icon, type IconName } from "./Icon";
import { durationText } from "./lib/terms";

/** What is going to happen, in order, before anyone signs. */
export function Timeline({ campaign, length, grace }: { campaign: boolean; length: number; grace: number }) {
  if (!(length > 0)) return null;
  const steps: { icon: IconName; when: string; what: string }[] = [
    { icon: "lock", when: "Hoy", what: "Bloqueás los fondos" },
    campaign
      ? { icon: "flag", when: "Cuando haya hitos", what: "El verificador atestigua y se abre el portón" }
      : { icon: "hourglass", when: `Tras ${durationText(grace)} sin señales`, what: "Se abre el portón para tu heredero" },
    { icon: "coin", when: `En ${durationText(length)}`, what: "Todo el monto quedó liberado" },
    { icon: "back", when: `En ${durationText(2 * length)}`, what: "Lo que nadie cobró puede volver a vos" },
  ];
  return (
    <ol className="timeline">
      {steps.map((step) => (
        <li key={step.what}>
          <span><Icon name={step.icon} /></span>
          <div>
            <small>{step.when}</small>
            {step.what}
          </div>
        </li>
      ))}
    </ol>
  );
}
