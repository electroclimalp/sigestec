// Cambio 117 (v0.6.10): extraído de labor.js sin cambios de comportamiento.
import { all, put, remove, get } from './db.js';
import { normSearch } from './labor-shared.js';
import { MATERIAL_LIBRARY } from './labor-material-library-data.js';
import { REFRIGERATION_MATERIAL_LIBRARY } from './refrigeration-catalog.js';
import { GAS_MATERIAL_LIBRARY } from './gas-catalog.js';
import { CONSTRUCTION_MATERIAL_LIBRARY } from './construction-catalog.js';
import { PLUMBING_MATERIAL_LIBRARY } from './plumbing-catalog.js';

export async function ensureMaterialLibrary(){
 const marker=await get('settings','material-library-v5');
 if(marker?.value?.completed) return;
 const existing=await all('materials');
 // Excluir sólo herramientas/equipamiento del técnico; nunca tocar artículos personalizados.
 const technicianTools=new Set(['cinta pasacables 10 m','cinta pasacables 20 m','cinta pasacables 30 m','lubricante pasacables','marcador indeleble']);
 for(const old of existing) if(old.isLibrary && technicianTools.has(normSearch(old.name))) await remove('materials',old.id);
 let i=0, updated=0;
 for(const item of MATERIAL_LIBRARY){
  const found=existing.find(x=>normSearch(x.name)===normSearch(item.name));
  if(found){
   // Completa normas faltantes o reemplaza el texto genérico heredado, sin pisar normas específicas ni materiales personalizados.
   const generic=!found.standard || /ver norma y certificaci[oó]n del fabricante|seg[uú]n fabricante/i.test(found.standard);
   if(found.isLibrary && item.standard && generic){found.standard=item.standard;found.updatedAt=new Date().toISOString();await put('materials',found);updated++;}
  } else {i++;await put('materials',{id:`library-v5-${String(i).padStart(4,'0')}`,name:item.name,category:item.category,unit:item.unit,standard:item.standard||'',brand:'',supplier:'',price:null,isLibrary:true,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()});}
 }
 await put('settings',{key:'material-library-v5',value:{completed:true,added:i,updated,seededAt:new Date().toISOString()}});
}

// Cambio 132 (v0.6.26): biblioteca de materiales de otros oficios (hoy Refrigeración). Mismo criterio que la eléctrica:
// se siembra una vez por equipo, con tradeId del oficio; la sincronización la identifica por el nombre.
// v2–v4 (2026-12-09): correcciones de Juan (v4: ménsulas en medidas tradicionales; v5: gases por envase) (cinta de PVC aislante, manguera cristal 5/8", cables TPR y subterráneo).
// Al pasar de versión se quitan los artículos de la versión anterior que ya no están en la lista y que el usuario no tocó
// (sin precio, marca ni proveedor). IDs por nombre para no pisar artículos de versiones anteriores.
const TRADE_LIBRARIES = { refrigeration: { marker: 'material-library-refrigeration-v5', prefix: 'library-ref-', items: REFRIGERATION_MATERIAL_LIBRARY },
 gas: { marker: 'material-library-gas-v1', prefix: 'library-gas-', items: GAS_MATERIAL_LIBRARY },   // Cambio 152
 construction: { marker: 'material-library-construction-v1', prefix: 'library-con-', items: CONSTRUCTION_MATERIAL_LIBRARY },   // Cambio 161
 plumbing: { marker: 'material-library-plumbing-v1', prefix: 'library-plb-', items: PLUMBING_MATERIAL_LIBRARY } };   // Cambio 168
const untouched = m => (m.price === null || m.price === undefined || m.price === '') && !m.brand && !m.supplier;
export async function ensureTradeMaterialLibrary(tradeId){
 if(tradeId==='electricity') return ensureMaterialLibrary();
 const lib=TRADE_LIBRARIES[tradeId]; if(!lib) return;
 const marker=await get('settings',lib.marker);
 if(marker?.value?.completed) return;
 const wanted=new Set(lib.items.map(x=>normSearch(x.name)));
 const current=await all('materials'); let removed=0;
 for(const m of current) if(m.isLibrary && m.tradeId===tradeId && !wanted.has(normSearch(m.name)) && untouched(m)){ await remove('materials',m.id); removed++; }
 const existing=new Set((await all('materials')).map(x=>normSearch(x.name)));
 const now=new Date().toISOString(); let added=0;
 for(const item of lib.items){
  const key=normSearch(item.name); if(existing.has(key)) continue;
  await put('materials',{id:`${lib.prefix}${key.replace(/ /g,'-')}`,tradeId,name:item.name,category:item.category,unit:item.unit,standard:item.standard||'',brand:'',supplier:'',price:null,isLibrary:true,createdAt:now,updatedAt:now});
  added++;
 }
 await put('settings',{key:lib.marker,value:{completed:true,added,removed,seededAt:now}});
}
