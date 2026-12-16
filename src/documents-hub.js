// Cambio 117 (v0.6.10): extraído de jobs.js sin cambios de comportamiento.
import { all } from './db.js';
import { trashRecord, findDuplicateArchives, trashDuplicateArchives } from './trash.js';
import { moveToTrash } from './trash-ui.js';
import { getJobTradeId } from './workspaces.js';
import { recordTrade } from './labor-shared.js';
import { renderDPMS } from './dpms.js';
import { renderSRT } from './srt.js';
import { captureDocumentSnapshot, documentBrandMarkup, documentFooterMarkup, documentSharedStyles, openDocumentPrintWindow, renderDocumentPrint } from './document-engine.js';
import { esc, clientName, specialtyNames, fmt } from './jobs-shared.js';
import { measurementTypeNames, measurementStatusNames, technicalForms } from './measurement-forms.js';
import { showMeasurementDetail } from './measurements.js';
import { printReceipt } from './receipt-print.js';
import { amountInWords, paymentLabel, receiptAmount } from './receipts.js';

// Documentación: tipo de la lista → tipo de la papelera.
const DOCUMENT_TRASH_KIND = {dpms:'dpms', measurement:'measurement', srt:'srt', quote:'quote', 'material-list':'materialList', archive:'archive', receipt:'receipt'};

// Biblioteca central de documentación: selección múltiple y exportación conjunta a PDF.
export async function renderDocumentsHub(root, goHome = () => {}, openJobCallback = () => {}) {
  const [calculations, measurements, protocols, jobs, clients, settings, quotes, materialLists, archives, receipts] = await Promise.all([
    all('dpms_calculations'), all('measurements'), all('srt_protocols'), all('jobs'), all('clients'), all('settings'), all('labor_quotes'), all('material_lists'), all('document_archives'), all('receipts')
  ]);
  const jobMap = new Map(jobs.map(j => [j.id, j]));
  const clientMap = new Map(clients.map(c => [c.id, c]));
  const propertyRecords = await all('properties');
  const propertyMap = new Map(propertyRecords.map(p => [p.id,p]));
  const identity=settings.find(x=>x.key==='identity')?.value||{};
  const workspace=settings.find(x=>x.key==='workspaces')?.value || {currentTrade:'electricity'};
  const activeTrade=workspace.currentTrade || 'electricity';
  // Cambio 131: cada documento pertenece a un solo oficio y solo se ve en ese oficio.
  // DPMS, mediciones y SRT son de Electricidad; presupuestos y listados llevan su oficio; las copias emitidas toman el de su trabajo o su origen.
  const quoteMap=new Map(quotes.map(q=>[q.id,q])), listMap=new Map(materialLists.map(l=>[l.id,l])), receiptMap=new Map(receipts.map(r=>[r.id,r]));
  const archiveTrade=r=>{if(r.tradeId)return recordTrade(r);if(r.jobId&&jobMap.has(r.jobId))return getJobTradeId(jobMap.get(r.jobId));const src=r.sourceStore==='labor_quotes'?quoteMap.get(r.sourceRecordId):r.sourceStore==='material_lists'?listMap.get(r.sourceRecordId):r.sourceStore==='receipts'?receiptMap.get(r.sourceRecordId):null;if(src)return recordTrade(src);if(r.sourceStore==='refrigeration_records')return 'refrigeration';if(r.sourceStore==='gas_records')return 'gas';if(r.sourceStore==='construction_records')return 'construction';if(r.sourceStore==='plumbing_records')return 'plumbing';return 'electricity';};
  const entryTrade=x=>x.kind==='quote'||x.kind==='material-list'||x.kind==='receipt'?recordTrade(x.record):x.kind==='archive'?archiveTrade(x.record):'electricity';
  const entries = [
    ...calculations.map(r => ({kind:'dpms', id:r.id, jobId:r.jobId, record:r, title:`Cálculo DPMS · ${r.title || r.code || 'Informe de demanda'}`, date:r.updatedAt||r.createdAt, status:'Cálculo guardado', subtype:'Cálculo DPMS'})),
    ...measurements.map(r => ({kind:'measurement', id:r.id, jobId:r.jobId, record:r, title:r.title || measurementTypeNames[r.type] || 'Medición', date:r.updatedAt||r.createdAt||r.date, status:measurementStatusNames[r.status]||'Borrador', subtype:measurementTypeNames[r.type]||'Medición'})),
    ...protocols.map(r => ({kind:'srt', id:r.id, jobId:r.jobId, record:r, title:`Protocolo SRT 900/15 · ${r.company||'Establecimiento'}`, date:r.updatedAt||r.createdAt||r.dateFrom, status:'Protocolo guardado', subtype:'Puesta a tierra y continuidad'})),
    ...quotes.map(r=>({kind:'quote',id:r.id,jobId:r.jobId,record:r,title:r.title||`Presupuesto ${r.number||''}`.trim(),date:r.updatedAt||r.createdAt||r.date,status:'Presupuesto guardado',subtype:'Presupuesto'})),
    ...materialLists.map(r=>({kind:'material-list',id:r.id,jobId:r.jobId,record:r,title:r.title||'Listado de materiales',date:r.updatedAt||r.createdAt,status:'Listado guardado',subtype:'Materiales'})),
    ...receipts.map(r=>({kind:'receipt',id:r.id,jobId:r.jobId,record:r,title:`Recibo N.º ${r.number||''} · ${r.payerName||'Sin nombre'}`,date:r.updatedAt||r.createdAt||r.date,status:`Cobrado ${new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS',maximumFractionDigits:2}).format(receiptAmount(r))}`,subtype:'Recibo de cobro'})),
    ...archives.map(r=>({kind:'archive',id:r.id,jobId:r.jobId,record:r,title:r.title||'Documento emitido',date:r.emittedAt,status:'Emitido · histórico',subtype:'Copia histórica'}))
  ].filter(x=>entryTrade(x)===activeTrade).sort((a,b)=>(b.date||'').localeCompare(a.date||''));
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">BIBLIOTECA TÉCNICA</p><h1>Documentación · ${esc(specialtyNames[activeTrade]||activeTrade)}</h1><p class="muted">Informes y registros del oficio activo. Reuní varios documentos en un solo PDF, sin duplicar ni modificar los originales.</p></div><button class="secondary" id="back-documents">← Inicio</button></div>
  <section class="panel"><div class="list-toolbar"><input id="document-search" type="search" placeholder="Buscar por informe, cliente, trabajo o tipo…" aria-label="Buscar documentación"><select id="document-type"><option value="">Todos los documentos</option>${activeTrade==='electricity'?'<option value="dpms">Cálculos DPMS</option><option value="measurement">Mediciones y ensayos</option><option value="srt">Protocolos SRT</option>':''}<option value="quote">Presupuestos</option><option value="material-list">Listados de materiales</option><option value="receipt">Recibos</option><option value="archive">Historial emitido</option></select><span class="count-label" id="document-count"></span></div>
  <div class="document-bulk-actions"><label class="measurement-export-select"><input type="checkbox" id="document-select-visible"> Seleccionar todos los visibles</label><span id="document-selection-count" class="muted">0 seleccionados</span><button class="primary" id="document-export-selected" disabled>Exportar seleccionados a PDF (0)</button><button class="danger" id="document-delete-selected" disabled>Eliminar seleccionados (0)</button><button class="secondary" id="document-dedupe" hidden>Quitar copias repetidas</button></div>
  <div class="client-list" id="document-list"></div></section>
  <p class="local-note">Los documentos se generan desde los registros existentes. Para guardar el PDF, elegí «Guardar como PDF» en el diálogo de impresión.</p>`;
  root.querySelector('#back-documents').onclick=goHome;
  const list=root.querySelector('#document-list'), search=root.querySelector('#document-search'), type=root.querySelector('#document-type'), count=root.querySelector('#document-count'), selectVisible=root.querySelector('#document-select-visible'), exportButton=root.querySelector('#document-export-selected'), selectionCount=root.querySelector('#document-selection-count'), deleteButton=root.querySelector('#document-delete-selected'), dedupeButton=root.querySelector('#document-dedupe');
  const reload=()=>renderDocumentsHub(root,goHome,openJobCallback);
  const selected=new Set();
  let visible=[];
  const updateSelection=()=>{
    const n=selected.size;
    selectionCount.textContent=`${n} ${n===1?'seleccionado':'seleccionados'}`;
    exportButton.disabled=!n;
    exportButton.textContent=`Exportar seleccionados a PDF (${n})`;
    deleteButton.disabled=!n; deleteButton.textContent=`Eliminar seleccionados (${n})`;
    const visibleIds=visible.map(e=>e.kind+':'+e.id);
    const checked=visibleIds.filter(id=>selected.has(id)).length;
    selectVisible.checked=visibleIds.length>0&&checked===visibleIds.length;
    selectVisible.indeterminate=checked>0&&checked<visibleIds.length;
  };
  const paint=()=>{
    const q=search.value.trim().toLocaleLowerCase('es'), t=type.value;
    visible=entries.filter(e=>!t||(t==='other'?false:e.kind===t)).filter(e=>{const j=jobMap.get(e.jobId),c=clientMap.get(e.record.clientId||j?.clientId),p=propertyMap.get(e.record.propertyId||j?.propertyId);return [e.title,e.subtype,j?.code,j?.name,clientName(c),p?.name,e.status].join(' ').toLocaleLowerCase('es').includes(q);});
    count.textContent=`${visible.length} ${visible.length===1?'documento':'documentos'}`;
    list.innerHTML=visible.length?visible.map(e=>{const j=jobMap.get(e.jobId),c=clientMap.get(e.record.clientId||j?.clientId),p=propertyMap.get(e.record.propertyId||j?.propertyId),key=e.kind+':'+e.id;return `<div class="history-row measurement-row"><label class="measurement-export-select"><input type="checkbox" data-document-select="${esc(key)}" ${selected.has(key)?'checked':''} aria-label="Seleccionar ${esc(e.title)}"></label><div><strong>${esc(e.title)}</strong><small>${esc(e.subtype)} · ${esc(fmt(e.date))} · ${esc(e.status)}</small><small>${esc(j?.code||'Sin trabajo')} · ${esc(j?.name||'')} · ${esc(clientName(c))} · ${esc(p?.name||'')}</small></div><div class="history-actions"><button class="secondary" data-document-open="${esc(e.id)}" data-document-kind="${e.kind}" data-job-id="${esc(e.jobId||'')}" ${e.kind==='quote'||e.kind==='material-list'?'disabled title="Seleccionable para exportación conjunta"':''}>${e.kind==='quote'||e.kind==='material-list'?'Documento comercial':e.kind==='receipt'?'Ver recibo':'Abrir'}</button>${j?`<button class="secondary" data-document-job="${esc(e.jobId)}">Expediente</button>`:''}<button class="danger" data-document-delete="${esc(key)}">Eliminar</button></div></div>`;}).join(''):`<div class="empty"><div class="empty-icon">▧</div><strong>No hay documentos para mostrar</strong><p>Los documentos técnicos, presupuestos, materiales y copias históricas aparecerán acá al emitirse o guardarse.</p></div>`;
    list.querySelectorAll('[data-document-select]').forEach(box=>box.addEventListener('change',()=>{if(box.checked)selected.add(box.dataset.documentSelect);else selected.delete(box.dataset.documentSelect);updateSelection();}));
    list.querySelectorAll('[data-document-open]').forEach(b=>b.onclick=()=>{const job=jobMap.get(b.dataset.jobId)||null;if(b.dataset.documentKind==='receipt'){const rc=receiptMap.get(b.dataset.documentOpen);if(rc)printReceipt(rc);return;}if(b.dataset.documentKind==='archive'){const archived=archives.find(x=>x.id===b.dataset.documentOpen);if(archived){const w=openDocumentPrintWindow();if(w)renderDocumentPrint(w,archived.html,{paper:'A4',orientation:'portrait',margin:'10mm',archive:false});}return;}if(!job&&b.dataset.documentKind!=='measurement'&&b.dataset.documentKind!=='quote'&&b.dataset.documentKind!=='material-list')return;if(b.dataset.documentKind==='dpms')renderDPMS(root,job,()=>renderDocumentsHub(root,goHome,openJobCallback));else if(b.dataset.documentKind==='srt')renderSRT(root,job.id,()=>renderDocumentsHub(root,goHome,openJobCallback));else{const record=measurements.find(x=>x.id===b.dataset.documentOpen);if(record)showMeasurementDetail(root,job,record,()=>renderDocumentsHub(root,goHome,openJobCallback));}});
    list.querySelectorAll('[data-document-job]').forEach(b=>b.onclick=()=>openJobCallback(b.dataset.documentJob));
    // Cambio 108: cualquier documento guardado se puede eliminar (va a la papelera).
    list.querySelectorAll('[data-document-delete]').forEach(b=>b.onclick=async()=>{const e=entries.find(x=>x.kind+':'+x.id===b.dataset.documentDelete);if(!e)return;if(await moveToTrash(DOCUMENT_TRASH_KIND[e.kind],e.id,`«${e.title}»`))reload();});
    updateSelection();
  };
  search.addEventListener('input',paint);type.addEventListener('change',()=>{selected.clear();paint();});
  selectVisible.onchange=()=>{visible.forEach(e=>{const key=e.kind+':'+e.id;if(selectVisible.checked)selected.add(key);else selected.delete(key);});paint();};
  deleteButton.onclick=async()=>{
    const chosen=entries.filter(e=>selected.has(e.kind+':'+e.id));if(!chosen.length)return;
    if(!confirm(`¿Eliminar ${chosen.length} ${chosen.length===1?'documento':'documentos'}? Se envían a la papelera junto con lo que dependa de ellos (por ejemplo, el unifilar de un cálculo DPMS). Podés restaurarlos desde la Papelera.`))return;
    deleteButton.disabled=true;const failed=[];
    for(const e of chosen){const r=await trashRecord(DOCUMENT_TRASH_KIND[e.kind],e.id);if(!r.ok&&r.reason!=='not-found')failed.push(`${e.title}: ${r.message}`);}
    if(failed.length)alert(`No se pudieron eliminar ${failed.length}:\n${failed.join('\n')}`);
    reload();
  };
  findDuplicateArchives().then(groups=>{const n=groups.reduce((a,g)=>a+g.extra.length,0);if(n){dedupeButton.hidden=false;dedupeButton.textContent=`Quitar copias repetidas (${n})`;}}).catch(()=>{});
  dedupeButton.onclick=async()=>{
    const groups=await findDuplicateArchives();const n=groups.reduce((a,g)=>a+g.extra.length,0);if(!n)return reload();
    if(!confirm(`Hay ${n} ${n===1?'copia idéntica':'copias idénticas'} en el historial emitido (${groups.length} ${groups.length===1?'documento':'documentos'}). Se conserva la copia más antigua de cada uno y el resto va a la papelera. ¿Continuar?`))return;
    const r=await trashDuplicateArchives();alert(`Listo: ${r.removed} ${r.removed===1?'copia enviada':'copias enviadas'} a la papelera.`);reload();
  };
  exportButton.onclick=()=>{const chosen=entries.filter(e=>selected.has(e.kind+':'+e.id));const historical=chosen.filter(e=>e.kind==='archive');if(historical.length){alert('Las copias históricas se pueden abrir y reimprimir individualmente para preservar exactamente su contenido. Para exportar documentos actuales, deseleccioná las copias históricas.');return;}openDocumentsBundlePDF(chosen,jobMap,clientMap,propertyMap,identity,settings);};
  paint();
}

export function openDocumentsBundlePDF(entries,jobMap,clientMap,propertyMap,identity,settings=[]){
  if(!entries.length)return;
  const documentSnapshot=captureDocumentSnapshot(identity,'technical-bundle');
  const escv=v=>esc(v===null||v===undefined?'':typeof v==='object'?JSON.stringify(v):String(v));
  const row=(label,value)=>value!==undefined&&value!==null&&value!==''?`<div class="row"><span>${esc(label)}</span><strong>${escv(value)}</strong></div>`:'';
  const section=(title,content)=>content?`<section><h2>${esc(title)}</h2>${content}</section>`:'';
  const docs=entries.map((e,index)=>{
    const j=jobMap.get(e.jobId)||{},r=e.record||{},c=clientMap.get(r.clientId||j.clientId)||{},p=propertyMap.get(r.propertyId||j.propertyId)||{};
    const client=c.type==='company'?(c.legalName||c.tradeName||'Empresa'):[c.firstName,c.lastName].filter(Boolean).join(' ')||'Cliente no disponible';
    const common=`${row('Tipo',e.subtype)}${row('Fecha',fmt(e.date))}${row('Estado',e.status)}${row('Código de trabajo',j.code)}${row('Trabajo asociado',j.name)}${row('Cliente',client)}${row('Documento / CUIT',c.document||c.taxId)}${row('Inmueble',p.name)}${row('Dirección',[p.address,p.locality,p.province].filter(Boolean).join(', '))}`;
    let body='';
    if(e.kind==='measurement'){
      const cfg=technicalForms[r.type]||technicalForms.other,tech=r.technical||{};
      const technical=cfg.fields.map(f=>row(f[1],tech[f[0]]!==undefined&&tech[f[0]]!==''?(f[2]==='number'&&f[3]?`${tech[f[0]]} ${f[3]}`:tech[f[0]]):'')).join('');
      const snap=r.instrumentSnapshot||{};
      body=section('Datos del ensayo',`${row('Instrumento',r.instrument||snap.name)}${row('Marca',r.instrumentBrand||snap.brand)}${row('Modelo',r.instrumentModel||snap.model)}${row('Número de serie',r.serial||snap.serial)}${row('Rango',snap.range)}${row('Calibración',snap.calibrationDate)}${row('Vencimiento',snap.calibrationDue)}${row('Condiciones',r.conditions)}`)+section('Parámetros y resultados',technical||'<p>Sin parámetros adicionales.</p>');
      if(r.type==='rcd'&&(tech.rcdTests||[]).length){body+=section('Matriz de ensayos diferenciales',`<table><thead><tr><th>Onda</th><th>Polaridad</th><th>Prueba</th><th>Multiplicador</th><th>Corriente</th><th>Tiempo 0°</th><th>Tiempo 180°</th><th>Máx.</th><th>Evaluación</th></tr></thead><tbody>${tech.rcdTests.map(t=>`<tr>${[t.wave||tech.testWave,t.polarity,t.testMode,t.testMultiplier,t.appliedCurrent,t.time0,t.time180,t.maxTime,t.evaluation].map(v=>`<td>${escv(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>`);}
      body+=section('Observaciones',r.observations?`<p>${esc(r.observations)}</p>`:'');
    } else if(e.kind==='dpms'){
      const i=r.input||{},x=r.result||{},s=i.scope||{},b=x.breakdown||{};
      body=section('Resultado DPMS',`${row('Potencia aparente',x.totalVA!==undefined?`${x.totalVA} VA`:'')}${row('Potencia activa estimada',x.activeW!==undefined?`${x.activeW} W`:'')}${row('Corriente equivalente',x.currentA!==undefined?`${x.currentA} A`:'')}${row('Suministro',i.supply==='three'?'Trifásico':'Monofásico')}${row('Tensión',i.voltage!==undefined?`${i.voltage} V`:'')}${row('Factor de potencia',i.fp)}${row('Grado de electrificación',x.grade)}${row('Cantidad de circuitos',x.circuitCount)}${row('Factor de simultaneidad',x.cs)}${row('Demanda general',b.generalDemandVA!==undefined?`${b.generalDemandVA} VA`:'')}${row('Demanda de cargas específicas',b.dedicatedDemandVA!==undefined?`${b.dedicatedDemandVA} VA`:'')}`);
      if((x.circuitDetails||[]).length)body+=section('Detalle por circuito',`<table><thead><tr><th>Circuito / carga</th><th>Bocas / cant.</th><th>Potencia</th><th>Demanda base</th><th>Demanda DPMS</th></tr></thead><tbody>${x.circuitDetails.map(v=>`<tr><td>${escv(v.name)}</td><td>${escv(v.bocas??v.quantity)}</td><td>${escv(v.activeW!==undefined?v.activeW+' W':'—')}</td><td>${escv(v.demandVA!==undefined?v.demandVA+' VA':'')}</td><td>${escv(v.dpmsVA!==undefined?v.dpmsVA+' VA':'')}</td></tr>`).join('')}</tbody></table>`);
      body+=section('Alcance y suministro',`${row('Alcance',s.scopeLabel|| (s.isDwelling?'Vivienda':''))}${row('Superficie de aplicación',x.applicationArea!==undefined?`${x.applicationArea} m²`:'')}`);
      const vd=(settings.find(v=>v.key===`voltage-drop:${e.jobId}`)?.value||[]).find(v=>v.result?.dpms?.recordId===r.id);
      if(vd){const z=vd.result||{};body+=section('Alimentador TP–TS · Caída de tensión',`${row('Tipo de tendido',vd.input?.installation==='aerial'?'Aéreo':'Subterráneo')}${row('Longitud',vd.input?.distance!==undefined?`${vd.input.distance} m`:'')}${row('Caída máxima objetivo',vd.input?.limit!==undefined?`${vd.input.limit} %`:'')}${row('ITM de referencia',z.protection?.rating!==undefined?`${z.protection.rating} A`:'')}${row('Cobre',z.cu?.section!==undefined?`${z.cu.section} mm² · ${z.cu.percent??'—'} % · ${z.cu.voltageDropV??'—'} V`:'')}${row('Aluminio',z.al?.section!==undefined?`${z.al.section} mm² · ${z.al.percent??'—'} % · ${z.al.voltageDropV??'—'} V`:'')}`); }
    } else if(e.kind==='quote'){
      const q=r.data||r,items=q.items||r.items||[];
      const totals=q.totals||r.totals||{};
      const calculatedSubtotal=items.reduce((sum,x)=>sum+(Number(x.quantity)||0)*(Number(x.unitPrice)||0),0);
      const fmtMoney=value=>value!==undefined&&value!==null&&value!==''?new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS',maximumFractionDigits:2}).format(Number(value)||0):'';
      body=section('Datos del presupuesto',`${row('Número',r.number||q.number)}${row('Fecha',r.date||q.date)}${row('Trabajo',j.name)}${row('Región tarifaria',q.regionName||r.regionName)}`)+section('Detalle de trabajos y materiales',items.length?`<table><thead><tr><th>Ítem</th><th>Tipo</th><th>Cantidad</th><th>Precio unitario</th><th>Subtotal</th></tr></thead><tbody>${items.map(x=>`<tr><td>${escv(x.name)}</td><td>${escv(x.type==='material'?'Material':'Mano de obra')}</td><td>${escv(x.quantity)}</td><td>${escv(x.unitPrice)}</td><td>${escv((Number(x.quantity)||0)*(Number(x.unitPrice)||0))}</td></tr>`).join('')}</tbody></table>`:'<p>Sin ítems registrados.</p>')+section('Totales',`${row('Subtotal',fmtMoney(totals.subtotal??q.subtotal??r.subtotal??calculatedSubtotal))}${row('Descuento',fmtMoney(totals.discount??q.discountValue))}${row('Impuestos',fmtMoney(totals.tax??q.tax))}${row('Total final',fmtMoney(totals.final??q.final??r.final??q.finalOverride??calculatedSubtotal))}`)+section('Observaciones',q.notes||r.notes?`<p>${escv(q.notes||r.notes)}</p>`:'');
    } else if(e.kind==='receipt'){
      // Cambio 183: recibo de cobro dentro del PDF conjunto (siempre con la leyenda de comprobante no válido como factura).
      const fm=v=>new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS',maximumFractionDigits:2}).format(Number(v)||0);
      body=section('Recibo de cobro · DOCUMENTO NO VÁLIDO COMO FACTURA',`${row('Número',r.number)}${row('Fecha',r.date)}${row('Recibí de',r.payerName)}${row('DNI / CUIT',r.payerDocument)}${row('Importe',fm(receiptAmount(r)))}${row('En letras',amountInWords(receiptAmount(r)))}${row('En concepto de',r.concept)}${row('Forma de pago',paymentLabel(r)+(r.reference?` · Ref.: ${r.reference}`:''))}${row('Presupuesto',r.quoteSnapshot?.number)}`)+section('Observaciones',r.notes?`<p>${escv(r.notes)}</p>`:'');
    } else if(e.kind==='material-list'){
      const items=r.items||[];
      body=section('Listado de materiales',`${row('Título',r.title)}${row('Cliente',client)}${row('Inmueble',p.name)}`)+(items.length?section('Materiales',`<table><thead><tr><th>Material / especificación</th><th>Unidad</th><th>Cantidad</th></tr></thead><tbody>${items.map(x=>`<tr><td>${escv(x.name)} ${escv([x.category,x.standard,x.brand,x.color].filter(Boolean).join(' · '))}</td><td>${escv(x.unit)}</td><td>${escv(x.quantity)}</td></tr>`).join('')}</tbody></table>`):section('Materiales','<p>Sin ítems registrados.</p>'))+section('Observaciones',r.notes?`<p>${escv(r.notes)}</p>`:'');
    } else {
      const skip=new Set(['id','jobId','createdAt','updatedAt','files','measurements']);
      const details=Object.entries(r).filter(([k,v])=>!skip.has(k)&&v!==''&&v!==null&&v!==undefined).map(([k,v])=>row(k.replace(/([A-Z])/g,' $1'),v)).join('');
      const points=(r.measurements||[]).map(m=>`<tr>${[m.number,m.sector,m.ground,m.use,m.scheme,m.resistance,m.complies,m.continuity,m.capacity,m.protection,m.automaticCutoff].map(v=>`<td>${escv(v)}</td>`).join('')}</tr>`).join('');
      body=section('Datos del protocolo',details)+section('Puntos de medición',points?`<table><thead><tr>${['N.º','Sector','Terreno','Uso PAT','Esquema','Ω','Cumple','Continuidad','Capacidad','Protección','Corte auto.'].map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${points}</tbody></table>`:'<p>Sin puntos registrados.</p>')+section('Conclusiones',r.conclusions?`<p>${esc(r.conclusions)}</p>`:'')+section('Recomendaciones',r.recommendations?`<p>${esc(r.recommendations)}</p>`:'');
    }
    return `<article class="report ${index?'page-break':''}"><header>${documentBrandMarkup(documentSnapshot)}<h1>${esc(e.title)}</h1><p>${esc(e.subtype)} · ${esc(fmt(e.date))}</p><div class="professional-data">${row('Profesional',identity.name)}${row('Empresa',identity.tradeName)}${row('CUIT',identity.taxId)}${row('Contacto',identity.phone)}${row('Correo',identity.email)}</div></header>${section('Identificación',common)}${body}<section class="sign"><div class="signature"><span data-sg-sign="tech">Firma y aclaración</span><span data-sg-place-date="line">Lugar y fecha</span></div></section>${documentFooterMarkup(documentSnapshot)}</article>`;
  }).join('');
  const html=`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Documentación técnica SIGESTEC</title><style>*{box-sizing:border-box}${documentSharedStyles()}body{font:9.5pt/1.3 Arial,sans-serif;color:#172b45;margin:0}.report{padding:0;max-width:none;margin:0}.page-break{break-before:page;page-break-before:always}header{border-bottom:2px solid #1769aa;padding-bottom:3mm;margin-bottom:3mm}header h1{font-size:17pt;margin:2mm 0 1mm;color:#123b62}.brand{font-size:13pt;font-weight:bold;color:#123b62}header p{margin:0;color:#64748b}section{margin:0 0 3mm;break-inside:avoid}h2{font-size:10pt;color:#1769aa;border-bottom:1px solid #d7e2ec;padding-bottom:1mm;margin:0 0 2mm}.row{display:flex;gap:4mm;border-bottom:1px solid #edf1f5;padding:1mm 0}.row span{width:38%;color:#64748b}.row strong{flex:1;text-align:right;overflow-wrap:anywhere}table{width:100%;border-collapse:collapse;font-size:7.5pt;table-layout:fixed}th,td{border:1px solid #d7e2ec;padding:1.2mm;vertical-align:top;overflow-wrap:anywhere}th{background:#edf4fa}.professional-data{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0 5mm;margin-top:2mm}.professional-data .row{font-size:8pt;padding:.6mm 0}.sign{margin-top:8mm}.signature{display:flex;gap:20mm;margin-top:4mm}.signature span{flex:1;border-top:1px solid #64748b;padding-top:1mm;text-align:center;font-size:8pt}table tr{break-inside:avoid}</style></head><body>${docs}</body></html>`;
  const w=openDocumentPrintWindow();if(!w){alert('El navegador bloqueó la ventana emergente. Permití ventanas emergentes para generar el PDF.');return;}
  renderDocumentPrint(w,html,{paper:'A4',orientation:'portrait',margin:'10mm',documentType:'technical-bundle',title:'Documentación técnica SIGESTEC',sourceRecordId:entries.map(x=>x.kind+':'+x.id).join(','),sourceStore:'mixed',jobId:[...new Set(entries.map(x=>x.jobId).filter(Boolean))].length===1?entries.find(x=>x.jobId)?.jobId:null,clientId:[...new Set(entries.map(x=>x.record?.clientId).filter(Boolean))].length===1?entries.find(x=>x.record?.clientId)?.record.clientId:null,propertyId:[...new Set(entries.map(x=>x.record?.propertyId).filter(Boolean))].length===1?entries.find(x=>x.record?.propertyId)?.record.propertyId:null,identitySnapshot:documentSnapshot});
}
