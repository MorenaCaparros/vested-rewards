// A sheet for whoever is meant to claim, in words they can follow without
// knowing anything about blockchains. It holds public data only.

import type { Deal } from "./deal";
import { durationText } from "./terms";
import { tokenName } from "./tokens";

export function claimGuide(deal: Deal, link: string, notes = ""): string {
  const { params, terms } = deal;
  const ada = (Number(terms.lovelace) / 1_000_000).toLocaleString("es-AR");
  const date = (ms: number) => new Date(ms).toLocaleString("es-AR", { hourCycle: "h23" });
  const when =
    params.rule.kind === "inactivity"
      ? `Podés cobrar cuando pasen ${durationText(params.rule.graceMs)} sin que quien lo creó dé señales de vida.`
      : `Podés cobrar cuando se atestigüen ${params.rule.required} hito(s).`;
  return [
    `CÓMO COBRAR: ${deal.title}`,
    "",
    `Hay ${ada} ADA (de la red de prueba "preprod") apartados para vos.`,
    ...(terms.tokens ?? []).map((t) => `También: ${t.total} × ${tokenName(t.assetName)} (policy ${t.policyId}).`),
    when,
    `El dinero se libera de a poco hasta el ${date(terms.endTime)}.`,
    `IMPORTANTE: desde el ${date(terms.recoveryTime)}, quien lo creó puede retirar lo que no hayas cobrado.`,
    "",
    "Pasos:",
    "1. Instalá una wallet de Cardano (Eternl o Lace) y usá la cuenta que indicó quien creó este acuerdo.",
    "2. Elegí la red preprod y configurá el colateral en la wallet.",
    "3. Abrí este link y guardá el acuerdo:",
    link,
    "4. Conectá la wallet. Cuando el portón esté abierto, tocá «Cobrar» y firmá.",
    "",
    "Nadie legítimo te va a pedir tu frase de recuperación ni tu contraseña.",
    ...(notes.trim() ? ["", "QUÉ MÁS HAY Y DÓNDE (escrito por quien creó el acuerdo)", notes.trim()] : []),
    "",
  ].join("\n");
}
