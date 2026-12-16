/*
 * SIGESTEC · Papelera · capa de datos · v1.1.0 (Cambio 108 parte 2: todos los módulos, origen y relaciones)
 *
 * Eliminar = MOVER el registro (con sus dependientes) al almacén `trash`, en UNA sola transacción de IndexedDB.
 * Los almacenes de negocio no cambian: no hace falta filtrar `deletedAt` en las ~100 lecturas existentes.
 *
 *   canTrash(kind, id)                     → solo lectura: ¿se puede eliminar? ¿qué se lleva consigo?
 *   trashRecord(kind, id, {label?, jobId?}) → mueve a la papelera (respeta las mismas reglas de bloqueo que la interfaz actual)
 *                                            kind 'voltageDrop' (dimensionamiento TP–TS): id = id del dimensionamiento, options.jobId obligatorio
 *   listTrash({full?})                     → entradas, más recientes primero, con módulo de origen y estado actual de sus relaciones
 *   restoreFromTrash(trashId, options)     → devuelve el registro y sus dependientes a su lugar (options.onNameConflict para materiales)
 *   purgeFromTrash(trashId, {cascade?})    → eliminación definitiva de una entrada
 *   emptyTrash()                           → eliminación definitiva de todo
 *   purgeExpired(days)                     → elimina lo que lleva más de N días (no se llama solo)
 *   reconcileTrash()                       → tras restaurar un respaldo: quita de la papelera lo que volvió a estar activo
 *   trashedJobCodes()                      → códigos de trabajos en papelera (para que nextCode() no los reutilice)
 *
 * Todas las funciones devuelven {ok:true,…} o {ok:false, reason, message, …}. Solo lanzan por errores inesperados de IndexedDB,
 * y en ese caso la transacción se cancela completa (no queda nada a medias).
 */
import { transact, reqp } from './db.js';
import { archiveFingerprint } from './document-engine.js';

export const TRASH_SCHEMA_VERSION = 1;

/** Almacenes que toca la papelera. Se bloquean juntos en cada operación: es una app local de un solo usuario. */
export const DATA_STORES = Object.freeze(['clients', 'properties', 'jobs', 'dpms_calculations', 'measurements', 'srt_protocols', 'instruments', 'materials', 'material_lists', 'labor_custom_items', 'labor_quotes', 'unifilar_configs', 'settings', 'document_archives', 'refrigeration_records', 'gas_records', 'construction_records', 'plumbing_records', 'receipts']);
const TX_STORES = [...DATA_STORES, 'trash'];

/*
 * kind → almacén, rótulo, padres que deben existir para restaurar y reglas de bloqueo/cascada.
 * Las reglas de bloqueo replican las que hoy están repartidas en clients.js, properties.js y jobs.js.
 */
export const KINDS = Object.freeze({
  client: { store: 'clients', title: 'Cliente', module: 'Clientes' },
  property: { store: 'properties', title: 'Inmueble', module: 'Inmuebles', parents: [['clientId', 'clients']] },
  job: { store: 'jobs', title: 'Trabajo', module: 'Expedientes de trabajo', parents: [['clientId', 'clients'], ['propertyId', 'properties']] },
  dpms: { store: 'dpms_calculations', title: 'Cálculo DPMS', module: 'Cálculos eléctricos · DPMS', parents: [['jobId', 'jobs'], ['propertyId', 'properties']] },
  measurement: { store: 'measurements', title: 'Medición', module: 'Mediciones e inspecciones', parents: [['clientId', 'clients'], ['propertyId', 'properties'], ['jobId', 'jobs']] },
  srt: { store: 'srt_protocols', title: 'Protocolo SRT', module: 'Mediciones · Protocolo SRT 900/15', parents: [['jobId', 'jobs']] },
  instrument: { store: 'instruments', title: 'Instrumento', module: 'Instrumentos de medición' },
  material: { store: 'materials', title: 'Material', module: 'Presupuestos · Biblioteca de materiales' },
  materialList: { store: 'material_lists', title: 'Listado de materiales', module: 'Presupuestos · Listados de materiales', parents: [['clientId', 'clients'], ['propertyId', 'properties'], ['jobId', 'jobs']] },
  customItem: { store: 'labor_custom_items', title: 'Ítem personalizado', module: 'Presupuestos · Catálogo de mano de obra' },
  quote: { store: 'labor_quotes', title: 'Presupuesto', module: 'Presupuestos', parents: [['clientId', 'clients'], ['propertyId', 'properties'], ['jobId', 'jobs']] },
  // La configuración del unifilar comparte el id con su cálculo DPMS (dpmsId).
  unifilar: { store: 'unifilar_configs', title: 'Esquema unifilar', module: 'Esquema unifilar', parents: [['jobId', 'jobs'], ['dpmsId', 'dpms_calculations']] },
  // Copias de documentos emitidos (historial). No dependen de nada para restaurarse: son una foto del documento.
  // Cambio 133: cálculos de carga térmica, equipos instalados y planillas de service de Refrigeración.
  refrigeration: { store: 'refrigeration_records', title: 'Registro de refrigeración', module: 'Refrigeración', parents: [['clientId', 'clients'], ['propertyId', 'properties'], ['jobId', 'jobs']] },
  // Cambio 150: artefactos de gas y sus planillas de revisión.
  gas: { store: 'gas_records', title: 'Registro de gas', module: 'Gas', parents: [['clientId', 'clients'], ['propertyId', 'properties'], ['jobId', 'jobs']] },
  // Cambio 154: obras de Construcción y sus partes diarios, controles, certificados y actas.
  construction: { store: 'construction_records', title: 'Registro de construcción', module: 'Construcción', parents: [['clientId', 'clients'], ['propertyId', 'properties'], ['jobId', 'jobs'], ['workId', 'construction_records']] },
  // Cambio 167: instalaciones sanitarias y sus planillas.
  plumbing: { store: 'plumbing_records', title: 'Registro de plomería', module: 'Plomería', parents: [['clientId', 'clients'], ['propertyId', 'properties'], ['jobId', 'jobs'], ['installationId', 'plumbing_records']] },
  // Cambio 183: recibos de cobro. El presupuesto vinculado no es obligatorio para restaurar (el recibo guarda su copia).
  receipt: { store: 'receipts', title: 'Recibo', module: 'Presupuestos · Recibos', parents: [['clientId', 'clients'], ['propertyId', 'properties'], ['jobId', 'jobs']] },
  archive: { store: 'document_archives', title: 'Documento emitido', module: 'Documentación · Historial emitido' },
  // Los dimensionamientos TP–TS no son registros propios: son elementos de la lista guardada en settings `voltage-drop:<jobId>`.
  voltageDrop: { store: 'settings', title: 'Dimensionamiento TP–TS', module: 'Cálculos eléctricos · Alimentador TP–TS', container: true }
});
const KIND_BY_STORE = Object.fromEntries(Object.entries(KINDS).filter(([, def]) => !def.container).map(([kind, def]) => [def.store, kind]));
const PARENT_TITLE = { clients: 'Cliente', properties: 'Inmueble', jobs: 'Trabajo', dpms_calculations: 'Cálculo DPMS' };
const keyOf = store => (store === 'settings' ? 'key' : 'id');
const uid = () => crypto.randomUUID();
const has = v => v !== undefined && v !== null && String(v) !== '';
const stamp = iso => { const d = new Date(iso); return isNaN(d) ? '' : new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeStyle: 'short' }).format(d); };
function labelOf(kind, record) {
  if (kind === 'receipt') return `Recibo${has(record.number) ? ` N.º ${record.number}` : ''}${has(record.payerName) ? ` · ${record.payerName}` : ''}`;
  if (kind === 'quote') return `${record.title || 'Presupuesto'}${has(record.number) ? ` · N.º ${record.number}` : ''}`;
  if (kind === 'dpms') return `Cálculo DPMS${record.createdAt ? ` del ${stamp(record.updatedAt || record.createdAt)}` : ''}${Number.isFinite(record.result?.totalVA) ? ` · ${Math.round(record.result.totalVA)} VA` : ''}`;
  if (kind === 'unifilar') return `Esquema unifilar${record.updatedAt ? ` del ${stamp(record.updatedAt)}` : ''}`;
  if (kind === 'voltageDrop') return `Alimentador TP–TS${record.createdAt ? ` del ${stamp(record.createdAt)}` : ''}${has(record.input?.distance) ? ` · ${record.input.distance} m` : ''}`;
  if (kind === 'archive') return `${record.title || 'Documento emitido'}${record.emittedAt ? ` · emitido el ${stamp(record.emittedAt)}` : ''}`;
  if (kind === 'refrigeration') return record.kind === 'equipment' ? `Equipo · ${[record.location, record.brand, record.model].filter(has).join(' · ') || 'sin datos'}` : record.kind === 'service' ? `${record.serviceType || 'Planilla de service'}${record.date ? ` del ${record.date}` : ''}` : record.kind === 'error-code' ? `Código de error ${record.code || ''} · ${record.brand || ''}` : `Cálculo de carga térmica${has(record.title) ? ` · ${record.title}` : ''}`;
  if (kind === 'plumbing') return record.kind === 'installation' ? `Instalación sanitaria · ${record.name || 'sin nombre'}` : `${record.serviceType || 'Planilla'} de plomería${record.date ? ` del ${record.date}` : ''}`;
  if (kind === 'gas') return record.kind === 'appliance' ? `Artefacto de gas · ${[record.location, record.brand, record.model].filter(has).join(' · ') || 'sin datos'}` : `${record.serviceType || 'Planilla de revisión'} de gas${record.date ? ` del ${record.date}` : ''}`;
  if (kind === 'construction') return record.kind === 'work' ? `Obra · ${record.title || 'sin nombre'}` : `${({ daily: 'Parte diario', check: 'Control de obra', certificate: `Certificado de avance N.º ${record.number || ''}`, act: record.actType || 'Acta de obra' })[record.kind] || 'Registro de obra'}${record.date ? ` del ${record.date}` : ''}`;
  if (kind === 'srt') return `Protocolo SRT${has(record.company) ? ` · ${record.company}` : ''}`;
  return [record.name, record.title, record.code && record.name ? `${record.code} · ${record.name}` : record.code, record.company, record.number].find(has) || KINDS[kind].title;
}
const parentLabel = (store, r) => (store === 'jobs' ? jobLabel(r) : labelOf(KIND_BY_STORE[store], r));
const vdKey = jobId => `voltage-drop:${jobId}`;
const jobLabel = r => (has(r.code) && has(r.name) ? `${r.code} · ${r.name}` : labelOf('job', r));
const fail = (reason, message, extra = {}) => ({ ok: false, reason, message, ...extra });

/* ─────────── Lectura de datos dentro de la transacción ─────────── */
const getAllIn = (stores, name) => reqp(stores[name].getAll());
const getIn = (stores, name, key) => reqp(stores[name].get(key));

/** Qué se bloquea y qué viaja con el registro. Es la única fuente de estas reglas. */
async function plan(stores, kind, record) {
  const id = record.id;
  const blockers = []; const cascade = [];
  const count = (label, rows) => { if (rows.length) blockers.push({ label, count: rows.length }); };
  if (kind === 'client') {
    const [props, jobs, lists, quotes, meas, refr, gas, cons] = await Promise.all(['properties', 'jobs', 'material_lists', 'labor_quotes', 'measurements', 'refrigeration_records', 'gas_records', 'construction_records'].map(n => getAllIn(stores, n)));
    count('registro(s) de refrigeración', refr.filter(x => x.clientId === id)); count('registro(s) de gas', gas.filter(x => x.clientId === id)); count('obra(s) de construcción', cons.filter(x => x.kind === 'work' && x.clientId === id));
    count('instalación(es) de plomería', (await getAllIn(stores, 'plumbing_records')).filter(x => x.kind === 'installation' && x.clientId === id));   // Cambio 167
    count('inmueble(s)', props.filter(x => x.clientId === id)); count('trabajo(s)', jobs.filter(x => x.clientId === id));
    count('listado(s) de materiales', lists.filter(x => x.clientId === id)); count('presupuesto(s)', quotes.filter(x => x.clientId === id)); count('medición(es)', meas.filter(x => x.clientId === id));
    count('recibo(s)', (await getAllIn(stores, 'receipts')).filter(x => x.clientId === id));   // Cambio 183
  } else if (kind === 'property') {
    const [jobs, lists, quotes, meas, refr, gas, cons] = await Promise.all(['jobs', 'material_lists', 'labor_quotes', 'measurements', 'refrigeration_records', 'gas_records', 'construction_records'].map(n => getAllIn(stores, n)));
    count('registro(s) de refrigeración', refr.filter(x => x.propertyId === id)); count('registro(s) de gas', gas.filter(x => x.propertyId === id)); count('obra(s) de construcción', cons.filter(x => x.kind === 'work' && x.propertyId === id));
    count('instalación(es) de plomería', (await getAllIn(stores, 'plumbing_records')).filter(x => x.kind === 'installation' && x.propertyId === id));   // Cambio 167
    count('trabajo(s)', jobs.filter(x => x.propertyId === id)); count('listado(s) de materiales', lists.filter(x => x.propertyId === id));
    count('presupuesto(s)', quotes.filter(x => x.propertyId === id)); count('medición(es)', meas.filter(x => x.propertyId === id));
    count('recibo(s)', (await getAllIn(stores, 'receipts')).filter(x => x.propertyId === id));   // Cambio 183
  } else if (kind === 'job') {
    const [lists, quotes, dpms, meas, srt, uni] = await Promise.all(['material_lists', 'labor_quotes', 'dpms_calculations', 'measurements', 'srt_protocols', 'unifilar_configs'].map(n => getAllIn(stores, n)));
    count('listado(s) de materiales', lists.filter(x => x.jobId === id)); count('presupuesto(s)', quotes.filter(x => x.jobId === id));
    count('recibo(s)', (await getAllIn(stores, 'receipts')).filter(x => x.jobId === id));   // Cambio 183
    const add = (store, rows) => rows.forEach(r => cascade.push({ store, key: r[keyOf(store)], record: r }));
    add('dpms_calculations', dpms.filter(x => x.jobId === id)); add('measurements', meas.filter(x => x.jobId === id)); add('srt_protocols', srt.filter(x => x.jobId === id));
    add('unifilar_configs', uni.filter(x => x.jobId === id));
    // Cambio 133: cálculos y planillas de refrigeración del trabajo (los equipos son del inmueble y no se tocan).
    add('refrigeration_records', (await getAllIn(stores, 'refrigeration_records')).filter(x => x.jobId === id && x.kind !== 'equipment'));          // el borrado actual los deja huérfanos
    add('gas_records', (await getAllIn(stores, 'gas_records')).filter(x => x.jobId === id && x.kind !== 'appliance'));   // Cambio 150: planillas de gas del trabajo
    add('plumbing_records', (await getAllIn(stores, 'plumbing_records')).filter(x => x.jobId === id && x.kind !== 'installation'));   // Cambio 167: planillas de plomería del trabajo
    const vd = await getIn(stores, 'settings', `voltage-drop:${id}`);  // dimensionamientos TP–TS del trabajo (también quedaban huérfanos)
    if (vd) cascade.push({ store: 'settings', key: vd.key, record: vd });
  } else if (kind === 'refrigeration' && record.kind === 'equipment') {
    // Las planillas de service del equipo se van (y vuelven) con él.
    (await getAllIn(stores, 'refrigeration_records')).filter(x => x.equipmentId === id).forEach(r => cascade.push({ store: 'refrigeration_records', key: r.id, record: r }));
  } else if (kind === 'construction' && record.kind === 'work') {
    // Cambio 154: los partes diarios, controles, certificados y actas de la obra se van (y vuelven) con ella.
    (await getAllIn(stores, 'construction_records')).filter(x => x.workId === id).forEach(r => cascade.push({ store: 'construction_records', key: r.id, record: r }));
  } else if (kind === 'plumbing' && record.kind === 'installation') {
    // Cambio 167: las planillas de la instalación se van (y vuelven) con ella.
    (await getAllIn(stores, 'plumbing_records')).filter(x => x.installationId === id).forEach(r => cascade.push({ store: 'plumbing_records', key: r.id, record: r }));
  } else if (kind === 'gas' && record.kind === 'appliance') {
    // Las planillas de revisión del artefacto se van (y vuelven) con él.
    (await getAllIn(stores, 'gas_records')).filter(x => x.applianceId === id).forEach(r => cascade.push({ store: 'gas_records', key: r.id, record: r }));
  } else if (kind === 'dpms') {
    const uni = await getIn(stores, 'unifilar_configs', id);           // la configuración del unifilar usa el id del DPMS
    if (uni) cascade.push({ store: 'unifilar_configs', key: uni.id, record: uni });
  }
  return { blockers, cascade };
}

const blocked = blockers => fail('blocked', `No se puede eliminar porque conserva relaciones: ${blockers.map(b => `${b.count} ${b.label}`).join(', ')}. Primero reasigná o eliminá esos registros.`, { blockers });

/** Solo lectura: ¿se puede eliminar? Sirve para avisar del bloqueo ANTES de pedir confirmación, y para mostrar qué viaja con el registro. */
export async function canTrash(kind, id) {
  const def = KINDS[kind];
  if (!def) return fail('unknown-kind', `Tipo de registro desconocido: ${kind}.`);
  if (def.container) return { ok: true, cascade: {} };              // un dimensionamiento TP–TS no tiene dependientes
  return transact(TX_STORES, 'readonly', async stores => {
    const record = await getIn(stores, def.store, id);
    if (!record) return fail('not-found', 'El registro ya no existe.');
    const { blockers, cascade } = await plan(stores, kind, record);
    return blockers.length ? blocked(blockers) : { ok: true, cascade: summarize(cascade) };
  });
}

/* ─────────── Mover a la papelera ─────────── */
export async function trashRecord(kind, id, options = {}) {
  const def = KINDS[kind];
  if (!def) return fail('unknown-kind', `Tipo de registro desconocido: ${kind}.`);
  if (kind === 'voltageDrop') return trashVoltageDrop(id, options);
  return transact(TX_STORES, 'readwrite', async stores => {
    const record = await getIn(stores, def.store, id);
    if (!record) return fail('not-found', 'El registro ya no existe.');
    const { blockers, cascade } = await plan(stores, kind, record);
    if (blockers.length) return blocked(blockers);
    const parents = (def.parents || []).filter(([field]) => has(record[field])).map(([field, store]) => ({ field, store, id: record[field] }));
    const entry = {
      id: uid(), schemaVersion: TRASH_SCHEMA_VERSION, kind, sourceStore: def.store, recordId: id,
      label: options.label || (kind === 'job' ? jobLabel(record) : labelOf(kind, record)),
      deletedAt: new Date().toISOString(), record, cascade, parents: await withLabels(stores, parents)
    };
    stores.trash.put(entry);
    stores[def.store].delete(id);
    cascade.forEach(c => stores[c.store].delete(c.key));
    return { ok: true, trashId: entry.id, label: entry.label, kind, cascade: summarize(cascade) };
  });
}

/** Guarda el nombre de cada padre al momento de eliminar: sirve para mostrarlo aunque luego se elimine definitivamente. */
async function withLabels(stores, parents) {
  const out = [];
  for (const p of parents) { const r = await getIn(stores, p.store, p.id); out.push(r ? { ...p, label: parentLabel(p.store, r) } : p); }
  return out;
}

/* Dimensionamiento TP–TS: se quita UN elemento de la lista `voltage-drop:<jobId>`; el resto de la lista no cambia. */
async function trashVoltageDrop(itemId, { jobId, label } = {}) {
  if (!has(jobId)) return fail('missing-job', 'Falta el trabajo del dimensionamiento TP–TS.');
  return transact(TX_STORES, 'readwrite', async stores => {
    const holder = await getIn(stores, 'settings', vdKey(jobId));
    const list = Array.isArray(holder?.value) ? holder.value : [];
    const record = list.find(x => x?.id === itemId);
    if (!record) return fail('not-found', 'El registro ya no existe.');
    const job = await getIn(stores, 'jobs', jobId);
    const entry = {
      id: uid(), schemaVersion: TRASH_SCHEMA_VERSION, kind: 'voltageDrop', sourceStore: 'settings', recordId: itemId,
      container: { store: 'settings', key: vdKey(jobId) }, label: label || labelOf('voltageDrop', record),
      deletedAt: new Date().toISOString(), record, cascade: [],
      parents: [{ field: 'jobId', store: 'jobs', id: jobId, ...(job ? { label: jobLabel(job) } : {}) }]
    };
    stores.trash.put(entry);
    stores.settings.put({ ...holder, value: list.filter(x => x?.id !== itemId) });
    return { ok: true, trashId: entry.id, label: entry.label, kind: 'voltageDrop', cascade: {} };
  });
}
/** ¿El registro de la entrada está activo? Para los elementos de una lista (TP–TS) se busca dentro de la lista. */
async function isLive(stores, entry) {
  if (entry.container) {
    const holder = await getIn(stores, entry.container.store, entry.container.key);
    return Array.isArray(holder?.value) && holder.value.some(x => x?.id === entry.recordId);
  }
  return !!(await getIn(stores, entry.sourceStore, entry.recordId));
}
async function putBack(stores, entry) {
  if (!entry.container) { stores[entry.sourceStore].put(entry.record); return; }
  const holder = await getIn(stores, entry.container.store, entry.container.key);
  const list = (Array.isArray(holder?.value) ? holder.value : []).filter(x => x?.id !== entry.recordId);
  list.push(entry.record); list.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  stores[entry.container.store].put({ ...(holder || { key: entry.container.key }), value: list });
}

const summarize = cascade => cascade.reduce((o, c) => { o[c.store] = (o[c.store] || 0) + 1; return o; }, {});

/* ─────────── Listado ─────────── */
/**
 * Cada entrada informa su módulo de origen y sus relaciones con el estado ACTUAL de cada una:
 *   status 'active' (existe) · 'trash' (también está en la papelera) · 'purged' (ya no existe).
 * También informa qué otras entradas de la papelera dependen de ella (dependents).
 */
export async function listTrash({ full = false } = {}) {
  return transact(TX_STORES, 'readonly', async stores => {
    const entries = await getAllIn(stores, 'trash');
    const out = [];
    for (const e of entries.sort((a, b) => String(b.deletedAt).localeCompare(String(a.deletedAt)))) {
      const relations = [];
      for (const p of e.parents || []) {
        const liveRec = await getIn(stores, p.store, p.id);
        const inTrash = liveRec ? null : entries.find(t => !t.container && t.sourceStore === p.store && t.recordId === p.id);
        relations.push({ store: p.store, id: p.id, title: PARENT_TITLE[p.store] || p.store, status: liveRec ? 'active' : inTrash ? 'trash' : 'purged',
          label: liveRec ? parentLabel(p.store, liveRec) : inTrash ? inTrash.label : (p.label || '') });
      }
      const dependents = dependentsOf(entries, e).map(d => ({ trashId: d.id, label: d.label, kind: d.kind }));
      const item = { id: e.id, kind: e.kind, kindTitle: KINDS[e.kind]?.title || e.kind, module: KINDS[e.kind]?.module || '', label: e.label, deletedAt: e.deletedAt, recordId: e.recordId,
        cascade: summarize(e.cascade || []), parents: e.parents || [], relations, dependents };
      out.push(full ? { ...item, record: e.record, cascadeRecords: e.cascade } : item);
    }
    return out;
  });
}

/* ─────────── Restaurar ─────────── */
/**
 * options.withParents      true → si el cliente/inmueble/trabajo del que depende también está en la papelera, se restaura junto.
 * options.onCodeConflict   'block' (por defecto) | 'keep' | 'renumber' — qué hacer si otro trabajo activo ya usa el mismo código.
 */
export async function restoreFromTrash(trashId, options = {}) {
  const { withParents = false, onCodeConflict = 'block', onNameConflict = 'block' } = options;
  return transact(TX_STORES, 'readwrite', async stores => {
    const trash = await getAllIn(stores, 'trash');
    const root = trash.find(e => e.id === trashId);
    if (!root) return fail('not-found', 'Ese elemento ya no está en la papelera.');

    // 1) Reunir lo que hay que restaurar: la entrada y, si se pidió, sus padres que estén en la papelera.
    const chain = []; const missing = [];
    const live = async (store, id) => !!(await getIn(stores, store, id));
    const visit = async entry => {
      if (chain.includes(entry)) return;
      for (const p of entry.parents || []) {
        if (await live(p.store, p.id)) continue;
        const inTrash = trash.find(t => !t.container && t.sourceStore === p.store && t.recordId === p.id);
        if (inTrash && withParents) await visit(inTrash);
        else if (!chain.some(c => c.sourceStore === p.store && c.recordId === p.id)) missing.push({ store: p.store, id: p.id, kind: KIND_BY_STORE[p.store], inTrash: !!inTrash, trashId: inTrash?.id, label: inTrash?.label });
      }
      chain.push(entry);                                                // los padres quedan antes que los hijos
    };
    await visit(root);
    if (missing.length) {
      const purged = missing.filter(m => !m.inTrash), inTrash = missing.filter(m => m.inTrash);
      if (purged.length) return fail('parent-purged', `No se puede restaurar: ${purged.map(m => KINDS[m.kind]?.title || m.store).join(', ')} ya no existe (se eliminó definitivamente).`, { missing });
      return fail('parent-in-trash', `Primero hay que restaurar: ${inTrash.map(m => m.label || m.store).join(', ')}.`, { missing });
    }

    // 2) Conflictos (identificador o código de trabajo ya en uso).
    const jobs = await getAllIn(stores, 'jobs');
    const takenCodes = new Set([...jobs.map(j => j.code), ...trash.filter(t => t.kind === 'job' && !chain.includes(t)).map(t => t.record.code)].filter(has));
    const renumbered = [];
    for (const entry of chain) {
      if (await isLive(stores, entry)) return fail('id-exists', 'Ya existe un registro activo con el mismo identificador.', { trashId: entry.id });
      // Materiales: la biblioteca puede haber vuelto a cargar un artículo con el mismo nombre (otro id). Se avisa para no duplicarlo.
      if (entry.kind === 'material' && onNameConflict === 'block' && has(entry.record.name)) {
        const norm = v => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
        const twin = (await getAllIn(stores, 'materials')).find(m => norm(m.name) === norm(entry.record.name));
        if (twin) return fail('name-conflict', `Ya hay un material activo llamado «${twin.name}».`, { trashId: entry.id, existingId: twin.id });
      }
      if (entry.kind === 'job' && has(entry.record.code) && jobs.some(j => j.code === entry.record.code)) {
        if (onCodeConflict === 'block') return fail('code-conflict', `Otro trabajo activo ya usa el código ${entry.record.code}.`, { code: entry.record.code, trashId: entry.id });
        if (onCodeConflict === 'renumber') {
          const m = /^(.*-)(\d+)$/.exec(entry.record.code);
          const prefix = m ? m[1] : `${entry.record.code}-`, width = m ? m[2].length : 4;
          const max = Math.max(0, ...[...takenCodes].filter(c => String(c).startsWith(prefix)).map(c => Number(String(c).slice(prefix.length)) || 0));
          const code = `${prefix}${String(max + 1).padStart(width, '0')}`;
          renumbered.push({ from: entry.record.code, to: code }); entry.record = { ...entry.record, code }; takenCodes.add(code);
        }
      }
    }

    // 3) Escribir todo y vaciar las entradas, en la misma transacción.
    for (const entry of chain) {
      (entry.cascade || []).forEach(c => stores[c.store].put(c.record));
      await putBack(stores, entry);                                     // después de la cascada: un TP–TS se suma a la lista restaurada
      stores.trash.delete(entry.id);
    }
    return { ok: true, restored: chain.map(e => ({ kind: e.kind, label: e.label, recordId: e.recordId })), renumbered };
  });
}

/* ─────────── Eliminación definitiva ─────────── */
const dependentsOf = (trash, entry) => trash.filter(t => t.id !== entry.id && (t.parents || []).some(p => p.store === entry.sourceStore && p.id === entry.recordId));
function closure(trash, entry, seen = new Set()) { for (const d of dependentsOf(trash, entry)) if (!seen.has(d.id)) { seen.add(d.id); closure(trash, d, seen); } return seen; }

export async function purgeFromTrash(trashId, { cascade = false } = {}) {
  return transact(['trash'], 'readwrite', async stores => {
    const trash = await getAllIn(stores, 'trash');
    const entry = trash.find(e => e.id === trashId);
    if (!entry) return fail('not-found', 'Ese elemento ya no está en la papelera.');
    const ids = closure(trash, entry), deps = trash.filter(t => ids.has(t.id));
    if (deps.length && !cascade) return fail('has-trashed-dependents', `Hay elementos en la papelera que dependen de este y quedarían sin poder restaurarse: ${deps.map(d => d.label).join(', ')}.`, { dependents: deps.map(d => ({ trashId: d.id, label: d.label, kind: d.kind })) });
    [entry.id, ...ids].forEach(id => stores.trash.delete(id));
    return { ok: true, purged: 1 + deps.length };
  });
}

export async function emptyTrash() {
  return transact(['trash'], 'readwrite', async stores => {
    const count = await reqp(stores.trash.count());
    stores.trash.clear();
    return { ok: true, purged: count };
  });
}

/** Elimina lo que lleva más de `days` días. Una entrada vencida cuyo dependiente aún no venció se conserva. */
export async function purgeExpired(days, now = Date.now()) {
  const cutoff = now - days * 86400000;
  return transact(['trash'], 'readwrite', async stores => {
    const trash = await getAllIn(stores, 'trash');
    const expired = e => Date.parse(e.deletedAt) < cutoff;
    const victims = trash.filter(e => expired(e) && [...closure(trash, e)].every(id => expired(trash.find(t => t.id === id))));
    victims.forEach(e => stores.trash.delete(e.id));
    return { ok: true, purged: victims.length };
  });
}

/* ─────────── Copias repetidas del historial de documentos ─────────── */
/** Grupos de copias idénticas (mismo tipo, mismo origen, mismo contenido). Solo lectura. */
export async function findDuplicateArchives() {
  const rows = await transact(['document_archives'], 'readonly', stores => reqp(stores.document_archives.getAll()));
  const groups = new Map();
  for (const r of rows) {
    const key = `${r.documentType}|${r.sourceRecordId || ''}|${r.fingerprint || archiveFingerprint(r.html)}`;
    (groups.get(key) || groups.set(key, []).get(key)).push(r);
  }
  return [...groups.values()].filter(g => g.length > 1).map(g => {
    const sorted = g.sort((a, b) => String(a.emittedAt).localeCompare(String(b.emittedAt)));
    return { keep: sorted[0], extra: sorted.slice(1) };
  });
}

/**
 * Deja la copia MÁS ANTIGUA de cada grupo y manda el resto a la papelera, en UNA transacción.
 * Cada grupo es UNA entrada de la papelera («N copias repetidas de …»), para no llenarla de filas iguales.
 */
export async function trashDuplicateArchives() {
  const groups = await findDuplicateArchives();
  if (!groups.length) return { ok: true, groups: 0, removed: 0 };
  return transact(TX_STORES, 'readwrite', async stores => {
    let removed = 0, made = 0;
    for (const { extra } of groups) {
      const live = [];
      for (const r of extra) if (await getIn(stores, 'document_archives', r.id)) live.push(r);
      if (!live.length) continue;
      const [first, ...rest] = live;
      const cascade = rest.map(r => ({ store: 'document_archives', key: r.id, record: r }));
      stores.trash.put({
        id: uid(), schemaVersion: TRASH_SCHEMA_VERSION, kind: 'archive', sourceStore: 'document_archives', recordId: first.id,
        label: `${live.length} ${live.length === 1 ? 'copia repetida' : 'copias repetidas'} de «${first.title || 'Documento emitido'}»`,
        deletedAt: new Date().toISOString(), record: first, cascade, parents: []
      });
      live.forEach(r => stores.document_archives.delete(r.id));
      removed += live.length; made++;
    }
    return { ok: true, groups: made, removed };
  });
}

/* ─────────── Utilidades para el resto de la app ─────────── */
/** Tras importar un respaldo (que mezcla registros con put): lo que vuelve a estar activo deja de estar en la papelera. */
export async function reconcileTrash() {
  return transact(TX_STORES, 'readwrite', async stores => {
    const trash = await getAllIn(stores, 'trash'); let removed = 0;
    for (const entry of trash) if (await isLive(stores, entry)) { stores.trash.delete(entry.id); removed++; }
    return { ok: true, removed };
  });
}

export async function trashedJobCodes() {
  const entries = await transact(['trash'], 'readonly', stores => reqp(stores.trash.getAll()));
  return entries.filter(e => e.kind === 'job' && has(e.record?.code)).map(e => e.record.code);
}
