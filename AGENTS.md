# AGENTS.md — vested-rewards

Guía para agentes de código (y personas) que trabajen en este repo.
Roles de subagentes: [`SUBAGENTES.md`](SUBAGENTES.md). Historial: [`BITACORA.md`](BITACORA.md).

## Qué es

Fondos que se liberan de a poco y **solo si se cumple una condición**, en Cardano.
Un motor, dos usos:

- **Recompensas por hitos:** el participante cobra solo si un verificador atestiguó los hitos.
- **Herencia en cuotas:** el heredero cobra solo si el titular dejó de dar señales de vida.

El vesting es el lineal de `contracts-library`. Lo propio es el **portón**: un script
(withdraw-0) que figura como beneficiario y decide según una condición on-chain.
La especificación está en [`spec/gate.md`](spec/gate.md). **Leela antes de tocar
validadores o transacciones, y actualizala en el mismo cambio.**

## Mapa

| Carpeta | Contenido |
|---|---|
| `on-chain/` | Aiken. `validators/gate.ak`, `validators/condition.ak`, `lib/vested_rewards/` |
| `off-chain/` | MeshJS. `src/vested.ts` arma todas las transacciones del portón |
| `frontend/` | React + Vite. Usa el código de `off-chain/src` mediante el alias `@offchain` |
| `devnet/` | Yaci DevKit para tests de integración |
| `blueprint/` | `plutus.json`, generado por el build on-chain |
| `spec/` | Especificación del protocolo |

## Comandos (desde la raíz)

| Comando | Hace |
|---|---|
| `just build` | Compila todo (on-chain primero) |
| `just test` | Tests on-chain, off-chain, frontend e integración en devnet |
| `just test-integration` | Solo devnet: la levanta, prueba y la apaga |
| `just frontend` | App en http://localhost:5173 |

Requisitos: `just`, `aiken`, Node. Para la devnet: `yaci-devkit` (npm) o Docker con
el Yaci DevKit en `~/.yaci-devkit`. Si no hay devnet, la integración **se saltea**:
revisá que los tests hayan corrido de verdad. `CARDANO_INIT_REQUIRE_DEVNET=1` lo
convierte en error.

## Reglas

1. **El blueprint es el contrato entre on-chain y off-chain.** No copies bytes de
   scripts a mano. Si cambian parámetros o datums, actualizá `vested.ts`, sus tests
   y la spec.
2. **Nada de secretos en git.** El `.env` de la raíz **se commitea**. Las claves van en
   `frontend/.env.local` u `off-chain/.env`, ambos ignorados. Nunca claves de mainnet
   ni frases de recuperación.
3. **Solo testnets.** El proyecto no está auditado y `contracts-library` tampoco.
4. **Todo cambio de comportamiento lleva test**, incluyendo el caso que debe fallar.
5. **No afirmes que algo funciona sin haberlo corrido.** Decí qué se probó y dónde
   (test unitario, devnet, preprod).
6. **Commits chicos**, en inglés, en imperativo, explicando el porqué.
7. **Al terminar un bloque de trabajo, agregá la entrada en `BITACORA.md`.**
8. Versiones fijas de `@meshsdk/core` y `contracts-library`; se suben juntas y
   después de correr la integración.

## Diseño que hay que respetar

- La condición vive en un UTxO con un NFT de un solo uso. Solo la autoridad lo
  actualiza, solo hacia adelante, y el NFT nunca sale del script.
- El portón lee la condición como **reference input** y exige la firma del beneficiario.
- Regla `inactivity`: abre **estrictamente después** de `last_checkin + grace`, usando
  el límite inferior de validez como "ahora".
- Límites conocidos: se confía en la autoridad; no hay pérdida anticipada de fondos
  (lo no cobrado vuelve en `recovery_time`).

## Trampas conocidas

- `blueprint/plutus.json` no está versionado: sin build on-chain, off-chain y frontend
  no tienen scripts.
- Los archivos de test off-chain corren en serie: en paralelo, el faucet de la devnet falla.
- `vite-plugin-top-level-await` rompe el build del frontend; se usa `target: "esnext"`.
- La app no tiene servidor: un acuerdo viaja como link de invitación y se guarda en
  el navegador.
- La red de la app es `VITE_NETWORK` (preprod). `CARDANO_NETWORK` del `.env` raíz es
  de la plantilla.

## Pendiente de la plantilla

El ejemplo *gift card* + *Settings* (`giftcard.ak`, `contract.ts`, `settings.ts`,
`cli.ts`) sigue en el repo. No lo extiendas: la lógica nueva va en el portón.

## Conocimiento de Cardano

El tooling cambia rápido. Verificá APIs contra el código instalado o la documentación
oficial ([Aiken](https://aiken-lang.org), [MeshJS](https://meshjs.dev),
[Yaci](https://devkit.yaci.xyz)) en vez de confiar en la memoria. Opcional:
[cardano-dev-skills](https://github.com/cardano-foundation/cardano-dev-skills).
