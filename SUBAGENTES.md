# Subagentes

Roles para delegar trabajo cuando se pida. Un subagente arranca sin contexto: el
encargo tiene que nombrar archivos, objetivo y criterio de terminado. Las reglas de
[`AGENTS.md`](AGENTS.md) valen para todos.

## Reglas comunes

- Un solo agente escribe en una carpeta a la vez.
- El informe final dice qué cambió, qué se corrió, el resultado y qué quedó sin probar.
- Ninguno hace push, despliega, usa claves ni firma transacciones.

## 1. Contratos (on-chain)

- **Alcance:** `on-chain/`, `spec/gate.md`.
- **Tarea:** validadores Aiken y sus tests.
- **Terminado:** `just test-on-chain` pasa, hay un test negativo por cada invariante
  nuevo y la spec coincide con el código.

## 2. Transacciones (off-chain)

- **Alcance:** `off-chain/`.
- **Tarea:** armado de transacciones con MeshJS.
- **Terminado:** tipos sin errores y `just test-integration` pasa **sin saltear** tests.

## 3. Interfaz (frontend)

- **Alcance:** `frontend/`.
- **Tarea:** pantallas, wallet CIP-30, textos.
- **Terminado:** `just test-frontend` y `just build-frontend` pasan y la pantalla se
  revisó en un navegador.

## 4. Revisor de seguridad (solo lectura)

- **Alcance:** todo el repo, sin editar.
- **Buscar:** quién puede cobrar de más, antes o sin firma; condiciones falsificables;
  fondos que puedan quedar trabados; secretos en git.
- **Informe:** cada hallazgo con archivo, línea y escenario concreto, ordenado por gravedad.

## 5. Entrega (documentación)

- **Alcance:** `README.md`, `BITACORA.md`, pitch.
- **Tarea:** que alguien de afuera pueda correr y entender el proyecto.
- **Terminado:** cada comando documentado fue probado y cada afirmación se puede
  verificar en el repo.
