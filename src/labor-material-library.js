// Cambio 117 (v0.6.10): extraído de labor.js sin cambios de comportamiento.
import { all, put, remove, get } from './db.js';
import { normSearch } from './labor-shared.js';
import { MATERIAL_LIBRARY } from './labor-material-library-data.js';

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
