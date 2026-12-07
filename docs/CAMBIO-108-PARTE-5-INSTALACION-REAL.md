# Cambio 108 · parte 5 · v0.6.0 · Unifilar de instalación real

Fecha: 2026-12-02. Base: v0.5.99 (Cambio 108 parte 4). Motor unifilar: **v1.1.0** (extiende la v1.0.1, no la reemplaza).
Sin cambios en IndexedDB (DB_VERSION 14), en el motor de cálculo DPMS ni en Supabase. Caché del SW: `sigestec-shell-v114`.

## 1. Distribución editable del tablero (pedido de Juan)
Juan armó su TS así: 3 térmicas de IUG (2 interiores + 1 exterior), 3 de TUG (una exclusiva para la cocina) y 3 ACU,
en total 9 ITM bajo 3 ID. El DPMS da circuitos "lógicos"; el tablero real puede tener más.

- **Proponer distribución** (`#unifilar-propose`): arma un modelo inicial a partir del DPMS.
  - Completa solo las térmicas y secciones vacías: IUG 10 A / 1,5 mm², TUG 16 A / 2,5 mm², TUE 20 A / 4 mm². Una carga
    específica toma el menor ITM normalizado que cubre VA/V.
  - Cantidad de ID = mayor entre ⌈circuitos / «Térmicas por ID»⌉ (por defecto 5) y ⌈inductivas / «Cargas inductivas por ID»⌉
    (por defecto 2).
  - Las cargas inductivas (motores, bombas, aire acondicionado) se reparten entre distintos ID para no acumular
    microfugas benignas en uno solo.
  - Respeta lo que el técnico ya cargó (térmicas, secciones y circuitos marcados «Sin ID»). Si ya había ID, pide
    confirmación porque los reemplaza.
- **Dividir** un circuito del DPMS en 2 a 12 circuitos del tablero. La demanda se reparte en partes iguales; no se inventa
  carga. El original queda como origen con **Volver a unir**, y las partes quedan justo debajo de su origen.
- **Nombre en el tablero**: renombra un circuito del DPMS (por ejemplo «TUG cocina») sin perder el vínculo con el DPMS.
- Todos los valores se pueden editar después; la propuesta es un punto de partida, no una decisión.

## 2. Componentes de instalación real (motor v1.1.0)
Los componentes se agregan en «Componentes adicionales del TP» y «Componentes adicionales del TS», en el orden en que
están conectados (↑ ↓ para reordenar, Quitar con confirmación).

| Componente | Datos | Dibujo |
|---|---|---|
| Transferencia red / grupo | In, polos, manual/automática (TTA), enclavamiento; grupo: kVA, V, fases, combustible; ITM del grupo (In, polos, curva, kA); cable | Conmutador de dos posiciones; el grupo electrógeno (G~) y su ITM entran por la izquierda |
| Protector de tensión | In, polos, U< y U> (V), reconexión (s) | Caja U<> en serie |
| DPS (sobretensiones transitorias) | Tipo 1/2/1+2/3, polos, In, Imax, Up, respaldo | Derivación a tierra con varistor |
| Seccionador / int. de maniobra | In, polos, tipo | Símbolo existente del motor |
| Bornera | Unipolar, bipolar, tripolar o tetrapolar, sección, In | Borne en serie |
| ITM adicional | In, polos, curva, kA | ITM |

- Orden en el TP: protección general → componentes del TP → ID del TP (si hay) → alimentador.
- Orden en el TS: ITM principal del TS → componentes del TS → barra → ID.
- **Barras explícitas** del TS:
  - Si la barra de distribución tiene nombre (por ejemplo «Barra L+N · 63 A»), se rotula en el esquema.
  - Las barras de neutro y de tierra (PE) se dibujan al pie del tablero.

### Validación
- **Errores**, que impiden generar:
  - Falta el In del ITM adicional o del protector de tensión.
  - U< es mayor o igual que U>.
  - Falta el ITM del grupo.
- **Pendientes** (dejan el esquema PRELIMINAR):
  - Datos faltantes de la transferencia, del grupo, de la bornera o del seccionador.
  - Falta el tipo de DPS.
- **Advertencia no bloqueante**: no se indicó el enclavamiento red/grupo. Se debe verificar en obra.
- El sistema no declara cumplimiento normativo ni selectividad.

## 3. Compatibilidad
- Un esquema sin componentes nuevos genera el mismo árbol que en v0.5.99 (hay una prueba para esto).
- La configuración sigue siendo v2. Se agregan los campos `tpChain`, `tsChain`, `tsBusLabel`, `tsBusRating`, `tsBarN`
  y `tsBarPe`. Si faltan, quedan vacíos.

## 4. Pruebas ejecutadas (2026-12-02)
- `node tests/unifilar-config.test.mjs` → 34/34. Incluye las pruebas del punto 12:
  - Grupo electrógeno.
  - Selector de transferencia.
  - Protector de tensión.
  - Bornera bipolar.
  - El TS de referencia de Juan, en este orden: ITM TS, protector, transferencia con ITM del grupo, bornera bipolar,
    barra y 3 ID.
  - Ningún texto se superpone.
- `node tests/e2e-instalacion-real.cjs <carpeta>` (Chromium, clics reales) → 16/16. Recorre:
  - Proponer, dividir IUG en 3, renombrar «TUG cocina» y volver a proponer con 3 térmicas por ID.
  - Agregar, reordenar y quitar componentes, y cargar barras.
  - Guardar, generar el SVG, reabrir el navegador y volver a unir.
  - Sin errores de consola.
- Regresión:
  - `tests/verify.mjs`: OK.
  - `run-trash-tests.cjs`: 28/28.
  - `e2e-papelera.cjs`: 20/20.
  - `e2e-documentos-borradores.cjs`: 25/25.
  - `e2e-tableros-unifilar.cjs`: 20/20.
  - `print-engine`: OK.
  - `brand-colors`: OK.

### No verificado
- La impresión a PDF desde el diálogo del navegador en Windows: Juan la prueba en `http://localhost:8000/`.
- La lectura del esquema en un TS trifásico con transferencia tetrapolar: el dibujo es el mismo, pero no hay prueba con
  datos reales.
