import { useState } from "react";

import { t } from "./lib/i18n";
import { forgetKey, isValidKey, savedKey, saveKey } from "./lib/userKey";

/** Use the published page on preprod with your own Demeter key. */
export function KeyPanel() {
  const [value, setValue] = useState("");
  const have = savedKey() !== "";
  const problem = value.trim() !== "" && !isValidKey(value);
  return (
    <details className="keypanel">
      <summary>{have ? t("Usando tu clave de Demeter", "Using your Demeter key") : t("Usar preprod con tu propia clave", "Use preprod with your own key")}</summary>
      {have ? (
        <>
          <p className="muted">{t("La clave está guardada solo en este navegador.", "The key is stored only in this browser.")}</p>
          <button type="button" onClick={() => { forgetKey(); location.reload(); }}>{t("Quitar la clave", "Remove the key")}</button>
        </>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); if (isValidKey(value)) { saveKey(value); location.reload(); } }}>
          <label>
            {t("Clave de Demeter para preprod (Blockfrost-compatible)", "Demeter key for preprod (Blockfrost-compatible)")}
            <input value={value} onChange={(e) => setValue(e.target.value)} autoComplete="off" spellCheck={false}
              aria-invalid={problem ? true : undefined} placeholder="abc123…" />
          </label>
          <p className={problem ? "help bad" : "help"}>
            {problem
              ? t("Pegá solo la clave, sin https:// ni barras.", "Paste only the key, without https:// or slashes.")
              : t("Se guarda solo en este navegador y se usa únicamente para hablar con Demeter. Usá una clave de prueba de preprod. Es gratis en demeter.run.", "Stored only in this browser and used only to talk to Demeter. Use a throwaway preprod key. It is free at demeter.run.")}
          </p>
          <button type="submit" className="primary" disabled={!isValidKey(value)}>{t("Guardar y usar", "Save and use")}</button>
        </form>
      )}
    </details>
  );
}
