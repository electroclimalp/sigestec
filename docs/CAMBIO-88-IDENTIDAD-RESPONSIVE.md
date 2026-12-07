# Cambio 88 — Identidad del espacio de trabajo y compatibilidad móvil

**Versión:** SIGESTEC v0.5.77  
**Base:** Cambio 87 — v0.5.76

## Objetivo

Separar visualmente la identidad del producto SIGESTEC de la identidad del profesional o empresa que utiliza el sistema, y corregir la distribución de la cabecera en pantallas angostas.

## Cambios

- La cabecera superior conserva únicamente el identificador `SG`, el nombre `SIGESTEC` y su descripción. Ya no muestra el logo comercial ni duplica la marca.
- El banner principal deja de mostrar «Tu trabajo, organizado» y pasa a mostrar el nombre personal visible del usuario y el logo institucional a la derecha.
- Se agrega `displayName` como campo opcional dentro de `settings/identity`. Si está vacío, se utiliza el nombre existente (`name`) y luego el nombre comercial como alternativa.
- Los datos existentes de identidad y el logo cargado se conservan. No hay migración ni cambio de esquema de IndexedDB.
- En anchos de hasta 900 px, la cabecera pasa a dos niveles: marca del sistema y controles. En móviles, los controles se distribuyen en una grilla para evitar que la marca o los textos se compriman en columnas estrechas.
- El banner se adapta a móviles y reduce el espacio del logo sin deformarlo.

## Compatibilidad y preservación

- IndexedDB permanece en `DB_VERSION = 10`.
- No se modifican stores ni registros existentes.
- El logo sigue guardándose en `settings/identity.logo`.
- `settings/appearance` y la paleta visual permanecen independientes.
- La numeración de respaldos informa v0.5.77.

## Verificaciones

- `node --check` para módulos JavaScript y Service Worker.
- `tests/verify.mjs`.
- `tests/brand-colors.test.mjs`.
- Integridad del ZIP mediante `unzip -t`.

No se pudo completar una prueba visual automatizada en Chromium dentro del entorno de construcción. La validación final de distribución en móvil debe realizarse en navegador real con la base de datos del usuario, sin borrar datos.
