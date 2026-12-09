# Cambio 139 · Gases refrigerantes según cómo vienen envasados

Pedido de Juan (2026-12-09): en la lista de materiales de Refrigeración, los gases se cargan por envase, no por kilo.

- R22: 1 kg, 3,4 kg, 6,8 kg y 13,6 kg.
- R410A: 650 g, 1 kg, 2,8 kg, 5,6 kg y 11,3 kg.
- R32: 650 g, 3 kg y 9,5 kg.
- AN22 plus (reemplazo del R22): 2,7 kg, 6 kg y 11,3 kg.

Reemplazan a los tres ítems genéricos "Gas refrigerante R410A/R32/R22" por kilo (se borran solos si no tenían precio, marca ni proveedor cargados; si el técnico les puso datos, quedan).
La lista de gases de la ficha de equipo suma "AN22 plus".

Técnico: `REFRIGERANT_PACKS` en src/refrigeration-catalog.js; marcador de biblioteca `material-library-refrigeration-v5`; SW `sigestec-shell-v144`. Sin SQL.
