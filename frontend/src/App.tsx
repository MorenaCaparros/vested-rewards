import { BrowserWallet } from "@meshsdk/core";
import { useCallback, useEffect, useMemo, useState } from "react";

import { CreateForm } from "./CreateForm";
import { DealCard } from "./DealCard";
import { TrancheCard } from "./TrancheCard";
import { DealTerms } from "./DealTerms";
import { Demo } from "./Demo";
import { Icon, IconGradient } from "./Icon";
import { Landing } from "./Landing";
import { Logo } from "./Logo";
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
  const [tab, setTab] = useState<"home" | "deals" | "create" | "demo">("home");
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

  const onConnect = async (id: string, stay = false) => {
    setError("");
    try {
      setSession(await connect(id, provider!));
      // Connecting from the create form leaves the form where it was.
      if (!stay) setTab("deals");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <main>
      <IconGradient />
      <a className="skip" href="#contenido">Saltar al contenido</a>
      <header>
        <div className="brand">
          <Logo /> Vested Rewards
        </div>
        <div className="row">
          <span className="pill">{NETWORK}</span>
          {session ? (
            <>
              <button className="pill" title="Copiar mi dirección"
                onClick={() => navigator.clipboard.writeText(session.address)}>
                {session.walletName} · {session.address.slice(0, 14)}…{session.address.slice(-4)} <Icon name="copy" size={14} plain />
              </button>
              <button className="link" title="Volver a leer la cuenta de la wallet, por ejemplo si la cambiaste"
                onClick={() => void onConnect(session.walletName, true)}>
                Reconectar
              </button>
            </>
          ) : (
            provider && wallets.map((w) => (
              <button key={w.id} className="primary" onClick={() => onConnect(w.id)}>
                Conectar {w.name}
              </button>
            ))
          )}
        </div>
      </header>

      {error && <p className="alert" role="alert">{error}</p>}

      {provider === null && tab !== "demo" && tab !== "home" && (
        <section className="card">
          <h2>Falta la clave del proveedor</h2>
          <p>
            Copiá <code>frontend/.env.example</code> a <code>frontend/.env.local</code>, completá una
            clave de Demeter, Koios o Blockfrost para preprod y reiniciá <code>just frontend</code>.
          </p>
        </section>
      )}

      {invite && (
        <section className="card" aria-labelledby="invite-title">
          <h2 id="invite-title">Te invitaron a: {invite.title}</h2>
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

      <nav aria-label="Secciones">
        <button aria-current={tab === "home" ? "page" : undefined} className={tab === "home" ? "tab active" : "tab"} onClick={() => setTab("home")}>
          Inicio
        </button>
        {provider && (
        <button aria-current={tab === "deals" ? "page" : undefined} className={tab === "deals" ? "tab active" : "tab"} onClick={() => setTab("deals")}>
          Mis acuerdos ({deals.length})
        </button>
        )}
        {provider && (
        <button aria-current={tab === "create" ? "page" : undefined} className={tab === "create" ? "tab active" : "tab"} onClick={() => setTab("create")}>
          Crear
        </button>
        )}
        <button aria-current={tab === "demo" ? "page" : undefined} className={tab === "demo" ? "tab active" : "tab"} onClick={() => setTab("demo")}>
          Probar sin wallet
        </button>
      </nav>

      <div id="contenido" tabIndex={-1}>
      {tab === "home" ? (
        <Landing demoOnly={!provider} wallets={session || !provider ? [] : wallets} onConnect={onConnect} onDemo={() => setTab("demo")} />
      ) : tab === "demo" ? (
        <Demo />
      ) : tab === "create" ? (
        <CreateForm
          session={session}
          wallets={provider ? wallets : []}
          onConnect={(id) => void onConnect(id, true)}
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
          <CardFor
            tranches={deal.tranches}
            key={dealId(deal)}
            deal={deal}
            session={session}
            onTodo={onTodo}
            onRemove={() => setDeals(removeDeal(dealId(deal)))}
          />
        ))
      )}
      </div>
    </main>
  );
}

function CardFor({ tranches, ...props }: Parameters<typeof DealCard>[0] & { tranches?: boolean }) {
  return tranches ? <TrancheCard {...props} /> : <DealCard {...props} />;
}
