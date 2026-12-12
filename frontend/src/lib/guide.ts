// A sheet for whoever is meant to claim, in words they can follow without
// knowing anything about blockchains. It holds public data only.

import type { Deal } from "./deal";
import { durationText } from "./terms";
import { tokenName } from "./tokens";
import { locale, t } from "./i18n";

export function claimGuide(deal: Deal, link: string, notes = ""): string {
  const { params, terms } = deal;
  const ada = (Number(terms.lovelace) / 1_000_000).toLocaleString(locale());
  const date = (ms: number) => new Date(ms).toLocaleString(locale(), { hourCycle: "h23" });
  const when =
    params.rule.kind === "inactivity"
      ? t(`Podés cobrar cuando pasen ${durationText(params.rule.graceMs)} sin que quien lo creó dé señales de vida.`, `You can collect once ${durationText(params.rule.graceMs)} pass without a sign of life from whoever created it.`)
      : t(`Podés cobrar cuando se atestigüen ${params.rule.required} hito(s).`, `You can collect once ${params.rule.required} milestone(s) are attested.`);
  return [
    t(`CÓMO COBRAR: ${deal.title}`, `HOW TO COLLECT: ${deal.title}`),
    "",
    t(`Hay ${ada} ADA (de la red de prueba "preprod") apartados para vos.`, `${ada} ADA (on the "preprod" test network) are set aside for you.`),
    ...(terms.tokens ?? []).map((tk) => t(`También: ${tk.total} × ${tokenName(tk.assetName)} (policy ${tk.policyId}).`, `Also: ${tk.total} × ${tokenName(tk.assetName)} (policy ${tk.policyId}).`)),
    when,
    t(`El dinero se libera de a poco hasta el ${date(terms.endTime)}.`, `The money is released gradually until ${date(terms.endTime)}.`),
    t(`IMPORTANTE: desde el ${date(terms.recoveryTime)}, quien lo creó puede retirar lo que no hayas cobrado.`, `IMPORTANT: from ${date(terms.recoveryTime)}, whoever created it can take back what you have not collected.`),
    "",
    t("Pasos:", "Steps:"),
    t("1. Instalá una wallet de Cardano (Eternl, la que probamos) y usá la cuenta que indicó quien creó este acuerdo.", "1. Install a Cardano wallet (Eternl, the one we tested) and use the account named by whoever created this deal."),
    t("2. Elegí la red preprod y configurá el colateral en la wallet.", "2. Pick the preprod network and set up collateral in the wallet."),
    t("3. Abrí este link y guardá el acuerdo:", "3. Open this link and save the deal:"),
    link,
    t("4. Conectá la wallet. Cuando el portón esté abierto, tocá «Cobrar» y firmá.", "4. Connect the wallet. When the gate is open, tap “Collect” and sign."),
    "",
    t("Nadie legítimo te va a pedir tu frase de recuperación ni tu contraseña.", "No legitimate person will ask for your recovery phrase or your password."),
    ...(notes.trim() ? ["", t("QUÉ MÁS HAY Y DÓNDE (escrito por quien creó el acuerdo)", "WHAT ELSE THERE IS AND WHERE (written by whoever created the deal)"), notes.trim()] : []),
    "",
  ].join("\n");
}
