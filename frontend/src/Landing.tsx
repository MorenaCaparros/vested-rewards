import { Gate } from "./Gate";
import { Icon } from "./Icon";
import { useEffect, useState } from "react";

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
            Plata que se libera <em>cuando se cumple</em> lo prometido
          </h1>
          <p>
            Becas y premios que se ganan hito a hito. Herencias que solo se abren si dejás de dar
            señales. Sin intermediarios que guarden tus fondos.
          </p>
          <div className="row">
            <button className="primary big" onClick={onDemo}>Probar ahora, sin wallet</button>
            {wallets.map((w) => (
              <button className="big" key={w.id} onClick={() => onConnect(w.id)}>
                Conectar {w.name}
              </button>
            ))}
          </div>
          {demoOnly ? (
            <p className="muted">
              Esta es la demostración en línea: no toca la cadena. Para usarla en preprod con tu wallet,{" "}
              <a href="https://github.com/MorenaCaparros/vested-rewards#run-the-app-preprod">
                corré el proyecto con tu propia clave
              </a>
              .
            </p>
          ) : (
            wallets.length === 0 && (
              <p className="muted">
                Para usarlo con fondos de prueba, instalá Eternl o Lace en preprod y recargá.
              </p>
            )
          )}
        </div>
        <div className="hero-gate">
          <Gate open={open} />
          <span className={open ? "gate open" : "gate"}>{open ? "Condición cumplida" : "Esperando"}</span>
        </div>
      </div>

      <div className="uses">
        <article className="card campaign">
          <div className="tile"><Icon name="target" size={30} /></div>
          <h2>Recompensas por hitos</h2>
          <p>Quien participa avanza por un camino y cobra al cumplir. Lo no ganado vuelve a quien financió.</p>
        </article>
        <article className="card inheritance">
          <div className="tile"><Icon name="candle" size={30} /></div>
          <h2>Herencia con señales de vida</h2>
          <p>Mientras des señales, nada se mueve. Si faltás, tu heredero puede cobrar sin pedirle permiso a nadie.</p>
        </article>
      </div>
    </section>
  );
}
