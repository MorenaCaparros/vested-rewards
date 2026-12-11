import { useState } from "react";

import type { Deal } from "./lib/deal";
import { claimGuide } from "./lib/guide";
import { download } from "./lib/reminders";
import { secretIn } from "./lib/secrets";

/**
 * The sheet for the heir, with an optional note of what else there is and where.
 * The note goes into the downloaded file only: it is not stored or put in links.
 */
export function HeirSheet({ deal, link }: { deal: Deal; link: () => string }) {
  const [notes, setNotes] = useState("");
  const secret = secretIn(notes);
  return (
    <details>
      <summary>Hoja para el heredero</summary>
      <label>
        Mapa de bienes (opcional): qué más tenés y dónde, y a quién contactar
        <textarea rows={4} value={notes} maxLength={2000} spellCheck={false}
          placeholder={"Bitcoin: en la wallet de hardware del escritorio\nExchange: cuenta a mi nombre\nContactar a: Ana"}
          onChange={(e) => setNotes(e.target.value)} />
      </label>
      <p className={secret ? "help bad" : "help"} role={secret ? "alert" : undefined}>
        {secret
          ? `${secret} Borrala: nunca escribas claves ni frases en este archivo.`
          : "Nunca escribas claves, frases ni contraseñas. Esto no se guarda: solo queda en el archivo."}
      </p>
      <button type="button" disabled={!!secret}
        onClick={() => download("como-cobrar.txt", claimGuide(deal, link(), notes), "text/plain;charset=utf-8")}>
        Descargar hoja
      </button>
    </details>
  );
}
