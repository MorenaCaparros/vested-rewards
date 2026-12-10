import { BrowserWallet } from "@meshsdk/core";
import { useCallback, useEffect, useMemo, useState } from "react";

import { CreateForm } from "./CreateForm";
import { DealCard } from "./DealCard";
import { DealTerms } from "./DealTerms";
import { Demo } from "./Demo";
import { connect, createProvider, NETWORK, type Session } from "./lib/chain";
import { conflictingDeal, decodeDeal, dealId, loadDeals, removeDeal, saveDeal, type Deal } from "./lib/deal";

/** A link like `#d=<code>` adds that deal to this browser. */
function dealFromLocation(): { deal?: Deal; error?: string } {
  const code = new URLSearchParams(window.location.hash.slice(1)).get("d");
  if (code === null) return {};
  try {
    return { deal: decodeDeal(code) };
  } catch (err) {
    return { error: (err as Error).message };
  }
}

export function App() {
  const provider = useMemo(createProvider, []);
  const [session, setSession] = useState<Session | null>(null);
  const [wallets, setWallets] = useState<{ id: string; name: string }[]>([]);
  const [deals, setDeals] = useState<Deal[]>(() => loadDeals());
  const [error, setError] = useState("");
  const [tab, setTab] = useState<"deals" | "create" | "demo">("deals");
  // A link someone sent: shown in full, and saved only if accepted.
  const [invite, setInvite] = useState<Deal | null>(null);
  const [todos, setTodos] = useState<Record<string, string>>({});

  const onTodo = useCallback((id: string, todo: string | null) => {
    setTodos((current) => {
      if ((current[id] ?? null) === todo) return current;
      const { [id]: _, ...rest } = current;
      return todo ? { ...rest, [id]: todo } : rest;
    });
  }, []);
  const pending = deals.filter((d) => todos[dealId(d)]);

  useEffect(() => {
    // Wallet extensions inject themselves some time after the page loads, and
    // some take a few seconds: keep looking for a while.
    let tries = 0;
    const timer = setInterval(() => {
      const found = BrowserWallet.getInstalledWallets().map((w) => ({ id: w.id, name: w.name }));
      setWallets(found);
      if (++tries >= 20) clearInterval(timer);
    }, 500);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const open = () => {
      const { deal, error } = dealFromLocation();
      if (deal) {
        if (conflictingDeal(deal)) {
          setError("Ya tenés guardado un acuerdo con ese identificador y otras condiciones. No lo reemplazamos.");
        } else {
          setInvite(deal);
        }
        setTab("deals");
        history.replaceState(null, "", window.location.pathname);
      }
      if (error) setError(error);
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []);

  const onConnect = async (id: string) => {
    setError("");
    try {
      setSession(await connect(id, provider!));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <main>
      <header>
        <div>
          <h1>Vested Rewards</h1>
          <p className="muted">Plata que se libera de a poco, y solo si se cumple una condición.</p>
        </div>
        <span className="badge">{NETWORK}</span>
      </header>

      {error && <p className="alert">{error}</p>}

      {provider === null ? (
        <section className="card">
          <h2>Falta la clave del proveedor</h2>
          <p>
            Copiá <code>frontend/.env.example</code> a <code>frontend/.env.local</code>, completá una
            clave de Blockfrost o Koios para preprod y reiniciá <code>just frontend</code>.
          </p>
        </section>
      ) : session === null ? (
        <section className="card">
          <h2>Conectá tu wallet</h2>
          {wallets.length === 0 ? (
            <p>
              No encontramos ninguna wallet de Cardano. Instalá Eternl o Lace, cambiala a preprod y
              recargá la página.
            </p>
          ) : (
            <div className="row">
              {wallets.map((w) => (
                <button key={w.id} onClick={() => onConnect(w.id)}>
                  {w.name}
                </button>
              ))}
            </div>
          )}
        </section>
      ) : (
        <p className="muted">
          Conectado con {session.walletName}: <code>{session.address.slice(0, 24)}…</code>{" "}
          <button
            className="link"
            onClick={() => navigator.clipboard.writeText(session.address)}
          >
            copiar mi dirección
          </button>
        </p>
      )}

      {invite && (
        <section className="card">
          <h2>Te invitaron a: {invite.title}</h2>
          <p className="muted">
            El título lo escribió quien mandó el link. Revisá las condiciones antes de guardarlo.
          </p>
          <DealTerms deal={invite} keyHash={session?.keyHash} />
          <div className="row">
            <button className="primary" onClick={() => { setDeals(saveDeal(invite)); setInvite(null); }}>
              Guardar en mis acuerdos
            </button>
            <button onClick={() => setInvite(null)}>Descartar</button>
          </div>
        </section>
      )}

      {session && tab === "deals" && pending.length > 0 && (
        <section className="card today">
          <h2>Para hacer ahora</h2>
          <ul>
            {pending.map((d) => (
              <li key={dealId(d)}>
                <strong>{d.title}</strong>: {todos[dealId(d)]}
              </li>
            ))}
          </ul>
        </section>
      )}

      <nav>
        <button className={tab === "deals" ? "tab active" : "tab"} onClick={() => setTab("deals")}>
          Mis acuerdos ({deals.length})
        </button>
        <button className={tab === "create" ? "tab active" : "tab"} onClick={() => setTab("create")}>
          Crear
        </button>
        <button className={tab === "demo" ? "tab active" : "tab"} onClick={() => setTab("demo")}>
          Probar sin wallet
        </button>
      </nav>

      {tab === "demo" ? (
        <Demo />
      ) : tab === "create" ? (
        <CreateForm
          session={session}
          onCreated={(deal) => setDeals(saveDeal(deal))}
          onDone={() => setTab("deals")}
        />
      ) : deals.length === 0 ? (
        <section className="card">
          <p>
            Todavía no tenés acuerdos. Creá uno, o abrí el link de invitación que te hayan mandado.
          </p>
        </section>
      ) : (
        deals.map((deal) => (
          <DealCard
            key={dealId(deal)}
            deal={deal}
            session={session}
            onTodo={onTodo}
            onRemove={() => setDeals(removeDeal(dealId(deal)))}
          />
        ))
      )}
    </main>
  );
}
