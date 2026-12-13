import { t } from "./lib/i18n";

export type LegalKind = "terms" | "privacy";

const REPO = "https://github.com/MorenaCaparros/vested-rewards";

/** Plain-language terms and privacy notes. A draft for a hackathon prototype, not legal advice. */
export function Legal({ kind, onBack }: { kind: LegalKind; onBack: () => void }) {
  return (
    <section className="card legal" aria-labelledby="legal-title">
      <button className="link" onClick={onBack}>{t("← Volver", "← Back")}</button>
      {kind === "terms" ? <Terms /> : <Privacy />}
      <p className="muted">
        {t(
          "Este texto es un borrador escrito para un prototipo de hackathon. No es asesoramiento legal: hay que revisarlo con un abogado antes de usar el proyecto con dinero real.",
          "This text is a draft written for a hackathon prototype. It is not legal advice: have a lawyer review it before using the project with real money.",
        )}
      </p>
    </section>
  );
}

function Terms() {
  return (
    <>
      <h2 id="legal-title">{t("Términos de uso", "Terms of use")}</h2>
      <h3>{t("Qué es esto", "What this is")}</h3>
      <p>{t(
        "Vested Rewards es un prototipo hecho para el Cardano DevX Hackathon. Funciona en la red de pruebas (preprod), donde el ADA no tiene valor. No está pensado ni probado para usarse con dinero real.",
        "Vested Rewards is a prototype made for the Cardano DevX Hackathon. It runs on the test network (preprod), where ada has no value. It is neither meant nor tested for use with real money.",
      )}</p>
      <h3>{t("Sin garantías", "No warranty")}</h3>
      <p>{t(
        "El servicio se ofrece tal cual. Los contratos no tienen auditoría externa y la librería sobre la que se apoyan (contracts-library) es una versión previa. No garantizamos que funcione sin errores ni que esté disponible.",
        "The service is offered as it is. The contracts have no external audit, and the library they build on (contracts-library) is a pre-release. We do not promise that it works without errors or that it is always available.",
      )}</p>
      <h3>{t("Quién decide y quién controla los fondos", "Who decides, and who controls the funds")}</h3>
      <p>{t(
        "Los fondos los controlan los contratos en la cadena, no nosotros: no podemos moverlos, recuperarlos ni revertirlos. En una campaña, el verificador que elige quien financia decide si un hito se cumplió; la app no lo juzga y puede equivocarse o no atestiguar nunca. Quien financia recupera lo que nadie cobró recién pasada la fecha de recuperación.",
        "The funds are controlled by the contracts on chain, not by us: we cannot move, recover or reverse them. In a campaign, the verifier chosen by the funder decides whether a milestone was met; the app does not judge it, and the verifier can be wrong or never attest. The funder gets back what nobody collected only after the recovery time.",
      )}</p>
      <h3>{t("La herencia no es un testamento", "An inheritance is not a will")}</h3>
      <p>{t(
        "La función de herencia libera fondos según una regla técnica (la falta de señales de vida). No reemplaza un testamento ni tiene valor legal.",
        "The inheritance use releases funds by a technical rule (the lack of check-ins). It does not replace a will and has no legal value.",
      )}</p>
      <h3>{t("Tarifa del servicio", "Service fee")}</h3>
      <p>{t(
        "Al crear un acuerdo de 100 ADA o más, la app suma una tarifa del 0,5 % (mínimo 2 ADA) en la misma transacción que bloquea los fondos, y la muestra antes de que firmes. Una vez firmada, no se reembolsa. Los contratos no la exigen.",
        "When you create a deal of 100 ada or more, the app adds a fee of 0.5% (minimum 2 ada) in the same transaction that locks the funds, and shows it before you sign. Once signed, it is not refunded. The contracts do not require it.",
      )}</p>
      <h3>{t("Tu responsabilidad", "Your responsibility")}</h3>
      <ul>
        <li>{t("Revisá las direcciones y las condiciones antes de firmar: lo que se firma en la cadena no se deshace.", "Check the addresses and the terms before you sign: what is signed on chain cannot be undone.")}</li>
        <li>{t("Cuidá tu wallet. Nunca escribas una frase de recuperación, una clave privada ni una contraseña en la app.", "Look after your wallet. Never type a recovery phrase, a private key or a password into the app.")}</li>
        <li>{t("Guardá el link de invitación de cada acuerdo: los acuerdos se recuerdan solo en el navegador donde se crearon.", "Keep the invitation link of each deal: deals are remembered only in the browser where they were created.")}</li>
      </ul>
      <h3>{t("No es asesoramiento", "Not advice")}</h3>
      <p>{t("Nada aquí es asesoramiento financiero, legal ni impositivo.", "Nothing here is financial, legal or tax advice.")}</p>
      <h3>{t("Cambios y contacto", "Changes and contact")}</h3>
      <p>{t("Estos términos pueden cambiar. El código y los textos están en ", "These terms may change. The code and the texts are at ")}<a href={REPO} target="_blank" rel="noreferrer">{REPO.replace("https://", "")}</a>.</p>
    </>
  );
}

function Privacy() {
  return (
    <>
      <h2 id="legal-title">{t("Política de privacidad", "Privacy policy")}</h2>
      <h3>{t("En corto", "In short")}</h3>
      <p>{t(
        "No hay cuentas, ni servidor propio, ni cookies, ni analítica. No guardamos datos tuyos.",
        "There are no accounts, no server of ours, no cookies and no analytics. We do not keep any data about you.",
      )}</p>
      <h3>{t("Lo que queda en tu navegador", "What stays in your browser")}</h3>
      <p>{t(
        "La app guarda en este navegador, y solo ahí: tus acuerdos (título, direcciones y condiciones), el borrador del formulario, el idioma y, si la pegaste, tu clave de Demeter. Nada de eso se envía a nosotros. Podés borrarlo con «Borrar lo escrito», quitando la clave desde la portada o limpiando los datos del sitio.",
        "The app keeps in this browser, and only there: your deals (title, addresses and terms), the form draft, the language and, if you pasted it, your Demeter key. None of it is sent to us. You can erase it with “Clear what I wrote”, by removing the key from the home page, or by clearing the site data.",
      )}</p>
      <h3>{t("Tu wallet", "Your wallet")}</h3>
      <p>{t(
        "La app lee tu dirección y te pide firmar desde tu wallet. Nunca ve tus claves ni tu frase de recuperación, y rechaza escribirlas en las notas.",
        "The app reads your address and asks your wallet to sign. It never sees your keys or recovery phrase, and it refuses to take them in the notes.",
      )}</p>
      <h3>{t("Terceros", "Third parties")}</h3>
      <ul>
        <li>{t("Demeter: las consultas a la cadena y el envío de transacciones pasan por su API con tu clave. Valen sus condiciones y su política.", "Demeter: the chain queries and the sending of transactions go through its API with your key. Its terms and policy apply.")}</li>
        <li>{t("GitHub Pages aloja los archivos de la app y puede registrar las visitas según su propia política.", "GitHub Pages hosts the app files and may log visits under its own policy.")}</li>
        <li>{t("El explorador (Cardanoscan) se abre solo si tocás un enlace.", "The explorer (Cardanoscan) opens only if you follow a link.")}</li>
      </ul>
      <h3>{t("La cadena es pública y permanente", "The chain is public and permanent")}</h3>
      <p>{t(
        "Lo que firmás queda en una cadena pública que no se puede borrar: direcciones, montos, atestiguaciones, la tarifa y las notas de recibo (por ejemplo un link a lo entregado). No escribas allí nada que no quieras hacer público.",
        "What you sign goes into a public chain that cannot be erased: addresses, amounts, attestations, the fee and the receipt notes (for example a link to what was delivered). Do not put there anything you do not want public.",
      )}</p>
      <h3>{t("Links de invitación", "Invitation links")}</h3>
      <p>{t(
        "Un link de invitación lleva los datos públicos del acuerdo (direcciones y condiciones) dentro de la dirección web. Quien lo tenga los ve: compartilo solo con quien corresponda. La hoja del heredero se descarga a un archivo y la nota que escribas queda solo en ese archivo.",
        "An invitation link carries the public data of the deal (addresses and terms) inside the web address. Anyone who has it can see them: share it only with the right people. The heir sheet is downloaded to a file, and the note you write stays only in that file.",
      )}</p>
    </>
  );
}
