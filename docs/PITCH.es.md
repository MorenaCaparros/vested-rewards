# Vested Rewards

**Plata que se libera con el tiempo, y solo mientras se cumpla una condición.**

## El problema

- Los programas que pagan recompensas, becas o grants por adelantado pierden la plata
  con quienes nunca cumplen. Si pagan al final, el riesgo queda todo del lado de
  quien participa.
- Quien guarda sus criptomonedas por su cuenta le deja a su familia dos malas
  opciones: compartir las claves hoy, o arriesgarse a que los fondos se pierdan.

## La solución

Los fondos se bloquean en un vesting de la contracts-library de Cardano, detrás de un
**portón**. El portón deja cobrar solo mientras se cumpla una regla registrada en la
cadena.

| | Recompensas por hitos | Herencia |
|---|---|---|
| Regla | Un verificador atestiguó suficientes hitos | El titular dejó de dar señales de vida |
| Qué queda protegido | Lo no ganado vuelve a quien financió | Un check-in del titular vuelve a cerrar el portón |

Nadie guarda los fondos por los usuarios, y la app no tiene servidor.

## Qué lo distingue

- **Se paga por hito, no todo o nada.** Cada hito abre su parte. Hay un portón por hito que lee la
  misma condición: sin contrato nuevo, y tres firmas para crearlo.
- **El ADA bloqueado sigue haciendo staking para quien financia.** Los fondos quedan en una dirección
  con la clave de staking de quien financia; la app no se queda con nada.
- **Un recibo público por cada aprobación.** El verificador puede adjuntar el link de lo entregado,
  que queda registrado en la propia transacción.
- **Un motor, dos usos.** Los hitos y las señales de vida son dos reglas para el mismo portón.
- **Usa el vesting estándar tal como está.** No se modifica el contrato de la librería.

## Quién lo usaría y quién paga

| Cliente | Para qué | Ingreso (hipótesis) |
|---|---|---|
| DAOs, aceleradoras y programas de grants | Grants y bounties pagados por hito, con recibos | Costo de alta por campaña, o un porcentaje de lo distribuido |
| Equipos y tesorerías | Continuidad: si quien tiene las claves desaparece, cobra un respaldo | Cuota anual por plan activo |
| Programas de formación y becas | Pagar a medida que se avanza | Suscripción por programa |
| Personas que guardan sus propios fondos | Herencia con check-ins | Cuota anual por plan activo |

El primer mercado son las campañas: quien compra es una organización que hoy ya pierde plata en
trabajo que no se termina. Ninguno de estos precios se probó todavía con un cliente.

## Qué funciona hoy

- **En preprod, con una wallet real:** los dos usos de punta a punta (bloquear, atestiguar, cobrar, hacer
  check-in y recuperar); tres tramos en una campaña con dirección de staking y un recibo; varios
  verificadores que firman juntos; tokens y NFT bloqueados con el ADA; una cuenta aparte que cobra.
- Tests de validadores, de transacciones y de la app, más pruebas de punta a punta en una devnet local y en CI de Linux.
- App en inglés y español, instalable, con una demo que no necesita wallet.

## Límites, dichos de frente

- Se confía en el verificador: lo elige quien financia y la app muestra quién es.
- La herencia se libera desde el día en que se bloquea, no desde que el titular falta.
- Tramos: un solo verificador y solo ADA, por ahora. No hay auditoría externa y la contracts-library es una versión preliminar.

## Lo que sigue

1. Tramos con comité y con tokens. Repartir lo que nadie cobra entre quienes cumplieron.
2. Avisos antes de que venza un check-in. Auditoría externa antes de ir a mainnet.

## Equipo

Morena Caparrós.
