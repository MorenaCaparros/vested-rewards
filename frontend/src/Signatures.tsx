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
            <strong>Falta {missing === 1 ? "1 firma" : `${missing} firmas`}.</strong> Mandale este código a
            otro verificador; vale por unas horas.
          </p>
          <button type="button" onClick={() => {
            void navigator.clipboard?.writeText(code).then(() => setCopied(true));
          }}>
            {copied ? "Código copiado" : "Copiar código"}
          </button>
          <input readOnly value={code} aria-label="Código para firmar" onFocus={(e) => e.target.select()} />
        </>
      )}
      <details>
        <summary>Me mandaron un código para firmar</summary>
        <input value={pasted} placeholder="Pegá el código" aria-label="Código recibido"
          onChange={(e) => setPasted(e.target.value)} />
        <button type="button" disabled={busy || !pasted.trim()} onClick={() => onSign(pasted)}>
          Revisar y firmar
        </button>
      </details>
    </div>
  );
}
