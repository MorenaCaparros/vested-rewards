# Bitácora

Lo más nuevo arriba. Cada entrada: qué se hizo, cómo se verificó, qué falta.

## Cómo retomar

- Carpeta local: `~/vested-rewards`. Abrí ahí la terminal o Claude Code (`cd ~/vested-rewards && claude`).
- Si Demeter limita: `VITE_DATA_PROVIDER=koios` en `frontend/.env.local`. En esta Mac, antes:
  `export NODE_EXTRA_CA_CERTS=~/.config/ca/system-roots.pem`.
- App: `just frontend` y abrir http://localhost:5173 en el Chrome que tiene Eternl en preprod.
- Claves: `frontend/.env.local` (Demeter), fuera de git.
- Devnet: Docker Desktop abierto y `just test-integration`.
- Plan y extras: https://claude.ai/artifact/7f74g8o1gHQyeutZq3BNDs (privado).
- **Siguiente paso:** README con las direcciones de preprod.

## Pendiente

- [x] Probar la campaña en preprod con una wallet real (Eternl).
- [x] Probar en preprod la herencia y *recuperar*.
- [ ] Probar en preprod con cuentas separadas por rol.
- [ ] Test de integración de *recuperar* en devnet.
- [ ] Revisar el límite de pedidos de Demeter antes de la demo.
- [x] Correr `just build` y `just test` desde un clon limpio (repetir con el commit final).
- [ ] Direcciones de scripts y policy IDs de preprod en el README.
- [ ] README: integrantes, descripción y cómo correrlo.
- [ ] Pitch en PDF (rentabilidad).
- [ ] Decidir qué hacer con el ejemplo *gift card* de la plantilla.
- [ ] Formulario final con URL del repo y SHA: **domingo 13/12, 15:00 ART** (18:00 UTC). El pitch en PDF admite hasta el 15/12, 15:00 ART, si no nos llaman a presentar.

## 10/12/2026

### Comité en preprod
Dos corridas: 1 de 2 con una sola cuenta, y 2 de 2 con dos cuentas distintas de Eternl,
pasando el código de firma por la app. Ambas en el README.
Visto: crear un acuerdo justo después de enviar fondos puede dar rechazo del ledger (probablemente
saldo ya gastado; no confirmado). Reintentar minutos después funcionó.

### Tokens, NFT, mapa de bienes y Linux
Un acuerdo puede bloquear hasta 3 tokens o NFT además de ADA (probado en devnet, 26/26; falta
preprod; hecho después: herencia con token y NFT en preprod, cobrada por otra cuenta en dos partes). Hoja del heredero con mapa de bienes que rechaza frases, claves y contraseñas.
Panel "Verificar en la cadena". CI en GitHub: `just build` y `just test` pasan en Linux.

### Beneficiario en otra cuenta
Cobro de 20 tADA desde una cuenta distinta, entrando por el link de invitación. La prueba
mostró que el link no mostraba nada desde el rediseño (`66fd10f`); arreglado en `a7d1446`.

### PWA y demo publicada
App instalable, recordatorios al calendario, hoja para el heredero y pitch en PDF.
Demo en https://morenacaparros.github.io/vested-rewards/ (rama `gh-pages`, compilada desde un
clon limpio, sin clave). Para actualizarla: compilar con `--base=/vested-rewards/` y subir
`dist` a `gh-pages`.

### Hitos con nombre, varios verificadores y usabilidad
Rediseño con íconos propios. Cada hito tiene nombre y criterio (viajan en el link; el contrato
solo cuenta). Validador nuevo `committee` (m de n, un hito por vez), opcional: no cambió ninguna
dirección anterior. Firma entre dos wallets probada en devnet. Contraste corregido, validación
de direcciones mientras se escribe, errores explicados, reloj de arena al cargar.
Aprendido: la devnet solo acepta validez muy cercana; el test usa 5 minutos y la app 6 horas.
**Falta probar en preprod:** una campaña con comité (necesita dos o tres cuentas).

### Diseño, demo y clon limpio
Portón animado, camino de hitos, festejo al cobrar, color por tipo y "Para hacer ahora".
Pestaña **Probar sin wallet** (simulación). Diagramas en el README. Borradores del pitch en
`docs/` (sin commitear hasta que Morena los revise). Clon limpio de `612e750`: `just build`
y `just test` pasaron (devnet 21/21). Falta: elegir dónde publicar la app, cuentas
separadas por rol en preprod, PDF del pitch, formulario (domingo 15:00 ART).

### Tres agentes atacando (contratos, transacciones, app)
Sobre copias sin claves, con devnet y tests. Nadie logró robar, cobrar de más ni dos veces.
**Corregido:** la tarjeta y la invitación muestran todas las condiciones y avisan trampas; un
link no pisa un acuerdo guardado; el reintento retoma desde el registro del portón y recuerda
un bloqueo ya enviado; `claim()` ya no completa con plata del que cobra un depósito falso;
aviso de acuerdo con fondos de menos. Test de recuperar en devnet agregado.
**Anotado como límite (spec):** el calendario corre desde el bloqueo; quien financia recupera
lo no cobrado; la condición recién está protegida cuando está en la cadena.
**Pendiente:** alertas de `npm audit` en dependencias de Mesh; spam en la dirección de
vesting compartida (no probado).

### Preprod con el portón corregido
Repetido todo con Koios y una sola cuenta: campaña (crear, bloquear, atestiguar, cobrar,
recuperar) y herencia (crear, bloquear, cobro tras el silencio, check-in que cierra el
portón). Las transacciones están en el README; reemplazan a las del portón anterior.
Devnet completa: 18/18.

### Revisión de seguridad
**Grave, corregido:** el portón aceptaba el NFT de la condición en cualquier dirección, así
que quien lo creaba podía guardarlo en su wallet y escribir cualquier dato. Ahora el portón
recibe el hash del script `condition` y lo exige. Cambian las direcciones de los portones.
**Medio, corregido:** la app tomaba cualquier UTxO que nombrara el portón; ahora exige el
datum completo.
**Anotado como límite:** condición inicial sin validar; un check-in se puede adelantar hasta
donde la red acepta fechar. No se auditó `contracts-library`.
**Verificado:** 50 checks de Aiken (los 2 nuevos fallan sin el arreglo) e integración en devnet.
**Hecho después:** pruebas en preprod repetidas y README actualizado.

### Clon limpio y Koios de punta a punta
Desde un clon nuevo de GitHub (`1e390fe`), `just build` y `just test` pasaron: 48 checks
de Aiken (incluye los de la plantilla), 15 tests off-chain con devnet obligatoria y 13
del frontend. Cobro del heredero firmado y enviado con Koios:
`ec895012c4512bed25cc0b78826c367253f98a5483b28371c3ea399907aea849`.

### Menos pedidos y Koios como respaldo
Las lecturas se comparten 30 s, cada tarjeta consulta cada 2 minutos (no con la pestaña
oculta) y tiene un botón *Actualizar*. `VITE_DATA_PROVIDER=koios` cambia de proveedor;
pasa por el proxy de Vite porque Koios no manda el encabezado CORS.
**Verificado:** 16 tests, lectura de los dos acuerdos y armado de un cobro con Koios.

### Todas las acciones probadas en preprod
Herencia: el check-in volvió a cerrar el portón
(`d2d554d8815b66929d294ac64e0d62eee19b28c3445924b43df6729119a2fcb6`).
Campaña: el financiador recuperó lo no cobrado, 5,93 ADA
(`593b77ee0edf33f79cb4906dfc7f1930bc3c49fed3c395a0524c21ad45f34f06`).
Se probó con una sola cuenta haciendo todos los roles.

### Herencia en preprod y límite de pedidos de Demeter
Crear, esperar el plazo (portón cerrado y después abierto) y cobrar funcionaron.
Cobro: `8a03e36198f45ade6767fac727a3858ca61d61089bd0c39b70847f2d7ea80747`.

**Error encontrado y corregido:** Demeter responde 429 si se le pide seguido y Mesh
devuelve una lista vacía, así que la app mostraba "sin fondos". Ahora una respuesta
vacía se confirma antes de creerla (`frontend/src/lib/reliable.ts`).

### Campaña completa en preprod
Con el portón abierto tras atestiguar un hito, cobro parcial de 14,07 de 20 ADA.
Durante la prueba la app llegó a mostrar "sin fondos" por una respuesta vacía del
proveedor y ofrecía bloquear otra vez; ahora ese botón solo aparece si el bloqueo
nunca terminó en ese navegador (`ea3b63b`).

### Primera prueba en preprod con Eternl
Crear condición, registrar el portón y bloquear 20 ADA funcionaron con la wallet real.
- Condición: `231692bfc73980cb2d7df7156509adf27c51098bf703289f17b9e42bf53d444d`
- Bloqueo: `32d58426a1ec86505e897832b8a41c51bbec21ae43fd5c5b17b4144fb1ce15d0`

**Error encontrado y corregido:** la app leía toda condición como check-in (Mesh devuelve
el índice del constructor como `bigint`). No lo cubría ningún test; ahora sí
(`off-chain/src/vested.test.ts`).

### Proveedor de datos: Demeter en vez de Blockfrost
Blockfrost anunció su cierre y no acepta cuentas nuevas (preprod se apaga el 30/12/2026).
La app acepta `VITE_DEMETER_API_KEY`; Koios sigue como alternativa.

### Documentación para agentes
`AGENTS.md` reescrito para este proyecto, `CLAUDE.md`, `SUBAGENTES.md` y esta bitácora.

### Preparación de la prueba en preprod
Wallet de pruebas en preprod con fondos del faucet. Falta cargar la clave del
proveedor en `frontend/.env.local` y hacer el primer recorrido.

### Tests de devnet con Docker (`3454e30`)
`yaci-devkit` por npm no soporta Mac Intel: el script ahora usa la distribución
Docker y apaga la devnet al terminar. Los dos archivos de integración fallaban al
pedirle fondos al faucet a la vez; ahora corren en serie.
**Verificado:** `just test-integration`, 12/12.

### Frontend (`b3720e4`)
React + Vite con dos plantillas, lista de acuerdos por rol y links de invitación.
**Verificado:** 7 tests, build y carga en Chrome; los hashes derivados en el navegador
coinciden con los de Node. **Sin probar:** firma con una wallet real.

### Off-chain del portón (`530e064`)
`VestedRewards`: crear condición, registrar el portón, bloquear, actualizar, cobrar
y recuperar.
**Verificado en devnet** con el vesting de la librería: campaña (rechaza sin hito,
paga con hito, rechaza a un extraño) y herencia (rechaza dentro del plazo, paga
después, se cierra con un nuevo check-in). *Recuperar* no tiene test de integración.

### Validadores (`7750690`)
Portón (withdraw-0), UTxO de condición y NFT de un solo uso, con spec.
**Verificado:** 41 tests propios.

### Base del proyecto (`a6ac161`)
Generado con `cardano-init` (Aiken, MeshJS, Yaci, `contracts-library` beta).

### Decisiones
- Una sola app con dos plantillas sobre el mismo motor, en vez de dos productos.
- La campaña se construyó primero; la herencia reutiliza las mismas funciones.
- Sin servidor: los parámetros del acuerdo viajan en el link.
- Combinar las dos reglas en un mismo vesting quedó como extensión futura.
