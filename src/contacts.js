// Cambio 128 (v0.6.22): clientes y contactos del teléfono o de la computadora.
// Una app web no puede mantener los contactos sincronizados solos en los dos sentidos (haría falta pedir permisos
// de contactos de Google). Lo que sí se puede, sin permisos especiales:
// - traer contactos elegidos del teléfono (selector de contactos de Android con Chrome);
// - importar un archivo de contactos .vcf (lo exportan Google Contactos, el iPhone, Outlook…);
// - «Guardar en contactos»: una ficha .vcf del cliente para agregarla al teléfono o a la computadora.
// Este módulo es puro (sin pantalla) para poder probarlo.

const clean = v => String(v ?? '').trim();
export const digitsOf = v => String(v ?? '').replace(/\D/g, '');

// ---------- leer vCard ----------
function unescapeValue(v) { return v.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1'); }
function splitUnescaped(v, sep) {
  const out = []; let cur = '';
  for (let i = 0; i < v.length; i++) { const c = v[i]; if (c === '\\' && i + 1 < v.length) { cur += c + v[i + 1]; i++; continue; } if (c === sep) { out.push(cur); cur = ''; } else cur += c; }
  out.push(cur); return out;
}
function decodeQuotedPrintable(v, charset = 'utf-8') {
  const bytes = []; const s = v.replace(/=\r?\n/g, '');
  for (let i = 0; i < s.length; i++) { if (s[i] === '=' && /^[0-9A-F]{2}$/i.test(s.slice(i + 1, i + 3))) { bytes.push(parseInt(s.slice(i + 1, i + 3), 16)); i += 2; } else bytes.push(s.charCodeAt(i) & 0xff); }
  try { return new TextDecoder(charset).decode(new Uint8Array(bytes)); } catch { return new TextDecoder().decode(new Uint8Array(bytes)); }
}

// Devuelve una lista de contactos: { name, firstName, lastName, organization, phones[], emails[], address, locality, province, notes }.
export function parseVCards(text) {
  const lines = String(text || '').replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '').split('\n');   // líneas plegadas
  const cards = []; let card = null;
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];
    if (/^BEGIN:VCARD/i.test(line)) { card = { phones: [], emails: [] }; continue; }
    if (/^END:VCARD/i.test(line)) { if (card) cards.push(finishCard(card)); card = null; continue; }
    if (!card) continue;
    const colon = line.indexOf(':'); if (colon < 0) continue;
    // Quoted-printable (vCard 2.1): el valor puede seguir en las líneas siguientes terminadas en «=».
    while (/ENCODING=QUOTED-PRINTABLE/i.test(line.slice(0, colon)) && line.endsWith('=') && i + 1 < lines.length) line = line + '\n' + lines[++i];
    const head = line.slice(0, colon); let value = line.slice(colon + 1);
    const [rawName, ...params] = head.split(';');
    const name = rawName.replace(/^item\d+\./i, '').toUpperCase();
    const p = params.join(';').toUpperCase();
    if (/ENCODING=QUOTED-PRINTABLE/.test(p)) value = decodeQuotedPrintable(value, (p.match(/CHARSET=([\w-]+)/) || [])[1] || 'utf-8');
    if (name === 'FN') card.name = unescapeValue(value);
    else if (name === 'N') { const [last, first] = splitUnescaped(value, ';').map(unescapeValue); card.lastName = clean(last); card.firstName = clean(first); }
    else if (name === 'ORG') card.organization = clean(unescapeValue(splitUnescaped(value, ';')[0]));
    else if (name === 'TEL') { const t = clean(unescapeValue(value).replace(/^tel:/i, '')); if (t) card.phones.push({ value: t, mobile: /CELL|MOBILE/.test(p) }); }
    else if (name === 'EMAIL') { const e = clean(unescapeValue(value).replace(/^mailto:/i, '')); if (e) card.emails.push(e); }
    else if (name === 'ADR' && !card.address) { const parts = splitUnescaped(value, ';').map(unescapeValue).map(clean); card.address = [parts[1], parts[2]].filter(Boolean).join(' '); card.locality = parts[3] || ''; card.province = parts[4] || ''; }
    else if (name === 'NOTE') card.notes = clean(unescapeValue(value));
  }
  return cards.filter(c => c.name || c.firstName || c.lastName || c.organization || c.phones.length || c.emails.length);
}
function finishCard(c) {
  const name = clean(c.name) || [c.firstName, c.lastName].filter(Boolean).join(' ') || c.organization || '';
  return { name, firstName: clean(c.firstName), lastName: clean(c.lastName), organization: clean(c.organization), phones: c.phones, emails: c.emails, address: clean(c.address), locality: clean(c.locality), province: clean(c.province), notes: clean(c.notes) };
}

// Contacto del selector de Android ({ name:[], tel:[], email:[], address:[] }) al mismo formato.
export function fromPickerContact(c) {
  const name = clean((c?.name || [])[0]);
  const adr = (c?.address || [])[0] || null;
  return { name, firstName: '', lastName: '', organization: '', phones: (c?.tel || []).map(v => ({ value: clean(v), mobile: true })).filter(t => t.value), emails: (c?.email || []).map(clean).filter(Boolean),
    address: adr ? clean((adr.addressLine || []).join(' ')) : '', locality: adr ? clean(adr.city) : '', province: adr ? clean(adr.region) : '', notes: '' };
}

// ---------- contacto → cliente ----------
function splitName(full) {
  const parts = clean(full).split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return { firstName: parts[0] || '', lastName: '' };
  return { firstName: parts.slice(0, -1).join(' '), lastName: parts[parts.length - 1] };
}
export function clientFromContact(contact, now = new Date().toISOString()) {
  const phone = (contact.phones.find(t => t.mobile) || contact.phones[0])?.value || '';
  const email = contact.emails[0] || '';
  const base = { id: crypto.randomUUID(), phone, email, address: contact.address || '', locality: contact.locality || '', province: contact.province || '', notes: contact.notes || '', createdAt: now, updatedAt: now };
  // Sin nombre ni apellido propios pero con empresa: es una empresa (así exportan Google y el iPhone).
  if (!contact.firstName && !contact.lastName && contact.organization) {
    const tradeName = contact.name && contact.name !== contact.organization ? contact.name : '';
    return { ...base, type: 'company', legalName: contact.organization, ...(tradeName ? { tradeName } : {}) };
  }
  const names = contact.firstName || contact.lastName ? { firstName: contact.firstName || contact.lastName, lastName: contact.firstName ? contact.lastName : '' } : splitName(contact.name);
  return { ...base, type: 'person', firstName: names.firstName || 'Sin nombre', lastName: names.lastName || '' };
}

// ¿Ya existe este cliente? Por teléfono (últimos 8 dígitos) o por correo.
export function findExistingClient(clients, contact) {
  const phones = new Set(contact.phones.map(t => digitsOf(t.value).slice(-8)).filter(d => d.length === 8));
  const emails = new Set(contact.emails.map(e => e.toLowerCase()));
  return clients.find(c => (phones.size && phones.has(digitsOf(c.phone).slice(-8))) || (emails.size && c.email && emails.has(String(c.email).toLowerCase()))) || null;
}

// ---------- cliente → vCard ----------
const esc = v => String(v ?? '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
export function clientDisplayName(c) { return c?.type === 'company' ? (c.legalName || c.tradeName || '') : [c?.firstName, c?.lastName].filter(Boolean).join(' '); }
export function clientToVCard(c) {
  const lines = ['BEGIN:VCARD', 'VERSION:3.0'];
  if (c.type === 'company') {
    lines.push(`FN:${esc(c.tradeName || c.legalName || 'Cliente')}`, 'N:;;;;', `ORG:${esc(c.legalName || c.tradeName || '')}`);
    if (c.contactName) lines.push(`NOTE:${esc(`Contacto: ${c.contactName}`)}`);
  } else {
    lines.push(`FN:${esc(clientDisplayName(c) || 'Cliente')}`, `N:${esc(c.lastName || '')};${esc(c.firstName || '')};;;`);
  }
  if (c.phone) lines.push(`TEL;TYPE=CELL:${esc(c.phone)}`);
  if (c.email) lines.push(`EMAIL;TYPE=INTERNET:${esc(c.email)}`);
  if (c.address || c.locality || c.province) lines.push(`ADR;TYPE=HOME:;;${esc(c.address || '')};${esc(c.locality || '')};${esc(c.province || '')};;Argentina`);
  if (c.notes && c.type !== 'company') lines.push(`NOTE:${esc(c.notes)}`);
  lines.push('END:VCARD');
  return lines.join('\r\n');
}
export const clientsToVCards = clients => clients.map(clientToVCard).join('\r\n') + '\r\n';
export function vcfFileName(name) {
  return `${String(name || 'contactos').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w\s-]+/g, ' ').trim().replace(/\s+/g, '-').slice(0, 60) || 'contactos'}.vcf`;
}
export const contactPickerSupported = () => typeof navigator !== 'undefined' && 'contacts' in navigator && typeof navigator.contacts?.select === 'function';
