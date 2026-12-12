import { t } from "./lib/i18n";
import { Icon, type IconName } from "./Icon";
import { durationText } from "./lib/terms";

/** What is going to happen, in order, before anyone signs. */
export function Timeline({ campaign, length, grace }: { campaign: boolean; length: number; grace: number }) {
  if (!(length > 0)) return null;
  const steps: { icon: IconName; when: string; what: string }[] = [
    { icon: "lock", when: t("Hoy", "Today"), what: t("Bloqueás los fondos", "You lock the funds") },
    campaign
      ? { icon: "flag", when: t("Cuando haya hitos", "When milestones are met"), what: t("El verificador atestigua y se abre el portón", "The verifier attests and the gate opens") }
      : { icon: "hourglass", when: t(`Tras ${durationText(grace)} sin señales`, `After ${durationText(grace)} with no check-in`), what: t("Se abre el portón para tu heredero", "The gate opens for your heir") },
    { icon: "coin", when: t(`En ${durationText(length)}`, `In ${durationText(length)}`), what: t("Todo el monto quedó liberado", "The whole amount is released") },
    { icon: "back", when: t(`En ${durationText(2 * length)}`, `In ${durationText(2 * length)}`), what: t("Lo que nadie cobró puede volver a vos", "What nobody collected can return to you") },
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
