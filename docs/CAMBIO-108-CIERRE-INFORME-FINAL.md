# SIGESTEC · Cambio 108 · Cierre · v0.6.1 · Informe final

Fecha: 2026-12-05. Base: v0.6.0 (Cambio 108 parte 5). Entrega: `SIGESTEC-Cambio-108-v0.6.1-CIERRE-AEA.zip`.
No reemplaza a ningún zip anterior.

## 1. Registro de modificaciones de la v0.6.1

| Archivo | Cambio |
|---|---|
| `src/aea-review.js` (nuevo) | Revisión orientativa según AEA 90364 para el unifilar y referencias para las mediciones. Funciones puras, sin base de datos. |
| `src/unifilar.js` | `rcdCoordination` con el criterio de la AEA 90364-5-53 (535.5.3.1: mínimo 2×, se recomiendan 3×, y aguas arriba con retardo). `validateUnifilar` devuelve además `aea` (lista aparte). El editor la muestra en el bloque «Revisión según AEA 90364». |
| `src/jobs.js` | Mediciones: campo «Retardo (Tabla 770.23.II)» en diferenciales, con límites general/G/S en la matriz. Aviso de Uc 24 V. Aislación: propone tensión de ensayo y mínimo de la Tabla 613.I. Avisos de incoherencia entre medido, criterio y evaluación. Orden de pruebas de 613.1 en el módulo. |
| `styles.css` | Estilos de los dos bloques nuevos. |
| `index.html`, `sw.js`, `tests/verify.mjs` | Versión 0.6.1 y caché `sigestec-shell-v115` (precarga `aea-review.js`). |
| `tests/aea-review.test.mjs`, `tests/e2e-aea-revision.cjs`, `tests/e2e-cierre-punto12.cjs` (nuevos) | Pruebas de la revisión AEA y de los puntos del 12 que faltaban con clics. |

Sin cambios en: motor unifilar (`unifilar-engine.js`, sigue en 1.1.0), dibujo y simbología, motor DPMS (`dpms.js`),
Supabase, `db.js` (DB_VERSION 14) y la estructura de los registros guardados.

**La salida del unifilar no cambió.** Lo comprobé generando el caso de referencia de Juan (TS con 2.º ITM, protector de
tensión, transferencia con grupo, bornera bipolar y 3 ID) con v0.6.0 y con v0.6.1. El SVG sale idéntico byte a byte, con y
sin ID del TP. Los avisos de la AEA se ven solo en el editor, no se imprimen en el esquema y no bloquean el guardado.

## 2. Qué se revisó contra la norma y qué cambió

Se citan cláusulas y valores. No se copió texto de las normas dentro de la app.

### Selectividad entre diferenciales (pedido de Juan)
- Criterio anterior: aguas arriba tipo S e IΔn ≥ 3 × aguas abajo, presentado como «práctica de fabricantes».
- Lo que dice la norma:
  - **AEA 90364-5-53, 535.5.3.1**: para que dos ID en serie sean totalmente selectivos se necesitan dos condiciones:
    - a) IΔn de aguas arriba de **al menos 2 veces** la de aguas abajo (se recomiendan 3);
    - b) que el de aguas arriba no dispare antes que el de aguas abajo, por ejemplo con un ID con retardo (S).
  - **535.5.3.2**: entre dos ID sin retardo, la selectividad es casi imposible.
  - **AEA 90364-7-770, 770.18.4.2 b)**: entre el TP y el TS, el ID puede tener como máximo 300 mA, y se recomienda que sea
    selectivo con los de 30 mA de aguas abajo.
- Cambio:
  - Por debajo de 2× → aviso «no llega a 2 veces».
  - Entre 2× y 3× → aviso «no llega a las 3 veces recomendadas».
  - TP instantáneo → aviso con 535.5.3.2.
  - Más de 300 mA en el TP → aviso.
  - Sigue sin declarar nunca selectividad ni cumplimiento.

### Revisión orientativa del unifilar (nueva, AEA 90364-7-770 y 90364-5)
| Revisa | Cláusula |
|---|---|
| Protección máxima por tipo de circuito: IUG 16 A, TUG 20 A, IUE/TUE 32 A | 770.7.7 y Tabla 770.7.I |
| Protección en ambos polos (bipolar) en circuitos monofásicos de uso general y especial | 770.7.7; 90364-6 613.8 a) |
| Secciones mínimas: IUG 1,5; IUG con tomas, TUG, IUE, TUE y uso específico 2,5; seccional (TP–TS) 2,5; PE 2,5 mm² | Tabla 770.13.I |
| ID de circuitos terminales: 30 mA o menos, no retardado, tipo A, F o B (no AC); circuito «Sin ID» | 770.18.3.5; 770.3.2 nota 3 |
| ID del TP: máximo 300 mA | 770.18.4.2 b); 770.3.2 nota 4 |
| In del ID ≥ ITM aguas arriba, o ≥ suma de los ITM de sus circuitos | 770.19.2.2.6 a) y b) |
| Esquema TT; desviación justificada | 770.3.2 y 770.5 |
| PAT ≤ 100 Ω (hasta 200 Ω solo si la autoridad local lo admite) y jabalina mínima 14,6 × 1500 mm | 770.3.2 nota 2; 770.18.5.1 |
| Transferencia: corta todos los activos con el neutro; tetrapolar en trifásico; enclavamiento | 90364-5-53 536.5.1.5; 90364-5-55 551.4.2 y 551.6.1 |
| Recordatorios con grupo: tierra propia del neutro del grupo; cortocircuito menor con grupo | 551.4.2; 551.5.1 |
| Sin DPS: cuándo es obligatorio | 770.19.4 y Tabla 770.19.III |

### Mediciones (AEA 90364-6 y 770.23)
- Diferenciales, **Tabla 770.23.II**:
  - 0,5 × IΔn: no debe disparar.
  - General: 1 × ≤ 300 ms y 5 × ≤ 40 ms.
  - G: 10–150 ms y 10–40 ms.
  - S: 130–500 ms y 50–150 ms.
  - El 2 × no figura en la tabla: se muestra la referencia IEC 61008-1 aclarándolo.
  - Instrumento según IEC 61557-6.
  - Uc: la 770.18.4.2 fija 24 V CA; con instrumentos de 25/50 V, usar 25 V.
- Aislación, **Tabla 613.I**:
  - MBTS: 250 V CC y ≥ 0,5 MΩ.
  - Hasta 500 V: 500 V CC y ≥ 1 MΩ.
  - Más de 500 V: 1000 V CC y ≥ 1 MΩ.
  - Con DPS que no se puede desconectar: 250 V CC y ≥ 1 MΩ (613.3).
- PAT: el criterio de 100 Ω de la 770 ya estaba.
- Avisos cuando la evaluación dice «Conforme» pero el valor está fuera del criterio cargado.
  - La app no evalúa por su cuenta.
- Orden recomendado de las pruebas (613.1), mostrado en el módulo.

### Hallazgo para revisar en obra (no es un error de la app)
Con los datos de la instalación de Juan, la revisión avisa por la cláusula 770.19.2.2.6:
- los dos ID son de 25 A;
- el ITM general o el del TS es de 40 A;
- los ITM de cada ID suman 36 y 48 A.

La norma pide una de dos condiciones:
- que el ID tenga una In igual o mayor que la del ITM de aguas arriba;
- o que tenga una In igual o mayor que la suma de los ITM de sus circuitos.

Si no, hay que consultar al fabricante la protección de respaldo (Anexo 770-D). Conviene que Juan lo revise. Puede ser
correcto si el fabricante lo avala.

## 3. Informe de las pruebas obligatorias del punto 12

Todas ejecutadas el 2026-12-05 sobre la v0.6.1, en Node 22 y en Chromium real (Playwright 1.63) con IndexedDB real.
«Unit.» significa prueba de funciones en Node o en el navegador. «Clics» significa prueba E2E con clics en la interfaz.

### Unifilares (16)
| # | Prueba | Resultado | Evidencia |
|---|---|---|---|
| 1 | TP sin diferencial | OK | unit. «TP sin diferencial»; clics (tableros: bloque oculto hasta elegir Sí) |
| 2 | TP con diferencial | OK | unit. «TP con diferencial»; clics (tableros) |
| 3 | TP selectivo y TS instantáneos | OK | unit. (coordinación, ahora con 535.5.3.1); clics (tableros y revisión AEA) |
| 4 | Varios diferenciales en TS | OK | unit.; clics (3 ID agregados) |
| 5 | Tres o más diferenciales | OK | unit. (4 ID); clics (3 ID) |
| 6 | Grupo electrógeno | OK | unit. motor 1.1.0; clics (instalación real) |
| 7 | Selector de transferencia | OK | unit.; clics (instalación real) |
| 8 | Protector de tensión | OK | unit. (umbrales, U< ≥ U> es error); clics |
| 9 | Bornera bipolar | OK | unit.; clics |
| 10 | Dos termomagnéticas principales | OK | unit.; clics (general 40 A + ITM del TS 32 A) |
| 11 | Instalación monofásica | OK | unit.; todas las E2E son monofásicas |
| 12 | Instalación trifásica | OK | unit.; **clics nuevos** (DPMS 380 V: valida, guarda y genera) |
| 13 | PAT medida | OK | unit. |
| 14 | PAT sin medición | OK | unit. (queda pendiente, no «completo y verificado») |
| 15 | DPMS modificado después de generar | OK | unit.; clics (aviso, no pisa nada, actualizar conservando) |
| 16 | Recuperación de configuraciones personalizadas | OK | unit.; clics (cerrar el navegador y reabrir) |

### Papelera (10)
| # | Prueba | Resultado | Evidencia |
|---|---|---|---|
| 1 | Eliminar expediente y restaurarlo | OK | Expediente = trabajo (mismo registro). unit.; **clics nuevos** |
| 2 | Eliminar trabajo y restaurarlo | OK | unit. (con DPMS, mediciones, SRT, unifilar y TP–TS); **clics nuevos** (con DPMS, unifilar y medición) |
| 3 | Eliminar medición y restaurarla | OK | unit.; clics (papelera parte 2) |
| 4 | Eliminar unifilar y restaurarlo | OK | unit.; clics (desde el generador y con su DPMS) |
| 5 | Eliminar cliente con registros asociados | OK, **bloqueado por diseño** | Un cliente con inmuebles o trabajos no se elimina: avisa por qué y no cambia nada. Hay que eliminar antes sus registros. **Clics nuevos** |
| 6 | Verificar dependencias | OK | unit. (canTrash, restaurar pide los padres, eliminar definitivamente avisa de los hijos); clics (relaciones visibles) |
| 7 | Eliminar definitivamente | OK | unit.; clics |
| 8 | Vaciar papelera | OK | unit.; clics (hay que escribir VACIAR) |
| 9 | Cerrar y abrir con elementos en papelera | OK | clics (papelera parte 2 y **nueva**: trabajo y cliente siguen tras cerrar el navegador) |
| 10 | No se pierden registros anteriores | OK | unit. (migración 13→14 con datos; restaurar deja todo igual); clics (comparación de todos los almacenes antes y después) |

### Guardado (7)
| # | Prueba | Resultado | Evidencia |
|---|---|---|---|
| 1 | Crear borrador | OK | clics (documentos y borradores) |
| 2 | Guardar y salir | OK | clics («Guardar y continuar» → Borrador) |
| 3 | Reabrir | OK | clics (ofrece Continuar o Descartar) |
| 4 | Modificar | OK | clics |
| 5 | Salir sin guardar | OK | clics (pide confirmación) |
| 6 | Recuperar el último estado guardado | OK | clics (vuelve 40, no 63; también tras cerrar el navegador) |
| 7 | Eliminar borrador | OK | clics (Descartar → papelera; Eliminar definitivamente) |

Las pruebas de guardado se hicieron sobre el unifilar, que es donde la especificación las pide. El autoguardado en
mediciones, SRT, presupuestos y listados va en la v0.6.2.

### Totales de la batería (v0.6.1)
- Node:
  - `verify.mjs`: OK.
  - `aea-review`: 21/21.
  - `unifilar-config`: 34/34.
  - `print-engine`: OK.
  - `brand-colors`: OK.
- Chromium:
  - Papelera unitarias: 28/28.
  - E2E papelera: 20/20.
  - Documentos y borradores: 25/25.
  - Tableros: 20/20.
  - Instalación real: 16/16.
  - **Revisión AEA: 18/18**.
  - **Cierre punto 12: 9/9**.

Cómo correrlas: `node tests/<archivo>.mjs` y `node tests/<archivo>.cjs <carpeta de sigestec>`, con Playwright instalado.

## 4. Compatibilidad con IndexedDB
- DB_VERSION sigue en 14, igual que desde la v0.5.96. La v0.6.1 no agrega almacenes ni migraciones.
- Los registros guardados con versiones anteriores se leen igual.
  - El campo nuevo de las mediciones (`rcdDelay`) es opcional.
  - Un registro viejo sin ese campo usa los límites de «General, sin retardo».
  - Los tiempos ya cargados en la matriz se conservan.
- La revisión AEA no escribe nada: se calcula al editar.

## 5. Limitaciones
- **Lo que no probé**:
  - la instalación en GitHub Pages;
  - la actualización real del Service Worker de v114 a v115.

  Juan prueba en `localhost:8000`: hay que recargar con Ctrl+F5.
- **No hay prueba con un TS trifásico real con transferencia tetrapolar**. La revisión pide tetrapolar en trifásico, pero
  ese caso no se armó con clics (es opcional, solo si Juan lo pide).
- **La revisión AEA es orientativa**:
  - Deduce el tipo de circuito del nombre del DPMS (IUG, TUG, IUE, TUE, «Carga específica»). Un circuito con un nombre libre
    sin origen en el DPMS no se clasifica, y por eso no se le revisan la protección máxima ni la sección mínima.
  - No calcula:
    - corrientes de cortocircuito;
    - capacidad de ruptura de los ID (770.19.2.2.6 c y d);
    - caída de tensión (eso está en el módulo TP–TS);
    - cantidad de bocas por circuito;
    - nivel ceráunico.
  - Para la In del ID toma el ITM más chico aguas arriba del lado de la red. No analiza el camino del grupo electrógeno.
- No tengo la IRAM 4504: la simbología quedó aprobada por Juan contrastándola con los símbolos reales.
- La parte 5 que mandó Juan es la edición 2006 y la 6 es la 2021. Si hay ediciones más nuevas, conviene revisar los
  números de cláusula.
- La papelera es solo local y no se sincroniza. `document_archives` (documentos emitidos) no va a la papelera, porque es
  historial.
- SIGESTEC no declara cumplimiento normativo ni selectividad. La verificación y la firma son del instalador.
