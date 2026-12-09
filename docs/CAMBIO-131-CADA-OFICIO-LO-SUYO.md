# Cambio 131 (v0.6.25) · Cada oficio muestra solo lo suyo

Pedido de Juan: clientes e inmuebles compartidos; todo lo demás separado por oficio.

- **Instrumentos** (src/instruments.js): campo nuevo `trades` (lista de oficios). Los instrumentos viejos sin `trades` se ubican por categoría (`hvac` y las nuevas de refrigeración → Refrigeración; el resto → Electricidad). Categorías nuevas de Refrigeración: manifold, bomba de vacío, vacuómetro, balanza, termómetro, detector de fugas, anemómetro. Multímetro, pinza y otros se ofrecen en todos. El formulario pregunta "¿En qué oficios lo usás?" (por defecto, el oficio activo) para compartir una pinza o un multímetro. La lista avisa cuántos hay de otros oficios.
- **Mediciones** (eléctricas): solo ofrecen instrumentos y trabajos de Electricidad (conservan el trabajo ya vinculado).
- **Carpeta de trabajo** de otro oficio: no muestra DPMS, mediciones ni SRT (si ya tuviera alguno cargado, se sigue viendo).
- **Documentación técnica**: cada documento pertenece a un oficio (DPMS/mediciones/SRT → Electricidad; presupuestos y listados → su oficio; copias emitidas → su trabajo u origen). Fuera de Electricidad se ocultan los filtros DPMS/mediciones/SRT.
- **Presupuestos y listados de materiales**: el selector de trabajo muestra solo los del oficio.
- Cambiar de oficio en la cabecera actualiza también Instrumentos y Documentación.
- La pantalla de Refrigeración (Operaciones técnicas) queda igual que la de Electricidad: solo herramientas técnicas. Instrumentos sigue en el inicio; trabajos y presupuestos en Gestión documental.
- Siguen compartidos: clientes, inmuebles, la ficha de cliente/inmueble (historial de todos los oficios), la lista de trabajos (con filtro "Todos los oficios") y la papelera.

Sin SQL. Sin cambios de base (DB 14). SW v140. Pruebas: tests/e2e-oficios-separados.cjs 14/14.
