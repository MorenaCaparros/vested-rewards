import { Legal, type LegalKind } from "./Legal";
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
import { getLang, setLang, t, useLang } from "./lib/i18n";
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
  const lang = useLang();
  const provider = useMemo(createProvider, []);
  const [session, setSession] = useState<Session | null>(null);
  const [wallets, setWallets] = useState<{ id: string; name: string }[]>([]);
  const [deals, setDeals] = useState<Deal[]>(() => loadDeals());
  const [error, setError] = useState("");
  const [tab, setTab] = useState<"home" | "deals" | "create" | "demo">("home");
  const [legal, setLegal] = useState<LegalKind | null>(null);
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
          setError(t("Ya tenés guardado un acuerdo con ese identificador y otras condiciones. No lo reemplazamos.", "You already have a deal with that identifier and different terms. We do not replace it."));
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
      <a className="skip" href="#contenido">{t("Saltar al contenido", "Skip to content")}</a>
      <header>
        <div className="brand">
          <Logo /> Vested Rewards
        </div>
        <div className="row">
          <span className="pill">{NETWORK}</span>
          {session ? (
            <>
              <button className="pill" title={t("Copiar mi dirección", "Copy my address")}
                onClick={() => navigator.clipboard.writeText(session.address)}>
                {session.walletName} · {session.address.slice(0, 14)}…{session.address.slice(-4)} <Icon name="copy" size={14} plain />
              </button>
              <button className="link" title={t("Volver a leer la cuenta de la wallet, por ejemplo si la cambiaste", "Read the wallet account again, for example if you switched it")}
                onClick={() => void onConnect(session.walletName, true)}>
                {t("Reconectar", "Reconnect")}
              </button>
              <button className="link" title={t("Olvidar la cuenta en esta página. Tu wallet no se toca.", "Forget the account on this page. Your wallet is not touched.")}
                onClick={() => { setSession(null); setError(""); }}>
                {t("Desconectar", "Disconnect")}
              </button>
            </>
          ) : (
            provider && wallets.map((w) => (
              <button key={w.id} className="primary" onClick={() => onConnect(w.id)}>
                {t("Conectar", "Connect")} {w.name}
              </button>
            ))
          )}
          <button className="link" aria-label={lang === "en" ? "Cambiar a español" : "Switch to English"}
            onClick={() => setLang(getLang() === "en" ? "es" : "en")}>
            {lang === "en" ? "ES" : "EN"}
          </button>
        </div>
      </header>

      {error && <p className="alert" role="alert">{error}</p>}

      {legal && <Legal kind={legal} onBack={() => setLegal(null)} />}
      {!legal && (<>

      {provider === null && tab !== "demo" && tab !== "home" && (
        <section className="card">
          <h2>{t("Falta la clave del proveedor", "The provider key is missing")}</h2>
          <p>
            {t("Copiá", "Copy")} <code>frontend/.env.example</code> {t("a", "to")} <code>frontend/.env.local</code>,{" "}
            {t("completá una clave de Demeter, Koios o Blockfrost para preprod y reiniciá", "fill in a Demeter, Koios or Blockfrost key for preprod and restart")}{" "}
            <code>just frontend</code>.
          </p>
        </section>
      )}

      {invite && (
        <section className="card" aria-labelledby="invite-title">
          <h2 id="invite-title">{t("Te invitaron a:", "You were invited to:")} {invite.title}</h2>
          <p className="muted">
            {t("El título lo escribió quien mandó el link. Revisá las condiciones antes de guardarlo.", "The title was written by whoever sent the link. Check the terms before saving it.")}
          </p>
          <DealTerms deal={invite} keyHash={session?.keyHash} />
          <div className="row">
            <button className="primary" onClick={() => { setDeals(saveDeal(invite)); setInvite(null); }}>
              {t("Guardar en mis acuerdos", "Save to my deals")}
            </button>
            <button onClick={() => setInvite(null)}>{t("Descartar", "Dismiss")}</button>
          </div>
        </section>
      )}

      {session && tab === "deals" && pending.length > 0 && (
        <section className="card today">
          <h2>{t("Para hacer ahora", "To do now")}</h2>
          <ul>
            {pending.map((d) => (
              <li key={dealId(d)}>
                <strong>{d.title}</strong>: {todos[dealId(d)]}
              </li>
            ))}
          </ul>
        </section>
      )}

      <nav aria-label={t("Secciones", "Sections")}>
        <button aria-current={tab === "home" ? "page" : undefined} className={tab === "home" ? "tab active" : "tab"} onClick={() => setTab("home")}>
          {t("Inicio", "Home")}
        </button>
        {provider && (
        <button aria-current={tab === "deals" ? "page" : undefined} className={tab === "deals" ? "tab active" : "tab"} onClick={() => setTab("deals")}>
          {t("Mis acuerdos", "My deals")} ({deals.length})
        </button>
        )}
        {provider && (
        <button aria-current={tab === "create" ? "page" : undefined} className={tab === "create" ? "tab active" : "tab"} onClick={() => setTab("create")}>
          {t("Crear", "Create")}
        </button>
        )}
        <button aria-current={tab === "demo" ? "page" : undefined} className={tab === "demo" ? "tab active" : "tab"} onClick={() => setTab("demo")}>
          {t("Probar sin wallet", "Try without a wallet")}
        </button>
      </nav>

      <div id="contenido" className={`tab-${tab}`} tabIndex={-1}>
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
            {t("Todavía no tenés acuerdos en este navegador. Creá uno, o abrí el link de invitación que te hayan mandado. Los acuerdos se guardan solo en el navegador donde los creaste.", "You have no deals in this browser yet. Create one, or open an invitation link someone sent you. Deals are kept only in the browser where you created them.")}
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
      </>)}
      <footer className="legal-links">
        <button className="link" onClick={() => setLegal("terms")}>{t("Términos de uso", "Terms of use")}</button>
        <button className="link" onClick={() => setLegal("privacy")}>{t("Privacidad", "Privacy")}</button>
      </footer>
    </main>
  );
}

function CardFor({ tranches, ...props }: Parameters<typeof DealCard>[0] & { tranches?: boolean }) {
  return tranches ? <TrancheCard {...props} /> : <DealCard {...props} />;
}
