// Cambio 128 (v0.6.22): botones de contactos en Clientes y en la ficha del cliente.
import { put } from './db.js';
import { parseVCards, fromPickerContact, clientFromContact, findExistingClient, clientToVCard, clientsToVCards, vcfFileName, clientDisplayName, contactPickerSupported } from './contacts.js';

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function contactsToolbarHtml() {
  return `<div class="contacts-toolbar" id="contacts-toolbar"><span class="muted">Contactos:</span>
    ${contactPickerSupported() ? '<button type="button" class="secondary" id="contacts-pick">Traer de los contactos del teléfono</button>' : ''}
    <button type="button" class="secondary" id="contacts-import-file">Importar archivo de contactos (.vcf)</button>
    <button type="button" class="secondary" id="contacts-export-all">Guardar todos en contactos</button>
    <input type="file" id="contacts-file" accept=".vcf,text/vcard,text/x-vcard" hidden>
    <p class="local-note" id="contacts-status" role="status" aria-live="polite"></p></div>`;
}

// clients: lista actual (se actualiza al agregar). onAdded(nuevos) redibuja la lista.
export function bindContactsToolbar(root, { getClients, onAdded }) {
  const status = root.querySelector('#contacts-status');
  root.querySelector('#contacts-pick')?.addEventListener('click', async () => {
    try {
      const picked = await navigator.contacts.select(['name', 'tel', 'email', 'address'], { multiple: true });
      if (!picked?.length) { status.textContent = 'No elegiste ningún contacto.'; return; }
      await chooseAndImport(root, picked.map(fromPickerContact), getClients(), onAdded, status);
    } catch (e) { status.textContent = `No se pudieron leer los contactos: ${e.message}`; }
  });
  const file = root.querySelector('#contacts-file');
  root.querySelector('#contacts-import-file').onclick = () => file.click();
  file.onchange = async () => {
    const f = file.files?.[0]; file.value = '';
    if (!f) return;
    try {
      if (f.size > 20 * 1024 * 1024) throw new Error('El archivo es demasiado grande (más de 20 MB).');
      const contacts = parseVCards(await f.text());
      if (!contacts.length) { status.textContent = 'El archivo no tiene contactos que se puedan leer.'; return; }
      await chooseAndImport(root, contacts, getClients(), onAdded, status);
    } catch (e) { status.textContent = `No se pudo leer el archivo: ${e.message}`; }
  };
  root.querySelector('#contacts-export-all').onclick = async () => {
    const clients = getClients();
    if (!clients.length) { status.textContent = 'Todavía no hay clientes para guardar.'; return; }
    const r = await deliverVcf(clientsToVCards(clients), vcfFileName('clientes-SIGESTEC'), 'Clientes de SIGESTEC');
    status.textContent = r === 'shared' ? 'Listo: se abrió el menú para guardarlos.' : `Se descargó el archivo con ${clients.length} ${clients.length === 1 ? 'cliente' : 'clientes'}. Abrilo en el teléfono o importalo en Google Contactos para agregarlos.`;
  };
}

// Pantalla para elegir qué contactos agregar. Los que ya existen vienen destildados.
function chooseAndImport(root, contacts, clients, onAdded, status) {
  return new Promise(resolve => {
    const rows = contacts.map((c, i) => ({ c, i, existing: findExistingClient(clients, c) }));
    const overlay = document.createElement('div'); overlay.className = 'modal-backdrop';
    overlay.innerHTML = `<form class="modal contacts-import" id="contacts-import-form"><div class="modal-head"><div><p class="eyebrow">CONTACTOS</p><h2>Agregar como clientes</h2></div><button type="button" class="icon-button" data-close aria-label="Cerrar">✕</button></div>
      <p class="muted">Elegí cuáles agregar. Los que ya están en tus clientes (mismo teléfono o correo) vienen sin marcar.</p>
      <div class="contacts-import-actions"><button type="button" class="secondary" data-all>Marcar todos</button><button type="button" class="secondary" data-none>Desmarcar todos</button></div>
      <div class="contacts-import-list">${rows.map(r => `<label class="contacts-import-row"><input type="checkbox" data-contact="${r.i}" ${r.existing ? '' : 'checked'}><span><strong>${esc(r.c.name || r.c.organization || 'Sin nombre')}</strong><small>${esc([r.c.phones[0]?.value, r.c.emails[0]].filter(Boolean).join(' · ') || 'Sin teléfono ni correo')}${r.existing ? ` · <em>ya está como ${esc(clientDisplayName(r.existing))}</em>` : ''}</small></span></label>`).join('')}</div>
      <div class="modal-actions"><button type="button" class="secondary" data-close>Cancelar</button><button class="primary" type="submit" id="contacts-import-confirm">Agregar</button></div></form>`;
    root.append(overlay);
    const form = overlay.querySelector('form');
    const boxes = [...overlay.querySelectorAll('[data-contact]')];
    const label = () => { const n = boxes.filter(b => b.checked).length; overlay.querySelector('#contacts-import-confirm').textContent = n ? `Agregar ${n} ${n === 1 ? 'cliente' : 'clientes'}` : 'Agregar'; };
    boxes.forEach(b => b.onchange = label); label();
    overlay.querySelector('[data-all]').onclick = () => { boxes.forEach(b => b.checked = true); label(); };
    overlay.querySelector('[data-none]').onclick = () => { boxes.forEach(b => b.checked = false); label(); };
    const close = () => { overlay.remove(); resolve(); };
    overlay.querySelectorAll('[data-close]').forEach(b => b.onclick = () => { status.textContent = 'No se agregó ningún cliente.'; close(); });
    form.onsubmit = async e => {
      e.preventDefault();
      const chosen = boxes.filter(b => b.checked).map(b => contacts[Number(b.dataset.contact)]);
      const added = [];
      for (const c of chosen) { const client = clientFromContact(c); await put('clients', client); added.push(client); }
      status.textContent = added.length ? `Se ${added.length === 1 ? 'agregó 1 cliente' : `agregaron ${added.length} clientes`}. Revisá sus fichas para completar lo que falte.` : 'No se agregó ningún cliente.';
      close();
      if (added.length) await onAdded(added);
    };
  });
}

// Comparte la ficha si el sistema lo permite (Android: «Contactos»); si no, la descarga.
async function deliverVcf(text, name, title) {
  const file = new File([text], name, { type: 'text/vcard' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title }); return 'shared'; } catch (e) { if (e?.name === 'AbortError') return 'cancelled'; }
  }
  const url = URL.createObjectURL(file); const a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  return 'downloaded';
}
export async function saveClientToContacts(client, status) {
  const r = await deliverVcf(clientToVCard(client), vcfFileName(clientDisplayName(client)), clientDisplayName(client));
  if (status) status.textContent = r === 'shared' ? 'Listo: elegí «Contactos» para guardarlo.' : r === 'cancelled' ? '' : 'Se descargó la ficha. Abrila para agregarla a tus contactos.';
  return r;
}

// En el formulario de cliente: completa los campos con un contacto del teléfono.
export async function fillFormFromPicker(form) {
  const [picked] = await navigator.contacts.select(['name', 'tel', 'email', 'address'], { multiple: false });
  if (!picked) return false;
  const c = clientFromContact(fromPickerContact(picked));
  const set = (n, v) => { if (form.elements[n] && v && !form.elements[n].value) form.elements[n].value = v; };
  set('firstName', c.firstName); set('lastName', c.lastName); set('phone', c.phone); set('email', c.email); set('address', c.address); set('locality', c.locality); set('province', c.province);
  return true;
}
