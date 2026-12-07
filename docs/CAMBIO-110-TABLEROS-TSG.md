# Cambio 110 · v0.6.3 · TSG, 2.º TS, subtableros y TS trifásico con transferencia tetrapolar

Fecha: 2026-12-05. Base: v0.6.2 (Cambio 109). Sin migración de base de datos: DB_VERSION sigue en 14. No se tocó el motor
DPMS ni Supabase. **No se cambió la simbología ni el motor de dibujo** (`src/unifilar-engine.js` sigue en 1.1.0).

## Qué se agregó
En el editor del unifilar hay una sección nueva: **«Otros tableros: TSG, 2.º TS y subtableros»**, debajo de «Barras del TS».
- **＋ Agregar TSG**: tablero seccional general. Sale del TP y de él cuelgan los TS. Sirve, por ejemplo, para un terreno con
  varias construcciones que tienen su TS cada una.
- **＋ Agregar tablero**: otro TS o un subtablero. Si ya hay un TSG, el nuevo sale del TSG. Si no, sale del TP.
- Cada tablero agregado tiene:
  - nombre y tipo: TSG, TS o subtablero. En «Automático» es TS si sale del TP o de un TSG, y subtablero si sale de un TS;
  - de dónde se alimenta: el TP, el TS principal u otro tablero agregado. La lista no ofrece opciones que formen un ciclo;
  - si sale del TP y el TP tiene diferencial: debajo del ID del TP, o directo sin pasar por él;
  - salida en el tablero de origen: ITM de salida y, opcionalmente, un ID de salida;
  - alimentador: material, sección, longitud y tendido;
  - cabecera del tablero (ninguna, ITM o seccionador) y barras de N y PE para dibujar.
- **El TS principal puede salir de un TSG** («De dónde sale el TS principal»), con su propio ITM de salida.
  - El alimentador del TS principal se sigue cargando en «Alimentador», y su título cambia a «Alimentador TSG–TS».
- **Cada diferencial elige el tablero donde está** («Tablero donde está»). Sus circuitos van con él.
  - Los circuitos sin ID eligen su tablero en «Tablero (si no tiene ID)».
- Los selectores de tablero **solo aparecen cuando hay algún tablero agregado**.
- Quitar un tablero pide confirmación:
  - sus ID y circuitos pasan al TS principal;
  - los tableros que colgaban de él pasan a colgar de donde salía ese tablero.

## Cómo se guarda (sin reescribir lo anterior)
Son campos opcionales de la configuración v2:
- `boards[]`;
- `tsParent` y `tsOut*`;
- `rcds[].boardId`;
- `circuits[].boardId`.

Una configuración sin `boards` se lee sin agregarle ningún campo y se dibuja igual que en la v0.6.2.

La lógica está en `src/unifilar-boards.js`: funciones puras, sin base de datos.

## Dibujo
Se usa el mismo motor y los mismos símbolos.
- Un tablero agregado queda así: ITM de salida → ID de salida → alimentador → tablero (cabecera → ID → circuitos).
- Los tableros anidados se dibujan uno dentro del otro, igual que ya pasaba con el TS dentro del TP.
- El rótulo de cada tablero es «Tablero seccional general», «Tablero seccional» o «Subtablero».

## Revisión según AEA 90364 (orientativa, no bloquea, no declara cumplimiento)
- **770.20.7.2.1**: si del TP sale más de un circuito seccional, cada uno necesita su protección de salida. Se avisa si
  falta el ITM de salida.
- **770.19.2**: se avisa cuando un alimentador que no sale del TP no tiene ITM de salida propio.
- **770.20.7.2 y 770.20.7.2.2**: todo tablero lleva aparamenta de cabecera con aptitud al seccionamiento que corte el
  neutro. Puede ser solo un seccionador si la protección está aguas arriba.
- **770.18.4.2 b)**: el ID entre tableros puede tener como máximo 300 mA.
- **Tabla 770.13.I**: los circuitos seccionales llevan como mínimo 2,5 mm².
- **770.19.2.2.6**: la corriente asignada de cada ID se compara con el ITM que tiene aguas arriba **en su propio tablero**:
  la salida, la cabecera y los tableros de los que cuelga.
- **Selectividad entre diferenciales** (535.5.3.1 y 535.5.3.2):
  - el ID del TP se compara solo con los ID que están aguas abajo de él. Los tableros «directos» quedan afuera;
  - el ID de salida de un tablero se compara con los ID de ese tablero y de los que cuelgan de él.
- Si un tablero figura como TSG y no alimenta a ningún TS, se avisa (770.20.3).

## TS trifásico con transferencia tetrapolar
Prueba en `tests/unifilar-boards.test.mjs`. Usa un DPMS trifásico de 380 V, con el TS con ITM 4P, una transferencia
red/grupo de 4 polos y un grupo de 15 kVA 3F. Además lleva un 2.º TS.

Lo que se verificó:
- el motor no da errores;
- la transferencia queda en el TS con 4 polos;
- los alimentadores llevan 4 conductores;
- el SVG muestra «Transferencia red/grupo», «Grupo electrógeno» y «4P»;
- la revisión AEA no pide tetrapolar y deja el recordatorio de la tierra propia del grupo (551.4.2);
- con 3 polos, avisa que en trifásico debe ser tetrapolar (551.4.2 y 536.5.1.5).

## Pruebas (todas ejecutadas el 2026-12-05 sobre esta versión)
- `node tests/verify.mjs`: OK.
- Pruebas unitarias:
  - `node tests/unifilar-boards.test.mjs`: **12/12** (nueva);
  - aea-review: 21/21;
  - unifilar-config: 34/34;
  - print-engine y brand-colors: OK.
- Pruebas con clics en el navegador:
  - `tests/e2e-tableros-multiples.cjs`: **20/20** (nueva). Cubre:
    - agregar un TSG y un TS;
    - colgar el TS principal del TSG;
    - un ID en el TS nuevo;
    - la copia de respaldo;
    - guardar y generar el SVG;
    - reabrir el navegador;
    - quitar el TSG;
    - salir sin guardar.
  - Regresión: papelera 28/28 y 20/20, documentos-borradores 25/25, tableros 20/20, instalación real 16/16, AEA 18/18,
    punto 12 9/9, autoguardado 23/23.
- **Salida idéntica con un solo TS**: en el caso de referencia de Juan, con y sin ID en el TP, son idénticos byte a byte a
  la v0.6.2:
  - el SVG;
  - las advertencias;
  - la revisión AEA.

## Limitaciones
- Los tableros agregados no tienen lista de «componentes adicionales» (DPS, protector de tensión, transferencia, bornera)
  ni barra de distribución con nombre. Eso sigue disponible solo en el TP y en el TS principal.
- «Proponer distribución» pone todos los ID propuestos en el TS principal; después hay que pasar cada uno a su tablero. El
  aviso de confirmación lo dice.
- La carga que ve el ID del TP se estima con el ITM de salida o de cabecera de cada tablero, o con la suma de sus térmicas.
  Es orientativa.
- No se calcula la caída de tensión de los alimentadores agregados. La recomendación de 1 % para seccionales (770.19.6,
  nota 1) no se revisa todavía.
- El rótulo de un ID en la lista de los circuitos se actualiza al volver a dibujar el formulario: al guardar, o al cambiar
  de dónde sale un tablero.
- Lo probado es en Chromium automatizado y en Node. Falta la prueba de Juan en http://localhost:8000/ (Ctrl+F5 por el
  cambio de caché del Service Worker v117).
