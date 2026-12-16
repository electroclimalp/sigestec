import { all, put, get } from './db.js';
import { canTrash, trashRecord, trashedJobCodes } from './trash.js';
import { cascadeText } from './trash-ui.js';
import { getJobTradeId } from './workspaces.js';
import { renderDPMS } from './dpms.js';
import { openClientForm } from './clients.js';
import { renderSRT } from './srt.js';
import { esc, clientName, statusNames, specialtyNames, fmt, line } from './jobs-shared.js';
import { measurementTypeNames, measurementStatusNames } from './measurement-forms.js';
import { renderMeasurements, showMeasurementForm } from './measurements.js';
import { renderDocumentsHub, openDocumentsBundlePDF } from './documents-hub.js';

// Cambio 117 (v0.6.10): jobs.js quedó con trabajos (lista, ficha, formulario, borrado y exportación por expediente).
// Mediciones: measurements.js, measurement-forms.js y measurement-print.js. Documentación: documents-hub.js.
// Se reexportan para que el resto de la app y las pruebas sigan importando desde jobs.js.
export { renderMeasurementsHub } from './measurements.js';
export { renderDocumentsHub } from './documents-hub.js';
let jobsCache = [];
let trashedCodes = [];
const refreshTrashedCodes = () => trashedJobCodes().then(c => { trashedCodes = c; }).catch(() => {});

export async function renderJobs(root, goHome = () => {}, clientFilter = null, tradeFilter = null) {
  const [jobs, clients, properties, workspaceRecord] = await Promise.all([all('jobs'), all('clients'), all('properties'), get('settings','workspaces')]);
  const workspace = workspaceRecord?.value || {activeTrades:['electricity'],currentTrade:'electricity'};
  const activeTrades = Array.isArray(workspace.activeTrades)&&workspace.activeTrades.length ? workspace.activeTrades : ['electricity'];
  jobsCache = jobs; refreshTrashedCodes();
  const clientMap = new Map(clients.map(c => [c.id,c]));
  const propertyMap = new Map(properties.map(p => [p.id,p]));
  const heading = clientFilter ? `Trabajos de ${clientName(clientMap.get(clientFilter))}` : 'Trabajos';
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">GESTIÓN</p><h1>${esc(heading)}</h1><p class="muted">Cada trabajo funciona como una carpeta digital independiente.</p></div><div class="heading-actions"><button class="secondary" id="back-jobs">← Inicio</button><button class="primary" id="new-job">＋ Nuevo trabajo</button></div></div>
  <section class="panel"><div class="list-toolbar"><div class="search-wrap"><input id="job-search" type="search" placeholder="Buscar por código, trabajo, cliente o inmueble…" aria-label="Buscar trabajos"></div><select id="job-status-filter" aria-label="Filtrar por estado"><option value="">Todos los estados</option>${Object.entries(statusNames).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select><select id="job-trade-filter" aria-label="Filtrar por oficio"><option value="">Todos los oficios</option>${activeTrades.map(id=>`<option value="${id}" ${tradeFilter===id||(!tradeFilter&&workspace.currentTrade===id)?'selected':''}>${specialtyNames[id]||id}</option>`).join('')}</select><span class="count-label" id="job-count"></span></div><div id="job-list" class="client-list"></div></section>`;
  root.querySelector('#back-jobs').onclick = goHome;
  const list=root.querySelector('#job-list'), count=root.querySelector('#job-count'), search=root.querySelector('#job-search'), statusFilter=root.querySelector('#job-status-filter'), tradeSelect=root.querySelector('#job-trade-filter');
  const paint=()=>{
    const q=search.value.trim().toLocaleLowerCase('es'), st=statusFilter.value, trade=tradeSelect.value;
    const filtered=jobs.filter(j=>(!clientFilter||j.clientId===clientFilter)&&(!st||j.status===st)&&(!trade||getJobTradeId(j)===trade)&&[j.code,j.name,j.description,clientName(clientMap.get(j.clientId)),propertyMap.get(j.propertyId)?.name].join(' ').toLocaleLowerCase('es').includes(q)).sort((a,b)=>(b.createdAt||'').localeCompare(a.createdAt||''));
    count.textContent=`${filtered.length} ${filtered.length===1?'trabajo':'trabajos'}`;
    list.innerHTML=filtered.length?filtered.map(j=>`<div class="job-list-item client-row"><button class="job-open-row" data-id="${esc(j.id)}"><span class="avatar">▤</span><span class="client-info"><strong>${esc(j.code)} · ${esc(j.name)}</strong><small>${esc(clientName(clientMap.get(j.clientId)))} · ${esc(propertyMap.get(j.propertyId)?.name||'Sin inmueble')} · ${esc(specialtyNames[j.specialty]||'Especialidad')}</small></span><span class="client-email status-${esc(j.status)}">${esc(statusNames[j.status]||'Pendiente')}</span><span class="row-arrow">›</span></button><button type="button" class="danger job-delete-list" data-delete-job="${esc(j.id)}" title="Eliminar trabajo">Eliminar</button></div>`).join(''):`<div class="empty"><div class="empty-icon">▤</div><strong>${q||st?'No hay coincidencias':'Todavía no hay trabajos'}</strong><p>${q||st?'Probá cambiando la búsqueda o el filtro.':'Creá un trabajo para empezar a organizar tareas, cálculos y documentación.'}</p></div>`;
    list.querySelectorAll('[data-id]').forEach(row=>row.onclick=()=>showJobDetail(root,jobs,clients,properties,row.dataset.id,()=>renderJobs(root,goHome,clientFilter),goHome));
    list.querySelectorAll('[data-delete-job]').forEach(btn=>btn.onclick=async e=>{e.stopPropagation();const target=jobs.find(j=>j.id===btn.dataset.deleteJob);if(target)await deleteJobAndHistory(target,jobs,()=>renderJobs(root,goHome,clientFilter));});
  };
  search.addEventListener('input',paint); statusFilter.addEventListener('change',paint); tradeSelect.addEventListener('change',paint); paint();
  root.querySelector('#new-job').onclick=()=>showJobForm(root,null,clients,properties,clientFilter,async job=>{await put('jobs',job);jobs.push(job);jobsCache=jobs;paint();},activeTrades,tradeFilter||workspace.currentTrade);
}

async function showJobDetail(root,jobs,clients,properties,id,refresh,goHome){
  const job=jobs.find(j=>j.id===id);if(!job)return;
  const [client,property,allCalculations,allMeasurements,allMaterialLists,allQuotes,allProtocols]=await Promise.all([
    Promise.resolve(clients.find(c=>c.id===job.clientId)),
    Promise.resolve(properties.find(p=>p.id===job.propertyId)),
    all('dpms_calculations'),
    all('measurements'),
    all('material_lists'),
    all('labor_quotes'),
    all('srt_protocols')
  ]);
  const calculations=allCalculations.filter(x=>x.jobId===job.id).sort((a,b)=>(b.updatedAt||b.createdAt||'').localeCompare(a.updatedAt||a.createdAt||''));
  const latest=calculations[0]||null;
  const measurements=allMeasurements.filter(x=>x.jobId===job.id).sort((a,b)=>(b.updatedAt||b.createdAt||'').localeCompare(a.updatedAt||a.createdAt||''));
  const latestMeasurement=measurements[0]||null;
  const materialLists=allMaterialLists.filter(x=>x.jobId===job.id);
  const quotes=allQuotes.filter(x=>x.jobId===job.id);
  const protocols=allProtocols.filter(x=>x.jobId===job.id);
  const latestDate=latest?new Intl.DateTimeFormat('es-AR',{dateStyle:'medium',timeStyle:'short'}).format(new Date(latest.updatedAt||latest.createdAt)):null;
  root.innerHTML=`<div class="page-heading"><div><p class="eyebrow">CARPETA DE TRABAJO · ${esc(job.code)}</p><h1>${esc(job.name)}</h1><p class="muted">${esc(clientName(client))} · ${esc(statusNames[job.status]||'Pendiente')}</p></div><div class="heading-actions"><button class="secondary" id="back-job-list">← Trabajos</button><button class="secondary" id="export-job-documents">⇩ Exportar carpeta completa</button><button class="primary" id="edit-job">Editar trabajo</button></div></div>
  <section class="detail-grid"><article class="panel detail-panel"><h2>Información general</h2>${line('Código',job.code)}${line('Especialidad',specialtyNames[job.specialty])}${line('Tipo de trabajo',job.type)}${line('Estado',statusNames[job.status])}${line('Fecha de creación',fmt(job.createdAt))}${line('Fecha prevista',fmt(job.expectedDate))}${line('Descripción',job.description)}${line('Observaciones',job.notes)}</article>
  <article class="panel detail-panel"><h2>Cliente asociado</h2><div class="related-stat"><strong>${esc(clientName(client))}</strong></div>${line('Teléfono',client?.phone)}${line('Email',client?.email)}<h2 style="margin-top:22px">Inmueble asociado</h2><div class="related-stat"><strong>${esc(property?.name||'Sin inmueble asociado')}</strong></div>${line('Dirección',[property?.address,property?.locality,property?.province].filter(Boolean).join(', '))}</article></section>
  <section class="panel" style="margin-top:18px"><div class="section-title"><div><h2>Contenido de la carpeta</h2><p class="muted">Resumen de la información técnica asociada a este trabajo.</p></div></div><div class="job-content-grid"><article class="job-content-card"><div class="job-content-head"><span class="module-icon">⌁</span><span class="job-content-count">${calculations.length} ${calculations.length===1?'cálculo':'cálculos'}</span></div><h3>Cálculos técnicos · DPMS</h3>${latest?`<p class="muted">Último cálculo: ${esc(latestDate)}</p><div class="job-dpms-kpis"><div><span>Potencia aparente</span><strong>${new Intl.NumberFormat('es-AR',{maximumFractionDigits:2}).format(latest.result?.totalVA||0)} VA</strong></div><div><span>Corriente</span><strong>${new Intl.NumberFormat('es-AR',{maximumFractionDigits:2}).format(latest.result?.currentA||0)} A</strong></div></div><p class="job-content-note">${esc(latest.input?.supply==='three'?'Trifásico':'Monofásico')} · ${esc(latest.propertySnapshot?.name||property?.name||'Sin inmueble')}</p>`:`<p class="muted">Todavía no hay cálculos DPMS guardados en este trabajo.</p>`}<button class="secondary" id="open-job-dpms">${latest?'Abrir cálculos y registros':'＋ Crear primer cálculo'}</button></article><article class="job-content-card"><div class="job-content-head"><span class="module-icon">▧</span><span class="job-content-count">${measurements.length} ${measurements.length===1?'registro':'registros'}</span></div><h3>Mediciones e inspecciones</h3>${latestMeasurement?`<p class="muted">Último registro: ${esc(latestMeasurement.title)} · ${esc(fmt(latestMeasurement.date))}</p><p class="job-content-note">${esc(measurementTypeNames[latestMeasurement.type]||'Medición')} · ${esc(measurementStatusNames[latestMeasurement.status]||'Borrador')}</p>`:`<p class="muted">Todavía no hay mediciones ni inspecciones registradas.</p>`}<div class="job-measurement-shortcuts"><button class="secondary" id="open-job-measurements">${measurements.length?'Ver historial':'Ver historial'}</button><button class="primary" data-job-new-measurement="pat">＋ PAT</button><button class="secondary" data-job-new-measurement="rcd">Diferencial</button><button class="secondary" data-job-new-measurement="insulation">Megóhmetro</button><button class="secondary" data-job-new-measurement="continuity">Continuidad</button><button class="secondary" data-job-new-measurement="voltage">Tensión</button><button class="secondary" data-job-new-measurement="visual">Inspección</button><button class="secondary" id="open-job-srt-card">SRT 900/15</button></div></article><article class="job-content-card"><div class="job-content-head"><span class="module-icon">$</span><span class="job-content-count">${quotes.length} ${quotes.length===1?'presupuesto':'presupuestos'}</span></div><h3>Presupuestos</h3>${quotes.length?quotes.map(q=>`<p class="job-content-note">${esc(q.title||'Presupuesto')} · ${esc(q.number||'Sin número')}</p>`).join(''):'<p class="muted">Todavía no hay presupuestos vinculados a este trabajo.</p>'}</article><article class="job-content-card"><div class="job-content-head"><span class="module-icon">▦</span><span class="job-content-count">${materialLists.length} ${materialLists.length===1?'listado':'listados'}</span></div><h3>Materiales</h3>${materialLists.length?materialLists.map(x=>`<p class="job-content-note">${esc(x.title||'Listado sin título')} · ${Number(x.items?.length)||0} ítems</p>`).join(''):'<p class="muted">Todavía no hay listados vinculados a este trabajo.</p>'}</article><article class="job-content-card"><div class="job-content-head"><span class="module-icon">▤</span><span class="job-content-count">Documentación</span></div><h3>Informes y registros</h3><p class="muted">${protocols.length} protocolos SRT · ${calculations.length} cálculos DPMS · ${measurements.length} mediciones.</p><button class="secondary" id="open-job-documents">Ver documentación</button></article></div></section>
  <div class="detail-footer"><small>Creado: ${fmt(job.createdAt)}${job.updatedAt?` · Modificado: ${fmt(job.updatedAt)}`:''}</small><button class="danger" id="delete-job">Eliminar trabajo</button></div>`;
  // Cambio 131: en un trabajo que no es de Electricidad no se muestran DPMS, mediciones ni SRT (salvo que ya tenga alguno cargado).
  const electricJob=getJobTradeId(job)==='electricity';
  if(!electricJob){
    if(!calculations.length) root.querySelector('#open-job-dpms')?.closest('.job-content-card')?.remove();
    if(!measurements.length) root.querySelector('#open-job-measurements')?.closest('.job-content-card')?.remove();
    if(!protocols.length) root.querySelector('#open-job-srt-card')?.remove();
    const docNote=root.querySelector('#open-job-documents')?.previousElementSibling;
    if(docNote&&!calculations.length&&!measurements.length&&!protocols.length) docNote.textContent=`${quotes.length} ${quotes.length===1?'presupuesto':'presupuestos'} · ${materialLists.length} ${materialLists.length===1?'listado':'listados'} de materiales.`;
    // Cambio 133: en un trabajo de Refrigeración, sus cálculos de carga térmica y planillas de service.
    if(getJobTradeId(job)==='refrigeration'){
      const refr=(await all('refrigeration_records')).filter(r=>r.jobId===job.id);
      const loads=refr.filter(r=>r.kind==='cooling-load'), services=refr.filter(r=>r.kind==='service');
      const card=document.createElement('article');card.className='job-content-card';
      card.innerHTML=`<div class="job-content-head"><span class="module-icon">❄</span><span class="job-content-count">${loads.length+services.length} ${loads.length+services.length===1?'registro':'registros'}</span></div><h3>Refrigeración</h3>${loads.map(r=>`<p class="job-content-note">Cálculo de carga térmica · ${esc(r.title||'sin título')} · ${new Intl.NumberFormat('es-AR').format(r.result?.total||0)} frigorías/h</p>`).join('')}${services.map(r=>`<p class="job-content-note">${esc(r.serviceType)} · ${esc(fmt(r.date))}</p>`).join('')}${refr.length?'':'<p class="muted">Todavía no hay cálculos ni planillas vinculados a este trabajo. Se cargan desde Operaciones técnicas › Refrigeración.</p>'}`;
      root.querySelector('.job-content-grid')?.prepend(card);
    }
  }
  root.querySelector('#back-job-list').onclick=refresh;
  root.querySelector('#export-job-documents').onclick=()=>exportRelatedDocuments({jobId:job.id});
  const dpmsBtn=root.querySelector('#open-job-dpms');if(dpmsBtn)dpmsBtn.onclick=()=>renderDPMS(root,job,()=>showJobDetail(root,jobs,clients,properties,id,refresh,goHome));
  const measBtn=root.querySelector('#open-job-measurements');if(measBtn)measBtn.onclick=()=>renderMeasurements(root,job,()=>showJobDetail(root,jobs,clients,properties,id,refresh,goHome));
  root.querySelectorAll('[data-job-new-measurement]').forEach(b=>b.onclick=()=>showMeasurementForm(root,job,null,()=>showJobDetail(root,jobs,clients,properties,id,refresh,goHome),b.dataset.jobNewMeasurement));
  const srtBtn=root.querySelector('#open-job-srt-card');if(srtBtn)srtBtn.onclick=()=>renderSRT(root,job.id,()=>showJobDetail(root,jobs,clients,properties,id,refresh,goHome));
  root.querySelector('#open-job-documents').onclick=()=>renderDocumentsHub(root,goHome,jobId=>openJob(root,jobId,()=>renderDocumentsHub(root,goHome),goHome));
  root.querySelector('#edit-job').onclick=()=>showJobForm(root,job,clients,properties,null,async updated=>{Object.assign(job,updated);await put('jobs',job);await showJobDetail(root,jobs,clients,properties,id,refresh,goHome);});
  root.querySelector('#delete-job').onclick=async()=>deleteJobAndHistory(job,jobs,refresh);
}


export async function exportRelatedDocuments({jobId=null,clientId=null,propertyId=null}={}){
  const [jobs,clients,properties,calculations,measurements,protocols,materialLists,quotes,settings,receipts]=await Promise.all([
    all('jobs'),all('clients'),all('properties'),all('dpms_calculations'),all('measurements'),all('srt_protocols'),all('material_lists'),all('labor_quotes'),all('settings'),all('receipts')
  ]);
  const jobMap=new Map(jobs.map(x=>[x.id,x])),clientMap=new Map(clients.map(x=>[x.id,x])),propertyMap=new Map(properties.map(x=>[x.id,x]));
  const scopeJobs=jobs.filter(j=>(!jobId||j.id===jobId)&&(!clientId||j.clientId===clientId||properties.some(p=>p.id===j.propertyId&&p.clientId===clientId))&&(!propertyId||j.propertyId===propertyId));
  const jobIds=new Set(scopeJobs.map(j=>j.id));
  const belongs=r=>{const j=jobMap.get(r.jobId);return (!jobId||r.jobId===jobId)&&(!clientId||r.clientId===clientId||r.propertyId&&propertyMap.get(r.propertyId)?.clientId===clientId||jobIds.has(r.jobId))&&(!propertyId||r.propertyId===propertyId||jobIds.has(r.jobId));};
  const entries=[
    ...calculations.filter(belongs).map(r=>({kind:'dpms',id:r.id,jobId:r.jobId,record:r,title:`Cálculo DPMS · ${r.title||r.code||'Informe de demanda'}`,date:r.updatedAt||r.createdAt,status:'Cálculo guardado',subtype:'Cálculo DPMS'})),
    ...measurements.filter(belongs).map(r=>({kind:'measurement',id:r.id,jobId:r.jobId,record:r,title:r.title||measurementTypeNames[r.type]||'Medición',date:r.updatedAt||r.createdAt||r.date,status:measurementStatusNames[r.status]||'Borrador',subtype:measurementTypeNames[r.type]||'Medición'})),
    ...protocols.filter(belongs).map(r=>({kind:'srt',id:r.id,jobId:r.jobId,record:r,title:`Protocolo SRT 900/15 · ${r.company||'Establecimiento'}`,date:r.updatedAt||r.createdAt||r.dateFrom,status:'Protocolo guardado',subtype:'Puesta a tierra y continuidad'})),
    ...materialLists.filter(belongs).map(r=>({kind:'material-list',id:r.id,jobId:r.jobId,record:r,title:r.title||'Listado de materiales',date:r.updatedAt||r.createdAt,status:'Listado guardado',subtype:'Materiales'})),
    ...quotes.filter(belongs).map(r=>({kind:'quote',id:r.id,jobId:r.jobId,record:r,title:r.title||`Presupuesto ${r.number||''}`.trim(),date:r.updatedAt||r.createdAt||r.date,status:'Presupuesto guardado',subtype:'Presupuesto'})),
    ...receipts.filter(belongs).map(r=>({kind:'receipt',id:r.id,jobId:r.jobId,record:r,title:`Recibo N.º ${r.number||''}`,date:r.updatedAt||r.createdAt||r.date,status:'Recibo de cobro',subtype:'Recibo de cobro'}))   // Cambio 183
  ].sort((a,b)=>(a.date||'').localeCompare(b.date||''));
  if(!entries.length){alert('No hay documentos vinculados a esta selección para exportar.');return;}
  openDocumentsBundlePDF(entries,jobMap,clientMap,propertyMap,settings.find(x=>x.key==='identity')?.value||{},settings);
}

async function deleteJobAndHistory(job,jobs,refresh){
  const check=await canTrash('job',job.id);
  if(!check.ok){alert(check.message);return;}
  const extra=cascadeText(check.cascade);
  if(!confirm(`¿Eliminar el trabajo «${job.code} · ${job.name}»?${extra?` También se enviarán a la papelera: ${extra}.`:''} Podés restaurarlo desde la Papelera.`))return;
  const result=await trashRecord('job',job.id);
  if(!result.ok){alert(result.message);return;}
  const i=jobs.findIndex(x=>x.id===job.id);if(i>=0)jobs.splice(i,1);
  refresh();
}


function showJobForm(root,existing,clients,properties,selectedClientId,onSave,activeTrades=['electricity'],currentTrade='electricity'){
  const v=existing||{}, overlay=document.createElement('div');overlay.className='modal-backdrop';
  const chosenClient=v.clientId||selectedClientId||clients[0]?.id||'';
  const clientOptions=clients.map(c=>`<option value="${esc(c.id)}" ${chosenClient===c.id?'selected':''}>${esc(clientName(c))}</option>`).join('');
  const propertyOptions=properties.filter(p=>p.clientId===chosenClient);
  overlay.innerHTML=`<form class="modal" id="job-form"><div class="modal-head"><div><p class="eyebrow">${existing?'ACTUALIZAR CARPETA':'NUEVA CARPETA'}</p><h2>${existing?'Editar trabajo':'Crear trabajo'}</h2></div><button type="button" class="icon-button" id="close-job" aria-label="Cerrar">✕</button></div>
  <label>Cliente asociado<select name="clientId" required ${existing?'disabled':''} ${clients.length?'':'disabled'}>${clientOptions}</select></label>
  ${!existing?'<button type="button" class="secondary" id="add-client-from-job">＋ Crear cliente</button>':''}
  <label>Inmueble asociado <span class="optional">(opcional)</span><select name="propertyId"><option value="">Sin inmueble asociado</option>${propertyOptions.map(p=>`<option value="${esc(p.id)}" ${v.propertyId===p.id?'selected':''}>${esc(p.name)}${p.address?' · '+esc(p.address):''}</option>`).join('')}</select></label>
  <label>Nombre del trabajo<input name="name" required maxlength="140" value="${esc(v.name)}" placeholder="Ej.: Instalación eléctrica vivienda"></label>
  <div class="form-grid"><label>Oficio / especialidad<select name="specialty" ${existing?'disabled':''}>${(existing?[v.specialty||v.tradeId||'electricity']:activeTrades).map(id=>`<option value="${esc(id)}" ${(existing?(v.specialty||v.tradeId||'electricity'):currentTrade)===id?'selected':''}>${esc(specialtyNames[id]||id)}</option>`).join('')}</select><small class="optional">El trabajo queda identificado con un único oficio. No cambia clientes ni inmuebles compartidos.</small></label><label>Tipo de trabajo <span class="optional">(opcional)</span><input name="type" maxlength="100" value="${esc(v.type)}" placeholder="Instalación, reparación…"></label></div>
  <div class="form-grid"><label>Estado<select name="status">${Object.entries(statusNames).map(([k,n])=>`<option value="${k}" ${(v.status||'pending')===k?'selected':''}>${n}</option>`).join('')}</select></label><label>Fecha prevista <span class="optional">(opcional)</span><input type="date" name="expectedDate" value="${esc(v.expectedDate)}"></label></div>
  <label>Descripción <span class="optional">(opcional)</span><textarea name="description" rows="3" maxlength="1200">${esc(v.description)}</textarea></label>
  <label>Observaciones <span class="optional">(opcional)</span><textarea name="notes" rows="3" maxlength="1200">${esc(v.notes)}</textarea></label>
  <div class="modal-actions"><button type="button" class="secondary" id="cancel-job">Cancelar</button><button class="primary" type="submit">${existing?'Guardar cambios':'Crear trabajo'}</button></div></form>`;
  root.append(overlay);const form=overlay.querySelector('form'),close=()=>overlay.remove();
  overlay.querySelector('#close-job').onclick=close;overlay.querySelector('#cancel-job').onclick=close;
  const clientSelect=form.elements.clientId,propertySelect=form.elements.propertyId;
  overlay.querySelector('#add-client-from-job')?.addEventListener('click',()=>openClientForm(root,async client=>{
    await put('clients',client);clients.push(client);
    clientSelect.disabled=false;clientSelect.innerHTML=clients.map(c=>`<option value="${esc(c.id)}">${esc(clientName(c))}</option>`).join('');
    clientSelect.value=client.id;
    propertySelect.innerHTML='<option value="">Sin inmueble asociado</option>'+properties.filter(p=>p.clientId===client.id).map(p=>`<option value="${esc(p.id)}">${esc(p.name)}${p.address?' · '+esc(p.address):''}</option>`).join('');
    form.elements.name.focus();
  }));
  if(!existing)clientSelect.addEventListener('change',()=>{const current=properties.filter(p=>p.clientId===clientSelect.value);propertySelect.innerHTML='<option value="">Sin inmueble asociado</option>'+current.map(p=>`<option value="${esc(p.id)}">${esc(p.name)}${p.address?' · '+esc(p.address):''}</option>`).join('');});
  form.addEventListener('submit',async e=>{e.preventDefault();const data=Object.fromEntries(new FormData(form));if(!data.clientId){alert('Creá o seleccioná un cliente antes de guardar el trabajo.');return;}if(existing){data.clientId=existing.clientId;data.specialty=existing.specialty||existing.tradeId||'electricity';}const now=new Date().toISOString();const job={...(existing||{}),...data,tradeId:data.specialty||existing?.tradeId||'electricity',id:existing?.id||crypto.randomUUID(),code:existing?.code||nextCode(),createdAt:existing?.createdAt||now,updatedAt:existing?now:null};await onSave(job);close();});
  form.elements.name.focus();
}
function nextCode(){const year=new Date().getFullYear();const nums=[...jobsCache.map(j=>j.code),...trashedCodes].filter(c=>String(c||'').startsWith(`TR-${year}-`)).map(c=>Number(String(c).split('-').pop())||0);return `TR-${year}-${String(Math.max(0,...nums)+1).padStart(4,'0')}`;}


export async function openJob(root, id, back, goHome = () => {}) {
  const [jobs, clients, properties] = await Promise.all([all('jobs'), all('clients'), all('properties')]);
  jobsCache = jobs; refreshTrashedCodes();
  await showJobDetail(root, jobs, clients, properties, id, back, goHome);
}

