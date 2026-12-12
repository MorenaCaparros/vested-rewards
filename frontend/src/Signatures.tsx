import { t } from "./lib/i18n";
import { useState } from "react";

/** The code one verifier passes to the next, and the box where it is pasted. */
export function Signatures({ code, missing, busy, onSign }: {
  code: string;
  missing: number;
  busy: boolean;
  onSign: (code: string) => void;
}) {
  const [pasted, setPasted] = useState("");
  const [copied, setCopied] = useState(false);
  return (
    <div className="signatures">
      {code && (
        <>
          <p>
            <strong>{t(`Falta ${missing === 1 ? "1 firma" : `${missing} firmas`}.`, `${missing === 1 ? "1 signature" : `${missing} signatures`} missing.`)}</strong>{" "}
            {t("Mandale este código a otro verificador; vale por unas horas.", "Send this code to another verifier; it is valid for a few hours.")}
          </p>
          <button type="button" onClick={() => {
            void navigator.clipboard?.writeText(code).then(() => setCopied(true));
          }}>
            {copied ? t("Código copiado", "Code copied") : t("Copiar código", "Copy code")}
          </button>
          <input readOnly value={code} aria-label={t("Código para firmar", "Code to sign")} onFocus={(e) => e.target.select()} />
        </>
      )}
      <details>
        <summary>{t("Me mandaron un código para firmar", "I was sent a code to sign")}</summary>
        <input value={pasted} placeholder={t("Pegá el código", "Paste the code")} aria-label={t("Código recibido", "Received code")}
          onChange={(e) => setPasted(e.target.value)} />
        <button type="button" disabled={busy || !pasted.trim()} onClick={() => onSign(pasted)}>
          {t("Revisar y firmar", "Review and sign")}
        </button>
      </details>
    </div>
  );
}
