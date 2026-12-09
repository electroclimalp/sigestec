# Cambio 128 · v0.6.22 — Clientes y contactos

## Qué cambia para el usuario
En **Clientes**, abajo de la lista:
- **Traer de los contactos del teléfono** (Android con Chrome): elegís uno o varios contactos y se agregan como clientes.
- **Importar archivo de contactos (.vcf)**, en cualquier equipo. El archivo se exporta desde Google Contactos, el iPhone u Outlook.
- **Guardar todos en contactos**: un archivo .vcf con todos los clientes. En el celular abre el menú para elegir «Contactos».

En cada import se muestra la lista para elegir. Los que ya son clientes (mismo teléfono, por los últimos 8 dígitos, o mismo correo) vienen sin marcar.

En la **ficha del cliente**: **Guardar en contactos** crea la ficha .vcf de ese cliente.
En **Nuevo cliente** (Android): **Completar desde los contactos del teléfono** llena nombre, teléfono, correo y domicilio.

## Lo que no hace (y por qué)
No mantiene contactos y clientes sincronizados solos en los dos sentidos. Una app web no puede leer ni escribir los contactos del teléfono por su cuenta. Haría falta pedir permisos sobre los contactos de Google (verificación de Google, lo que Juan quiere evitar).

## Técnico
- `src/contacts.js`: lector de vCard 2.1/3.0/4.0 (líneas plegadas, quoted-printable con acentos, N, FN, ORG, TEL, EMAIL, ADR, NOTE), conversión a cliente (persona o empresa), detección de repetidos y escritura de vCard 3.0.
- `src/contacts-ui.js`: botones, ventana para elegir qué agregar, compartir o descargar el .vcf.
- Sin SQL. Los clientes nuevos se sincronizan como cualquier alta.

## Pruebas
- `tests/e2e-contactos.cjs` 15/15. Cubre un .vcf con un repetido, una empresa y un vCard 2.1 con acentos, el selector de Android simulado, completar el formulario, guardar uno y guardar todos, y releer lo exportado.
- **No probado** en un teléfono real.
