# SIGESTEC — Tutorial, centro de ayuda y preguntas frecuentes

**Estado:** especificación funcional; pendiente de implementación en la interfaz.

## Objetivo

Que una persona pueda entender qué es SIGESTEC, comenzar a utilizarlo sin asistencia externa y consultar instrucciones cuando las necesite.

## Experiencia de primera apertura

1. El usuario completa la configuración inicial de identidad que ya existe.
2. SIGESTEC presenta una introducción breve: qué es, para quién está pensado y cómo organiza la gestión técnica.
3. Se ofrece un recorrido guiado por las áreas que estén habilitadas en esa versión.
4. Cada paso explica para qué sirve el área, qué información recibe y qué acciones permite realizar.
5. El usuario puede avanzar, retroceder, omitir o finalizar.
6. Al terminar, el sistema registra que el tutorial inicial fue visto. Debe existir una opción para repetirlo.

El tutorial no debe bloquear la aplicación ni reaparecer en cada inicio. La persistencia de su estado deberá ser compatible con las instalaciones existentes y no requerir una migración destructiva.

## Centro de ayuda permanente

Acceso sugerido: botón «Ayuda» en la navegación general, visible desde las áreas principales.

Secciones previstas:

- **Conocé SIGESTEC:** propósito, alcance y enfoque local-first.
- **Primeros pasos:** configuración inicial y recorrido recomendado.
- **Áreas y módulos:** explicación de las funciones efectivamente disponibles.
- **Cómo se relacionan los datos:** clientes, inmuebles, trabajos y documentación; explicar solo relaciones implementadas y aclarar las que estén pendientes.
- **Preguntas frecuentes:** respuestas cortas, buscables y organizadas por tema.
- **Instalar SIGESTEC:** guía de instalación PWA en Windows y Android.
- **Actualizaciones y problemas:** actualización, caché, falta de conexión, respaldos y recuperación.

## FAQ inicial propuesta

Las respuestas definitivas se redactarán y validarán contra el código de la versión en la que se implemente la ayuda.

1. ¿Qué es SIGESTEC y para quién está pensado?
2. ¿Necesito Internet para usarlo?
3. ¿Dónde se guardan mis datos?
4. ¿Cómo hago una copia de seguridad?
5. ¿Cómo restauro una copia?
6. ¿Qué pasa si cambio de computadora o teléfono?
7. ¿Cómo se vinculan clientes, inmuebles y trabajos?
8. ¿Cómo cambio el oficio o espacio de trabajo?
9. ¿Cómo actualizo SIGESTEC?
10. ¿Qué hago si la aplicación no carga o muestra una versión anterior?
11. ¿Cómo instalo SIGESTEC en Windows?
12. ¿Cómo lo instalo en Android?
13. ¿La PWA es lo mismo que una aplicación de Play Store?
14. ¿La sincronización entre dispositivos ya está disponible?

## Reglas editoriales y técnicas

- No prometer funciones futuras como si ya existieran.
- Indicar con claridad qué está disponible, qué está en preparación y qué depende de una configuración.
- Usar lenguaje cotidiano, ejemplos de trabajo técnico y pasos numerados.
- Mantener el contenido dentro del proyecto y en el precache del Service Worker para consultarlo offline.
- Evitar tutoriales largos que obliguen a leer todo: recorrido breve, ayuda por tema y FAQ.
- Adaptar controles y lectura a pantallas de escritorio y teléfono.
- Revisar el contenido en cada versión que cambie navegación, módulos o instalación.

## Criterios de aceptación

- Se muestra solo en el primer uso de esa instalación/espacio, luego de la configuración inicial.
- Se puede cerrar u omitir sin perder datos ni bloquear el uso.
- Puede repetirse desde Ayuda.
- FAQ y guías están disponibles offline.
- El contenido coincide con la versión instalada y no describe módulos no implementados.
- La instalación PWA se diferencia expresamente de una futura app Android nativa o publicada en Play Store.
