// Cambio 124 (v0.6.18): describir un conflicto de sincronización con palabras del usuario, sin códigos internos.
// Módulo puro: recibe el conflicto y los registros relacionados (clientes, inmuebles, trabajos) ya leídos.
import { tradeLabel } from './workspaces.js';
import { comparableBlobs, isBlobRef } from './sync-blobs.js';

const KIND = { receipts: 'Recibo', calc_history: 'Cálculo del historial de la calculadora', refrigeration_records: 'Registro de refrigeración', gas_records: 'Registro de gas', construction_records: 'Registro de construcción', plumbing_records: 'Registro de plomería', clients: 'Cliente', properties: 'Inmueble', jobs: 'Trabajo', dpms_calculations: 'Cálculo DPMS', measurements: 'Medición', instruments: 'Instrumento de medición', labor_regions: 'Región de precios', labor_custom_items: 'Ítem de mano de obra', materials: 'Material', material_lists: 'Listado de materiales', labor_quotes: 'Presupuesto', srt_protocols: 'Protocolo SRT', unifilar_configs: 'Esquema unifilar', document_archives: 'Documento emitido', trash: 'Elemento de la papelera' };

// Nombres de campos en castellano. Lo que no está acá y parece interno no se muestra.
const FIELD = {
  firstName: 'Nombre', lastName: 'Apellido', legalName: 'Razón social', tradeName: 'Nombre comercial', name: 'Nombre', title: 'Título', type: 'Tipo',
  cuit: 'CUIT', dni: 'DNI', taxId: 'CUIT/CUIL', taxCondition: 'Condición fiscal', phone: 'Teléfono', mobile: 'Celular', whatsapp: 'WhatsApp', email: 'Correo', address: 'Dirección', street: 'Calle', number: 'Número',
  city: 'Localidad', locality: 'Localidad', province: 'Provincia', postalCode: 'Código postal', notes: 'Notas', observations: 'Observaciones', description: 'Descripción', code: 'Código',
  status: 'Estado', specialty: 'Oficio', tradeId: 'Oficio', date: 'Fecha', dueDate: 'Vencimiento', amount: 'Importe', price: 'Precio', basePrice: 'Precio', unit: 'Unidad', category: 'Categoría', brand: 'Marca', supplier: 'Proveedor', standard: 'Norma',
  model: 'Modelo', serialNumber: 'Número de serie', calibrationDate: 'Fecha de calibración', calibrationDue: 'Vencimiento de calibración', active: 'Activo',
  items: 'Renglones', discountValue: 'Descuento', discountMode: 'Tipo de descuento', taxRate: 'IVA', regionName: 'Región', validity: 'Validez', paymentTerms: 'Forma de pago',
  technical: 'Datos técnicos', results: 'Resultados', input: 'Datos del cálculo', result: 'Resultado del cálculo', circuits: 'Circuitos', rcds: 'Diferenciales', boards: 'Tableros',
  logo: 'Logotipo', profession: 'Profesión', license: 'Matrícula', registration: 'Matrícula', website: 'Sitio web', activeTrades: 'Oficios activos', overrides: 'Precios personalizados', factor: 'Factor regional', prices: 'Precios',
  config: 'Datos del esquema', signature: 'Firma', value: 'Contenido'
};
// Campos internos: identificadores, huellas y marcas de tiempo técnicas.
const INTERNAL = /(^id$|Id$|Ids$|Hash$|^hash$|^schemaVersion$|^configVersion$|^createdAt$|^updatedAt$|^generatedAt$|^engineVersion$|^isLibrary$|^custom$|^completed$|^previousNumbers$|Snapshot$|^source$|^key$)/;
const isIsoDate = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}(T[\d:.]+Z?)?$/.test(v);
const fmtDate = v => { const d = new Date(v); return Number.isNaN(d.getTime()) ? String(v) : (v.length > 10 ? d.toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' }) : d.toLocaleDateString('es-AR', { timeZone: 'UTC' })); };
const stable = v => JSON.stringify(comparableBlobs(v), (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.keys(x).sort().reduce((o, key) => (o[key] = x[key], o), {}) : x));

export function clientName(c) { if (!c) return ''; return c.type === 'company' ? (c.legalName || c.tradeName || '') : [c.firstName, c.lastName].filter(Boolean).join(' ') || c.name || ''; }

// Valor legible de un campo.
export function plainValue(field, v) {
  if (v === null || v === undefined || v === '') return '(vacío)';
  if (field === 'logo' || field === 'signature') return (typeof v === 'string' && v.startsWith('data:')) || isBlobRef(v) ? 'Una imagen' : '(vacío)';
  if (isBlobRef(v)) return 'Un archivo';
  if (field === 'activeTrades' && Array.isArray(v)) return v.map(tradeLabel).join(', ') || '(ninguno)';
  if ((field === 'specialty' || field === 'tradeId') && typeof v === 'string') return tradeLabel(v);
  if (typeof v === 'boolean') return v ? 'Sí' : 'No';
  if (isIsoDate(v)) return fmtDate(v);
  if (Array.isArray(v)) return `${v.length} ${v.length === 1 ? 'elemento' : 'elementos'}`;
  if (typeof v === 'object') return 'Varios datos';
  const t = String(v); return t.length > 70 ? `${t.slice(0, 67)}…` : t;
}

// Título del conflicto: qué es y cuál, usando el trabajo y el cliente cuando el registro no tiene nombre propio.
export function describeRecord(entityType, entityId, value, refs = {}) {
  const v = value || {};
  if (entityType === 'settings') {
    if (v.key === 'identity' || entityId === 'identity') return { kind: 'Mi perfil', name: v.value?.tradeName || v.value?.name || 'Tus datos profesionales' };
    if (v.key === 'workspaces' || entityId === 'workspaces') return { kind: 'Oficios activos', name: (v.value?.activeTrades || []).map(tradeLabel).join(', ') };
    if (String(entityId).startsWith('voltage-drop:')) { const job = refs.jobs?.get(String(entityId).slice(13)); return { kind: 'Dimensionamiento TP–TS', name: jobText(job, refs) || 'De un trabajo' }; }
  }
  const kind = KIND[entityType] || 'Registro';
  // Cambio 125: elementos de la papelera y documentos emitidos.
  if (entityType === 'trash') return { kind, name: v.label || v.title || 'Elemento eliminado' };
  if (entityType === 'document_archives') { const ctx = jobText(refs.jobs?.get(v.jobId), refs) || clientName(refs.clients?.get(v.clientId)); return { kind, name: [v.title || 'Documento', ctx].filter(Boolean).join(' · ') }; }
  const own = clientName(v) || v.title || v.name || (v.number ? `N.º ${v.number}` : '') || v.address || v.description || '';
  const job = refs.jobs?.get(v.jobId);
  const context = entityType === 'clients' ? '' : (jobText(job, refs) || clientName(refs.clients?.get(v.clientId)) || refs.properties?.get(v.propertyId)?.name || '');
  const name = [own, context && own !== context ? context : ''].filter(Boolean).join(' · ') || context || 'Sin nombre';
  return { kind, name };
}
function jobText(job, refs) { if (!job) return ''; const client = clientName(refs.clients?.get(job.clientId)); return [job.code || job.name, client].filter(Boolean).join(' · '); }

// Lista de diferencias para mostrar: solo campos que el usuario reconoce, con valores legibles.
export function plainDifferences(entityType, local, remote) {
  let a = local || {}, b = remote || {};
  if (entityType === 'settings') { a = a.value || {}; b = b.value || {}; }
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])];
  const out = []; let hidden = 0;
  for (const k of keys) {
    if (stable(a[k] ?? null) === stable(b[k] ?? null)) continue;
    if (/^(createdAt|updatedAt|generatedAt)$/.test(k)) continue;
    if (INTERNAL.test(k) || !FIELD[k] || (entityType === 'unifilar_configs' && k === 'model')) { hidden++; continue; }
    const row = { field: k, label: FIELD[k], local: plainValue(k, a[k]), remote: plainValue(k, b[k]) };
    if (row.local === 'Una imagen' && row.remote === 'Una imagen') row.remote = 'Otra imagen (distinta)';
    out.push(row);
  }
  return { rows: out, hidden };
}
