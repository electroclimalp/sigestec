# Cambios 154 a 161 (v0.6.31) · Oficio Construcción

Base normativa: **Res. SOP 11/2026** (BO 21/1/2026), que pone vigentes los reglamentos **CIRSOC 101-2025, 102-2025, 200-2024 y 201-2025**; **CIRSOC 501-E-2023** (mampostería simple, solo zona sísmica 0); **IRAM 11601:2002** y **IRAM 11605**; Decreto 911/96 (seguridad en la construcción); Código Civil y Comercial, arts. 1251 a 1279 (locación de obra). SIGESTEC **no hace cálculo estructural**: lo firma el profesional matriculado, y esa leyenda figura en las herramientas y en cada impreso. Las dosificaciones y rendimientos de campo que no salen de una norma se marcan como «regla de práctica».

## 154 · Pantalla propia del oficio (src/construction.js)
Operaciones técnicas → Construcción con 12 módulos: Obras y presupuestos, Ambientes, Mampostería, Hormigón, Armaduras, Revoques/contrapisos/pisos, Pintura, Techos, Construcción en seco, Excavación, Aislación térmica y Reglamentos. El oficio pasa a «En desarrollo». Instrumentos suma nivel láser, cono de Abrams y medidor de humedad.

## 155 · Cómputo (src/construction-calc.js, src/construction-norms.js, src/construction-tools.js)
- Ambientes: piso, paredes con aberturas descontadas, cielorraso y zócalo.
- Mampostería: unidades por m² según medida del ladrillo y junta (10–15 mm, 501-E art. 10.1.2; avisa si sale de ese rango), morteros de la tabla 5.2 y límites de la tabla 7.1 y art. 8.1. En zona sísmica 1 a 4 avisa que el 501-E no aplica (INPRES-CIRSOC 103 Parte III).
- Hormigón: volumen por elemento y **clase mínima por exposición** (CIRSOC 201-2025 tabla 19.3.5; con heladas C1 pide H-30 con aire incorporado); recubrimientos según tabla 20.5.1.3.1. El estructural se pide elaborado por clase; las mezclas en obra son solo para lo no estructural (regla de práctica).
- Armaduras (kg por diámetro y barras de 12 m), mallas, revoques, contrapisos, pisos, pintura, chapas y pies de madera, placas de yeso, excavación con esponjamiento.
- Aislación térmica: K del muro o techo con IRAM 11601 (resistencias superficiales, λ de la tabla A.1, cámaras de aire) y comparación con los niveles A, B y C de la IRAM 11605 para la temperatura exterior de diseño.
- Cada herramienta tiene «Agregar a obra».

## 156 · Obra y presupuesto por rubros (src/construction-works.js, src/construction-budget.js)
Obra con cliente, inmueble, tipo, sistema y zona sísmica. Ítems agrupados en 21 rubros con cantidad, mano de obra y materiales editables. Resumen: costo directo → gastos generales → beneficio → impuestos (coeficiente de pase), y modo «solo mano de obra». Impresión de presupuesto y de materiales. «Pasar a Presupuestos» crea un presupuesto de Construcción y «Crear listado» un listado de materiales, como en los otros oficios.

## 157 · Mano de obra y materiales (src/construction-catalog.js)
Catálogo con la mano de obra de **«Costo rubro x rubro» del CECCDU, UTN FR Venado Tuerto (mayo 2026)** y jornales de la **UOCRA (diciembre 2026 = noviembre)**. Se aplica el mismo factor de zona UOCRA que en los demás oficios. Biblioteca de materiales de Construcción (`material-library-construction-v1`, ids `library-con-…`).

## 158 · Unificar sin mezclar (src/combined-print.js)
Pedido de Juan: los oficios siguen separados, pero una constructora puede juntar todo para imprimir.
- En una obra se puede **vincular un presupuesto de otro oficio por su total**, sin copiar sus ítems (el presupuesto de Construcción y el listado para el corralón quedan solo con lo de Construcción).
- **«Imprimir conjunto»**, desde la obra y desde Presupuestos de cualquier oficio: elige presupuestos, obras, listados e informes de un cliente o inmueble y arma un solo documento; materiales separados por oficio o sumados.

## 159–160 · Seguimiento de obra (src/construction-site.js)
Parte diario, controles (hormigonado, mampostería, aislación hidrófuga, seguridad con lista del Decreto 911/96), certificados de avance acumulados por ítem con saldo de obra, y actas (inicio, replanteo, recepción provisoria y definitiva, con el Código Civil y Comercial). Todo imprimible. Historial de otras obras del mismo inmueble.

## 161 · Datos
- Almacén nuevo `construction_records` (DB_VERSION 17), kinds `work`, `daily`, `check`, `certificate`, `act`. Se sincroniza (sin SQL), entra en el respaldo (opcional en respaldos viejos) y en la papelera (kind `construction`; una obra se lleva sus registros; cliente e inmueble con obras quedan bloqueados).
- SW v152, css/13-construccion.css.
- Pruebas: tests/verify.mjs (cálculos) y tests/e2e-construccion.cjs (25/25).

## Pendiente o desvíos
- No se cargó la lista del Colegio de Técnicos de Córdoba (valores viejos y con errores de unidades) ni la actualización por ICC: se usa UTN mayo 2026 + factor de zona UOCRA.
- Las reglas de práctica (dosificaciones no estructurales, rendimientos) no citan página de un libro: están marcadas como tales.
- La tabla 5.2 del 501-E se tomó del texto de discusión publicado.
