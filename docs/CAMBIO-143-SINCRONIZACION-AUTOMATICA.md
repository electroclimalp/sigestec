# Cambio 143: la sincronización carga todo sola

## Por qué falló el Cambio 142 en la PC de Juan
Con la app ya instalada, el Service Worker servía los archivos «caché primero». El 142 no cambió el número de caché
(sigestec-shell-v146), así que el navegador siguió usando los archivos viejos aunque Juan abriera varias veces.
Se reprodujo con una prueba: app instalada, archivo nuevo publicado, sw.js igual → el navegador seguía con el viejo.

## Qué cambia
1. **Actualizaciones** (`sw.js`, caché v147): los archivos de la app se piden primero a la red y se usa lo guardado
   solo sin conexión o si la red tarda más de 4 segundos. Cada actualización se toma al abrir, sin depender del número
   de caché. Sin conexión la app abre igual.
2. **Sincronización automática** (`src/sync.js` `autoLinkOnLogin`, `src/account.js`, `src/app.js`): con la sesión
   iniciada se activa sola, en un equipo vacío o con datos, al iniciar sesión y al abrir la app. Solo si la cuenta tiene
   un único espacio de trabajo. Si el usuario la desactivó a mano en ese equipo, al abrir no se reactiva (al volver a
   iniciar sesión sí).
3. **Primera unión sin conflictos** (`initialReconcile`): cuando un registro existe en el equipo y en la cuenta sin
   historia en común, queda el más nuevo según su fecha de modificación (sin fecha, gana la cuenta). Lo borrado en la
   cuenta después de la fecha local se borra en el equipo. Lo que solo está en el equipo se sube. Así una copia vieja
   restaurada no pisa lo cargado después en el teléfono. Restaurar una copia con la sincronización ya activa sigue
   preguntando (Cambio 124).
4. **Datos que el navegador no borra** (`src/app.js`): al abrir se pide almacenamiento persistente
   (`navigator.storage.persist()`). Sin ese pedido Chrome puede vaciar los datos del sitio cuando falta espacio en el
   disco; eso deja la app «como recién instalada» (base local y sesión vacías), que es lo que vio Juan en la página
   publicada. Es la causa más probable, no confirmada.
5. Textos de ayuda y de la pantalla de sincronización actualizados.

## Pruebas
- e2e-actualizacion (nueva) 4/4; con el sw.js anterior falla 2 de 4.
- e2e-sincronizacion 71/71 (10 nuevas: copia vieja restaurada que inicia sesión, borrados, lo más nuevo de cada lado,
  abrir con sesión iniciada, desactivada a mano).
- Resto de las pruebas, todas bien. No probado todavía con el Supabase real ni en la PC de Juan.
