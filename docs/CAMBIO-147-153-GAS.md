# Cambios 147 a 153 (v0.6.30) · Oficio Gas, con calefacción

Base normativa: **NAG-200 (1982) del ENARGAS, vigente** (texto con las anotaciones hasta la Res. 395/2024). El proyecto NAG-200 (2025) está en consulta pública (Res. 753/2025, prorrogada por la Res. 802/2025) y no se usa para calcular: solo se menciona en «Datos de la norma». SIGESTEC calcula, revisa y documenta; **no hace planos ni trámites** para presentar ante la distribuidora, que firma el gasista matriculado. Esa aclaración figura en las herramientas y en cada constancia.

## 147 · Pantalla propia del oficio (src/gas.js)
Operaciones técnicas → Gas, con el mismo armado que Refrigeración: Diámetro de cañerías, Ubicación y ventilación, Gas envasado (cilindros), Calefacción, Artefactos y revisiones, Datos de la norma. El oficio pasa a «En desarrollo». Instrumentos suma categorías de Gas (manómetro de prueba, columna de agua, analizador de CO, detector de pérdidas, medidor de tiraje).

## 148 · Cálculos de la instalación (src/gas-norms.js, src/gas-calc.js)
- **Diámetro de cañerías** por tramos (cada tramo cuelga de otro, como en el plano). Método del apartado 5.10: caudal = consumo ÷ poder calorífico (gas natural 9.300 kcal/m³, envasado 22.380 kcal/m³); longitud de cálculo = distancia del medidor al artefacto más alejado que alimenta + longitud equivalente de accesorios (tabla 18, en diámetros); se entra en la tabla 3 (natural) o 4 (envasado) con la longitud siguiente y se toma el primer diámetro que deja pasar el caudal, para 10 mm c.a. de pérdida con todos los artefactos funcionando (5.2.8). Las tablas 3 y 4 (7 diámetros × 49 longitudes) se transcribieron de la norma escaneada y se validaron contra las imágenes; se respetan los valores tal como están impresos. Consumos de artefactos de la tabla 1 (se toma el valor mayor del rango) o el de la placa.
- **Ubicación y ventilación** (6.7 y capítulo VII): dormitorios y baños solo cámara estanca; calefactores de cámara abierta con dispositivo de seguridad; pasos a dormitorios con tope de 50 kcal/h·m³ (+2,5 por grado bajo cero) y rejilla de 390 cm²; infrarrojos en locales de 15 m³ o más; calefón o termotanque en cocina con 7 m³; calderas de cámara abierta en cocina según potencia (15 a 40 m³); gas envasado nunca en subsuelos. Rejillas: entrada de aire según tabla 7.5.2 y salida según tabla 7.5.1; infrarrojos según 6.7.4.1.
- **Cilindros de gas envasado** (capítulo II): consumo × factor de uso (tabla 3), aporte por cilindro según la temperatura mínima media (tabla 1, interpolando) y la localidad (tabla 2), e igual cantidad de reserva.
- Ejemplo del 5.10 verificado en las pruebas: medidor 2,8 m³/h a 41 m → 25 mm; calefón 2 m³/h → 19 mm; cocina 0,8 m³/h a 11 m → 13 mm.

## 149 · Calefacción
Pérdidas por ambiente = Σ K × superficie × ΔT + renovaciones × volumen × 0,29 kcal/m³·°C × ΔT (balance de las normas IRAM 11601 y 11604). El K lo carga el técnico (IRAM 11601 o fabricante): no hay valores inventados. La temperatura exterior se propone desde la tabla 2 de la NAG-200 y se recomienda la de diseño de IRAM 11603. Radiadores: emisión de catálogo con ΔT 50 °C × (ΔT real ÷ 50)^n (EN 442). Caldera = suma de los ambientes. Losa radiante queda afuera (pedido de Juan).

## 150 · Artefactos y planilla de revisión (src/gas-appliances.js)
Ficha del artefacto (tipo, gas, local, volumen, consumo, marca, modelo, serie) con la verificación de ubicación según 6.7. Planilla de puesta en marcha, mantenimiento o reparación con controles de la norma (hermeticidad 0,2 kg/cm² durante 15 minutos, segunda prueba con robinetes cerrados y obstrucción según 8.6.5; llave de paso según 5.2.4.1; dispositivo de seguridad 6.7.4 b; rejillas según tablas 7.5.1 y 7.5.2; conductos), mediciones (prueba, presión de suministro con rango 90–270 mm c.a. natural y 210–330 envasado, CO ambiente y en humos, tiraje) e instrumentos de Gas usados.

## 151 · Constancia e historial
Constancia imprimible con firmas y la leyenda: «No reemplaza la documentación ni la habilitación de la instalación ante la distribuidora, que firma el gasista matriculado». Historial de cada artefacto. Quedan en Documentación técnica de Gas.

## Datos
- Almacén nuevo `gas_records` (DB_VERSION 16), kinds `appliance` y `service`. Se sincroniza (no requiere SQL), entra en el respaldo (opcional en respaldos viejos) y en la papelera (kind `gas`; un artefacto se lleva sus planillas; borrar un trabajo se lleva sus planillas; cliente e inmueble con registros quedan bloqueados).
- `loadContext(tradeId)` de refrigeration-shared.js ahora recibe el oficio (Gas lo usa con `'gas'`).
- SW v151, css/12-gas.css. Pruebas: tests/verify.mjs (cálculos contra los ejemplos de la norma) y tests/e2e-gas.cjs (20/20).

## 152 · Mano de obra y materiales de Gas (src/gas-catalog.js)
- 24 tareas (cañerías, artefactos, calefacción, mantenimiento, reparaciones, pruebas y trámites). Precios: lista de precios mínimos sugeridos del **Círculo Argentino de Gasistas y Plomeros (CAGP), mayo 2026**, sin materiales, viáticos ni movilidad (publicada por La Gaceta el 29/05/2026). Es la lista más nueva con valores verificables por escrito; las mensuales posteriores están solo como imagen en las redes del CAGP. Las tareas sin referencia (conexión de cocina, radiador, revisión con constancia) muestran «Poner mi precio». Los trámites aclaran que los hace y firma el gasista matriculado.
- Biblioteca de materiales de instalación de gas y calefacción (marker `material-library-gas-v1`, ids `library-gas-…`).
- `tradeItemPrice` y `tradeRegionInfo` (refrigeration-catalog.js) atienden a los dos oficios.

## 153 · Regiones para todos los oficios
- Una región por cada una de las **24 jurisdicciones**. Las listas de las cámaras son de CABA y GBA o nacionales; para cada provincia sin lista propia se aplica el factor de su zona en la **escala salarial de la UOCRA (CCT 76/75, oficial especializado, noviembre 2026)**: zona A $7.828/h ×1; zona B $8.689/h ×1,11 (La Pampa, Neuquén, Río Negro, Chubut); zona C $12.018/h ×1,54 (Santa Cruz); zona C Austral $15.657/h ×2 (Tierra del Fuego). Catamarca, Córdoba y Salta siguen con sus listas propias de Electricidad.
- **Chubut y Río Negro pasan de ×1,30 (estimado) a ×1,11.** Migración (`labor-regions-uocra-v1`): se suman las regiones que faltan; Chubut y Río Negro cambian solo si el usuario no tocó su factor; los valores regionales propios (overrides) se conservan siempre.
- Cada precio y cada pie de catálogo dice qué ajuste se aplicó («Ajuste por zona B de la UOCRA (×1,11)»).
- Pruebas: verify.mjs y e2e-gas.cjs (27/27, incluye la migración). e2e-refrigeracion-completa ajustada al nuevo factor de Chubut (233.100).
