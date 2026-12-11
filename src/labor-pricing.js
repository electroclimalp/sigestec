// Cambio 117 (v0.6.10): extraído de labor.js sin cambios de comportamiento.
import { all, put, get } from './db.js';
import { sources } from './labor-catalog-data.js';
import { tradeItemPrice } from './refrigeration-catalog.js';
import { applyIpc, ipcMethodNote, ipcRegionNote, loadIpc } from './ipc.js';

// Cambio 153 (v0.6.30): una región por cada una de las 24 jurisdicciones. Las listas de cámaras son de CABA y GBA o
// nacionales; para llevarlas a cada provincia se usa la escala salarial de la UOCRA (CCT 76/75, oficial especializado,
// noviembre 2026), que fija una zona por provincia: A $7.828/h (×1), B $8.689/h (×1,11), C $12.018/h (×1,54) y
// C Austral $15.657/h (×2,00). Reemplaza el 1,30 estimado que tenían Chubut y Río Negro.
export const UOCRA_ZONES = Object.freeze({
 A:{factor:1,hourly:7828,label:'Zona A'}, B:{factor:1.11,hourly:8689,label:'Zona B'}, C:{factor:1.54,hourly:12018,label:'Zona C'}, CA:{factor:2,hourly:15657,label:'Zona C Austral'}
});
export const UOCRA_SOURCE = 'Escala salarial UOCRA (CCT 76/75), oficial especializado, noviembre 2026';
const zoneOf = id => ({'region-lapampa':'B','region-neuquen':'B','region-rionegro':'B','region-chubut':'B','region-santacruz':'C','region-tierradelfuego':'CA'}[id]||'A');
const zoneRegion = (id,name) => { const z=zoneOf(id), f=UOCRA_ZONES[z].factor; return {id,name,type:z==='A'?'base':'regional',uocraZone:z==='CA'?'C Austral':z,factor:f,sourceLabel:z==='A'?'Listas de CABA y GBA y nacionales':`Listas de CABA y GBA y nacionales con la zona ${UOCRA_ZONES[z].label.replace('Zona ','')} de la UOCRA`,sourceDate:'Noviembre–diciembre 2026',prices:{aa:f,ei:f,epac:null}}; };
const PROVINCES = [['region-buenosaires','Buenos Aires (interior)'],['region-chaco','Chaco'],['region-corrientes','Corrientes'],['region-entrerios','Entre Ríos'],['region-formosa','Formosa'],['region-jujuy','Jujuy'],['region-lapampa','La Pampa'],['region-larioja','La Rioja'],['region-mendoza','Mendoza'],['region-misiones','Misiones'],['region-neuquen','Neuquén'],['region-sanjuan','San Juan'],['region-sanluis','San Luis'],['region-santacruz','Santa Cruz'],['region-santafe','Santa Fe'],['region-santiago','Santiago del Estero'],['region-tierradelfuego','Tierra del Fuego'],['region-tucuman','Tucumán']];
const REGION_DEFS = () => [
  {id:'region-caba',name:'CABA y GBA',type:'base',uocraZone:'A',factor:1,sourceLabel:'Referencias originales',prices:{aa:1,ei:1,epac:null}},
  {id:'region-catamarca',name:'Catamarca',type:'base',uocraZone:'A',factor:1,sourceLabel:'Electro Instalador · Catamarca',sourceDate:'Febrero–marzo 2026',taxNote:'valores + IVA',prices:{aa:null,ei:null,epac:null},overrides:{'mo-56:ei':25800,'mo-57:ei':40400,'mo-58:ei':21200,'mo-59:ei':46500,'mo-60:ei':65400,'mo-61:ei':94600,'mo-64:ei':60200,'mo-65:ei':92400}},
  {id:'region-cordoba',name:'Córdoba',type:'base',uocraZone:'A',factor:1,sourceLabel:'Electro Instalador · Córdoba / EPAC',sourceDate:'Octubre–diciembre 2026 / julio 2026',taxNote:'Electro Instalador: + IVA',prices:{aa:null,ei:null,epac:1},overrides:{'mo-58:ei':18500,'mo-21:ei':32500,'mo-62:ei':51000,'mo-63:ei':55000,'mo-64:ei':80000,'mo-71:ei':14500,'mo-72:ei':20000,'mo-66:ei':57000,'mo-67:ei':81000,'mo-68:ei':63500,'mo-69:ei':55000,'mo-70:ei':50000}},
  {id:'region-salta',name:'Salta',type:'base',uocraZone:'A',factor:1,sourceLabel:'Electro Instalador · Salta',sourceDate:'Febrero–marzo 2025',taxNote:'valores + IVA',prices:{aa:null,ei:null,epac:null},overrides:{'mo-6:ei':18200,'mo-7:ei':15100,'mo-10:ei':12400,'mo-11:ei':12400}},
  zoneRegion('region-chubut','Chubut'), zoneRegion('region-rionegro','Río Negro'),
  ...PROVINCES.map(([id,name])=>zoneRegion(id,name))
];
const REGIONS_MARKER='labor-regions-uocra-v1';
export async function ensureSeed(){
 await loadIpc();  // Cambio 170: preferencia y caché del IPC antes de calcular precios
 let regions=await all('labor_regions');
 const defs=REGION_DEFS();
 if(!regions.length){ for(const x of defs) await put('labor_regions',x); await put('settings',{key:REGIONS_MARKER,value:{completed:true,at:new Date().toISOString()}}); return defs; }
 if((await get('settings',REGIONS_MARKER))?.value?.completed) return regions;
 // Equipos que ya tenían regiones: se suman las que faltan y Chubut / Río Negro pasan de 1,30 a la zona B, solo si
 // el usuario no tocó su factor. Los valores regionales que cargó el usuario (overrides) se conservan siempre.
 const byId=new Map(regions.map(r=>[r.id,r]));
 for(const d of defs){
  const cur=byId.get(d.id);
  if(!cur){ await put('labor_regions',d); continue; }
  if((d.id==='region-chubut'||d.id==='region-rionegro') && Number(cur.factor)===1.3 && Number(cur.prices?.aa)===1.3 && Number(cur.prices?.ei)===1.3)
   await put('labor_regions',{...cur,factor:d.factor,uocraZone:d.uocraZone,type:d.type,sourceLabel:d.sourceLabel,sourceDate:d.sourceDate,prices:{...cur.prices,aa:d.prices.aa,ei:d.prices.ei}});
  else if(!cur.uocraZone && Number(cur.factor||1)===d.factor) await put('labor_regions',{...cur,uocraZone:d.uocraZone});
 }
 await put('settings',{key:REGIONS_MARKER,value:{completed:true,at:new Date().toISOString()}});
 return all('labor_regions');
}
// Cambio 170: mes de las listas regionales precargadas (sus valores viven en region.overrides con la clave ítem:fuente).
const REGION_LIST_IPC_BASE = { 'region-catamarca':{ei:'2026-02'}, 'region-cordoba':{ei:'2026-10',epac:'2026-07'}, 'region-salta':{ei:'2025-02'} };
const listBaseFor = (region,source) => REGION_LIST_IPC_BASE[region.id]?.[source] || REGION_LIST_IPC_BASE[region.basedOn]?.[source] || null;
// Valor de una fuente (lista publicada) para una región, con el factor de zona y el IPC. El IPC se aplica solo a
// valores de listas publicadas: nunca a los que cargó el usuario (claves ítem:avg ni ítems propios).
export function sourceRef(item,region,source){
 const key=`${item.id}:${source}`;
 if(region.overrides&&Object.prototype.hasOwnProperty.call(region.overrides,key)){
  const base=listBaseFor(region,source), adj=applyIpc(Number(region.overrides[key]),base);
  return {value:adj.value,ipc:adj.ipc};
 }
 const v=item.prices[source];if(v==null||region.prices?.[source]==null)return null;
 const adj=applyIpc(v*region.prices[source],sources[source]?.ipcBase);
 return {value:Math.round(adj.value),ipc:adj.ipc};
}
export function sourcePrice(item,region,source){return sourceRef(item,region,source)?.value??null;}
export function itemPrice(item,region){
 const manual=region.overrides?.[`${item.id}:avg`];
 if(manual!==undefined)return {value:Number(manual),refs:[{key:'custom',label:'Valor regional personalizado',value:Number(manual),date:'Modificado por el usuario'}],method:'Valor personalizado'};
 if(item.tradeCatalog)return tradeItemPrice(item,region);  // Cambio 132: catálogos de otros oficios
 if(item.custom)return {value:Number(item.basePrice)||0,refs:[{key:'custom',label:'Ítem creado por el usuario',value:Number(item.basePrice)||0,date:'Precio definido manualmente'}],method:'Precio personalizado'};
 const aa=sourceRef(item,region,'aa'),ei=sourceRef(item,region,'ei'),epac=sourceRef(item,region,'epac');
 const ref=(key,r)=>({key,label:sources[key].name,value:r.value,date:sources[key].date,ipc:r.ipc});
 const out=(refs,method)=>({value:method==='avg'?Math.round(refs.reduce((n,x)=>n+x.value,0)/refs.length):refs[0].value,refs,ipc:refs.find(r=>r.ipc)?.ipc||null,method:(method==='avg'?(refs.length>1?'Promedio simple de referencias publicadas':'Referencia publicada'):method)+ipcMethodNote(refs.map(r=>r.ipc))});
 // Promedio entre AAIERIC y Electro Instalador cuando existen ambos. EPAC
 // se utiliza como referencia alternativa cuando no hay ninguna de las dos.
 // La boca completa de AAIERIC es un precio publicado directamente. EI no
 // publica una boca completa equivalente: su desglose no se mezcla ni se
 // promedia automáticamente con el importe directo de AAIERIC.
 if(item.id==='mo-5' && aa)return out([ref('aa',aa)],'Referencia directa AAIERIC');
 const refs=[...(aa?[ref('aa',aa)]:[]),...(ei?[ref('ei',ei)]:[])];
 if(refs.length)return out(refs,'avg');
 if(epac)return out([ref('epac',epac)],'Referencia publicada');
 return null;
}
export function cleanRegionalLabel(value){return String(value||'').replace(/\s*[·;]?\s*\+30%/g,'').replace(/\s{2,}/g,' ').trim();}
export function regionInfo(region){
 const info=regionInfoBase(region), note=ipcRegionNote(), refs=info.refs.filter(r=>!/^Actualizado por IPC/.test(r));
 return {...info,refs:note?[...refs,note]:refs};
}
function regionInfoBase(region){
 const byId={
  'region-caba':{date:'Noviembre–diciembre 2026',refs:['AAIERIC · CABA y GBA (septiembre 2026)','Electro Instalador · listado nacional (noviembre–diciembre 2026)']},
  'region-catamarca':{date:'Febrero–marzo 2026',refs:['Electro Instalador · Catamarca (febrero–marzo 2026)']},
  'region-cordoba':{date:'Octubre–diciembre 2026',refs:['Electro Instalador · Córdoba (octubre–noviembre 2026)','EPAC · Córdoba (julio 2026)']},
  'region-salta':{date:'Febrero–marzo 2025',refs:['Electro Instalador · Salta (febrero–marzo 2025)']},
  'region-chubut':{date:'Noviembre–diciembre 2026',refs:['AAIERIC · CABA y GBA (septiembre 2026)','Electro Instalador · listado nacional (noviembre–diciembre 2026)']},
  'region-rionegro':{date:'Noviembre–diciembre 2026',refs:['AAIERIC · CABA y GBA (septiembre 2026)','Electro Instalador · listado nacional (noviembre–diciembre 2026)']}
 };
 const f=Number(region.factor)||1, adj=f!==1?[`${region.uocraZone?`Ajuste por zona ${region.uocraZone} de la UOCRA`:'Ajuste regional'} (×${new Intl.NumberFormat('es-AR',{maximumFractionDigits:2}).format(f)})`]:[];
 if(byId[region.id])return {...byId[region.id],refs:[...byId[region.id].refs,...adj]};
 if(region.uocraZone&&region.type!=='custom')return {date:'Noviembre–diciembre 2026',refs:[...byId['region-caba'].refs,...adj]};
 const refs=region.sourceRefs|| (region.sourceLabel?[region.sourceLabel]:['Lista personalizada']);
 return {date:region.sourceDate||'Sin fecha de referencia',refs:refs.map(cleanRegionalLabel)};
}
// Cambio 123 (v0.6.17): con la sincronización activa y conexión, antes de numerar se traen los presupuestos de los
// otros equipos (hasta 6 s), así el número siguiente tiene en cuenta los que ya existen allá.
async function refreshFromOtherDevices(){
 try{
  if(typeof navigator!=='undefined'&&navigator.onLine===false)return;
  const sync=await import('./sync.js');const cfg=await sync.getSyncConfig();
  if(!cfg?.enabled)return;
  await Promise.race([sync.syncNow({reason:'quote-number'}),new Promise(resolve=>setTimeout(resolve,6000))]);
 }catch(_){/* sin sincronización se numera con lo local */}
}
// Números repetidos (dos equipos numeraron sin conexión al mismo tiempo).
export function duplicateQuoteNumbers(quotes=[]){
 const seen=new Map();
 for(const q of quotes){const n=String(q?.number||'').trim();if(!n)continue;seen.set(n,(seen.get(n)||0)+1);}
 return new Set([...seen].filter(([,count])=>count>1).map(([n])=>n));
}
export async function renumberQuote(id){
 const q=await get('labor_quotes',id);
 if(!q)throw new Error('No se encontró el presupuesto.');
 const number=await nextQuoteNumber(q.date||new Date().toISOString().slice(0,10));
 const updated={...q,number,previousNumbers:[...(q.previousNumbers||[]),q.number].filter(Boolean),updatedAt:new Date().toISOString()};
 await put('labor_quotes',updated);
 return updated;
}
export async function nextQuoteNumber(dateValue){
 await refreshFromOtherDevices();
 const year=String(dateValue||new Date().toISOString().slice(0,10)).slice(0,4);
 const key=`labor_quote_sequence_${year}`;
 const setting=await get('settings',key);
 const saved=Number(setting?.value)||0;
 const existing=await all('labor_quotes');
 const pattern=new RegExp(`^(\\d{4})/${year}$`);
 const highest=existing.reduce((max,q)=>{const match=String(q.number||'').match(pattern);return match?Math.max(max,Number(match[1])||0):max},0);
 const next=Math.max(saved,highest)+1;
 await put('settings',{key,value:next});
 return `${String(next).padStart(4,'0')}/${year}`;
}
export function quotePricing(q={}){
 const laborSubtotal=(q.items||[]).filter(x=>x.type!=='material').reduce((sum,x)=>sum+(Number(x.quantity)||0)*(Number(x.unitPrice)||0),0);
 const materialSubtotal=(q.items||[]).filter(x=>x.type==='material').reduce((sum,x)=>sum+(Number(x.quantity)||0)*(Number(x.unitPrice)||0),0);
 const subtotal=laborSubtotal+materialSubtotal;
 const rawDiscount=Math.max(0,Number(q.discountValue)||0);
 const discount=Math.min(subtotal,q.discountMode==='fixed'?rawDiscount:subtotal*rawDiscount/100);
 const taxRate=Math.max(0,Number(q.taxRate)||0);
 const taxable=Math.max(0,subtotal-discount);
 const tax=taxable*taxRate/100;
 const calculated=taxable+tax;
 const finalOverride=q.finalOverride===null||q.finalOverride===undefined||q.finalOverride===''?null:Math.max(0,Number(q.finalOverride)||0);
 return {subtotal,laborSubtotal,materialSubtotal,discount,tax,taxRate,calculated,final:finalOverride===null?calculated:finalOverride,finalOverride};
}
