// Cambio 117 (v0.6.10): extraído de labor.js sin cambios de comportamiento.
import { all, put } from './db.js';
import { moveToTrash } from './trash-ui.js';
import { clearAutosave, recoverBarHtml, bindRecoverBar } from './form-autosave.js';
import { getJobTradeId } from './workspaces.js';
import { money, displayClient, esc, uid, normSearch, recordTrade, flash } from './labor-shared.js';
import { ensureTradeMaterialLibrary } from './labor-material-library.js';
import { printMaterialList } from './labor-print.js';

// Biblioteca de materiales, listados guardados y editor de listados.
// ctx comparte el estado de renderLabor: activeMaterialList y listRecovery se leen y escriben a través de ctx.
export function createMaterialViews(ctx){
 const { root, activeTradeId, listDirty, listKey, listSaver, offerRecovery } = ctx;
 const render = () => ctx.render();
const showMaterials=async()=>{
 await ensureTradeMaterialLibrary(activeTradeId);
 let mats=(await all('materials')).filter(m=>recordTrade(m)===activeTradeId);
 let searchTerm='',categoryFilter='Todas';
 const conductorSections={
  bare:['6','10','16','25','35','50','70','95','120'],
  concentric:['2,5/2,5','4/4','6/6','10/10','16/16'],
  prealu:['2x16','2x25','2x35','2x50','2x70','2x95','4x16','4x25','3x25/50','3x35/50','3x50/50','3x70/50','3x95/50','3x150/70'],
  precu:['2x4','2x6','2x10','2x16','4x4','4x6']
 };
 const materialKind=m=>/desnudo.*cobre|cobre.*desnudo/i.test(m.name)?'bare':/conc[eé]ntrico/i.test(m.name)?'concentric':/preensamblado.*aluminio/i.test(m.name)?'prealu':/preensamblado.*cobre/i.test(m.name)?'precu':'';
 const catalogRows=()=>{
  const bare=mats.filter(m=>/desnudo.*cobre|cobre.*desnudo/i.test(m.name));
  const others=mats.filter(m=>!/desnudo.*cobre|cobre.*desnudo/i.test(m.name));
  if(bare.length){
   const preferred=bare.find(m=>m.category==='Conductores y cables'&&m.unit==='metro')||bare[0];
   others.push({...preferred,name:'Conductor de cobre desnudo',category:'Conductores y cables',unit:'metro',standard:preferred.standard||'IRAM 2004',_bareIds:bare.map(m=>m.id)});
  }
  return others;
 };
 const categories=[...new Set(mats.map(m=>m.category))].sort((a,b)=>a.localeCompare(b,'es'));
 const draw=()=>{
  const rows=catalogRows();
  const visible=rows.filter(m=>(categoryFilter==='Todas'||m.category===categoryFilter)&&normSearch(`${m.name} ${m.category} ${m.brand||''} ${m.supplier||''}`).includes(normSearch(searchTerm)));
  root.innerHTML=`<div class="page-heading"><div><p class="eyebrow">PRESUPUESTOS · BIBLIOTECA</p><h1>Biblioteca de materiales</h1><p class="muted">${mats.length} materiales de referencia. Los precios se cargan manualmente según proveedor y fecha.</p></div><div class="labor-actions"><button class="secondary" id="back-labor">← Volver al presupuesto</button><button class="secondary" id="open-material-lists">Mis listados de materiales</button></div></div>
  <section class="panel"><div class="section-title"><div><h2>Agregar material propio</h2><p class="muted">Podés incorporar artículos que no estén en la biblioteca.</p></div></div>
  <div class="material-form"><label>Descripción<input id="mat-name" maxlength="140" placeholder="Ej. Cable unipolar 2,5 mm²"></label><label>Categoría<input id="mat-category" maxlength="60" placeholder="Ej. Conductores y cables"></label><label>Unidad<select id="mat-unit">${['unidad','metro','rollo','bobina','caja','bolsa','kg','litro','juego','kit','barra','paquete','par','m²','m³'].map(x=>`<option>${x}</option>`).join('')}</select></label><label>Norma / referencia técnica<input id="mat-standard" maxlength="120" placeholder="Ej. IRAM NM 247-3"></label><label>Marca / modelo<input id="mat-brand" maxlength="100" placeholder="Opcional"></label><label>Proveedor<input id="mat-supplier" maxlength="100" placeholder="Opcional"></label><label>Precio unitario ($)<input id="mat-price" type="number" min="0" step="0.01" placeholder="Ingresar precio"></label></div><div class="labor-actions"><button class="primary" id="save-material">Guardar material propio</button></div></section>
  <section class="panel"><div class="section-title"><div><h2>Catálogo de materiales</h2><p class="muted">En conductores, elegí sección o configuración antes de incorporarlos a un listado. Los artículos sin precio se incorporan como “A cotizar”.</p></div></div>
  <div class="material-filters"><label>Buscar<input id="mat-search" type="search" placeholder="Ej. diferencial, cable 2,5, jabalina..." value="${esc(searchTerm)}"></label><label>Categoría<select id="mat-category-filter"><option>Todas</option>${categories.map(c=>`<option ${c===categoryFilter?'selected':''}>${esc(c)}</option>`).join('')}</select></label></div>
  <p class="local-note">${visible.length} resultados · ${mats.filter(m=>m.price==null||m.price===0).length} artículos sin precio cargado</p>
  <div id="material-list">${visible.length?visible.map(m=>{const kind=materialKind(m),sections=conductorSections[kind]||[],unipolar=/unipolar/i.test(m.name);return `<article class="labor-price-row"><div class="labor-price-main"><strong>${esc(m.name)}</strong><small>${esc(m.category)} · ${esc(m.unit)}${m.standard?' · '+esc(m.standard):''}${m.brand?' · '+esc(m.brand):''}${m.supplier?' · '+esc(m.supplier):''}${m.isLibrary?' · Biblioteca base':' · Personalizado'}</small>${unipolar?`<label class="material-color-picker">Color<select data-lib-color="${esc(m.id)}"><option value="">Elegir color…</option><option>Marrón</option><option>Rojo</option><option>Negro</option><option>Celeste</option><option>Verde/amarillo</option></select></label>`:''}${sections.length?`<label class="material-color-picker">Sección / configuración<select data-lib-section="${esc(m.id)}"><option value="">Seleccionar…</option>${sections.map(v=>`<option value="${esc(v)}">${esc(v)}${kind==='bare'?' mm²':kind==='concentric'?' mm² por conductor':''}</option>`).join('')}</select></label>`:''}</div><b>${m.price==null||m.price===0?'<span class="muted">A cotizar</span>':money(m.price)}</b><button class="secondary" data-mat-edit="${esc(m.id)}">Editar / precio</button><button class="primary" data-mat-quote="${esc(m.id)}">Al presupuesto</button><button class="secondary" data-mat-add="${esc(m.id)}" data-bare-ids="${esc((m._bareIds||[]).join('|'))}">A un listado</button>${m._bareIds?'<small class="muted">Ficha unificada · no se eliminan registros anteriores</small>':''}<button class="text-button danger" data-mat-del="${esc(m.id)}">Eliminar</button></article>`}).join(''):'<p class="empty-state">No hay materiales que coincidan con la búsqueda.</p>'}</div></section>`;
  root.querySelector('#back-labor').onclick=()=>ctx.openQuoteEditor();
  root.querySelector('#open-material-lists').onclick=()=>showMaterialLists();
  // Cambio 141: desde la biblioteca, un toque y el material pasa al presupuesto en edición (sin listado intermedio).
  root.querySelectorAll('[data-mat-quote]').forEach(b=>b.onclick=()=>{
   const m=catalogRows().find(x=>x.id===b.dataset.matQuote);if(!m)return;
   const kind=materialKind(m),section=root.querySelector(`[data-lib-section="${CSS.escape(m.id)}"]`)?.value||'',color=root.querySelector(`[data-lib-color="${CSS.escape(m.id)}"]`)?.value||'';
   if(kind&&!section)return alert('Seleccioná la sección o configuración del conductor.');
   if(/unipolar/i.test(m.name)&&!color)return alert('Seleccioná el color del conductor.');
   const item=quoteMaterialItem({...m,id:m._bareIds?.[0]||m.id},1,color,section,kind);
   ctx.addItemsToQuote([item]);flash(`Agregado al presupuesto: ${item.name}`);
  });
  root.querySelector('#mat-search').oninput=e=>{searchTerm=e.target.value;const pos=e.target.selectionStart;draw();const el=root.querySelector('#mat-search');el.focus();el.setSelectionRange(pos,pos)};
  root.querySelector('#mat-category-filter').onchange=e=>{categoryFilter=e.target.value;draw()};
  root.querySelector('#save-material').onclick=async()=>{
   const name=root.querySelector('#mat-name').value.trim(),category=root.querySelector('#mat-category').value.trim(),unit=root.querySelector('#mat-unit').value,raw=root.querySelector('#mat-price').value,price=raw===''?null:Number(raw);
   if(!name||!category||(price!==null&&(!Number.isFinite(price)||price<0)))return alert('Completá descripción y categoría. El precio puede quedar pendiente.');
   await put('materials',{id:uid(),tradeId:activeTradeId,name,category,unit,standard:root.querySelector('#mat-standard').value.trim(),brand:root.querySelector('#mat-brand').value.trim(),supplier:root.querySelector('#mat-supplier').value.trim(),price,isLibrary:false,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()});mats=(await all('materials')).filter(m=>recordTrade(m)===activeTradeId);draw();
  };
  root.querySelectorAll('[data-mat-edit]').forEach(b=>b.onclick=()=>{
   const m=mats.find(x=>x.id===b.dataset.matEdit);if(!m)return;
   root.querySelector('#mat-name').value=m.name;root.querySelector('#mat-category').value=m.category;root.querySelector('#mat-unit').value=m.unit;root.querySelector('#mat-standard').value=m.standard||'';root.querySelector('#mat-brand').value=m.brand||'';root.querySelector('#mat-supplier').value=m.supplier||'';root.querySelector('#mat-price').value=m.price??'';
   const save=root.querySelector('#save-material');save.textContent='Guardar cambios';save.onclick=async()=>{
    Object.assign(m,{name:root.querySelector('#mat-name').value.trim(),category:root.querySelector('#mat-category').value.trim(),unit:root.querySelector('#mat-unit').value,standard:root.querySelector('#mat-standard').value.trim(),brand:root.querySelector('#mat-brand').value.trim(),supplier:root.querySelector('#mat-supplier').value.trim(),price:root.querySelector('#mat-price').value===''?null:Number(root.querySelector('#mat-price').value),updatedAt:new Date().toISOString()});
    if(!m.name||!m.category||(m.price!==null&&(!Number.isFinite(m.price)||m.price<0)))return alert('Revisá descripción, categoría y precio.');
    await put('materials',m);mats=(await all('materials')).filter(m=>recordTrade(m)===activeTradeId);draw();
   };root.querySelector('#mat-name').focus();
  });
  root.querySelectorAll('[data-mat-del]').forEach(b=>b.onclick=async()=>{if(await moveToTrash('material',b.dataset.matDel,'este material de la biblioteca',{note:'Los presupuestos guardados conservarán sus valores.'})){mats=await all('materials');draw()}});
  root.querySelectorAll('[data-mat-add]').forEach(b=>b.onclick=async()=>{
   const m=catalogRows().find(x=>x.id===b.dataset.matAdd);if(!m)return;
   const kind=materialKind(m),section=root.querySelector(`[data-lib-section="${CSS.escape(m.id)}"]`)?.value||'',color=root.querySelector(`[data-lib-color="${CSS.escape(m.id)}"]`)?.value||'';
   if(kind&&!section)return alert('Seleccioná la sección o configuración del conductor.');
   if(/unipolar/i.test(m.name)&&!color)return alert('Seleccioná el color del conductor.');
   ctx.activeMaterialList=ctx.activeMaterialList||{id:null,title:'',clientId:'',propertyId:'',jobId:'',items:[],notes:'',createdAt:new Date().toISOString()};
   const suffix=section?` · Sección: ${section}${kind==='bare'?' mm²':kind==='concentric'?' mm² por conductor':''}`:'';
   const itemName=m.name+suffix;
   ctx.activeMaterialList.items=ctx.activeMaterialList.items||[];
   const targetId=m._bareIds?.[0]||m.id;
   const existing=ctx.activeMaterialList.items.find(x=>x.materialId===targetId&&(x.color||'')===color&&(x.section||'')===section);
   if(existing)existing.quantity=(Number(existing.quantity)||0)+1;
   else ctx.activeMaterialList.items.push({materialId:targetId,name:itemName,baseName:m.name,category:m.category,unit:m.unit,quantity:1,standard:m.standard||'',brand:m.brand||'',price:m.price??null,...(color?{color}:{}),...(section?{section}:{})});
   showMaterialListEditor();
  });
 };
 draw();
};
const showMaterialLists=async()=>{
 const lists=(await all('material_lists')).filter(x=>recordTrade(x)===activeTradeId).sort((a,b)=>(b.updatedAt||'').localeCompare(a.updatedAt||''));
 root.innerHTML=`<div class="page-heading"><div><p class="eyebrow">GESTIÓN DOCUMENTAL · MATERIALES</p><h1>Mis listados de materiales</h1><p class="muted">Documentos independientes de los presupuestos. Podés crearlos sin cliente ni expediente.</p></div><button class="secondary" id="back-labor">← Presupuestos</button></div><div class="labor-actions"><button class="primary" id="new-material-list">＋ Nuevo listado de materiales</button></div><section class="panel">${lists.length?lists.map(l=>`<article class="labor-price-row"><div class="labor-price-main"><strong>${esc(l.title||'Listado sin título')}</strong><small>${(l.items||[]).length} materiales · ${esc(l.clientName||'Sin cliente asociado')} · Actualizado ${new Date(l.updatedAt||l.createdAt||Date.now()).toLocaleDateString('es-AR')}</small></div><button class="secondary" data-open-list="${esc(l.id)}">Abrir</button><button class="secondary" data-copy-list="${esc(l.id)}">Duplicar</button><button class="text-button danger" data-delete-list="${esc(l.id)}">Eliminar</button></article>`).join(''):'<p class="empty-state">Todavía no creaste listados. Podés preparar uno para cotizar materiales sin armar un presupuesto de mano de obra.</p>'}</section>`;
 root.querySelector('#back-labor').onclick=()=>render();
 root.querySelector('#new-material-list').onclick=()=>{ctx.activeMaterialList={id:null,tradeId:activeTradeId,title:'',clientId:'',propertyId:'',jobId:'',items:[],notes:'',createdAt:new Date().toISOString()};showMaterialListEditor()};
 root.querySelectorAll('[data-open-list]').forEach(b=>b.onclick=async()=>{ctx.activeMaterialList=(await all('material_lists')).find(x=>x.id===b.dataset.openList);showMaterialListEditor()});
 root.querySelectorAll('[data-copy-list]').forEach(b=>b.onclick=async()=>{const src=(await all('material_lists')).find(x=>x.id===b.dataset.copyList);ctx.activeMaterialList={...structuredClone(src),id:null,tradeId:activeTradeId,title:`${src.title||'Listado'} (copia)`,createdAt:new Date().toISOString()};showMaterialListEditor()});
 root.querySelectorAll('[data-delete-list]').forEach(b=>b.onclick=async()=>{if(await moveToTrash('materialList',b.dataset.deleteList,'este listado de materiales',{note:'No afecta presupuestos ni biblioteca.'}))showMaterialLists()});
};
const showMaterialListEditor=async()=>{
 if(!ctx.activeMaterialList)return showMaterialLists();
 await ensureTradeMaterialLibrary(recordTrade(ctx.activeMaterialList));
 // Cambio 132: solo los materiales del oficio del listado.
 const mats=(await all('materials')).filter(m=>recordTrade(m)===recordTrade(ctx.activeMaterialList)),clients=await all('clients'),properties=await all('properties'),jobs=await all('jobs'),quotes=await all('labor_quotes');
 const list=ctx.activeMaterialList; list.items=list.items||[];
 const lKey=listKey(list);const offeredList=await offerRecovery(lKey,list);if(offeredList)ctx.listRecovery=offeredList;const showListRecovery=ctx.listRecovery&&ctx.listRecovery.key===lKey;
 const drawItems=()=>{
  const box=root.querySelector('#ml-items'); if(!box)return;
  box.innerHTML=list.items.length?list.items.map((it,i)=>`<div class="labor-quote-item material-list-row"><div><strong>${esc(it.name)}${it.color?' · '+esc(it.color):''}</strong><small>${esc(it.category||'Material')} · ${esc(it.unit)}${it.standard?' · '+esc(it.standard):''}${it.brand?' · '+esc(it.brand):''}</small></div><label>Cant.<input type="number" min="1" step="1" value="${Math.max(1,Math.round(Number(it.quantity)||1))}" data-ml-qty="${i}"></label><button class="icon-button" data-ml-remove="${i}" title="Quitar">×</button></div>`).join(''):'<p class="empty-state">El listado todavía está vacío. Buscá y agregá materiales arriba.</p>';
  box.querySelectorAll('[data-ml-qty]').forEach(el=>el.onchange=()=>{list.items[Number(el.dataset.mlQty)].quantity=Math.max(1,Math.round(Number(el.value)||1));el.value=list.items[Number(el.dataset.mlQty)].quantity;listSaver.schedule()});
  box.querySelectorAll('[data-ml-remove]').forEach(el=>el.onclick=()=>{list.items.splice(Number(el.dataset.mlRemove),1);drawItems();updateCount()});
  updateCount();
 };
 const updateCount=()=>{listSaver.schedule();const el=root.querySelector('#ml-count');if(el)el.textContent=`${list.items.length} renglones`;const pdf=root.querySelector('#ml-pdf'),link=root.querySelector('#ml-link-quote');if(pdf)pdf.disabled=!list.items.length;if(link)link.disabled=!list.items.length};
 const addMaterial=(m,qty,color='',section='')=>{if(!m)return;const q=Math.max(1,Math.round(Number(qty)||1));const kind=materialKind(m);const suffix=section?` · ${kind==='bare'?'Sección':kind==='concentric'?'Sección por conductor':'Configuración'}: ${section}${kind==='bare'?' mm²':kind==='concentric'?' mm² por conductor':''}`:'';const itemName=m.name+suffix;const existing=list.items.find(x=>x.materialId===m.id&&(x.color||'')===color&&(x.section||'')===section);if(existing)existing.quantity=(Number(existing.quantity)||0)+q;else list.items.push({materialId:m.id,name:itemName,baseName:m.name,category:m.category,unit:m.unit,quantity:q,standard:m.standard||'',brand:m.brand||'',price:m.price??null,...(color?{color}:{}),...(section?{section}:{})});drawItems();};
 const conductorSections={
  bare:['6','10','16','25','35','50','70','95','120'],
  concentric:['2,5/2,5','4/4','6/6','10/10','16/16'],
  prealu:['2x16','2x25','2x35','2x50','2x70','2x95','4x16','4x25','3x25/50','3x35/50','3x50/50','3x70/50','3x95/50','3x150/70'],
  precu:['2x4','2x6','2x10','2x16','4x4','4x6']
 };
 const materialKind=m=>/desnudo.*cobre|cobre.*desnudo/i.test(m.name)?'bare':/conc[eé]ntrico/i.test(m.name)?'concentric':/preensamblado.*aluminio/i.test(m.name)?'prealu':/preensamblado.*cobre/i.test(m.name)?'precu':'';
 const renderResults=()=>{const target=root.querySelector('#ml-results');if(!target)return;const q=normSearch(root.querySelector('#ml-search')?.value||''),category=root.querySelector('#ml-category')?.value||'Todas';let source=mats;
  // Unificar nombres heredados de conductor desnudo de cobre: una sola ficha, sección seleccionable y unidad metro.
  const bareRows=mats.filter(m=>/desnudo.*cobre|cobre.*desnudo/i.test(m.name));
  source=mats.filter(m=>!/desnudo.*cobre|cobre.*desnudo/i.test(m.name));
  if(bareRows.length){const canonical={...bareRows[0],id:bareRows[0].id,name:'Conductor de cobre desnudo',category:'Conductores y cables',unit:'metro',standard:'IRAM 2004'};source.push(canonical);}
  const found=source.filter(m=>(category==='Todas'||m.category===category)&&(!q||normSearch(`${m.name} ${m.category} ${m.brand||''} ${m.standard||''}`).includes(q)));
  target.innerHTML=found.length?found.map(m=>{const isUnipolar=/unipolar/i.test(m.name),kind=materialKind(m),sections=conductorSections[kind]||[];return `<article class="labor-price-row material-catalog-row"><div class="labor-price-main"><strong>${esc(m.name)}</strong><small>${esc(m.category)} · ${esc(m.unit)}${m.standard?' · '+esc(m.standard):''}${m.brand?' · '+esc(m.brand):''}</small>${isUnipolar?`<label class="material-color-picker">Color<select data-ml-color="${esc(m.id)}"><option value="">Elegir color…</option><option>Marrón</option><option>Rojo</option><option>Negro</option><option>Celeste</option><option>Verde/amarillo</option></select></label>`:''}${sections.length?`<label class="material-color-picker">Sección / configuración<select data-ml-section="${esc(m.id)}"><option value="">Seleccionar…</option>${sections.map(v=>`<option value="${esc(v)}">${esc(v)}${kind==='bare'?' mm²':kind==='concentric'?' mm² por conductor':''}</option>`).join('')}</select></label>`:''}</div><button type="button" class="small primary" data-pick-material="${esc(m.id)}">Agregar</button></article>`}).join(''):'<p class="muted material-hint">No hay materiales que coincidan con esos filtros. Podés agregar uno personalizado.</p>';
  target.querySelectorAll('[data-pick-material]').forEach(b=>b.onclick=()=>{const m=source.find(x=>x.id===b.dataset.pickMaterial),color=root.querySelector(`[data-ml-color="${CSS.escape(m.id)}"]`)?.value||'',section=root.querySelector(`[data-ml-section="${CSS.escape(m.id)}"]`)?.value||'';if(/unipolar/i.test(m.name)&&!color)return alert('Seleccioná el color del conductor.');if(materialKind(m)&&!section)return alert('Seleccioná la sección o configuración del conductor.');addMaterial(m,root.querySelector('#ml-quick-qty').value,color,section)});};
 root.innerHTML=`<div class="page-heading"><div><p class="eyebrow">DOCUMENTO INDEPENDIENTE</p><h1>${list.id?'Editar listado':'Nuevo listado de materiales'}</h1><p class="muted">Buscá materiales a la izquierda y mirá cómo se completa el listado a la derecha. No necesitás guardar entre incorporaciones.</p></div><button class="secondary" id="back-lists">← Mis listados</button></div>${showListRecovery?recoverBarHtml(ctx.listRecovery):''}
 <section class="panel material-list-meta"><div class="material-form"><label>Nombre del listado<input id="ml-title" value="${esc(list.title||'')}" placeholder="Ej. Materiales instalación vivienda"></label><label>Cliente (opcional)<select id="ml-client"><option value="">Sin asociar</option>${clients.map(c=>`<option value="${esc(c.id)}" ${list.clientId===c.id?'selected':''}>${esc(displayClient(c))}</option>`).join('')}</select></label><label>Inmueble (opcional)<select id="ml-property"><option value="">Sin asociar</option>${properties.filter(p=>!list.clientId||p.clientId===list.clientId).map(p=>`<option value="${esc(p.id)}" ${list.propertyId===p.id?'selected':''}>${esc(p.name||p.address||'Inmueble')}</option>`).join('')}</select></label><label>Expediente (opcional)<select id="ml-job"><option value="">Sin asociar</option>${jobs.filter(j=>(getJobTradeId(j)===recordTrade(list)||j.id===list.jobId)&&(!list.clientId||j.clientId===list.clientId)&&(!list.propertyId||j.propertyId===list.propertyId)).map(j=>`<option value="${esc(j.id)}" ${list.jobId===j.id?'selected':''}>${esc(j.code||'Trabajo')} · ${esc(j.name||'')}</option>`).join('')}</select></label></div></section>
 <div class="labor-layout material-builder-layout"><section class="panel labor-catalog material-builder-catalog"><div class="section-title"><div><h2>Catálogo de materiales</h2><p class="muted">Buscá, elegí cantidad y agregá. El listado se actualiza sin cambiar de pantalla.</p></div></div>
 <div class="material-quick-add"><label class="material-search-label">Buscar material<input id="ml-search" type="search" autocomplete="off" placeholder="Buscar por nombre, marca, categoría o norma..."></label><label class="material-qty-label">Cantidad<input id="ml-quick-qty" type="number" min="1" step="1" value="1"></label></div><div class="labor-filters material-catalog-filters"><label>Categoría<select id="ml-category"><option value="Todas">Todas las categorías</option>${[...new Set(mats.map(m=>m.category).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es')).map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('')}</select></label></div><div id="ml-results" class="labor-price-list"></div>
 <details class="material-custom-details"><summary>＋ Agregar material personalizado</summary><div class="material-form"><label>Descripción<input id="ml-custom-name" placeholder="Descripción del material"></label><label>Unidad<input id="ml-custom-unit" value="unidad"></label><label>Cantidad<input id="ml-custom-qty" type="number" min="1" step="1" value="1"></label></div><button class="secondary" id="ml-add-custom">Agregar al listado</button></details></section>
 <aside class="panel labor-quote-panel material-builder-summary"><div class="section-title"><div><h2>Listado en preparación</h2><p class="muted" id="ml-count">${list.items.length} renglones</p></div></div><div id="ml-items" class="labor-quote-items"></div><label class="labor-notes">Observaciones<textarea id="ml-notes" rows="3">${esc(list.notes||'')}</textarea></label><div class="labor-actions"><button class="primary" id="ml-save">Guardar listado</button><button class="secondary" id="ml-pdf" ${list.items.length?'':'disabled'}>Exportar / imprimir PDF</button></div><p class="local-note">El listado se guarda de forma independiente. Podés seguir agregando o quitando materiales antes y después de guardar.</p>
 <section class="material-link-quote"><h3>Pasar estos materiales a un presupuesto</h3><p class="muted">Se copian los renglones y se abre el presupuesto. No hace falta guardar el listado antes.</p><div class="material-form"><label>Presupuesto<select id="ml-quote">${ctx.activeQuote?`<option value="__active">El presupuesto que estoy armando${ctx.activeQuote.number?` (N.º ${esc(ctx.activeQuote.number)})`:''}</option>`:`<option value="__new">Un presupuesto nuevo</option>`}${quotes.filter(q=>recordTrade(q)===recordTrade(list)&&q.id!==ctx.activeQuote?.id).sort((a,b)=>(b.updatedAt||'').localeCompare(a.updatedAt||'')).map(q=>`<option value="${esc(q.id)}">${esc(q.title||'Presupuesto')} · N.º ${esc(q.number||'Borrador')}</option>`).join('')}</select></label><button class="primary" id="ml-link-quote" ${list.items.length?'':'disabled'}>Pasar al presupuesto</button></div></section></aside></div>`;
 root.querySelector('#back-lists').onclick=async()=>{if(await listDirty()){if(!confirm('¿Salir sin guardar? Se descartan los cambios hechos en este listado.'))return;listSaver.stop();await clearAutosave(listKey(list));listSaver.resume();}showMaterialLists();};
 if(showListRecovery)bindRecoverBar(root,{onContinue:async()=>{const data=structuredClone(ctx.listRecovery.data);for(const k of Object.keys(list))delete list[k];Object.assign(list,data);ctx.listRecovery=null;await showMaterialListEditor();},onDiscard:async()=>{await clearAutosave(lKey);ctx.listRecovery=null;}});
 root.querySelector('#ml-title').addEventListener('input',e=>{list.title=e.target.value;listSaver.schedule();});root.querySelector('#ml-notes').addEventListener('input',e=>{list.notes=e.target.value;listSaver.schedule();});
 root.querySelector('#ml-client').onchange=e=>{list.clientId=e.target.value;list.propertyId='';list.jobId='';showMaterialListEditor()};
 root.querySelector('#ml-property').onchange=e=>{list.propertyId=e.target.value;const prop=properties.find(x=>x.id===list.propertyId);if(prop)list.clientId=prop.clientId;if(list.jobId&&!jobs.some(j=>j.id===list.jobId&&j.propertyId===list.propertyId))list.jobId='';showMaterialListEditor()};
 root.querySelector('#ml-job').onchange=e=>{list.jobId=e.target.value;const job=jobs.find(x=>x.id===list.jobId);if(job){list.clientId=job.clientId||'';list.propertyId=job.propertyId||'';}showMaterialListEditor()};
 root.querySelector('#ml-search').oninput=renderResults;root.querySelector('#ml-category').onchange=renderResults;
 root.querySelector('#ml-add-custom').onclick=()=>{const name=root.querySelector('#ml-custom-name').value.trim(),unit=root.querySelector('#ml-custom-unit').value.trim()||'unidad',quantity=Math.max(1,Math.round(Number(root.querySelector('#ml-custom-qty').value)||1));if(!name)return alert('Ingresá la descripción del material.');list.items.push({name,category:'Personalizado',unit,quantity,standard:'',price:null});root.querySelector('#ml-custom-name').value='';drawItems();root.querySelector('#ml-custom-name').focus()};
 root.querySelector('#ml-save').onclick=async()=>{list.title=root.querySelector('#ml-title').value.trim()||'Listado de materiales';list.clientId=root.querySelector('#ml-client').value;list.propertyId=root.querySelector('#ml-property').value;list.jobId=root.querySelector('#ml-job').value;const selectedProperty=properties.find(x=>x.id===list.propertyId),selectedJob=jobs.find(x=>x.id===list.jobId);if(selectedProperty){if(list.clientId&&selectedProperty.clientId!==list.clientId)return alert('El inmueble seleccionado no pertenece al cliente elegido. Revisá las vinculaciones.');list.clientId=selectedProperty.clientId||list.clientId;}if(selectedJob){if(list.clientId&&selectedJob.clientId&&selectedJob.clientId!==list.clientId)return alert('El trabajo seleccionado pertenece a otro cliente. Revisá las vinculaciones.');if(list.propertyId&&selectedJob.propertyId&&selectedJob.propertyId!==list.propertyId)return alert('El trabajo seleccionado pertenece a otro inmueble. Revisá las vinculaciones.');list.clientId=selectedJob.clientId||list.clientId;list.propertyId=selectedJob.propertyId||list.propertyId;}list.clientName=displayClient(clients.find(c=>c.id===list.clientId));list.notes=root.querySelector('#ml-notes').value;list.updatedAt=new Date().toISOString();list.createdAt=list.createdAt||list.updatedAt;list.id=list.id||uid();await put('material_lists',list);await clearAutosave(listKey({}));await clearAutosave(listKey(list));ctx.listRecovery=null;ctx.activeMaterialList=list;flash('Listado guardado. Seguís en el listado.');const y=window.scrollY;await showMaterialListEditor();window.scrollTo(0,y)};
 root.querySelector('#ml-pdf').onclick=()=>{list.title=root.querySelector('#ml-title').value.trim()||'Listado de materiales';list.clientName=displayClient(clients.find(c=>c.id===root.querySelector('#ml-client').value));list.notes=root.querySelector('#ml-notes').value;printMaterialList(list)};
 root.querySelector('#ml-link-quote').onclick=async()=>{
  if(!list.items.length)return alert('El listado está vacío.');
  const choice=root.querySelector('#ml-quote').value;
  const items=list.items.map(it=>({type:'material',materialId:it.materialId||null,name:it.name+(it.color?' · Color: '+it.color:''),unit:it.unit,quantity:it.quantity,unitPrice:Number(it.price)||0,sourceLabel:Number(it.price)>0?'Precio cargado en biblioteca':'Pendiente de cotización',standard:it.standard||''}));
  let target=null;
  if(choice==='__active'||choice==='__new'){target=ctx.activeQuote;}
  else{
   const saved=(await all('labor_quotes')).find(x=>x.id===choice);if(!saved)return alert('Elegí un presupuesto.');
   if(ctx.activeQuote&&ctx.activeQuote.id!==saved.id&&await ctx.quoteDirty()&&!confirm('El presupuesto que estabas armando tiene cambios sin guardar. ¿Abrir el otro igual? (los cambios quedan en la copia de respaldo)'))return;
   target=saved;
  }
  if(target&&((list.clientId&&target.clientId&&list.clientId!==target.clientId)||(list.propertyId&&target.propertyId&&list.propertyId!==target.propertyId)||(list.jobId&&target.jobId&&list.jobId!==target.jobId)))return alert('Ese presupuesto es de otro cliente, inmueble o trabajo. Revisá las vinculaciones antes de copiar materiales.');
  if(choice!=='__active'&&choice!=='__new')ctx.activeQuote=structuredClone(target);
  if(!ctx.activeQuote)ctx.activeQuote={items:[],tradeId:recordTrade(list),clientId:list.clientId||'',propertyId:list.propertyId||'',jobId:list.jobId||'',title:list.title||''};
  const q=ctx.activeQuote;if(!q.clientId&&list.clientId)q.clientId=list.clientId;if(!q.propertyId&&list.propertyId)q.propertyId=list.propertyId;if(!q.jobId&&list.jobId)q.jobId=list.jobId;
  ctx.addItemsToQuote(items);
  flash(`${items.length} ${items.length===1?'material pasó':'materiales pasaron'} al presupuesto. Revisalo y tocá «Guardar presupuesto».`);
  await ctx.openQuoteEditor();
 };
 renderResults();drawItems();
};
 return { showMaterials, showMaterialLists, showMaterialListEditor };
}

// Cambio 141: renglón de material para el presupuesto (mismo formato que al pasar un listado).
const PICKER_SECTIONS={
 bare:['6','10','16','25','35','50','70','95','120'],
 concentric:['2,5/2,5','4/4','6/6','10/10','16/16'],
 prealu:['2x16','2x25','2x35','2x50','2x70','2x95','4x16','4x25','3x25/50','3x35/50','3x50/50','3x70/50','3x95/50','3x150/70'],
 precu:['2x4','2x6','2x10','2x16','4x4','4x6']
};
const isBare=m=>/desnudo.*cobre|cobre.*desnudo/i.test(m.name);
const pickerKind=m=>isBare(m)?'bare':/conc[eé]ntrico/i.test(m.name)?'concentric':/preensamblado.*aluminio/i.test(m.name)?'prealu':/preensamblado.*cobre/i.test(m.name)?'precu':'';
const sectionSuffix=(kind,section)=>section?` · ${kind==='bare'?'Sección':kind==='concentric'?'Sección por conductor':'Configuración'}: ${section}${kind==='bare'?' mm²':kind==='concentric'?' mm² por conductor':''}`:'';
function quoteMaterialItem(m,qty,color='',section='',kind=pickerKind(m)){
 const price=Number(m.price)||0;
 return {type:'material',materialId:m.id||null,name:m.name+sectionSuffix(kind,section)+(color?' · Color: '+color:''),unit:m.unit||'unidad',quantity:Math.max(1,Math.round(Number(qty)||1)),unitPrice:price,sourceLabel:price>0?'Precio cargado en biblioteca':'Pendiente de cotización',standard:m.standard||''};
}
const PICKER_UNITS=['unidad','metro','juego','kit','par','rollo','caja','bolsa','kg','litro','barra','paquete','m²','m³'];
const PICKER_LIMIT=25;

// Buscador de materiales dentro del presupuesto en edición. state guarda búsqueda/categoría/aviso entre dibujos.
// onAdd(items, etiqueta) suma los renglones al presupuesto; onClose cierra el buscador.
export async function mountQuoteMaterialPicker(host,{tradeId,clientId='',state,onAdd,onClose}){
 if(!host)return;
 await ensureTradeMaterialLibrary(tradeId);
 const mats=(await all('materials')).filter(m=>recordTrade(m)===tradeId);
 const bare=mats.filter(isBare),source=mats.filter(m=>!isBare(m));
 if(bare.length)source.push({...bare[0],name:'Conductor de cobre desnudo',category:'Conductores y cables',unit:'metro',standard:'IRAM 2004'});
 const lists=(await all('material_lists')).filter(l=>recordTrade(l)===tradeId&&(l.items||[]).length)
  .sort((a,b)=>((b.clientId&&b.clientId===clientId)-(a.clientId&&a.clientId===clientId))||(b.updatedAt||'').localeCompare(a.updatedAt||''));
 const categories=[...new Set(source.map(m=>m.category).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es'));
 host.innerHTML=`<div class="section-title"><div><h3>Agregar materiales</h3><p class="muted">Buscá y tocá «Agregar»: el material pasa directo a este presupuesto. Si no tiene precio queda «A cotizar» y se lo podés poner arriba, en el renglón.</p></div><button type="button" class="secondary small" id="qmp-close">Listo, cerrar</button></div>
 <div class="material-quick-add"><label class="material-search-label">Buscar material<input id="qmp-search" type="search" autocomplete="off" value="${esc(state.search)}" placeholder="Ej. ménsula, caño de cobre, cable…"></label><label class="material-qty-label">Cantidad<input id="qmp-qty" type="number" min="1" step="1" inputmode="numeric" value="1"></label></div>
 <div class="labor-filters material-catalog-filters"><label>Categoría<select id="qmp-category"><option value="Todas">Todas las categorías</option>${categories.map(c=>`<option ${c===state.category?'selected':''}>${esc(c)}</option>`).join('')}</select></label></div>
 <p class="qmp-status" id="qmp-status" role="status" aria-live="polite">${esc(state.status||'')}</p>
 <div id="qmp-results" class="labor-price-list"></div>
 <details class="material-custom-details" id="qmp-custom"><summary>＋ Un material que no está en la lista</summary><div class="material-form"><label>Descripción<input id="qmp-custom-name" maxlength="140" placeholder="Ej. Juego de ménsulas 45 cm"></label><label>Unidad<select id="qmp-custom-unit">${PICKER_UNITS.map(u=>`<option>${u}</option>`).join('')}</select></label><label>Cantidad<input id="qmp-custom-qty" type="number" min="1" step="1" value="1"></label><label>Precio unitario ($)<input id="qmp-custom-price" type="number" min="0" step="0.01" inputmode="decimal" placeholder="Vacío = a cotizar"></label></div><label class="qmp-check"><input type="checkbox" id="qmp-custom-save"> Guardarlo también en mi biblioteca de materiales</label><button type="button" class="secondary" id="qmp-add-custom">Agregar al presupuesto</button></details>
 ${lists.length?`<details class="material-custom-details" id="qmp-lists"><summary>Traer un listado de materiales guardado</summary><div class="material-form"><label>Listado<select id="qmp-list">${lists.map(l=>`<option value="${esc(l.id)}">${esc(l.title||'Listado sin título')} · ${(l.items||[]).length} materiales${l.clientName?' · '+esc(l.clientName):''}</option>`).join('')}</select></label></div><button type="button" class="secondary" id="qmp-add-list">Copiar sus materiales al presupuesto</button></details>`:''}`;
 const qty=()=>host.querySelector('#qmp-qty').value;
 const drawResults=()=>{
  const q=normSearch(state.search),found=source.filter(m=>(state.category==='Todas'||m.category===state.category)&&(!q||normSearch(`${m.name} ${m.category} ${m.brand||''} ${m.standard||''}`).includes(q)));
  const shown=found.slice(0,PICKER_LIMIT),box=host.querySelector('#qmp-results');
  box.innerHTML=(shown.length?shown.map(m=>{const kind=pickerKind(m),sections=PICKER_SECTIONS[kind]||[],unipolar=/unipolar/i.test(m.name),price=Number(m.price)||0;return `<article class="labor-price-row material-catalog-row"><div class="labor-price-main"><strong>${esc(m.name)}</strong><small>${esc(m.category)} · ${esc(m.unit)} · ${price>0?money(price):'A cotizar'}</small>${unipolar?`<label class="material-color-picker">Color<select data-qmp-color="${esc(m.id)}"><option value="">Elegir color…</option><option>Marrón</option><option>Rojo</option><option>Negro</option><option>Celeste</option><option>Verde/amarillo</option></select></label>`:''}${sections.length?`<label class="material-color-picker">Sección / configuración<select data-qmp-section="${esc(m.id)}"><option value="">Seleccionar…</option>${sections.map(v=>`<option value="${esc(v)}">${esc(v)}${kind==='bare'?' mm²':kind==='concentric'?' mm² por conductor':''}</option>`).join('')}</select></label>`:''}</div><button type="button" class="small primary" data-qmp-add="${esc(m.id)}">Agregar</button></article>`}).join(''):'<p class="muted material-hint">No hay materiales con esa búsqueda. Cargalo abajo en «Un material que no está en la lista».</p>')
   +(found.length>shown.length?`<p class="muted material-hint">Hay ${found.length-shown.length} más. Escribí en «Buscar material» para encontrarlo más rápido.</p>`:'');
  box.querySelectorAll('[data-qmp-add]').forEach(b=>b.onclick=()=>{
   const m=source.find(x=>x.id===b.dataset.qmpAdd);if(!m)return;
   const kind=pickerKind(m),color=box.querySelector(`[data-qmp-color="${CSS.escape(m.id)}"]`)?.value||'',section=box.querySelector(`[data-qmp-section="${CSS.escape(m.id)}"]`)?.value||'';
   if(/unipolar/i.test(m.name)&&!color)return alert('Seleccioná el color del conductor.');
   if(kind&&!section)return alert('Seleccioná la sección o configuración del conductor.');
   const item=quoteMaterialItem(m,qty(),color,section,kind);onAdd([item],`${item.name} (×${item.quantity})`);
  });
 };
 host.querySelector('#qmp-search').oninput=e=>{state.search=e.target.value;drawResults();};
 host.querySelector('#qmp-category').onchange=e=>{state.category=e.target.value;drawResults();};
 host.querySelector('#qmp-close').onclick=()=>onClose();
 host.querySelector('#qmp-add-custom').onclick=async()=>{
  const name=host.querySelector('#qmp-custom-name').value.trim(),unit=host.querySelector('#qmp-custom-unit').value,raw=host.querySelector('#qmp-custom-price').value,price=raw===''?null:Number(raw);
  if(!name)return alert('Escribí la descripción del material.');
  if(price!==null&&(!Number.isFinite(price)||price<0))return alert('Revisá el precio. Podés dejarlo vacío y queda «A cotizar».');
  let id=null;
  if(host.querySelector('#qmp-custom-save').checked){const now=new Date().toISOString();id=uid();await put('materials',{id,tradeId,name,category:'Materiales propios',unit,standard:'',brand:'',supplier:'',price,isLibrary:false,createdAt:now,updatedAt:now});}
  const item=quoteMaterialItem({id,name,unit,price},host.querySelector('#qmp-custom-qty').value,'','','');
  onAdd([item],`${item.name} (×${item.quantity})`);
 };
 host.querySelector('#qmp-add-list')?.addEventListener('click',()=>{
  const l=lists.find(x=>x.id===host.querySelector('#qmp-list').value);if(!l)return;
  const items=l.items.map(it=>({type:'material',materialId:it.materialId||null,name:it.name+(it.color?' · Color: '+it.color:''),unit:it.unit,quantity:it.quantity,unitPrice:Number(it.price)||0,sourceLabel:Number(it.price)>0?'Precio cargado en biblioteca':'Pendiente de cotización',standard:it.standard||''}));
  onAdd(items,`${items.length} materiales del listado «${l.title||'Listado'}»`);
 });
 drawResults();
}
