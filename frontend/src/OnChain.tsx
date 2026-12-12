import { NETWORK } from "./lib/chain";
import type { VestedScripts } from "@offchain/vested";

const explorer = `https://${NETWORK}.cardanoscan.io`;

/**
 * Where this deal lives on chain, so nobody has to take the app's word for it.
 * The scripts are derived in the browser from the deal's own terms: a link with
 * other terms leads to other addresses.
 */
export function OnChain({ scripts, title = "Verificar en la cadena" }: { scripts: VestedScripts; title?: string }) {
  const rows: [string, string, string, string][] = [
    ["La condición", "Hitos o última señal de vida", scripts.conditionAddress, `${explorer}/address/${scripts.conditionAddress}`],
    ["El portón", "La regla que decide si se puede cobrar", scripts.gateRewardAddress, `${explorer}/stakekey/${scripts.gateRewardAddress}`],
    ["El sello único", "Identifica la condición verdadera", scripts.nftPolicyId, `${explorer}/tokenPolicy/${scripts.nftPolicyId}`],
    ["Los fondos", "Vesting de contracts-library, compartido entre acuerdos", scripts.vestingAddress, `${explorer}/address/${scripts.vestingAddress}`],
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
