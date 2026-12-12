import { useId } from "react";

import { AddressProblem, keyHashOf } from "./lib/chain";
import { t } from "./lib/i18n";

/** An address field that says whether what was typed works, before signing. */
export function AddressInput({ label, value, onChange, mine }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** This wallet's address, offered as a shortcut. */
  mine?: string;
}) {
  const id = useId();
  let problem = "";
  if (value.trim()) {
    try {
      keyHashOf(value);
    } catch (error) {
      problem = error instanceof AddressProblem
        ? error.message
        : t("La dirección está incompleta o mal copiada.", "The address is incomplete or was copied wrong.");
    }
  }
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="line">
        <input id={id} value={value} required placeholder="addr_test1…" autoComplete="off" spellCheck={false}
          aria-invalid={problem ? true : undefined} aria-describedby={`${id}-help`}
          onChange={(e) => onChange(e.target.value)} />
        {mine && value !== mine && (
          <button type="button" onClick={() => onChange(mine)}>{t("Usar la mía", "Use mine")}</button>
        )}
      </div>
      <p id={`${id}-help`} className={problem ? "help bad" : "help ok"} aria-live="polite">
        {problem || (value.trim() ? t("Dirección válida", "Valid address") : "")}
      </p>
    </div>
  );
}
