import { all, get, put, remove } from './db.js';
import { generateUnifilar, stableHash, ENGINE_VERSION } from './unifilar-engine.js';
import { moveToTrash } from './trash-ui.js';
import { trashRecord, purgeFromTrash } from './trash.js';
import { aeaReview } from './aea-review.js';
import { resolveBoards, boardOfRcd, boardOfCircuit, validateBoards, underTpRcd, subtree, boardKind, BOARD_TITLES, BOARD_KINDS, newBoard, extraBoards } from './unifilar-boards.js';

/*
 * Cambio 108 · punto 10 · Borradores y guardado del unifilar.
 *  - El registro guardado (unifilar_configs) es el ÚLTIMO ESTADO GUARDADO. Tiene status 'draft' (incompleto) o 'final'.
 *  - Mientras se edita, una copia de respaldo se escribe sola en settings `unifilar-autosave:<id>` (protege contra cierres).
 *    Nunca reemplaza al guardado: al reabrir se ofrece continuar con esos cambios o descartarlos.
 *  - Guardar y continuar · Salir sin guardar · Eliminar (papelera) · Eliminar definitivamente.
 */
export const AUTOSAVE_PREFIX = 'unifilar-autosave:';
const autosaveKey = id => AUTOSAVE_PREFIX + id;
const sameConfig = (a, b) => stableHash(a || {}) === stableHash(b || {});
/** Estado de un registro guardado. Los guardados antes de v0.5.98 no tienen status: con modelo generado = 'final'. */
export function unifilarStatus(saved) { if (!saved) return 'none'; if (saved.status === 'draft' || saved.status === 'final') return saved.status; return saved.model ? 'final' : 'draft'; }
const STATUS_TEXT = { none: 'Sin guardar', draft: 'Borrador', final: 'Guardado' };
const POLES = [['1','1P'],['2','2P'],['3','3P'],['4','4P']], CURVES = [['B','B'],['C','C'],['D','D']], BREAKING = [['3','3 kA'],['4.5','4,5 kA'],['6','6 kA'],['10','10 kA'],['15','15 kA']];
const SENS = [['10','10 mA'],['30','30 mA'],['100','100 mA'],['300','300 mA'],['500','500 mA'],['1000','1000 mA']], KINDS = [['AC','AC'],['A','A'],['F','F'],['B','B']], DELAYS = [['instant','Instantáneo'],['S','Selectivo (S)']];
const opts = (list, value, placeholder = 'Seleccionar…') => `${placeholder === null ? '' : `<option value="">${esc(placeholder)}</option>`}${list.map(([v, l]) => `<option value="${esc(v)}" ${String(value ?? '') === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}`;
const compCard = (board, k, i, total) => {
  const T = COMPONENT_TYPES[k.type]; if (!T) return '';
  const field = ([f, label, kind]) => Array.isArray(kind) ? `<label>${esc(label)}<select data-kfield="${f}">${opts(kind, k[f])}</select></label>` : `<label>${esc(label)}<input data-kfield="${f}" ${kind === 'number' ? 'type="number" min="0" step="any"' : ''} value="${esc(k[f] ?? '')}"></label>`;
  return `<article class="panel unifilar-comp" data-chain="${board}" data-comp="${i}"><div class="section-title"><div><h3>${esc(k.tag || T.name)}</h3><p class="muted">${esc(T.name)}</p></div><div class="row-actions"><button type="button" class="secondary" data-move-comp="${board}:${i}" data-dir="-1" ${i ? '' : 'disabled'} aria-label="Subir">↑</button><button type="button" class="secondary" data-move-comp="${board}:${i}" data-dir="1" ${i < total - 1 ? '' : 'disabled'} aria-label="Bajar">↓</button><button type="button" class="danger" data-remove-comp="${board}:${i}">Quitar</button></div></div><div class="form-grid">${T.fields.map(field).join('')}</div></article>`;
};
const compSection = (board, title, list, hint) => `<div class="section-title"><div><h2>${esc(title)}</h2><p class="muted">${esc(hint)}</p></div><div class="row-actions"><select id="unifilar-comp-type-${board}" aria-label="Tipo de componente">${Object.entries(COMPONENT_TYPES).map(([v, t]) => `<option value="${v}">${esc(t.name)}</option>`).join('')}</select><button type="button" class="secondary" data-add-comp="${board}">＋ Agregar</button></div></div><div class="unifilar-comps">${list.length ? list.map((k, i) => compCard(board, k, i, list.length)).join('') : '<p class="muted">Sin componentes adicionales.</p>'}</div>`;
const when = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('es-AR', { dateStyle: 'medium', timeStyle: 'short' }); };

const esc = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/* v0.6.3 · Tableros agregados (TSG, 2.º TS, subtableros). Solo aparecen si el técnico agrega alguno. */
const INSTALL = [['Aéreo','Aéreo'],['Subterráneo','Subterráneo'],['Embutido','Embutido'],['Bandeja','Bandeja portacables']];
const boardParentOptions = (config, selfId, value) => {
  const forbidden = new Set();
  if (!selfId) subtree(resolveBoards(config), 'TS').forEach(id => forbidden.add(id));
  if (selfId) { const R = resolveBoards(config); const walk = id => { forbidden.add(id); R.list.filter(b => b.parent === id).forEach(b => walk(b.id)); if (R.tsParent === id) forbidden.add('TS'); }; walk(selfId); }
  const list = [['TP', `${config.mainBoard || 'TP'} (tablero principal)`], ...(selfId ? [['TS', `${config.subBoard || 'TS'} (TS principal)`]] : []), ...extraBoards(config).filter(b => !forbidden.has(b.id)).map(b => [b.id, b.tag || 'Tablero'])].filter(([v]) => !forbidden.has(v) || v === 'TP');
  return opts(list, value || 'TP', null);
};
const boardChoice = (config, value, attr, label) => `<label>${esc(label)}<select ${attr}>${opts([['', `${config.subBoard || 'TS'} (TS principal)`], ...extraBoards(config).map(b => [b.id, b.tag || 'Tablero'])], value || '', null)}</select></label>`;
function boardsSection(config) {
  const list = extraBoards(config);
  const R = resolveBoards(config);
  const card = (b, i) => {
    const parent = R.parentOf(b), fromTp = parent === 'TP', kind = boardKind(R, b);
    const feeds = [...(R.tsParent === b.id ? [config.subBoard || 'TS'] : []), ...R.childrenOf(b.id).map(x => x.tag || 'Tablero')];
    const rc = (config.rcds || []).filter(r => r.boardId === b.id).map(r => r.tag || 'ID');
    return `<article class="panel unifilar-board" data-board="${i}"><div class="section-title"><h3>${esc(b.tag || `Tablero ${i + 1}`)} · ${esc(BOARD_TITLES[kind])}</h3><div class="row-actions"><button type="button" class="danger" data-remove-board="${i}">Quitar</button></div></div>
<div class="form-grid"><label>Nombre del tablero<input data-bfield="tag" value="${esc(b.tag)}"></label><label>Tipo<select data-bfield="kind">${opts(BOARD_KINDS, b.kind, 'Automático')}</select></label><label>Se alimenta desde<select data-bfield="parent">${boardParentOptions(config, b.id, b.parent)}</select></label>${fromTp && config.tpRcdEnabled === 'yes' ? `<label>Respecto del ID del TP<select data-bfield="feed">${opts([['', 'Debajo del ID del TP'], ['direct', 'Directo, sin pasar por el ID del TP']], b.feed || '', null)}</select></label>` : ''}</div>
<p class="muted">${feeds.length ? `Alimenta a: ${esc(feeds.join(', '))}. ` : ''}${rc.length ? `Diferenciales: ${esc(rc.join(', '))}.` : 'Para poner circuitos acá, elegí este tablero en sus diferenciales (o en los circuitos sin ID).'}</p>
<fieldset class="unifilar-group"><legend>Salida en ${esc(fromTp ? (config.mainBoard || 'TP') : parent === 'TS' ? (config.subBoard || 'TS') : (R.ids.get(parent)?.tag || 'el tablero de origen'))}</legend><div class="form-grid"><label>ITM de salida · In (A)<input data-bfield="outRating" type="number" min="1" value="${esc(b.outRating)}"></label><label>Polos<select data-bfield="outPoles">${opts(POLES, b.outPoles)}</select></label><label>Curva<select data-bfield="outCurve">${opts(CURVES, b.outCurve)}</select></label><label>Poder de corte<select data-bfield="outBreaking">${opts(BREAKING, b.outBreaking)}</select></label><label>ID de salida<select data-bfield="outRcd" data-btoggle="out-rcd-${i}">${opts([['yes', 'Sí']], b.outRcd, 'No')}</select></label></div>
<div class="form-grid" data-bgroup="out-rcd-${i}" ${b.outRcd === 'yes' ? '' : 'hidden'}><label>Identificación<input data-bfield="outRcdTag" placeholder="ID ${esc(b.tag || '')}" value="${esc(b.outRcdTag)}"></label><label>Corriente nominal · In (A)<input data-bfield="outRcdRating" type="number" min="1" value="${esc(b.outRcdRating)}"></label><label>Sensibilidad · IΔn (mA)<select data-bfield="outRcdSensitivity">${opts(SENS, b.outRcdSensitivity)}</select></label><label>Polos<select data-bfield="outRcdPoles">${opts(POLES, b.outRcdPoles)}</select></label><label>Tipo<select data-bfield="outRcdKind">${opts(KINDS, b.outRcdKind)}</select></label><label>Temporización<select data-bfield="outRcdDelay">${opts(DELAYS, b.outRcdDelay, null)}</select></label></div></fieldset>
<fieldset class="unifilar-group"><legend>Alimentador</legend><div class="form-grid"><label>Material<select data-bfield="feederMaterial">${opts([['Cobre', 'Cobre'], ['Aluminio', 'Aluminio']], b.feederMaterial || 'Cobre', null)}</select></label><label>Sección (mm²)<input data-bfield="feederSection" type="number" min="0.1" step="0.1" value="${esc(b.feederSection)}"></label><label>Longitud (m)<input data-bfield="feederLength" type="number" min="0.1" step="0.1" value="${esc(b.feederLength)}"></label><label>Tipo de tendido<select data-bfield="feederInstallation">${opts(INSTALL, b.feederInstallation)}</select></label></div></fieldset>
<fieldset class="unifilar-group"><legend>Cabecera y barras del tablero</legend><div class="form-grid"><label>Aparamenta de cabecera<select data-bfield="mainEnabled">${opts([['yes', 'ITM'], ['switch', 'Seccionador']], b.mainEnabled, 'Ninguna')}</select></label><label>In (A)<input data-bfield="mainRating" type="number" min="1" value="${esc(b.mainRating)}"></label><label>Polos<select data-bfield="mainPoles">${opts(POLES, b.mainPoles)}</select></label><label>Curva (ITM)<select data-bfield="mainCurve">${opts(CURVES, b.mainCurve)}</select></label><label>Poder de corte (ITM)<select data-bfield="mainBreaking">${opts(BREAKING, b.mainBreaking)}</select></label><label>Barra de neutro<select data-bfield="barN">${opts([['yes', 'Dibujar']], b.barN, 'No dibujar')}</select></label><label>Barra de tierra (PE)<select data-bfield="barPe">${opts([['yes', 'Dibujar']], b.barPe, 'No dibujar')}</select></label></div></fieldset></article>`;
  };
  return `<div class="section-title" id="unifilar-boards-title"><div><h2>Otros tableros: TSG, 2.º TS y subtableros</h2><p class="muted">Opcional. Un TSG (tablero seccional general) va entre el TP y los TS, por ejemplo cuando en un mismo terreno hay varias construcciones con su TS cada una. Un subtablero sale de un TS. Cada tablero lleva su alimentador y, si corresponde, su protección de salida en el tablero de origen.</p></div><div class="row-actions"><button type="button" class="secondary" id="unifilar-add-tsg">＋ Agregar TSG</button><button type="button" class="secondary" id="unifilar-add-board">＋ Agregar tablero</button></div></div>
${list.length ? `<fieldset class="unifilar-group" id="unifilar-ts-parent"><legend>De dónde sale el ${esc(config.subBoard || 'TS')} principal</legend><div class="form-grid"><label>Se alimenta desde<select data-field="tsParent">${boardParentOptions(config, null, config.tsParent)}</select></label>${R.tsParent !== 'TP' ? `<label>ITM de salida · In (A)<input data-field="tsOutRating" type="number" min="1" value="${esc(config.tsOutRating)}"></label><label>Polos<select data-field="tsOutPoles">${opts(POLES, config.tsOutPoles)}</select></label><label>Curva<select data-field="tsOutCurve">${opts(CURVES, config.tsOutCurve)}</select></label><label>Poder de corte<select data-field="tsOutBreaking">${opts(BREAKING, config.tsOutBreaking)}</select></label>` : ''}</div><p class="muted">Los datos del alimentador del ${esc(config.subBoard || 'TS')} principal se cargan arriba, en «Alimentador».</p></fieldset>
<div class="unifilar-boards">${list.map(card).join('')}</div>` : '<p class="muted">No hay otros tableros. Con un solo TS, el esquema queda igual que siempre.</p>'}`;
}
const uid = () => crypto.randomUUID ? crypto.randomUUID() : `uni-${Date.now()}-${Math.random().toString(16).slice(2)}`;
const fmt = v => new Intl.NumberFormat('es-AR',{maximumFractionDigits:1}).format(Number(v)||0);
const SYMBOLS = Object.freeze({lamp:'Luminaria',socket:'Tomacorriente',motor:'Motor',heater:'Resistencia',pump:'Bomba',air:'Equipo de climatización',generic:'Carga genérica'});
const TYPES = Object.freeze({IUG:'Iluminación de uso general',TUG:'Tomacorrientes de uso general',IUE:'Iluminación de uso especial',TUE:'Tomacorrientes de uso especial',specific:'Carga específica'});
const DEFAULT = Object.freeze({configVersion:2,supplyProtection:'',generalPoles:'',generalCurve:'',generalBreaking:'',feederSection:'',feederLength:'',feederMaterial:'Cobre',feederInstallation:'',mainBoard:'TP',subBoard:'TS',tpRcdEnabled:'',tpRcdTag:'ID TP',tpRcdRating:'',tpRcdSensitivity:'',tpRcdPoles:'',tpRcdKind:'A',tpRcdDelay:'S',tsMainEnabled:'',tsMainRating:'',tsMainPoles:'',tsMainCurve:'',tsMainBreaking:'',circuitPoles:'',circuitCurve:'',circuitBreaking:'',maxPerRcd:'5',maxInductivePerRcd:'2',tpChain:[],tsChain:[],tsBusLabel:'',tsBusRating:'',tsBarN:'',tsBarPe:'',earthSystem:'TT',earthConductor:'',earthElectrodeType:'',earthElectrodeLength:'',earthElectrodeCount:'',earthResistance:'',earthMeasurementDate:'',rcds:[],circuits:[]});

export function resolveFeederData(config={}, records=[], jobId, dpmsId) {
  const next={...config};
  const record=(records.find(x=>x.key===`voltage-drop:${jobId}`)?.value||[])
    .find(x=>x.result?.dpms?.recordId===dpmsId);
  if(!record)return next;
  const material=next.feederMaterial==='Aluminio'?'al':'cu';
  const calculated=record.result?.[material];
  if(!next.supplyProtection&&record.result?.protection?.rating)next.supplyProtection=String(record.result.protection.rating);
  if(!next.feederSection&&calculated?.section)next.feederSection=String(calculated.section);
  if(!next.feederLength&&record.input?.distance!=null)next.feederLength=String(record.input.distance);
  if(!next.feederInstallation&&record.input?.installation)next.feederInstallation=record.input.installation==='aerial'?'Aéreo':'Subterráneo';
  return next;
}


/* ─────────── Cambio 108 parte 4 · configuración v2 del unifilar ───────────
 * rcds: [{id, tag, rating (In, A), sensitivity (IΔn, mA), poles, kind AC|A|F|B, delay 'instant'|'S'}]  → sin límite de cantidad
 * circuits[].rcdId: id del ID que lo protege · 'none' = sin ID (justificar) · '' = sin asignar
 * TP: diferencial OPCIONAL (tpRcdEnabled='yes') con sus propios datos. TS: ITM principal OPCIONAL (tsMainEnabled='yes').
 * In (corriente nominal, A) e IΔn (sensibilidad, mA) son campos separados en todo el flujo.
 */
export const RCD_KINDS = Object.freeze(['AC','A','F','B']);
export const RCD_SENSITIVITIES = Object.freeze(['10','30','100','300','500','1000']);
const blank = v => v === undefined || v === null || String(v).trim() === '';
const slug = v => String(v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'id';
/* Componentes adicionales en serie (Cambio 108 parte 5 · v0.6.0): se dibujan en el orden de la lista.
 * TP: después del TP y antes del diferencial del TP / alimentador. TS: después del ITM principal del TS y antes de la barra y los ID. */
const YESNO_POLES = [['1','Unipolar'],['2','Bipolar'],['3','Tripolar'],['4','Tetrapolar']];
const F = { tag: ['tag','Identificación','text'], rating: ['rating','Corriente nominal · In (A)','number'], poles: ['poles','Polos',POLES] };
export const COMPONENT_TYPES = Object.freeze({
  itm: { name: 'ITM adicional', fields: [F.tag, F.rating, F.poles, ['curve','Curva',CURVES], ['breaking','Poder de corte',BREAKING]], defaults: { tag: 'ITM' } },
  switch: { name: 'Seccionador / interruptor de maniobra', fields: [F.tag, F.rating, F.poles, ['kind','Tipo',[['seccionador','Seccionador'],['maniobra','Interruptor de maniobra (bajo carga)']]]], defaults: { tag: 'Seccionador', kind: 'seccionador' } },
  voltageProtector: { name: 'Protector de tensión', fields: [F.tag, F.rating, F.poles, ['under','Corte por baja U< (V)','number'], ['over','Corte por alta U> (V)','number'], ['delay','Tiempo de reconexión (s)','number']], defaults: { tag: 'Protector de tensión' } },
  spd: { name: 'Protector de sobretensiones (DPS)', fields: [F.tag, ['spdType','Tipo de DPS',[['1','Tipo 1'],['2','Tipo 2'],['1+2','Tipo 1+2'],['3','Tipo 3']]], F.poles, ['inom','In (kA)','number'], ['imax','Imax (kA)','number'], ['up','Nivel de protección Up (kV)','number'], ['backup','Protección de respaldo (A)','number']], defaults: { tag: 'DPS' } },
  transfer: { name: 'Transferencia red / grupo electrógeno', fields: [F.tag, F.rating, F.poles, ['mode','Accionamiento',[['manual','Manual'],['automatica','Automática (TTA)']]], ['interlock','Enclavamiento red/grupo',[['mecanico','Mecánico'],['electrico','Eléctrico'],['ambos','Mecánico y eléctrico']]], ['genTag','Grupo · identificación','text'], ['genKva','Grupo · potencia (kVA)','number'], ['genVoltage','Grupo · tensión (V)','number'], ['genPhases','Grupo · fases',[['1','Monofásico'],['3','Trifásico']]], ['genFuel','Grupo · combustible',[['Nafta','Nafta'],['Gasoil','Gasoil'],['Gas','Gas']]], ['genBreaker','ITM del grupo · In (A)','number'], ['genPoles','ITM del grupo · polos',POLES], ['genCurve','ITM del grupo · curva',CURVES], ['genBreaking','ITM del grupo · poder de corte',BREAKING], ['genSection','Cable del grupo (mm²)','number']], defaults: { tag: 'Transferencia red / grupo', genTag: 'Grupo electrógeno' } },
  terminal: { name: 'Bornera', fields: [F.tag, ['poles','Tipo de bornera',YESNO_POLES], ['section','Sección máxima (mm²)','number'], F.rating], defaults: { tag: 'Bornera' } }
});
export const newComponent = type => ({ id: `cmp-${uid()}`, type, ...(COMPONENT_TYPES[type]?.defaults || {}) });

export const newRcd = (n = 1) => ({ id: `rcd-${uid()}`, tag: `ID ${n}`, rating: '', sensitivity: '30', poles: '', kind: 'A', delay: 'instant' });

/**
 * Lee una configuración guardada con cualquier versión y devuelve la v2, SIN escribir nada.
 * v1 (hasta v0.5.98): un solo dato de ID (mainIDCurrent + mainIDType) y circuitos con protection = 'ID 1' | 'ID 2' | 'ID dedicado' | 'Sin ID'.
 * Cada texto distinto pasa a ser un ID propio con esos datos; la sensibilidad queda en 30 mA, que es lo que dibujaba la v1.
 */
// Cambio 124 (v0.6.18): la medición PAT guarda el tipo de electrodo como texto libre («jabalina 1,5 m», «JABALINA»…).
// El formulario del unifilar es una lista: se lleva el texto a la opción que corresponde. Lo que elige el usuario en
// el unifilar se guarda y ya no lo pisa la medición.
export const ELECTRODE_TYPES = Object.freeze(['Jabalina', 'Anillo', 'Malla', 'Fundación', 'Otro']);
export function normalizeElectrodeType(text) {
  const t = String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  if (!t) return '';
  if (/jabal|pica|rod/.test(t)) return 'Jabalina';
  if (/anillo|ring/.test(t)) return 'Anillo';
  if (/malla|mesh|reticul/.test(t)) return 'Malla';
  if (/fundac|cimient|hormig/.test(t)) return 'Fundación';
  return 'Otro';
}
export function migrateConfig(config = {}) {
  const src = { ...config };
  const chains = { tpChain: (src.tpChain || []).map(k => ({ ...k })), tsChain: (src.tsChain || []).map(k => ({ ...k })) };
  if (src.configVersion === 2 && Array.isArray(src.rcds)) return { ...DEFAULT, ...src, ...chains, ...(Array.isArray(src.boards) ? { boards: src.boards.map(b => ({ ...b })) } : {}), rcds: src.rcds.map(r => ({ ...r })), circuits: (src.circuits || []).map(c => ({ ...c })) };
  const circuits = (src.circuits || []).map(c => ({ ...c }));
  const labels = [...new Set(circuits.map(c => String(c.protection || '').trim()).filter(p => p && !/^sin id$/i.test(p)))];
  if (!labels.length && !blank(src.mainIDCurrent)) labels.push('ID 1');
  const rcds = labels.map(tag => ({ id: `rcd-${slug(tag)}`, tag, rating: blank(src.mainIDCurrent) ? '' : String(src.mainIDCurrent), sensitivity: '30', poles: '', kind: src.mainIDType || 'A', delay: 'instant', migrated: true }));
  for (const c of circuits) {
    const p = String(c.protection || '').trim();
    c.rcdId = c.rcdId ?? (/^sin id$/i.test(p) ? 'none' : p ? `rcd-${slug(p)}` : '');
  }
  return { ...DEFAULT, ...src, ...chains, configVersion: 2, rcds, circuits };
}

/** Circuitos del DPMS + datos personalizados guardados. Se empareja por nombre (y si no, por posición), así un DPMS
 *  reordenado no mezcla los datos de un circuito con otro. Los circuitos agregados a mano (custom) siempre se conservan. */
const USER_FIELDS = ['breaker','section','rcdId','protection','symbol','description','poles','curve','breaking','label','hidden','boardId'];
export function mergeCircuits(generated = [], saved = []) {
  const used = new Set();
  const take = o => { if (o) used.add(o); return o; };
  const out = generated.map(c => {
    const match = take(saved.find(o => !o.custom && !used.has(o) && o.name === c.name) || saved.find(o => !o.custom && !used.has(o) && o.id === c.id && !generated.some(g => g.name === o.name && g !== c)));
    const keep = match ? Object.fromEntries(USER_FIELDS.filter(k => match[k] !== undefined).map(k => [k, match[k]])) : {};
    return { ...c, ...keep };
  });
  // Las partes de un circuito dividido van justo después de su circuito de origen; el resto de los agregados a mano, al final.
  const custom = saved.filter(o => o.custom).map(o => ({ ...o }));
  const result = [];
  out.forEach(c => { result.push(c); if (c.hidden) result.push(...custom.filter(o => o.origin === c.name)); });
  return [...result, ...custom.filter(o => !result.includes(o))];
}

/** ¿Cambió el DPMS desde que se guardó el unifilar? Compara la huella guardada con la actual y lista circuitos agregados/quitados. */
export const dpmsHashOf = dpms => stableHash({ result: dpms?.result || null, input: dpms?.input || null });
export function dpmsChanges(saved, dpms) {
  if (!saved) return { changed: false, added: [], removed: [] };
  const was = saved.dpmsHash || saved.model?.source?.hash || null;
  const now = dpmsHashOf(dpms);
  const names = (dpms?.result?.circuitDetails || []).map(c => c.name);
  const before = (saved.config?.circuits || []).filter(c => !c.custom).map(c => c.name);
  const added = names.filter(n => !before.includes(n)), removed = before.filter(n => !names.includes(n));
  return { changed: !!was && was !== now, added, removed };
}

/**
 * Coordinación diferencial TP → TS. Devuelve ADVERTENCIAS orientativas; nunca declara selectividad ni cumplimiento.
 * Criterio (v0.6.1, contrastado con la norma):
 *  - AEA 90364-5-53, 535.5.3.1: selectividad total entre dos ID en serie si a) IΔn aguas arriba ≥ 2 × IΔn aguas abajo
 *    (se recomienda 3 ×) y b) el de aguas arriba no dispara antes que el de aguas abajo (en la práctica, aguas arriba tipo S).
 *  - 535.5.3.2: entre dos ID no temporizados la selectividad es casi imposible.
 *  - AEA 90364-7-770, 770.18.4.2 b): entre TP y TS, ID de 300 mA como máximo; se recomienda que sea selectivo (S).
 * Un mayor valor en mA por sí solo NO asegura selectividad.
 */
const KIND_ORDER = { AC: 0, A: 1, F: 2, B: 3 };
export function rcdCoordination(config = {}) {
  const c = migrateConfig(config); const w = [];
  const R = resolveBoards(c);
  // Pares aguas arriba → aguas abajo. Sin tableros agregados es exactamente lo de la v0.6.2: el ID del TP frente a los ID del TS.
  const up = [];
  if (c.tpRcdEnabled === 'yes') {
    const downs = R.list.length ? c.rcds.filter(r => underTpRcd(c, R, boardOfRcd(R, r))) : c.rcds;
    const outs = R.list.filter(b => b.outRcd === 'yes' && underTpRcd(c, R, b.id)).map(b => ({ tag: b.outRcdTag || `ID ${b.tag || 'salida'}`, sensitivity: b.outRcdSensitivity, delay: b.outRcdDelay, kind: b.outRcdKind }));
    up.push({ tag: c.tpRcdTag || 'ID TP', s: Number(c.tpRcdSensitivity), delay: c.tpRcdDelay, kind: c.tpRcdKind, downs: [...downs, ...outs], first: true });
  }
  for (const b of R.list.filter(x => x.outRcd === 'yes')) {
    const inside = new Set(subtree(R, b.id));
    const downs = c.rcds.filter(r => inside.has(boardOfRcd(R, r)));
    const outs = R.list.filter(x => x.id !== b.id && x.outRcd === 'yes' && inside.has(x.id)).map(x => ({ tag: x.outRcdTag || `ID ${x.tag || 'salida'}`, sensitivity: x.outRcdSensitivity, delay: x.outRcdDelay, kind: x.outRcdKind }));
    up.push({ tag: b.outRcdTag || `ID ${b.tag || 'salida'}`, s: Number(b.outRcdSensitivity), delay: b.outRcdDelay, kind: b.outRcdKind, downs: [...downs, ...outs], board: b.tag || 'el tablero' });
  }
  if (!up.some(u => u.downs.length)) return w;
  for (const u of up) {
    if (!u.downs.length) continue;
    const tpS = u.s, tpTag = u.tag;
    if (u.delay !== 'S') w.push(u.first
      ? `${tpTag} es instantáneo: ante una fuga en un circuito puede disparar junto con el ID del TS y dejar sin energía toda la instalación. Entre dos ID sin retardo la selectividad es casi imposible; aguas arriba se usa un ID selectivo (S). [AEA 90364-5-53 · 535.5.3.1 b) y 535.5.3.2; AEA 90364-7-770 · 770.18.4.2 b)]`
      : `${tpTag} es instantáneo: ante una fuga en un circuito de ${u.board} puede disparar junto con el ID de ese circuito y dejar sin energía todo ${u.board}. Aguas arriba se usa un ID selectivo (S). [AEA 90364-5-53 · 535.5.3.1 b) y 535.5.3.2; AEA 90364-7-770 · 770.18.4.2 b)]`);
    for (const r of u.downs) {
      const s = Number(r.sensitivity), tag = r.tag || 'un ID del TS';
      if (tpS > 0 && s > 0 && tpS < 2 * s) w.push(`${tpTag} (${tpS} mA) no llega a 2 veces la sensibilidad de ${tag} (${s} mA), que es el mínimo, y se recomiendan 3 veces: riesgo de disparo conjunto. [AEA 90364-5-53 · 535.5.3.1 a)]`);
      else if (tpS > 0 && s > 0 && tpS < 3 * s) w.push(`${tpTag} (${tpS} mA) llega a 2 veces la sensibilidad de ${tag} (${s} mA) pero no a las 3 veces recomendadas. [AEA 90364-5-53 · 535.5.3.1 a)]`);
      if (r.delay === 'S' && u.delay === 'S') w.push(`${tpTag} y ${tag} son ambos selectivos: verificar los tiempos de actuación con los datos del fabricante. [AEA 90364-5-53 · 535.5.3.1 b)]`);
      if (r.kind in KIND_ORDER && u.kind in KIND_ORDER && KIND_ORDER[u.kind] < KIND_ORDER[r.kind]) w.push(`${tpTag} es tipo ${u.kind} y ${r.tag} es tipo ${r.kind}: el de aguas arriba es de menor categoría y puede no detectar corrientes de fuga que el de aguas abajo sí detecta.`);
    }
  }
  w.push('Coordinación diferencial: evaluación orientativa. Confirmar con las curvas del fabricante; SIGESTEC no declara selectividad ni cumplimiento normativo.');
  return w;
}

/* ─────────── Cambio 108 parte 5 · distribución real editable ───────────
 * El DPMS da circuitos "lógicos". El técnico puede dividirlos (p. ej. IUG en 2 interiores + 1 exterior), renombrarlos
 * como figuran en el tablero, agregar/quitar circuitos y pedir una PROPUESTA automática que después edita a gusto.
 */
export const STANDARD_BREAKERS = Object.freeze([6, 10, 16, 20, 25, 32, 40, 50, 63]);
export function circuitKind(c = {}) {
  const n = String(c.name || '');
  if (/^(IUG|IUE)\b|ilumin/i.test(n) || c.symbol === 'lamp') return 'light';
  if (/^TUG\b/i.test(n) || c.symbol === 'socket') return 'socket';
  if (/^TUE\b/i.test(n)) return 'tue';
  return 'specific';
}
export const isInductive = (c = {}) => ['motor', 'pump', 'air'].includes(c.symbol) || /bomba|motor|aire acond|climatiz|presuriz|compresor|heladera|freezer|ventilador/i.test(`${c.name || ''} ${c.label || ''}`);
/** ITM y sección sugeridos (datos de Juan: IUG 10 A 1,5 mm² · TUG 16 A 2,5 mm² · TUE 20 A 4 mm² · ACU: sección de TUG y ITM según consumo). */
export function suggestCircuit(c = {}, voltage = 220) {
  const k = circuitKind(c);
  if (k === 'light') return { breaker: '10', section: '1.5' };
  if (k === 'socket') return { breaker: '16', section: '2.5' };
  if (k === 'tue') return { breaker: '20', section: '4' };
  const ib = (Number(c.dpmsVA) || 0) / (Number(voltage) || 220);
  const breaker = STANDARD_BREAKERS.find(b => b >= ib) || 63;
  return { breaker: String(breaker), section: breaker > 25 ? '6' : breaker > 20 ? '4' : '2.5' };
}
/** Divide el circuito `index` en `parts` circuitos reales. El original queda oculto (no se dibuja) y se puede volver a unir. */
export function splitCircuit(rawConfig, index, parts = 2) {
  const config = migrateConfig(rawConfig); const c = config.circuits[index]; const n = Math.max(2, Math.min(12, Math.round(Number(parts) || 2)));
  if (!c || c.hidden || c.custom) return config;
  const base = c.label || c.name; const va = (Number(c.dpmsVA) || 0) / n;
  const pieces = Array.from({ length: n }, (_, k) => ({ id: `${c.id}-p${k + 1}-${uid().slice(0, 8)}`, name: `${base} · ${k + 1}`, custom: true, origin: c.name, dpmsVA: Math.round(va * 10) / 10, breaker: c.breaker || '', section: c.section || '', symbol: c.symbol, rcdId: c.rcdId || '', poles: c.poles || '', curve: c.curve || '', breaking: c.breaking || '', description: '' }));
  config.circuits = [...config.circuits.slice(0, index), { ...c, hidden: true }, ...pieces, ...config.circuits.slice(index + 1)];
  return config;
}
export function unsplitCircuit(rawConfig, index) {
  const config = migrateConfig(rawConfig); const c = config.circuits[index];
  if (!c || !c.hidden) return config;
  config.circuits = config.circuits.filter(x => !(x.custom && x.origin === c.name)).map(x => (x === c || (x.id === c.id && !x.custom)) ? { ...x, hidden: false } : x);
  return config;
}
const visibleCircuits = config => config.circuits.filter(c => !c.hidden);
/**
 * Propuesta automática editable: completa ITM y sección VACÍOS según el tipo, y arma los ID:
 * como máximo `maxPerRcd` térmicas por ID y `maxInductivePerRcd` cargas inductivas por ID (se reparten para no acumular
 * corrientes de fuga de motores, bombas y equipos de aire en un mismo diferencial). Reemplaza la lista de ID.
 */
export function proposeDistribution(rawConfig, { voltage = 220, phases = 1 } = {}) {
  const config = migrateConfig(rawConfig);
  const maxPer = Math.max(1, Number(config.maxPerRcd) || 5), maxInd = Math.max(1, Number(config.maxInductivePerRcd) || 2);
  config.circuits = config.circuits.map(c => { if (c.hidden) return c; const s = suggestCircuit(c, voltage); return { ...c, breaker: blank(c.breaker) ? s.breaker : c.breaker, section: blank(c.section) ? s.section : c.section }; });
  const list = visibleCircuits(config).filter(c => c.rcdId !== 'none');
  const inductive = list.filter(isInductive), rest = list.filter(c => !isInductive(c));
  const count = Math.max(1, Math.ceil(list.length / maxPer), Math.ceil(inductive.length / maxInd));
  const gp = Number(config.supplyProtection) || 0;
  const rating = String([25, 40, 63].find(x => x >= gp) || 63);
  const rcds = Array.from({ length: count }, (_, i) => ({ ...newRcd(i + 1), rating: gp ? rating : '40', sensitivity: '30', poles: phases === 3 ? '4' : '2', kind: 'A', delay: 'instant' }));
  const slots = rcds.map(() => []);
  inductive.forEach((c, i) => slots[i % count].push(c));                         // inductivas repartidas
  const order = { light: 0, socket: 1, tue: 2, specific: 3 };
  rest.sort((a, b) => order[circuitKind(a)] - order[circuitKind(b)]);             // el resto agrupado por tipo
  for (const c of rest) { const slot = slots.find(sl => sl.length < maxPer) || slots.reduce((a, b) => (a.length <= b.length ? a : b)); slot.push(c); }
  const assign = new Map(); slots.forEach((sl, i) => sl.forEach(c => assign.set(c, rcds[i].id)));
  config.circuits = config.circuits.map(c => assign.has(c) ? { ...c, rcdId: assign.get(c) } : c);
  config.rcds = rcds.filter((r, i) => slots[i].length);
  return config;
}

export function validateUnifilar(rawConfig={}, dpms={}) {
  const config=migrateConfig(rawConfig);
  const errors=[], warnings=[];
  const required=[['supplyProtection','Protección general de alimentación'],['feederSection','Sección del alimentador TP–TS'],['feederLength','Longitud del alimentador TP–TS'],['feederMaterial','Material del alimentador'],['feederInstallation','Tipo de tendido del alimentador'],['earthSystem','Esquema de conexión a tierra'],['earthConductor','Sección del conductor de protección'],['earthElectrodeType','Tipo de electrodo de PAT'],['earthElectrodeLength','Longitud de electrodo'],['earthElectrodeCount','Cantidad de electrodos']];
  // Datos obligatorios: se revisan sobre lo cargado, sin completar con valores por defecto.
  required.forEach(([key,label])=>{if(blank(rawConfig[key]))errors.push(`Falta completar: ${label}.`);});
  if(!dpms?.result?.circuitDetails?.length)errors.push('El DPMS seleccionado no contiene circuitos para representar.');
  const rcdIds=new Set(config.rcds.map(r=>r.id));
  const checkRcd=(r,label)=>{
    if(!(Number(r.rating)>0))errors.push(`${label}: falta la corriente nominal In (A).`);
    if(!(Number(r.sensitivity)>0))errors.push(`${label}: falta la sensibilidad diferencial IΔn (mA).`);
    if(!RCD_KINDS.includes(String(r.kind)))errors.push(`${label}: falta el tipo (AC, A, F o B).`);
    if(Number(r.rating)>0&&Number(r.rating)===Number(r.sensitivity))warnings.push(`${label}: In ${r.rating} A e IΔn ${r.sensitivity} mA tienen el mismo número. Verificá que no se haya confundido la corriente nominal con la sensibilidad.`);
  };
  const shown=config.circuits.filter(c=>!c.hidden);
  if(!config.rcds.length&&shown.some(c=>c.rcdId!=='none'))errors.push('Agregá al menos un interruptor diferencial en el TS, o marcá los circuitos como «Sin ID».');
  config.rcds.forEach((r,i)=>{const label=r.tag||`ID ${i+1}`;checkRcd(r,label);if(!shown.some(c=>c.rcdId===r.id))warnings.push(`${label}: no tiene circuitos asociados.`);});
  if(config.tpRcdEnabled==='yes')checkRcd({rating:config.tpRcdRating,sensitivity:config.tpRcdSensitivity,kind:config.tpRcdKind},config.tpRcdTag||'ID del TP');
  if(config.tsMainEnabled==='yes'&&!(Number(config.tsMainRating)>0))errors.push('ITM principal del TS: falta la corriente nominal (A).');
  [['tpChain',config.mainBoard||'TP'],['tsChain',config.subBoard||'TS']].forEach(([key,board])=>(config[key]||[]).forEach(k=>{
    const label=`${board} · ${k.tag||COMPONENT_TYPES[k.type]?.name||'Componente'}`;
    if(!COMPONENT_TYPES[k.type]){errors.push(`${label}: tipo de componente desconocido.`);return;}
    if(['itm','voltageProtector'].includes(k.type)&&!(Number(k.rating)>0))errors.push(`${label}: falta la corriente nominal In (A).`);
    if(k.type==='voltageProtector'&&Number(k.under)>0&&Number(k.over)>0&&Number(k.under)>=Number(k.over))errors.push(`${label}: el corte por baja tensión debe ser menor que el corte por alta.`);
    if(k.type==='transfer'){if(!(Number(k.genBreaker)>0))errors.push(`${label}: falta el ITM de la salida del grupo electrógeno.`);if(blank(k.interlock))warnings.push(`${label}: indicá el enclavamiento que impide conectar red y grupo a la vez.`);}
  }));
  shown.forEach((c,i)=>{
    const n=c.label||c.name||`Circuito ${i+1}`;
    [['breaker','protección termomagnética'],['section','sección de conductores'],['symbol','tipo de carga / símbolo']].forEach(([k,l])=>{if(blank(c[k]))errors.push(`${n}: falta ${l}.`);});
    if(blank(c.rcdId))errors.push(`${n}: falta asignar el interruptor diferencial (o marcar «Sin ID»).`);
    else if(c.rcdId!=='none'&&!rcdIds.has(c.rcdId))errors.push(`${n}: el diferencial asignado ya no existe. Reasignalo.`);
    else if(c.rcdId==='none')warnings.push(`${n}: sin interruptor diferencial. Justificá el motivo en la descripción.`);
    if(c.breaker&&Number(c.breaker)<=0)errors.push(`${n}: la corriente de protección debe ser mayor que cero.`);
    if(c.section&&Number(c.section)<=0)errors.push(`${n}: la sección debe ser mayor que cero.`);
  });
  if(!config.earthResistance)warnings.push('No se informó el valor medido de resistencia de puesta a tierra.');
  if(!config.earthMeasurementDate)warnings.push('No se informó la fecha de medición de PAT.');
  // v0.6.3: tableros agregados (2.º TS y subtableros).
  const vb=validateBoards(config);errors.push(...vb.errors);warnings.push(...vb.warnings);
  warnings.push(...rcdCoordination(config));
  // v0.6.1: revisión orientativa según AEA 90364 (avisos con cláusula; no bloquea ni cambia el dibujo).
  const aea=aeaReview(config,dpms);
  return {valid:errors.length===0,errors,warnings,aea};
}


function svgDocument(job,client,property,dpms,config,identity={}){
  const circuits=config.circuits||[], width=1120, rowH=88, height=360+circuits.length*rowH;
  const title=`Esquema unifilar · ${job.code||job.name||'Trabajo'}`;
  const line=(x1,y1,x2,y2,w=3)=>`<path d="M${x1} ${y1}V${y2}" stroke="#111" stroke-width="${w}" fill="none"/>`;
  const symbols={lamp:'<circle cx="0" cy="0" r="15"/><path d="M-10 -10L10 10M10 -10L-10 10"/>',socket:'<path d="M-17 0Q0 -18 17 0V5H-17Z"/>',motor:'<circle cx="0" cy="0" r="16"/><text x="0" y="6" text-anchor="middle" font-size="15">M</text>',heater:'<rect x="-12" y="-16" width="24" height="32"/>',pump:'<circle cx="0" cy="0" r="16"/><path d="M-7 7L8 -8M-8 -8L8 8"/>',air:'<rect x="-15" y="-12" width="30" height="24"/><path d="M-9 0H9"/>',generic:'<rect x="-13" y="-13" width="26" height="26"/>'};
  const rows=circuits.map((c,i)=>{const y=305+i*rowH;const sym=symbols[c.symbol]||symbols.generic;return `<g><path d="M${190+i*0} ${y}V${y+25}" stroke="#111" stroke-width="2.5"/><path d="M175 ${y+27}l15 16m-15 -16l-8 0" stroke="#111" stroke-width="2" fill="none"/><path d="M190 ${y+44}V${y+58}" stroke="#111" stroke-width="2"/><g transform="translate(190 ${y+76})" stroke="#111" stroke-width="2.2" fill="none">${sym}</g><text x="225" y="${y+7}" font-size="17" font-weight="600">${esc(c.name)}</text><text x="225" y="${y+30}" font-size="14" fill="#555">ITM ${esc(c.breaker)} A · ${esc(c.section)} mm² · ID ${esc(c.protection)}</text><text x="225" y="${y+53}" font-size="13" fill="#555">${esc(c.description||SYMBOLS[c.symbol]||'Carga')} · ${fmt(c.dpmsVA)} VA</text></g>`}).join('');
  const yBus=270;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="#fff"/><style>text{font-family:Arial,sans-serif;fill:#222}.muted{fill:#666}</style><text x="36" y="42" font-size="25" font-weight="700">${esc(title)}</text><text x="36" y="70" font-size="15" class="muted">Cliente: ${esc(client.name||'—')} · Inmueble: ${esc(property.name||property.address||'—')}</text><text x="36" y="95" font-size="15" class="muted">Suministro: ${dpms.input.supply==='three'?'Trifásico':'Monofásico'} ${fmt(dpms.input.voltage)} V · DPMS ${fmt(dpms.result.totalVA)} VA · ${fmt(dpms.result.currentA)} A</text><path d="M560 115V145" stroke="#111" stroke-width="3"/><circle cx="560" cy="160" r="19" fill="none" stroke="#111" stroke-width="2.5"/><text x="560" y="166" font-size="14" text-anchor="middle">kWh</text><path d="M560 179V218" stroke="#111" stroke-width="3"/><path d="M548 200l24 24m-24 -24h-10" stroke="#111" stroke-width="2.5" fill="none"/><text x="590" y="207" font-size="15">Protección general ${esc(config.supplyProtection)} A</text><text x="590" y="230" font-size="14" class="muted">Alimentador ${esc(config.feederMaterial)} ${esc(config.feederSection)} mm² · ${esc(config.feederLength)} m · ${esc(config.feederInstallation||'Tendido no indicado')}</text><path d="M560 218V${yBus}H190V${yBus}" stroke="#111" stroke-width="4" fill="none"/><path d="M190 ${yBus}H190" stroke="#111"/><path d="M190 ${yBus}V${height-35}" stroke="#111" stroke-width="2" fill="none"/>${rows}<rect x="36" y="${height-100}" width="1048" height="72" rx="8" fill="#fff" stroke="#bbb"/><text x="54" y="${height-72}" font-size="15" font-weight="700">Protección diferencial: ${esc(config.mainIDCurrent)} A · Tipo ${esc(config.mainIDType)} · Sistema ${esc(config.earthSystem)}</text><text x="54" y="${height-48}" font-size="14" class="muted">PAT: ${esc(config.earthElectrodeType)} · ${esc(config.earthElectrodeCount)} electrodo(s) de ${esc(config.earthElectrodeLength)} m · Conductor PE ${esc(config.earthConductor)} mm² · RPAT ${esc(config.earthResistance||'No informada')} Ω</text><text x="36" y="${height-10}" font-size="12" class="muted">${esc(identity.tradeName||identity.name||'SIGESTEC')} · Esquema generado desde DPMS y datos complementarios</text></svg>`;
}

function latestPatMeasurement(records, jobId){
  return records.filter(r=>r.jobId===jobId&&r.type==='pat'&&r.status!=='draft'&&r.technical&&r.technical.earthResistance!==''&&r.technical.earthResistance!==undefined&&Number.isFinite(Number(r.technical.earthResistance)))
    .sort((a,b)=>(b.date||b.updatedAt||'').localeCompare(a.date||a.updatedAt||''))[0]||null;
}
export function buildEngineModel({job,client,property,dpms,config:rawConfig,pat,identity}){
  const config=migrateConfig(rawConfig);
  const phases=dpms.input?.supply==='three'?3:1;
  const num=v=>blank(v)?undefined:Number(v);
  const setIf=(o,k,v)=>{if(!blank(v))o[k]=typeof v==='string'&&/^-?\d+([.,]\d+)?$/.test(v.trim())?Number(v.replace(',','.')):v;};
  const guess=name=>/iug|ilumin/i.test(name)?'lamp':/tug|tomacorriente/i.test(name)?'socket':/motor|bomba|presur/i.test(name)?'motor':/aire|climat/i.test(name)?'air':/tue|resisten/i.test(name)?'heater':'generic';
  // Todos los circuitos de la configuración (los del DPMS y los agregados a mano).
  const circuitDetails=dpms.result?.circuitDetails||[];
  const list=config.circuits.length?config.circuits:circuitDetails.map((c,i)=>({id:`c${i}`,name:c.name,dpmsVA:c.dpmsVA||c.demandVA||0}));
  // v0.6.3: tableros agregados (2.º TS y subtableros). Sin `boards`, todo va al TS principal como antes.
  const R=resolveBoards(config);
  const circuitNodes=list.filter(c=>!c.hidden).map((c,i)=>{
    const name=c.label||c.name||`Circuito ${i+1}`;
    const va=Number(c.dpmsVA??0);
    const breaker={};setIf(breaker,'rating',c.breaker);setIf(breaker,'poles',c.poles||config.circuitPoles);setIf(breaker,'curve',c.curve||config.circuitCurve);setIf(breaker,'breaking',c.breaking||config.circuitBreaking);
    const cable={};setIf(cable,'section',c.section);
    if(config.feederMaterial)cable.material=config.feederMaterial==='Aluminio'?'Al':'Cu';
    const lines=[va?`${new Intl.NumberFormat('es-AR',{maximumFractionDigits:1}).format(va)} VA`:'',c.description&&c.description!==name&&c.description!==c.name?c.description:''].filter(Boolean);
    return {rcdId:c.rcdId||'',board:boardOfCircuit(R,config.rcds,c),node:{type:'circuit',id:c.id||`c${i}`,tag:name,breaker,cable,load:{symbol:c.symbol||guess(name),lines,va}}};
  });
  const rcdNode=(r,id)=>{const n={type:'rcd',id,tag:r.tag||'ID',kind:r.kind||'',delay:r.delay==='S'?'S':'instant',children:[]};setIf(n,'rating',r.rating);setIf(n,'sensitivity',r.sensitivity);setIf(n,'poles',r.poles);return n;};
  // Ramas de un tablero: sus ID (con sus circuitos), los circuitos pendientes, los «Sin ID» y los tableros que cuelgan de él.
  const branchesFor=bid=>{
    const out=[];
    for(const r of config.rcds){if(boardOfRcd(R,r)!==bid)continue;const n=rcdNode(r,r.id);n.children=circuitNodes.filter(x=>x.rcdId===r.id).map(x=>x.node);out.push(n);}
    const pending=circuitNodes.filter(x=>x.board===bid&&(x.rcdId===''||(x.rcdId!=='none'&&!config.rcds.some(r=>r.id===x.rcdId))));
    if(pending.length)out.push({type:'rcd',id:bid==='TS'?'rcd-pendiente':`rcd-pendiente-${bid}`,tag:'ID pendiente',children:pending.map(x=>x.node)});
    out.push(...circuitNodes.filter(x=>x.board===bid&&x.rcdId==='none').map(x=>x.node));
    if(bid!=='TS'&&R.tsParent===bid)out.push(tsDownstream);
    out.push(...R.childrenOf(bid).map(extraNode));
    return out;
  };
  const chainNode=k=>{const n={type:k.type,id:k.id,tag:k.tag||COMPONENT_TYPES[k.type]?.name||''};
    ['rating','poles','curve','breaking','kind','under','over','delay','spdType','inom','imax','up','backup','section','mode','interlock'].forEach(f=>setIf(n,f,k[f]));
    if(k.type==='spd'&&n.spdType!==undefined)n.spdType=String(k.spdType);
    if(k.type==='terminal'&&n.poles!==undefined)n.poles=String(k.poles);
    if(k.type==='transfer'){const g={tag:k.genTag||'Grupo electrógeno',breaker:{tag:'ITM grupo'},cable:{}};setIf(g,'kva',k.genKva);setIf(g,'voltage',k.genVoltage);setIf(g,'phases',k.genPhases);setIf(g,'fuel',k.genFuel);setIf(g.breaker,'rating',k.genBreaker);setIf(g.breaker,'poles',k.genPoles);setIf(g.breaker,'curve',k.genCurve);setIf(g.breaker,'breaking',k.genBreaking);setIf(g.cable,'section',k.genSection);n.generator=g;}
    return n;};
  // Encadena los componentes en serie y cuelga de la última los hijos indicados.
  const chain=(list,kids)=>{const valid=(list||[]).filter(k=>COMPONENT_TYPES[k.type]);if(!valid.length)return kids;const nodes=valid.map(chainNode);nodes.forEach((n,i)=>n.children=i<nodes.length-1?[nodes[i+1]]:kids);return [nodes[0]];};
  // Tablero agregado: [ITM de salida] → [ID de salida] → [alimentador] → tablero (con cabecera opcional ITM o seccionador).
  function extraNode(b){
    const parent=R.parentOf(b),pname=parent==='TP'?(config.mainBoard||'TP'):parent==='TS'?(config.subBoard||'TS'):(R.ids.get(parent)?.tag||'Tablero');
    const kids=branchesFor(b.id);
    const board={type:'board',id:b.id,tag:b.tag||'TS',title:BOARD_TITLES[boardKind(R,b)],pe:{}};
    const bb=[];if(b.barN==='yes')bb.push({kind:'N'});if(b.barPe==='yes'){const x={kind:'PE'};setIf(x,'section',config.earthConductor);bb.push(x);}if(bb.length)board.bars=bb;
    if(config.earthConductor)board.pe.section=Number(config.earthConductor);
    if(b.mainEnabled==='yes'){const m={type:'itm',id:`ITM-${b.id}`,tag:`ITM cabecera ${b.tag||''}`.trim(),role:'sectional',children:kids};setIf(m,'rating',b.mainRating);setIf(m,'poles',b.mainPoles);setIf(m,'curve',b.mainCurve);setIf(m,'breaking',b.mainBreaking);board.children=[m];}
    else if(b.mainEnabled==='switch'){const m={type:'switch',id:`SEC-${b.id}`,tag:'Seccionador de cabecera',kind:'seccionador',children:kids};setIf(m,'rating',b.mainRating);setIf(m,'poles',b.mainPoles);board.children=[m];}
    else board.children=kids;
    let node=board;
    if(!blank(b.feederSection)||!blank(b.feederLength)){
      const f={type:'feeder',id:`ALIM-${b.id}`,tag:`Alimentador ${pname}–${b.tag||'TS'}`};
      if(b.feederMaterial)f.material=b.feederMaterial;
      if(!blank(b.feederSection))f.section=Number(b.feederSection);
      if(!blank(b.feederLength))f.length=Number(b.feederLength);
      if(b.feederInstallation)f.installation=b.feederInstallation;
      f.conductors=phases===3?4:2;f.children=[node];node=f;
    }
    if(b.outRcd==='yes'){const r=rcdNode({tag:b.outRcdTag||`ID ${b.tag||'salida'}`,rating:b.outRcdRating,sensitivity:b.outRcdSensitivity,poles:b.outRcdPoles,kind:b.outRcdKind,delay:b.outRcdDelay},`ID-SAL-${b.id}`);r.children=[node];node=r;}
    if(!blank(b.outRating)){const m={type:'itm',id:`ITM-SAL-${b.id}`,tag:`Salida ${b.tag||''}`.trim(),role:'sectional',children:[node]};setIf(m,'rating',b.outRating);setIf(m,'poles',b.outPoles);setIf(m,'curve',b.outCurve);setIf(m,'breaking',b.outBreaking);node=m;}
    return node;
  }
  const branches=branchesFor('TS');
  let tsKids=branches;
  if(!blank(config.tsBusLabel)){const bus={type:'bus',id:'BUS-TS',tag:config.tsBusLabel,children:branches};setIf(bus,'rating',config.tsBusRating);tsKids=[bus];}
  tsKids=chain(config.tsChain,tsKids);
  const ts={type:'board',id:'TS',tag:config.subBoard||'TS',title:'Tablero seccional',pe:{}};
  const bars=[];if(config.tsBarN==='yes'){const b={kind:'N'};setIf(b,'rating',config.tsBusRating);bars.push(b);}if(config.tsBarPe==='yes'){const b={kind:'PE'};setIf(b,'section',config.earthConductor);bars.push(b);}if(bars.length)ts.bars=bars;
  if(config.earthConductor)ts.pe.section=Number(config.earthConductor);
  if(config.tsMainEnabled==='yes'){const m={type:'itm',id:'ITM-TS',tag:'ITM principal TS',role:'sectional',children:tsKids};setIf(m,'rating',config.tsMainRating);setIf(m,'poles',config.tsMainPoles);setIf(m,'curve',config.tsMainCurve);setIf(m,'breaking',config.tsMainBreaking);ts.children=[m];}
  else ts.children=tsKids;
  let downstream=ts;
  if(config.feederSection||config.feederLength){
    const feeder={type:'feeder',id:'ALIM-TP-TS',tag:R.tsParent==='TP'?'Alimentador TP–TS':`Alimentador ${R.ids.get(R.tsParent)?.tag||'TSG'}–${config.subBoard||'TS'}`};
    if(config.feederMaterial)feeder.material=config.feederMaterial;
    if(config.feederSection)feeder.section=Number(config.feederSection);
    if(config.feederLength)feeder.length=Number(config.feederLength);
    if(config.feederInstallation)feeder.installation=config.feederInstallation;
    feeder.conductors=phases===3?4:2;feeder.children=[ts];downstream=feeder;
  }
  // v0.6.3: si el TS principal sale de un TSG u otro tablero, puede llevar su ITM de salida en ese tablero.
  if(R.tsParent!=='TP'&&!blank(config.tsOutRating)){const m={type:'itm',id:'ITM-SAL-TS',tag:`Salida ${config.subBoard||'TS'}`,role:'sectional',children:[downstream]};setIf(m,'rating',config.tsOutRating);setIf(m,'poles',config.tsOutPoles);setIf(m,'curve',config.tsOutCurve);setIf(m,'breaking',config.tsOutBreaking);downstream=m;}
  const tsDownstream=downstream;
  const tpMain=R.tsParent==='TP'?[downstream]:[];
  const tp={type:'board',id:'TP',tag:config.mainBoard||'TP',title:'Tablero principal',pe:{}};
  if(config.earthConductor)tp.pe.section=Number(config.earthConductor);
  const tpExtras=R.childrenOf('TP').map(b=>({direct:b.feed==='direct',node:extraNode(b)}));
  if(config.tpRcdEnabled==='yes'){const r=rcdNode({tag:config.tpRcdTag||'ID TP',rating:config.tpRcdRating,sensitivity:config.tpRcdSensitivity,poles:config.tpRcdPoles,kind:config.tpRcdKind,delay:config.tpRcdDelay},'RCD-TP');r.children=[...tpMain,...tpExtras.filter(x=>!x.direct).map(x=>x.node)];tp.children=chain(config.tpChain,[r,...tpExtras.filter(x=>x.direct).map(x=>x.node)]);}
  else tp.children=chain(config.tpChain,[...tpMain,...tpExtras.map(x=>x.node)]);
  const general={type:'itm',id:'ITM-GENERAL',tag:'Protección general',role:'general'};
  setIf(general,'rating',config.supplyProtection);setIf(general,'poles',config.generalPoles);setIf(general,'curve',config.generalCurve);setIf(general,'breaking',config.generalBreaking);
  general.children=[tp];
  const resistance=pat?{status:'measured',value:Number(pat.technical.earthResistance),date:pat.date||''}:{status:'none'};
  const electrode={};
  const patTech=pat?.technical||{};
  const electrodeType=patTech.electrodeType||config.earthElectrodeType;
  const electrodeCount=patTech.electrodeCount||config.earthElectrodeCount;
  const electrodeLength=patTech.electrodeLength||config.earthElectrodeLength;
  if(electrodeType)electrode.type=electrodeType;
  if(electrodeCount)electrode.count=Number(electrodeCount);
  if(electrodeLength)electrode.length=String(electrodeLength);
  const earthing={electrode,conductor:{},resistance};
  if(config.earthConductor)earthing.conductor.section=Number(config.earthConductor);
  const model={schemaVersion:1,configVersion:2,project:{code:job.code||'',title:job.name||'Proyecto eléctrico',client:client.type==='company'?(client.legalName||client.tradeName||'Empresa'):[client.firstName,client.lastName].filter(Boolean).join(' ')||client.name||'',property:property.name||property.address||'',job:job.type||'',professional:identity?.name||identity?.tradeName||'',date:new Date().toLocaleDateString('es-AR'),extra:[{label:'DPMS',value:`${new Intl.NumberFormat('es-AR',{maximumFractionDigits:1}).format(dpms.result?.totalVA||0)} VA · ${new Intl.NumberFormat('es-AR',{maximumFractionDigits:1}).format(dpms.result?.currentA||0)} A`}]},supply:{phases,voltage:Number(dpms.input?.voltage)|| (phases===3?380:220),system:config.earthSystem||'',origin:'Acometida',meter:true},earthing,verification:{validated:false},source:{dpmsId:dpms.id,updatedAt:dpms.updatedAt||dpms.createdAt||'',hash:dpmsHashOf(dpms)},tree:general};
  return model;
}

export async function renderUnifilar(root,goBack){
  const [jobs,clients,properties,calculations,settings,settingRecords,measurements,savedConfigs]=await Promise.all([all('jobs'),all('clients'),all('properties'),all('dpms_calculations'),get('settings','identity'),all('settings'),all('measurements'),all('unifilar_configs')]);
  const savedMap=new Map(savedConfigs.map(x=>[x.id,x]));
  const jobMap=new Map(jobs.map(x=>[x.id,x])),clientMap=new Map(clients.map(x=>[x.id,x])),propertyMap=new Map(properties.map(x=>[x.id,x]));
  const pairs=calculations.filter(x=>x.result&&x.input).map(d=>({dpms:d,job:jobMap.get(d.jobId)})).filter(x=>x.job);
  root.innerHTML=`<div class="page-heading"><div><p class="eyebrow">OPERACIONES TÉCNICAS · ELECTRICIDAD</p><h1>Generador de esquemas unifilares</h1><p class="muted">Parte de un DPMS guardado y completa los datos de distribución y PAT que no están incluidos en el cálculo.</p></div><button class="secondary" id="unifilar-back">← Operaciones técnicas</button></div><section class="panel"><div class="form-grid"><label>Trabajo y cálculo DPMS<select id="unifilar-source"><option value="">Seleccionar cálculo guardado…</option>${pairs.map(({dpms,job})=>`<option value="${esc(dpms.id)}">${esc(job.code||job.name)} · ${esc(dpms.propertySnapshot?.name||'Inmueble')} · ${fmt(dpms.result.totalVA)} VA · ${new Date(dpms.updatedAt||dpms.createdAt).toLocaleDateString('es-AR')}${savedMap.has(dpms.id)?` · ${STATUS_TEXT[unifilarStatus(savedMap.get(dpms.id))]}`:''}</option>`).join('')}</select></label></div><div id="unifilar-editor"><p class="muted">Seleccioná un cálculo DPMS para comenzar.</p></div></section>`;
  root.querySelector('#unifilar-back').onclick=goBack;
  const source=root.querySelector('#unifilar-source'),editor=root.querySelector('#unifilar-editor');
  source.addEventListener('change',()=>paint(source.value));
  async function paint(id,override=null){
    const dpms=pairs.find(x=>x.dpms.id===id)?.dpms;if(!dpms){editor.innerHTML='<p class="muted">Seleccioná un cálculo DPMS para comenzar.</p>';return;}
    const {job}=pairs.find(x=>x.dpms.id===id),client=clientMap.get(job.clientId)||{},property=propertyMap.get(dpms.propertyId||job.propertyId)||dpms.propertySnapshot||{};
    const saved=await get('unifilar_configs',id);const autosave=override?null:(await get('settings',autosaveKey(id)))?.value||null;
    let config=migrateConfig(override||saved?.config||{});
    const patRecord=latestPatMeasurement(measurements,job.id);
    if(patRecord){config.earthResistance=String(patRecord.technical.earthResistance);config.earthMeasurementDate=patRecord.date||'';config.earthElectrodeType=config.earthElectrodeType||normalizeElectrodeType(patRecord.technical.electrodeType);config.earthElectrodeCount=patRecord.technical.electrodeCount||config.earthElectrodeCount;config.earthElectrodeLength=patRecord.technical.electrodeLength||config.earthElectrodeLength;}
    // Recupera TP–TS del registro vinculado a este DPMS sin sobrescribir datos manuales.
    config=resolveFeederData(config,settingRecords,job.id,dpms.id);
    const generated=(dpms.result.circuitDetails||[]).map((c,i)=>({id:`c${i}`,name:c.name,description:c.name,dpmsVA:c.dpmsVA||c.demandVA||0,breaker:'',section:'',rcdId:'',symbol:/iug|ilumin/i.test(c.name)?'lamp':/tug|tomacorriente/i.test(c.name)?'socket':/motor|bomba|presur/i.test(c.name)?'motor':/aire|climat/i.test(c.name)?'air':/tue|resisten/i.test(c.name)?'heater':'generic'}));
    const savedCircuits=config.circuits||[];config.circuits=mergeCircuits(generated,savedCircuits);
    const stale=override?{changed:false}:dpmsChanges(saved,dpms);
    editor.innerHTML=`<div class="unifilar-draft-bar" id="unifilar-draft-bar" aria-live="polite"><p id="unifilar-status"></p></div><div class="section-title"><div><h2>Tablero principal (TP)</h2><p class="muted">Los datos del DPMS se importan automáticamente. Completá las protecciones del tablero. El diferencial del TP es opcional.</p></div></div><div class="form-grid"><label>Nombre del tablero principal<input data-field="mainBoard" value="${esc(config.mainBoard)}"></label><label>Protección general · In (A)<input data-field="supplyProtection" type="number" min="1" value="${esc(config.supplyProtection)}"></label><label>Polos<select data-field="generalPoles">${opts(POLES,config.generalPoles)}</select></label><label>Curva<select data-field="generalCurve">${opts(CURVES,config.generalCurve)}</select></label><label>Poder de corte<select data-field="generalBreaking">${opts(BREAKING,config.generalBreaking)}</select></label><label>Diferencial en el TP<select data-field="tpRcdEnabled" data-toggle="tp-rcd"><option value="" ${config.tpRcdEnabled==='yes'?'':'selected'}>No</option><option value="yes" ${config.tpRcdEnabled==='yes'?'selected':''}>Sí</option></select></label></div>
<fieldset class="unifilar-group" data-group="tp-rcd" ${config.tpRcdEnabled==='yes'?'':'hidden'}><legend>Diferencial del TP</legend><div class="form-grid"><label>Identificación<input data-field="tpRcdTag" value="${esc(config.tpRcdTag)}"></label><label>Corriente nominal · In (A)<input data-field="tpRcdRating" type="number" min="1" value="${esc(config.tpRcdRating)}"></label><label>Sensibilidad · IΔn (mA)<select data-field="tpRcdSensitivity">${opts(SENS,config.tpRcdSensitivity)}</select></label><label>Polos<select data-field="tpRcdPoles">${opts(POLES,config.tpRcdPoles)}</select></label><label>Tipo<select data-field="tpRcdKind">${opts(KINDS,config.tpRcdKind)}</select></label><label>Temporización<select data-field="tpRcdDelay">${opts(DELAYS,config.tpRcdDelay,null)}</select></label></div></fieldset>
${compSection('tp',`Componentes adicionales del ${config.mainBoard||'TP'}`,config.tpChain,'En el orden en que están conectados, entre la protección general y la salida al TS. Ejemplo: DPS, seccionador, transferencia con grupo electrógeno.')}
<div class="section-title"><div><h2>Alimentador ${esc(resolveBoards(config).tsParent==='TP'?(config.mainBoard||'TP'):(resolveBoards(config).ids.get(resolveBoards(config).tsParent)?.tag||'TSG'))}–${esc(config.subBoard||'TS')}</h2></div></div><div class="form-grid"><label>Material alimentador<select data-field="feederMaterial"><option ${config.feederMaterial==='Cobre'?'selected':''}>Cobre</option><option ${config.feederMaterial==='Aluminio'?'selected':''}>Aluminio</option></select></label><label>Sección alimentador TP–TS (mm²)<input data-field="feederSection" type="number" min="0.1" step="0.1" value="${esc(config.feederSection)}"></label><label>Tipo de tendido<select data-field="feederInstallation"><option value="">Seleccionar…</option><option value="Aéreo" ${config.feederInstallation==='Aéreo'?'selected':''}>Aéreo</option><option value="Subterráneo" ${config.feederInstallation==='Subterráneo'?'selected':''}>Subterráneo</option></select></label><label>Longitud TP–TS (m)<input data-field="feederLength" type="number" min="0.1" step="0.1" value="${esc(config.feederLength)}"></label></div>
<div class="section-title"><div><h2>Tablero seccional (TS)</h2></div></div><div class="form-grid"><label>Nombre del tablero seccional<input data-field="subBoard" value="${esc(config.subBoard)}"></label><label>ITM principal del TS<select data-field="tsMainEnabled" data-toggle="ts-main"><option value="" ${config.tsMainEnabled==='yes'?'':'selected'}>No</option><option value="yes" ${config.tsMainEnabled==='yes'?'selected':''}>Sí</option></select></label></div>
<fieldset class="unifilar-group" data-group="ts-main" ${config.tsMainEnabled==='yes'?'':'hidden'}><legend>ITM principal del TS</legend><div class="form-grid"><label>In (A)<input data-field="tsMainRating" type="number" min="1" value="${esc(config.tsMainRating)}"></label><label>Polos<select data-field="tsMainPoles">${opts(POLES,config.tsMainPoles)}</select></label><label>Curva<select data-field="tsMainCurve">${opts(CURVES,config.tsMainCurve)}</select></label><label>Poder de corte<select data-field="tsMainBreaking">${opts(BREAKING,config.tsMainBreaking)}</select></label></div></fieldset>
${compSection('ts',`Componentes adicionales del ${config.subBoard||'TS'}`,config.tsChain,'En el orden en que están conectados, después del ITM principal del TS y antes de la barra y los diferenciales. Ejemplo: protector de tensión, transferencia red/grupo, bornera bipolar.')}
<div class="section-title"><div><h2>Barras del ${esc(config.subBoard||'TS')}</h2><p class="muted">Opcional. Si le ponés nombre, la barra de distribución se rotula en el esquema; las barras de neutro y de tierra se dibujan al pie del tablero.</p></div></div><div class="form-grid"><label>Barra de distribución · identificación<input data-field="tsBusLabel" placeholder="Ej.: Barra L+N" value="${esc(config.tsBusLabel)}"></label><label>Barra · corriente nominal (A)<input data-field="tsBusRating" type="number" min="0" value="${esc(config.tsBusRating)}"></label><label>Barra de neutro<select data-field="tsBarN"><option value="" ${config.tsBarN==='yes'?'':'selected'}>No dibujar</option><option value="yes" ${config.tsBarN==='yes'?'selected':''}>Dibujar</option></select></label><label>Barra de tierra (PE)<select data-field="tsBarPe"><option value="" ${config.tsBarPe==='yes'?'':'selected'}>No dibujar</option><option value="yes" ${config.tsBarPe==='yes'?'selected':''}>Dibujar</option></select></label></div>
${boardsSection(config)}
<div class="section-title"><div><h2>Interruptores diferenciales${extraBoards(config).length?'':' del TS'}</h2><p class="muted">Agregá todos los que tenga el tablero. La corriente nominal In (A) y la sensibilidad IΔn (mA) son datos distintos.</p></div><button type="button" class="secondary" id="unifilar-add-rcd">＋ Agregar diferencial</button></div>
<div class="unifilar-rcds">${config.rcds.length?config.rcds.map((r,i)=>`<article class="panel" data-rcd="${i}"><div class="section-title"><h3>${esc(r.tag||`ID ${i+1}`)}</h3><div class="row-actions"><button type="button" class="secondary" data-move-rcd="${i}" data-dir="-1" ${i?'':'disabled'} aria-label="Subir">↑</button><button type="button" class="secondary" data-move-rcd="${i}" data-dir="1" ${i<config.rcds.length-1?'':'disabled'} aria-label="Bajar">↓</button><button type="button" class="danger" data-remove-rcd="${i}">Quitar</button></div></div>${r.migrated?'<p class="warning">Creado desde la versión anterior del unifilar: revisá In, IΔn (antes fija en 30 mA), polos y tipo.</p>':''}<div class="form-grid"><label>Identificación<input data-rfield="tag" value="${esc(r.tag)}"></label><label>Corriente nominal · In (A)<input data-rfield="rating" type="number" min="1" value="${esc(r.rating)}"></label><label>Sensibilidad · IΔn (mA)<select data-rfield="sensitivity">${opts(SENS,r.sensitivity)}</select></label><label>Polos<select data-rfield="poles">${opts(POLES,r.poles)}</select></label><label>Tipo<select data-rfield="kind">${opts(KINDS,r.kind)}</select></label><label>Temporización<select data-rfield="delay">${opts(DELAYS,r.delay,null)}</select></label>${extraBoards(config).length?boardChoice(config,r.boardId,'data-rfield="boardId"','Tablero donde está'):''}</div><p class="muted">Circuitos asociados: ${esc(config.circuits.filter(c=>!c.hidden&&c.rcdId===r.id).map(c=>c.label||c.name).join(', ')||'ninguno')}</p></article>`).join(''):'<p class="muted">Todavía no hay diferenciales. Agregá uno por cada ID del tablero.</p>'}</div>
<div class="section-title"><div><h2>Puesta a tierra (PAT)</h2><p class="muted">Los datos de la medición se recuperan del historial PAT asociado al trabajo; verificá que correspondan a esta instalación.</p></div></div><div class="form-grid"><label>Esquema de conexión<select data-field="earthSystem"><option value="TT" ${config.earthSystem==='TT'?'selected':''}>TT</option><option value="TN-S" ${config.earthSystem==='TN-S'?'selected':''}>TN-S</option><option value="TN-C-S" ${config.earthSystem==='TN-C-S'?'selected':''}>TN-C-S</option><option value="IT" ${config.earthSystem==='IT'?'selected':''}>IT</option></select></label><label>Sección conductor PE (mm²)<input data-field="earthConductor" type="number" min="0.1" step="0.1" value="${esc(config.earthConductor)}"></label><label>Tipo de electrodo<select data-field="earthElectrodeType"><option value="">Seleccionar…</option><option ${config.earthElectrodeType==='Jabalina'?'selected':''}>Jabalina</option><option ${config.earthElectrodeType==='Anillo'?'selected':''}>Anillo</option><option ${config.earthElectrodeType==='Malla'?'selected':''}>Malla</option><option ${config.earthElectrodeType==='Fundación'?'selected':''}>Fundación</option><option ${config.earthElectrodeType==='Otro'?'selected':''}>Otro</option></select></label><label>Longitud electrodo (m)<input data-field="earthElectrodeLength" type="number" min="0.1" step="0.1" value="${esc(config.earthElectrodeLength)}"></label><label>Cantidad de electrodos<input data-field="earthElectrodeCount" type="number" min="1" step="1" value="${esc(config.earthElectrodeCount)}"></label><label>Resistencia medida RPAT (Ω)<input data-field="earthResistance" type="number" min="0" step="0.1" value="${esc(config.earthResistance)}"></label><label>Fecha de medición<input data-field="earthMeasurementDate" type="date" value="${esc(config.earthMeasurementDate)}"></label></div><div class="section-title"><div><h2>Distribución de circuitos</h2><p class="muted">Cada circuito importado del DPMS requiere protección, sección, diferencial y símbolo. Polos, curva y poder de corte pueden cargarse una vez para todos y cambiarse en cada circuito.</p></div><div class="row-actions"><button type="button" class="primary" id="unifilar-propose">Proponer distribución</button><button type="button" class="secondary" id="unifilar-add-circuit">＋ Agregar circuito / carga</button></div></div><p class="muted">La propuesta parte del DPMS: completa térmicas y secciones vacías según el tipo de circuito y arma los diferenciales. Después podés dividir, renombrar, agregar o reasignar lo que quieras.</p>
<div class="form-grid"><label>Térmicas por ID (máximo)<input data-field="maxPerRcd" type="number" min="1" max="12" value="${esc(config.maxPerRcd)}"></label><label>Cargas inductivas por ID (máximo)<input data-field="maxInductivePerRcd" type="number" min="1" max="12" value="${esc(config.maxInductivePerRcd)}"></label><label>Polos de los ITM (todos)<select data-field="circuitPoles">${opts(POLES,config.circuitPoles)}</select></label><label>Curva de los ITM (todos)<select data-field="circuitCurve">${opts(CURVES,config.circuitCurve)}</select></label><label>Poder de corte (todos)<select data-field="circuitBreaking">${opts(BREAKING,config.circuitBreaking)}</select></label></div>
<div class="unifilar-circuits">${config.circuits.map((c,i)=>c.hidden?`<article class="panel unifilar-split-origin" data-circuit="${i}"><div class="section-title"><div><strong>${esc(c.label||c.name)}</strong><p class="muted">Circuito del DPMS (${fmt(c.dpmsVA)} VA) dividido en ${config.circuits.filter(x=>x.custom&&x.origin===c.name).length} circuitos del tablero.</p></div><button type="button" class="secondary" data-unsplit="${i}">Volver a unir</button></div></article>`:`<article class="panel" data-circuit="${i}"><div class="section-title"><h3>${esc(c.label||c.name)}</h3><div class="row-actions">${c.custom?'':`<button type="button" class="secondary" data-split="${i}">Dividir</button>`}${c.custom?`<button type="button" class="danger" data-remove-circuit="${i}">Quitar</button>`:''}</div></div><p class="muted">${c.custom?(c.origin?`Parte de «${esc(c.origin)}» · ${fmt(c.dpmsVA)} VA (parte proporcional)`:'Circuito agregado a mano'):`Circuito del DPMS: ${esc(c.name)} · ${fmt(c.dpmsVA)} VA`}${isInductive(c)?' · carga inductiva':''}</p><div class="form-grid">${c.custom?`<label>Nombre en el tablero<input data-cfield="name" value="${esc(c.name)}"></label>`:`<label>Nombre en el tablero<input data-cfield="label" placeholder="${esc(c.name)}" value="${esc(c.label||'')}"></label>`}<label>Interruptor termomagnético · In (A)<input data-cfield="breaker" type="number" min="1" value="${esc(c.breaker)}"></label><label>Polos<select data-cfield="poles">${opts(POLES,c.poles,'Como todos')}</select></label><label>Curva<select data-cfield="curve">${opts(CURVES,c.curve,'Como todos')}</select></label><label>Poder de corte<select data-cfield="breaking">${opts(BREAKING,c.breaking,'Como todos')}</select></label><label>Sección (mm²)<input data-cfield="section" type="number" min="0.1" step="0.1" value="${esc(c.section)}"></label><label>Interruptor diferencial<select data-cfield="rcdId"><option value="">Seleccionar…</option>${config.rcds.map(r=>`<option value="${esc(r.id)}" ${c.rcdId===r.id?'selected':''}>${esc(r.tag)}${extraBoards(config).length&&r.boardId&&extraBoards(config).some(b=>b.id===r.boardId)?` · ${esc(extraBoards(config).find(b=>b.id===r.boardId).tag||'')}`:''}</option>`).join('')}<option value="none" ${c.rcdId==='none'?'selected':''}>Sin ID (justificar)</option></select></label>${extraBoards(config).length?boardChoice(config,c.boardId,'data-cfield="boardId"','Tablero (si no tiene ID)'):''}<label>Símbolo / carga<select data-cfield="symbol">${Object.entries(SYMBOLS).map(([k,v])=>`<option value="${k}" ${c.symbol===k?'selected':''}>${v}</option>`).join('')}</select></label><label>Descripción específica<input data-cfield="description" value="${esc(c.description)}"></label></div></article>`).join('')}</div><div class="unifilar-validation" id="unifilar-validation" aria-live="polite"></div><div class="modal-actions"><button class="primary" id="unifilar-save">Guardar y continuar</button><button class="secondary" id="unifilar-discard">Salir sin guardar</button>${saved?'<button class="danger" id="unifilar-delete">Eliminar</button><button class="danger" id="unifilar-purge">Eliminar definitivamente</button>':''}<button class="primary" id="unifilar-generate" disabled>Generar esquema SVG</button></div><div id="unifilar-output"></div>`;
    const read=()=>{const next={...config,configVersion:2};editor.querySelectorAll('[data-field]').forEach(el=>next[el.dataset.field]=el.value);next.rcds=config.rcds.map((r,i)=>{const card=editor.querySelector(`[data-rcd="${i}"]`),out={...r};card?.querySelectorAll('[data-rfield]').forEach(el=>out[el.dataset.rfield]=el.value);return out;});['tp','ts'].forEach(b=>{next[b+'Chain']=(config[b+'Chain']||[]).map((k,i)=>{const card=editor.querySelector(`[data-chain="${b}"][data-comp="${i}"]`),out={...k};card?.querySelectorAll('[data-kfield]').forEach(el=>out[el.dataset.kfield]=el.value);return out;});});if(Array.isArray(config.boards))next.boards=config.boards.map((b,i)=>{const card=editor.querySelector(`[data-board="${i}"]`),out={...b};card?.querySelectorAll('[data-bfield]').forEach(el=>out[el.dataset.bfield]=el.value);return out;});next.circuits=config.circuits.map((c,i)=>{const card=editor.querySelector(`[data-circuit="${i}"]`),out={...c};card.querySelectorAll('[data-cfield]').forEach(el=>out[el.dataset.cfield]=el.value);return out;});return next;};
    const validation=()=>{const result=validateUnifilar(read(),dpms);const box=editor.querySelector('#unifilar-validation');box.innerHTML=`<h3>${result.valid?'Validación aprobada':'No se puede generar el esquema'}</h3>${result.errors.length?`<ul class="error-list">${result.errors.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:'<p class="success">Los datos complementarios requeridos por el formulario están completos. El motor evaluará la coherencia y los pendientes del esquema.</p>'}${result.warnings.length?`<ul class="warning-list">${result.warnings.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:''}${result.aea?.length?`<details class="unifilar-aea" open><summary>Revisión según AEA 90364 · ${result.aea.length} ${result.aea.length===1?'aviso':'avisos'}</summary><p class="muted">Orientativa: señala lo que conviene revisar, con la cláusula de la norma. No bloquea el guardado, no cambia el esquema y no declara cumplimiento.</p><ul class="warning-list">${result.aea.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></details>`:''}`;editor.querySelector('#unifilar-generate').disabled=!result.valid;return result;};
    editor.querySelectorAll('input,select').forEach(el=>el.addEventListener('input',validation));
    editor.querySelector('[data-field="feederMaterial"]').addEventListener('change',e=>{
      if(!feederRecordForMaterial())return;
      const record=feederRecordForMaterial(),key=e.target.value==='Aluminio'?'al':'cu',section=record.result?.[key]?.section;
      if(section)editor.querySelector('[data-field="feederSection"]').value=section;
      validation();
    });
    function feederRecordForMaterial(){return (settingRecords.find(x=>x.key===`voltage-drop:${job.id}`)?.value||[]).find(x=>x.result?.dpms?.recordId===dpms.id)||null;}

    // Agregar circuito ya NO guarda solo: queda como cambio sin guardar (y en la copia de respaldo).
    editor.querySelector('#unifilar-add-circuit').onclick=async()=>{const next=read();next.circuits.push({id:uid(),name:`Circuito adicional ${next.circuits.filter(x=>x.custom).length+1}`,description:'',dpmsVA:0,breaker:'',section:'',protection:'',symbol:'generic',custom:true});await writeAutosave(next);paint(id,next);};
    // Tableros editables (Cambio 108 parte 4): cada cambio de estructura queda como cambio sin guardar.
    const restructure=async fn=>{const next=read();fn(next);await writeAutosave(next);paint(id,next);};
    // v0.6.3: tableros agregados.
    editor.querySelector('#unifilar-add-tsg').onclick=()=>restructure(next=>{const b={...newBoard(2,'TP'),tag:extraBoards(next).some(x=>x.tag==='TSG')?`TSG ${extraBoards(next).length+1}`:'TSG',kind:'TSG'};next.boards=[...extraBoards(next),b];});
    editor.querySelector('#unifilar-add-board').onclick=()=>restructure(next=>{const list=extraBoards(next),tsg=list.find(x=>x.kind==='TSG');const b=newBoard(list.filter(x=>x.kind!=='TSG').length+2,tsg?tsg.id:'TP');next.boards=[...list,b];});
    editor.querySelectorAll('[data-remove-board]').forEach(btn=>btn.onclick=()=>{const i=Number(btn.dataset.removeBoard),b=config.boards[i];if(!confirm(`¿Quitar ${b.tag||'este tablero'}? Sus diferenciales y circuitos pasan al ${config.subBoard||'TS'} principal y los tableros que salían de él pasan a salir de donde salía este.`))return;restructure(next=>{const cur=next.boards[i],up=cur.parent;next.boards=next.boards.filter((_,k)=>k!==i).map(x=>x.parent===cur.id?{...x,parent:up}:x);if(next.tsParent===cur.id)next.tsParent=up==='TS'?'TP':up;next.rcds=next.rcds.map(r=>r.boardId===cur.id?{...r,boardId:''}:r);next.circuits=next.circuits.map(c=>c.boardId===cur.id?{...c,boardId:''}:c);});});
    // Cambiar el padre, el tipo o el lugar del TS principal reordena el formulario.
    editor.querySelectorAll('[data-bfield="parent"],[data-bfield="kind"],[data-field="tsParent"],[data-bfield="tag"]').forEach(el=>el.addEventListener('change',()=>restructure(()=>{})));
    editor.querySelectorAll('[data-btoggle]').forEach(sel=>sel.addEventListener('change',()=>{const g=editor.querySelector(`[data-bgroup="${sel.dataset.btoggle}"]`);if(g)g.hidden=sel.value!=='yes';}));
    editor.querySelector('#unifilar-add-rcd').onclick=()=>restructure(next=>{next.rcds=[...next.rcds,newRcd(next.rcds.length+1)];});
    editor.querySelectorAll('[data-remove-rcd]').forEach(b=>b.onclick=()=>{const i=Number(b.dataset.removeRcd);const r=config.rcds[i];const n=read().circuits.filter(c=>c.rcdId===r.id).length;if(n&&!confirm(`${r.tag||'Este diferencial'} protege ${n} circuito(s). Si lo quitás, esos circuitos quedan sin asignar. ¿Quitarlo?`))return;restructure(next=>{next.rcds=next.rcds.filter((_,k)=>k!==i);next.circuits=next.circuits.map(c=>c.rcdId===r.id?{...c,rcdId:''}:c);});});
    editor.querySelectorAll('[data-move-rcd]').forEach(b=>b.onclick=()=>restructure(next=>{const i=Number(b.dataset.moveRcd),j=i+Number(b.dataset.dir);if(j<0||j>=next.rcds.length)return;const list=[...next.rcds];[list[i],list[j]]=[list[j],list[i]];next.rcds=list;}));
    editor.querySelectorAll('[data-add-comp]').forEach(b=>b.onclick=()=>{const board=b.dataset.addComp,type=editor.querySelector(`#unifilar-comp-type-${board}`).value;restructure(next=>{next[board+'Chain']=[...next[board+'Chain'],newComponent(type)];});});
    editor.querySelectorAll('[data-remove-comp]').forEach(b=>b.onclick=()=>{const [board,i]=b.dataset.removeComp.split(':');const k=config[board+'Chain'][Number(i)];if(!confirm(`¿Quitar «${k?.tag||'este componente'}» del esquema?`))return;restructure(next=>{next[board+'Chain']=next[board+'Chain'].filter((_,j)=>j!==Number(i));});});
    editor.querySelectorAll('[data-move-comp]').forEach(b=>b.onclick=()=>restructure(next=>{const [board,s]=b.dataset.moveComp.split(':'),i=Number(s),j=i+Number(b.dataset.dir),list=[...next[board+'Chain']];if(j<0||j>=list.length)return;[list[i],list[j]]=[list[j],list[i]];next[board+'Chain']=list;}));
    editor.querySelectorAll('[data-remove-circuit]').forEach(b=>b.onclick=()=>{const i=Number(b.dataset.removeCircuit);if(!confirm(`¿Quitar «${config.circuits[i]?.name||'este circuito'}» del esquema?`))return;restructure(next=>{next.circuits=next.circuits.filter((_,k)=>k!==i);});});
    editor.querySelectorAll('[data-split]').forEach(b=>b.onclick=()=>{const i=Number(b.dataset.split);const c=config.circuits[i];const n=Number(prompt(`¿En cuántos circuitos del tablero querés dividir «${c.label||c.name}»? (2 a 12)\nEjemplo: IUG en 2 interiores y 1 exterior = 3.`,'2'));if(!(n>=2&&n<=12))return;const next=splitCircuit(read(),i,n);writeAutosave(next).then(()=>paint(id,next));});
    editor.querySelectorAll('[data-unsplit]').forEach(b=>b.onclick=()=>{const i=Number(b.dataset.unsplit);if(!confirm('¿Volver a unir? Se quitan los circuitos en que se dividió y vuelve el circuito original del DPMS.'))return;const next=unsplitCircuit(read(),i);writeAutosave(next).then(()=>paint(id,next));});
    editor.querySelector('#unifilar-propose').onclick=()=>{const cur=read();if(cur.rcds.length&&!confirm(`La propuesta completa térmicas y secciones vacías y REEMPLAZA los diferenciales y sus asignaciones. Lo que ya cargaste en térmicas y secciones se respeta.${extraBoards(cur).length?` Los diferenciales propuestos quedan todos en el ${cur.subBoard||'TS'} principal: después pasá a cada tablero los que correspondan.`:''} ¿Continuar?`))return;const next=proposeDistribution(cur,{voltage:Number(dpms.input?.voltage)||220,phases:dpms.input?.supply==='three'?3:1});writeAutosave(next).then(()=>paint(id,next));};
    editor.querySelectorAll('[data-toggle]').forEach(sel=>sel.addEventListener('change',()=>{const g=editor.querySelector(`[data-group="${sel.dataset.toggle}"]`);if(g)g.hidden=sel.value!=='yes';}));
    if(stale.changed){
      editor.querySelector('#unifilar-draft-bar').insertAdjacentHTML('beforeend',`<div class="warning" id="unifilar-stale"><p><strong>El cálculo DPMS cambió después de guardar este unifilar.</strong> El esquema puede estar desactualizado.${stale.added.length?` Circuitos nuevos: ${esc(stale.added.join(', '))}.`:''}${stale.removed.length?` Ya no están en el DPMS: ${esc(stale.removed.join(', '))}.`:''} Tus datos personalizados (protecciones, secciones, diferenciales y circuitos agregados) se conservan; no se cambió nada solo.</p><button type="button" class="primary" id="unifilar-stale-update">Actualizar conservando lo personalizado</button></div>`);
      editor.querySelector('#unifilar-stale-update').onclick=()=>editor.querySelector('#unifilar-save').click();
    }
    editor.dataset.unifilarId=id;
    let lastSaved=saved;
    // Cambios sin guardar = el formulario difiere de como se abrió (si se abrió con cambios recuperados, ya hay cambios).
    let baseline=override?null:stableHash(read());
    const dirty=()=>baseline===null||stableHash(read())!==baseline;
    async function writeAutosave(cfg){await put('settings',{key:autosaveKey(id),value:{savedAt:new Date().toISOString(),dpmsId:id,jobId:job.id,config:cfg}});}
    let autosaveTimer=null;
    const scheduleAutosave=()=>{clearTimeout(autosaveTimer);autosaveTimer=setTimeout(()=>{if(!editor.isConnected||editor.dataset.unifilarId!==id||!editor.querySelector('#unifilar-save'))return;writeAutosave(read()).then(paintBar).catch(()=>{});},700);};
    function paintBar(){
      const bar=editor.querySelector('#unifilar-status');if(!bar)return;
      const st=unifilarStatus(lastSaved);
      const head=`<strong>${STATUS_TEXT[st]}</strong>${lastSaved?.updatedAt?` · último guardado: ${esc(when(lastSaved.updatedAt))}`:''}${st==='draft'?' · incompleto: podés seguir después o eliminarlo':''}`;
      bar.className=st==='final'?'success':'muted';bar.innerHTML=head;
    }
    paintBar();
    // Reabrir: hay cambios sin guardar de una sesión anterior → continuar o descartar.
    if(autosave&&!sameConfig(autosave.config,saved?.config)){
      editor.querySelector('#unifilar-draft-bar').insertAdjacentHTML('beforeend',`<div class="warning" id="unifilar-recover"><p>Hay cambios sin guardar del ${esc(when(autosave.savedAt))}.</p><button type="button" class="primary" id="unifilar-recover-continue">Continuar con esos cambios</button> <button type="button" class="secondary" id="unifilar-recover-discard">Descartarlos</button></div>`);
      editor.querySelector('#unifilar-recover-continue').onclick=()=>paint(id,autosave.config);
      editor.querySelector('#unifilar-recover-discard').onclick=async()=>{await remove('settings',autosaveKey(id));paint(id);};
    } else if(!override&&unifilarStatus(saved)==='draft'){
      editor.querySelector('#unifilar-draft-bar').insertAdjacentHTML('beforeend',`<div class="warning" id="unifilar-draft-open"><p>Este esquema es un borrador.</p><button type="button" class="primary" id="unifilar-draft-continue">Continuar</button> <button type="button" class="secondary" id="unifilar-draft-discard">Descartar borrador</button></div>`);
      editor.querySelector('#unifilar-draft-continue').onclick=()=>editor.querySelector('#unifilar-draft-open')?.remove();
      editor.querySelector('#unifilar-draft-discard').onclick=async()=>{if(await moveToTrash('unifilar',id,'este borrador del esquema unifilar')){await remove('settings',autosaveKey(id));savedMap.delete(id);paint(id);}};
    }
    // Asignación (no addEventListener): cada vez que se redibuja reemplaza al anterior y no escribe con el id de otro esquema.
    editor.oninput=scheduleAutosave;editor.onchange=scheduleAutosave;
    // Cambio 124: guardar también deja registrado cuándo se generó el esquema; al volver a abrirlo se muestra solo.
    async function saveNow({generated=false}={}){clearTimeout(autosaveTimer);const next=read();const ok=validateUnifilar(next,dpms).valid;const model=buildEngineModel({job,client,property,dpms,config:next,pat:patRecord,identity:settings?.value||{}});const now=new Date().toISOString();const record={id,jobId:job.id,clientId:client.id||job.clientId,propertyId:property.id||dpms.propertyId,dpmsId:id,dpmsHash:dpmsHashOf(dpms),status:ok?'final':'draft',createdAt:lastSaved?.createdAt||now,updatedAt:now,config:next,model,...(generated?{generatedAt:now,engineVersion:ENGINE_VERSION}:(lastSaved?.generatedAt&&sameConfig(lastSaved.config,next)?{generatedAt:lastSaved.generatedAt,engineVersion:lastSaved.engineVersion}:{}))};await put('unifilar_configs',record);await remove('settings',autosaveKey(id));lastSaved=record;baseline=stableHash(next);savedMap.set(id,record);Object.assign(config,next);editor.querySelector('#unifilar-recover')?.remove();editor.querySelector('#unifilar-draft-open')?.remove();editor.querySelector('#unifilar-stale')?.remove();validation();paintBar();return {record,ok};}
    editor.querySelector('#unifilar-save').onclick=async()=>{const {ok}=await saveNow();editor.querySelector('#unifilar-validation').insertAdjacentHTML('beforeend',`<p class="success">${ok?'Esquema guardado.':'Guardado como borrador: faltan datos, podés completarlo después.'}</p>`);if(!editor.querySelector('#unifilar-delete'))paint(id);};
    editor.querySelector('#unifilar-discard').onclick=async()=>{clearTimeout(autosaveTimer);if(dirty()&&!confirm('¿Salir sin guardar? Se descartan los cambios hechos desde el último guardado.'))return;await remove('settings',autosaveKey(id));goBack();};
    editor.querySelector('#unifilar-purge')?.addEventListener('click',async()=>{if(!confirm('¿Eliminar DEFINITIVAMENTE este esquema unifilar? No va a la papelera y no se puede deshacer. El cálculo DPMS no se modifica.'))return;clearTimeout(autosaveTimer);const r=await trashRecord('unifilar',id);if(!r.ok){alert(r.message);return;}const p=await purgeFromTrash(r.trashId,{cascade:true});if(!p.ok){alert(p.message);return;}await remove('settings',autosaveKey(id));savedMap.delete(id);paint(id);});
    // Cambio 124: «Generar» guarda el unifilar y muestra el esquema. Al reabrir un unifilar guardado, el esquema se
    // dibuja solo a partir de lo guardado (no hay que volver a generarlo).
    function showDiagram(model,note=''){const result=generateUnifilar(model,{identity:settings?.value||{},watermark:true});const blob=new Blob([result.svg],{type:'image/svg+xml;charset=utf-8'}),url=URL.createObjectURL(blob);const out=editor.querySelector('#unifilar-output');const labels={preliminary:'ESQUEMA PRELIMINAR',pending:'COMPLETO · PENDIENTE DE VERIFICACIÓN',validated:'ESQUEMA VALIDADO'};const issueList=(result.issues||[]).map(x=>`<li>${esc(x.message||x.code||'Pendiente')}</li>`).join('');out.innerHTML=`<div class="panel"><h3>Esquema unifilar · Motor v${ENGINE_VERSION}</h3>${note?`<p class="muted unifilar-saved-note">${esc(note)}</p>`:''}<p class="warning"><strong>${esc(labels[result.status]||'ESQUEMA PRELIMINAR')}</strong></p>${issueList?`<ul class="warning-list">${issueList}</ul>`:''}<a class="primary" href="${url}" download="Unifilar-${esc(job.code||'proyecto')}.svg">Descargar SVG</a><button type="button" class="secondary" id="unifilar-print">Imprimir / Guardar PDF</button><button type="button" class="secondary" id="unifilar-share">Compartir</button><span class="unifilar-share-status" id="unifilar-share-status" role="status" aria-live="polite"></span><div class="share-fallback" id="unifilar-share-panel" hidden></div><div class="unifilar-preview"><img src="${url}" alt="Esquema unifilar generado por el motor SIGESTEC"></div></div>`;out.querySelector('#unifilar-print').onclick=()=>{const w=window.open(url,'_blank');if(w)w.addEventListener('load',()=>w.print(),{once:true});};/* Cambio 127 */editor.querySelector('#unifilar-share').onclick=async e=>{const b=e.currentTarget;b.disabled=true;const status=editor.querySelector('#unifilar-share-status');try{const {shareSvgAsPdf}=await import('./document-share.js');await shareSvgAsPdf(result.svg,{title:`Unifilar ${job.code||job.name||''}`.trim(),clientId:job.clientId||null,status,panel:editor.querySelector('#unifilar-share-panel')});}catch(err){console.error(err);status.textContent='No se pudo compartir: '+(err?.message||err);}finally{b.disabled=false;}};}
    editor.querySelector('#unifilar-generate').onclick=async()=>{const {record}=await saveNow({generated:true});showDiagram(record.model,`Guardado el ${when(record.updatedAt)}. Se vuelve a mostrar cada vez que abras este unifilar.`);};
    editor.querySelector('#unifilar-delete')?.addEventListener('click',async()=>{clearTimeout(autosaveTimer);if(await moveToTrash('unifilar',id,'este esquema unifilar',{note:'El cálculo DPMS no se modifica.'})){await remove('settings',autosaveKey(id));savedMap.delete(id);paint(id);}});
    validation();
    if(!override&&saved?.model&&!stale.changed&&!(autosave&&!sameConfig(autosave.config,saved?.config)))showDiagram(saved.model,`Último esquema guardado: ${when(saved.updatedAt)}.${saved.status==='draft'?' Es un borrador: faltan datos.':''}`);
  }
}
