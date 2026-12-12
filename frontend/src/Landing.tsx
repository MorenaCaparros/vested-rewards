import { Gate } from "./Gate";
import { Icon } from "./Icon";
import { useEffect, useState } from "react";

import { KeyPanel } from "./KeyPanel";
import { savedKey } from "./lib/userKey";
import { t } from "./lib/i18n";

type Props = {
  /** Built without a provider key: nothing here can reach the chain. */
  demoOnly: boolean;
  wallets: { id: string; name: string }[];
  onConnect: (id: string) => void;
  onDemo: () => void;
};

export function Landing({ demoOnly, wallets, onConnect, onDemo }: Props) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    // A few turns and it stays open: nothing keeps moving next to the text.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setOpen(true);
      return;
    }
    let turns = 0;
    const timer = setInterval(() => {
      setOpen((o) => !o);
      if (++turns >= 3) clearInterval(timer);
    }, 1400);
    return () => clearInterval(timer);
  }, []);

  return (
    <section className="landing">
      <div className="hero">
        <div>
          <h1>
            {t("Plata que se libera ", "Money that is released ")}
            <em>{t("cuando se cumple", "when the promise is kept")}</em>
            {t(" lo prometido", "")}
          </h1>
          <p>
            {t(
              "Becas y premios que se ganan hito a hito. Herencias que solo se abren si dejás de dar señales. Sin intermediarios que guarden tus fondos.",
              "Grants and prizes earned milestone by milestone. Inheritances that only open if you stop checking in. No middleman holds your funds.",
            )}
          </p>
          <div className="row">
            <button className="primary big" onClick={onDemo}>{t("Probar ahora, sin wallet", "Try it now, no wallet")}</button>
            {wallets.map((w) => (
              <button className="big" key={w.id} onClick={() => onConnect(w.id)}>
                {t("Conectar", "Connect")} {w.name}
              </button>
            ))}
          </div>
          {(demoOnly || savedKey() !== "") && <KeyPanel />}
          {demoOnly ? (
            <p className="muted">
              {t(
                "Esta es la demostración en línea: no toca la cadena. Para usarla en preprod con tu wallet, pegá tu clave arriba o ",
                "This is the online demo: it never touches the chain. To use it on preprod with your wallet, paste your key above or ",
              )}
              <a href="https://github.com/MorenaCaparros/vested-rewards#run-the-app-preprod">
                {t("corré el proyecto", "run the project")}
              </a>
              .
            </p>
          ) : (
            wallets.length === 0 && (
              <p className="muted">
                {t(
                  "Para usarlo con fondos de prueba, instalá Eternl (la wallet que probamos) en preprod y recargá.",
                  "To use it with test funds, install Eternl (the wallet we tested) on preprod and reload.",
                )}
              </p>
            )
          )}
        </div>
        <div className="hero-gate">
          <Gate open={open} />
          <span className={open ? "gate open" : "gate"}>{open ? t("Condición cumplida", "Condition met") : t("Esperando", "Waiting")}</span>
        </div>
      </div>

      <div className="uses">
        <article className="card campaign">
          <div className="tile"><Icon name="target" size={30} /></div>
          <h2>{t("Recompensas por hitos", "Milestone rewards")}</h2>
          <p>{t("Quien participa avanza por un camino y cobra al cumplir. Lo no ganado vuelve a quien financió.", "Participants move along a path and get paid as they deliver. What is not earned goes back to the funder.")}</p>
        </article>
        <article className="card inheritance">
          <div className="tile"><Icon name="candle" size={30} /></div>
          <h2>{t("Herencia con señales de vida", "Inheritance with check-ins")}</h2>
          <p>{t("Mientras des señales, nada se mueve. Si faltás, tu heredero puede cobrar sin pedirle permiso a nadie.", "While you keep checking in, nothing moves. If you are gone, your heir can collect without asking anyone.")}</p>
        </article>
      </div>
    </section>
  );
}
