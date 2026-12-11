# Cambios 162 a 169 (v0.6.32) · Oficio Plomería

Base normativa: **Normas y gráficos de instalaciones sanitarias domiciliarias e industriales de Obras Sanitarias de la Nación** (Res. OSN 67.017/1981) y su actualización, la **Guía para ejecución de instalaciones sanitarias domiciliarias** del ERAS publicada por la Dirección Nacional de Agua Potable y Saneamiento (IF-2023-141050544-APN-DNAPYSMOP). Respaldos provinciales con los mismos valores: **Reglamento de Instalaciones Sanitarias Internas de Salta** (Res. ENRESP 1055/13) y **ETG de instalación sanitaria del IPV de Mendoza**. Las zanjas de infiltración salen del **Manual FREPLATA 2006**, marcado como guía técnica. SIGESTEC **no hace planos ni trámites**: lo dice cada herramienta y cada constancia. Propuesta completa: `propuestas/SIGESTEC-PROPUESTA-Plomeria.md` en los archivos del proyecto.

## 162 · Pantalla propia (src/plumbing.js)
Operaciones técnicas → Plomería con 9 módulos. El oficio pasa a «En desarrollo». Almacén `plumbing_records` (DB_VERSION 18), kinds `installation` y `service`. Instrumentos del oficio: manómetro para prueba hidráulica, bomba de prueba, cámara de inspección de cañerías, detector de fugas de agua y caudalímetro.

## 163 · Reserva, tanque y bombas
Reserva OSN (vivienda 850 l directa / 600 l con bombeo; edificios no residenciales por artefacto), tanque comercial, tanque de bombeo 1/5 a 1/3, autonomía con el consumo por habitante de la guía (2.9.1.1). Presurizadora (caudal con simultaneidad y altura manométrica para la presión mínima del artefacto) y elevadora (caudal para llenar el tanque y altura).

## 164 · Agua y agua caliente
Caudal de cálculo Qc = Σq × Kc × a con Kc = 1/√(n−1) (guía 2.9.2), caños de termofusión PN 20 (IRAM 13470/13471) con 1 a 3 m/s (2.12.1), pérdidas con Hazen-Williams (C 150) y Ks de la tabla 7, presión que llega al artefacto contra su mínimo (2.9.1.4). Termotanque eléctrico: litros a 60 °C, kWh y tiempo de recuperación (supuestos de ducha marcados como regla de práctica; legionela según OMS).

## 165 · Desagües y pluviales
Diámetro por artefacto, pendiente 1:20 a 1:60 (110 mm) y 1:20 a 1:100 (160 mm), velocidad a sección llena (Manning n 0,015, autolimpieza 0,60 m/s), tapada 0,40 m, cámara según profundidad, recordatorios de cámaras, boca de acceso, ventilación y sifones. Pluviales: 0,033 l/s·m² y superficies por caño de 100 y 150 mm.

## 166 · Sin cloaca
Cámara séptica 250 l por persona, mínimo 1.500 l (OSN), con medidas útiles; ensayo de infiltración (min/cm, apto de 2 a 24) y largo de zanjas (FREPLATA, tabla 3); distancias a pozos de agua, cursos de agua, cañerías, medianeras y edificios.

## 167 · Instalaciones y planillas (src/plumbing-installations.js)
Ficha de la instalación (provisión, tanque, bomba, agua caliente, desagüe, cañerías). Planillas de prueba hidráulica (agua 10 kg/cm² y 30 min como mínimo; desagües 2 m de columna durante 1 h), puesta en marcha, mantenimiento y reparación, con controles y su respaldo, mediciones con avisos, instrumentos, constancia e historial imprimibles.

## 168 · Mano de obra y materiales (src/plumbing-catalog.js)
UTN Venado Tuerto mayo 2026, rubro 26.1 (instalación sanitaria completa de vivienda, mano de obra $ 2.782.916,90) y por artefacto derivado (÷ 5); jornales UOCRA diciembre 2026. Factor de zona UOCRA. Fuentes con `ipcBase` para el ajuste por IPC. Biblioteca `material-library-plumbing-v1` (ids `library-plb-…`).

## 169 · Integración y pruebas
Sincronización, respaldo (opcional en respaldos viejos), papelera (kind `plumbing`; la instalación se lleva sus planillas; cliente e inmueble con instalaciones quedan bloqueados), documentación por oficio. SW v153, css/14-plomeria.css. Pruebas: tests/verify.mjs y tests/e2e-plomeria.cjs (31/31).
