import { all, put, get } from './db.js';
import { moveToTrash } from './trash-ui.js';
import { normalizeWorkspaceConfig, tradeLabel } from './workspaces.js';
const esc = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Cambio 131 (v0.6.25): cada instrumento pertenece a uno o más oficios (campo `trades`). Las categorías se agrupan por oficio;
// las «compartidas» (multímetro, pinza, otros) se ofrecen en todos.
const categories = [
 ['pat','Telurímetro / PAT','electricity'],['insulation','Megóhmetro','electricity'],['rcd','Comprobador de diferenciales','electricity'],['continuity','Continuidad','electricity'],['phase','Secuencia de fases','electricity'],
 ['manifold','Manómetros / manifold','refrigeration'],['vacuum-pump','Bomba de vacío','refrigeration'],['vacuometer','Vacuómetro','refrigeration'],['scale','Balanza de carga de gas','refrigeration'],['thermometer','Termómetro','refrigeration'],['leak','Detector de fugas','refrigeration'],['anemometer','Anemómetro','refrigeration'],['hvac','Instrumentos de climatización (otros)','refrigeration'],
 ['laser-level','Nivel láser u óptico','construction'],['slump-cone','Cono de Abrams (asentamiento del hormigón)','construction'],['moisture','Medidor de humedad de materiales','construction'],  // Cambio 159
 ['gas-manometer','Manómetro de prueba (0 a 1 kg/cm²)','gas'],['water-column','Manómetro de columna de agua / digital de baja presión','gas'],['co-analyzer','Analizador de gases de combustión / detector de CO','gas'],['gas-leak','Detector de pérdidas de gas','gas'],['draft-gauge','Medidor de tiraje','gas'],  // Cambio 150
 ['water-manometer','Manómetro para prueba hidráulica (0 a 16 kg/cm²)','plumbing'],['test-pump','Bomba de prueba hidráulica','plumbing'],['pipe-camera','Cámara de inspección de cañerías','plumbing'],['water-leak','Detector de fugas de agua (geófono o acústico)','plumbing'],['flow-meter','Caudalímetro o recipiente aforado','plumbing'],  // Cambio 162
 ['voltage','Multímetro',''],['clamp','Pinza amperométrica',''],['other','Otros','']
];
const names = Object.fromEntries(categories.map(([id,label])=>[id,label]));
const categoryTrade = Object.fromEntries(categories.map(([id,,trade])=>[id,trade]));
/** Oficios de un instrumento. Los registros anteriores al Cambio 131 no tienen `trades`: se deducen de sus categorías. */
export function instrumentTrades(record={}) {
 if (Array.isArray(record.trades) && record.trades.length) return record.trades;
 const fromCats=[...new Set((record.categories||[]).map(c=>categoryTrade[c]).filter(Boolean))];
 return fromCats.length?fromCats:['electricity'];
}
export const instrumentInTrade = (record, trade) => instrumentTrades(record).includes(trade);
async function workspace(){ return normalizeWorkspaceConfig((await get('settings','workspaces'))?.value||{}); }
export async function renderInstruments(root, back=()=>{}) {
 const ws=await workspace(), trade=ws.currentTrade;
 const everything=(await all('instruments')).sort((a,b)=>(b.updatedAt||'').localeCompare(a.updatedAt||''));
 const records=everything.filter(r=>instrumentInTrade(r,trade)), hidden=everything.length-records.length;
 root.innerHTML=`<div class="page-heading"><div><p class="eyebrow">BIBLIOTECA PERSONAL · ${esc(tradeLabel(trade).toLocaleUpperCase('es'))}</p><h1>Instrumentos de medición</h1><p class="muted">Registrá tus equipos una sola vez y seleccionalos al cargar cada ensayo.</p></div><div class="heading-actions"><button class="secondary" id="back-instruments">← Inicio</button><button class="primary" id="new-instrument">＋ Agregar instrumento</button></div></div>
 <section class="panel"><div class="section-title"><div><h2>Mis instrumentos</h2><p class="muted">${records.length} de ${esc(tradeLabel(trade))} · Los inactivos no aparecen al cargar mediciones nuevas.${hidden?` Hay ${hidden} ${hidden===1?'instrumento':'instrumentos'} de otros oficios que no se muestran acá.`:''}</p></div></div><div class="instrument-list">${records.length?records.map(r=>`<article class="instrument-row ${r.active===false?'is-inactive':''}"><div><strong>${esc(r.name)}</strong><small>${esc(r.brand||'Sin marca')} ${r.model?'· '+esc(r.model):''} ${r.serial?'· Serie '+esc(r.serial):''}</small><small>${(r.categories||[]).map(c=>esc(names[c]||c)).join(' · ')||'Sin categorías'}${instrumentTrades(r).length>1?' · Se usa en: '+instrumentTrades(r).map(t=>esc(tradeLabel(t))).join(' y '):''}${r.range?' · Rango: '+esc(r.range):''}</small><small>${r.calibrationDue?'Calibración / vencimiento: '+esc(r.calibrationDue):'Calibración no especificada'} ${r.active===false?'· INACTIVO':''}</small></div><div class="history-actions"><button class="secondary" data-edit-instrument="${esc(r.id)}">Editar</button><button class="secondary" data-toggle-instrument="${esc(r.id)}">${r.active===false?'Activar':'Desactivar'}</button><button class="danger" data-delete-instrument="${esc(r.id)}">Eliminar</button></div></article>`).join(''):'<div class="empty"><div class="empty-icon">⌁</div><strong>Todavía no registraste instrumentos de este oficio</strong><p>Agregá tu primer equipo para usarlo en los ensayos.</p></div>'}</div></section>
 <p class="local-note">Los datos quedan guardados localmente. Cada medición conserva una copia de la identificación del instrumento utilizado, aunque después lo edites, desactives o elimines de esta biblioteca.</p>`;
 root.querySelector('#back-instruments').onclick=back; root.querySelector('#new-instrument').onclick=()=>editInstrument(root,null,()=>renderInstruments(root,back),ws);
 root.querySelectorAll('[data-edit-instrument]').forEach(b=>b.onclick=()=>editInstrument(root,records.find(x=>x.id===b.dataset.editInstrument),()=>renderInstruments(root,back),ws));
 root.querySelectorAll('[data-toggle-instrument]').forEach(b=>b.onclick=async()=>{const r=records.find(x=>x.id===b.dataset.toggleInstrument);if(!r)return;r.active=r.active===false; r.updatedAt=new Date().toISOString();await put('instruments',r);renderInstruments(root,back);});
 root.querySelectorAll('[data-delete-instrument]').forEach(b=>b.onclick=async()=>{const r=records.find(x=>x.id===b.dataset.deleteInstrument);if(r&&await moveToTrash('instrument',r.id,`«${r.name}» de la biblioteca`,{note:'Las mediciones anteriores conservarán su identificación histórica.'}))renderInstruments(root,back);});
}
function editInstrument(root,record,done,ws={activeTrades:['electricity'],currentTrade:'electricity'}){
 const v=record||{}, trade=ws.currentTrade, chosenTrades=record?instrumentTrades(record):[trade];
 const tradeOptions=[...new Set([...ws.activeTrades,...chosenTrades])];
 const visibleCategories=categories.filter(([id,,t])=>!t||t===trade||(v.categories||[]).includes(id)), overlay=document.createElement('div');overlay.className='modal-backdrop';
 overlay.innerHTML=`<form class="modal instrument-form" id="instrument-form"><div class="modal-head"><div><p class="eyebrow">BIBLIOTECA PERSONAL</p><h2>${record?'Editar instrumento':'Nuevo instrumento'}</h2><p class="muted">Completá los datos disponibles. Podés elegir varias categorías para equipos multifunción.</p></div><button type="button" class="icon-button" id="close-instrument">✕</button></div>
 <label>Nombre identificatorio<input name="name" required maxlength="120" value="${esc(v.name||'')}" placeholder="Ej. Telurímetro principal"></label>
 <div class="form-grid"><label>Marca<input name="brand" maxlength="100" value="${esc(v.brand||'')}"></label><label>Modelo<input name="model" maxlength="100" value="${esc(v.model||'')}"></label></div>
 <div class="form-grid"><label>N.º de serie<input name="serial" maxlength="100" value="${esc(v.serial||'')}"></label><label>Rango / capacidad<input name="range" maxlength="160" value="${esc(v.range||'')}" placeholder="Ej. 0–2000 Ω"></label></div>
 <fieldset class="instrument-categories"><legend>¿Para qué mediciones lo utilizás?</legend><div class="instrument-category-grid">${visibleCategories.map(([id,label])=>`<label><input type="checkbox" name="categories" value="${id}" ${(v.categories||[]).includes(id)?'checked':''}> ${label}</label>`).join('')}</div></fieldset>
 ${tradeOptions.length>1?`<fieldset class="instrument-categories"><legend>¿En qué oficios lo usás?</legend><p class="muted">Por ejemplo, una pinza o un multímetro te pueden servir en los dos. Solo aparece en los oficios que marques.</p><div class="instrument-category-grid">${tradeOptions.map(t=>`<label><input type="checkbox" name="trades" value="${esc(t)}" ${chosenTrades.includes(t)?'checked':''}> ${esc(tradeLabel(t))}</label>`).join('')}</div></fieldset>`:''}
 <div class="form-grid"><label>Fecha de calibración<input type="date" name="calibrationDate" value="${esc(v.calibrationDate||'')}"></label><label>Vencimiento / próxima calibración<input type="date" name="calibrationDue" value="${esc(v.calibrationDue||'')}"></label></div>
 <label>Observaciones<textarea name="notes" rows="3" maxlength="1500">${esc(v.notes||'')}</textarea></label>
 <div class="modal-actions"><button type="button" class="secondary" id="cancel-instrument">Cancelar</button><button class="primary" type="submit">Guardar instrumento</button></div></form>`;
 root.append(overlay);const close=()=>overlay.remove();overlay.querySelector('#close-instrument').onclick=close;overlay.querySelector('#cancel-instrument').onclick=close;
 overlay.querySelector('form').onsubmit=async e=>{e.preventDefault();const fd=new FormData(e.currentTarget),data=Object.fromEntries(fd);data.categories=fd.getAll('categories');if(!data.categories.length){alert('Seleccioná al menos una categoría de uso.');return;}data.trades=tradeOptions.length>1?fd.getAll('trades'):chosenTrades;if(!data.trades.length){alert('Marcá al menos un oficio donde usás este instrumento.');return;}const now=new Date().toISOString();await put('instruments',{...(record||{}),...data,id:record?.id||crypto.randomUUID(),active:record?.active!==false,createdAt:record?.createdAt||now,updatedAt:now});close();done();};
}
