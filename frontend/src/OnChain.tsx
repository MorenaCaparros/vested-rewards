import { NETWORK } from "./lib/chain";
import type { VestedScripts } from "@offchain/vested";
import { t } from "./lib/i18n";

const explorer = `https://${NETWORK}.cardanoscan.io`;

/**
 * Where this deal lives on chain, so nobody has to take the app's word for it.
 * The scripts are derived in the browser from the deal's own terms: a link with
 * other terms leads to other addresses.
 */
export function OnChain({ scripts, title = t("Verificar en la cadena", "Verify on chain") }: { scripts: VestedScripts; title?: string }) {
  const rows: [string, string, string, string][] = [
    [t("La condición", "The condition"), t("Hitos o última señal de vida", "Milestones or last check-in"), scripts.conditionAddress, `${explorer}/address/${scripts.conditionAddress}`],
    [t("El portón", "The gate"), t("La regla que decide si se puede cobrar", "The rule that decides whether you can collect"), scripts.gateRewardAddress, `${explorer}/stakekey/${scripts.gateRewardAddress}`],
    [t("El sello único", "The unique seal"), t("Identifica la condición verdadera", "Identifies the genuine condition"), scripts.nftPolicyId, `${explorer}/tokenPolicy/${scripts.nftPolicyId}`],
    [t("Los fondos", "The funds"), t("Vesting de contracts-library, compartido entre acuerdos", "contracts-library vesting, shared between deals"), scripts.vestingAddress, `${explorer}/address/${scripts.vestingAddress}`],
  ];
  return (
    <details>
      <summary>{title}</summary>
      <dl className="proof">
        {rows.map(([name, what, value, url]) => (
          <div key={name}>
            <dt><strong>{name}</strong> · {what}</dt>
            <dd>
              <a href={url} target="_blank" rel="noreferrer">{value}</a>
            </dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
