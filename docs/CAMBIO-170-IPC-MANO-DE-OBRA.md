# Cambio 170 (v0.6.33) · Mano de obra actualizada por IPC del INDEC

Pedido de Juan (11/12/2026): que cada rubro conserve su origen de valores, pero que **todos se actualicen mes a mes por
IPC**, sin esperar a que salga una lista nueva. IPC para todos los oficios, también Construcción (en lugar del ICC).

## Cómo calcula

```
precio mostrado = valor de la lista × factor de zona UOCRA × IPC del último mes publicado ÷ IPC del mes de la lista
```

- Serie: IPC nivel general, cobertura nacional, base diciembre 2016 (INDEC). Id `148.3_INIVELNAL_DICI_M_26` de la
  API de series de tiempo de datos.gob.ar (`apis.datos.gob.ar/series/api/series/`), que permite CORS
  (`CORS_ORIGIN_ALLOW_ALL = True` en su código, repositorio datosgobar/series-tiempo-ar-api).
- Si la lista es más nueva que el último IPC publicado, no se ajusta (factor 1).
- Cada tarea muestra el porcentaje aplicado: «actualizado por IPC a octubre 2026 (+10,2 %)».

## Mes de cada lista (`ipcBase`)

| Oficio | Fuente | Mes base |
|---|---|---|
| Electricidad | AAIERIC CABA y GBA | 2026-09 |
| Electricidad | Electro Instalador nacional | 2026-11 |
| Electricidad | EPAC Córdoba | 2026-07 |
| Electricidad | Electro Instalador Catamarca / Córdoba / Salta (listas regionales) | 2026-02 / 2026-10 / 2025-02 |
| Refrigeración | CAR con Cámara Patagónica (noviembre / principios de 2026) | 2026-11 / 2026-01 |
| Refrigeración | CAIM | 2026-09 |
| Gas | CAGP | 2026-05 |
| Construcción | CECCDU UTN Venado Tuerto | 2026-05 |
| Construcción | Jornales UOCRA | 2026-12 |
| Plomería | CECCDU UTN Venado Tuerto, rubro 26 / jornales UOCRA | 2026-05 / 2026-12 |

Cuando se cargue una lista nueva de un oficio, se actualizan sus valores **y** su `ipcBase`.
Un oficio nuevo solo necesita `ipcBase` en cada fuente (lo usa `tradeItemPrice`).

## Qué no se toca

- Precios que cargó el usuario: «Editar valor regional» / «Poner mi precio» (`ítem:avg`) e ítems personalizados.
- Ítems ya agregados a un presupuesto: guardan el precio del momento.
- Precio de mano de obra escrito a mano en una obra de Construcción.

## Datos y sin conexión

- `src/ipc.js`: tabla incluida en la app (dic 2024 – oct 2026, consultada el 10/12/2026), caché local en
  `settings/labor-ipc-cache` y preferencia en `settings/labor-ipc` (`enabled`, activa por defecto). No viajan entre
  equipos. Al abrir Presupuestos, si la caché tiene más de 12 h y hay conexión, se consulta la API en segundo plano
  (8 s como máximo). Sin conexión se usa lo último guardado o la tabla incluida.
- `src/ipc-ui.js`: recuadro en Presupuestos con la casilla para activarlo o desactivarlo, el mes del último IPC, de
  dónde salió y el botón «Buscar IPC nuevo».
- `labor-pricing.js` (Electricidad) y `refrigeration-catalog.js` (`tradeItemPrice`, demás oficios) aplican el ajuste.

## Pruebas

- `tests/verify.mjs`: bloque «Cambio 170» (factor, serie, cada oficio, Salta 2025, precios propios intactos).
- `tests/e2e-ipc.cjs` 16/16: API simulada caída (tabla incluida) y con noviembre 2026, caché, desactivar y recargar,
  presupuesto ya armado sin cambios, los cinco oficios (con Plomería).
- Las pruebas de precios de Gas, Construcción y Refrigeración desactivan el IPC para seguir comprobando los valores
  de las listas. Autoguardado y Papelera responden la consulta al INDEC (la máquina de pruebas no tiene internet).
