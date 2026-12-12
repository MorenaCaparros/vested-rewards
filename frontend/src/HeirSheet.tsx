import { useState } from "react";

import { t } from "./lib/i18n";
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
      <summary>{t("Hoja para el heredero", "Sheet for the heir")}</summary>
      <label>
        {t("Mapa de bienes (opcional): qué más tenés y dónde, y a quién contactar", "Asset map (optional): what else you have, where, and who to contact")}
        <textarea rows={4} value={notes} maxLength={2000} spellCheck={false}
          placeholder={t("Bitcoin: en la wallet de hardware del escritorio\nExchange: cuenta a mi nombre\nContactar a: Ana", "Bitcoin: on the hardware wallet in the desk\nExchange: account in my name\nContact: Ana")}
          onChange={(e) => setNotes(e.target.value)} />
      </label>
      <p className={secret ? "help bad" : "help"} role={secret ? "alert" : undefined}>
        {secret
          ? `${secret} ${t("Borrala: nunca escribas claves ni frases en este archivo.", "Delete it: never write keys or phrases in this file.")}`
          : t("Nunca escribas claves, frases ni contraseñas. Esto no se guarda: solo queda en el archivo.", "Never write keys, phrases or passwords. This is not stored: it only goes into the file.")}
      </p>
      <button type="button" disabled={!!secret}
        onClick={() => download("como-cobrar.txt", claimGuide(deal, link(), notes), "text/plain;charset=utf-8")}>
        {t("Descargar hoja", "Download sheet")}
      </button>
    </details>
  );
}
