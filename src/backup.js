// Cambio 118 (v0.6.11): extraído de app.js sin cambios de comportamiento.
import { all } from './db.js';

const BACKUP_STORES = ['clients','properties','jobs','settings','dpms_calculations','measurements','srt_protocols','instruments','labor_regions','labor_quotes','labor_custom_items','materials','material_lists','document_archives','unifilar_configs','receipts','trash','refrigeration_records','gas_records','construction_records','plumbing_records'];
const AUTO_BACKUP_KEY = 'sigestec-auto-backup-config';
const AUTO_BACKUP_LAST_KEY = 'sigestec-auto-backup-last';

export function readAutoBackupConfig() {
  try {
    const value = JSON.parse(localStorage.getItem(AUTO_BACKUP_KEY) || '{}');
    return { enabled:value.enabled === true, intervalDays:[1,7,15,30].includes(Number(value.intervalDays)) ? Number(value.intervalDays) : 7 };
  } catch { return { enabled:false, intervalDays:7 }; }
}
export function updateAutoBackupInfo(message = '') {
  const info = document.querySelector('#auto-backup-info');
  if (!info) return;
  const config = readAutoBackupConfig();
  const last = Number(localStorage.getItem(AUTO_BACKUP_LAST_KEY) || 0);
  const lastText = last ? new Date(last).toLocaleString('es-AR') : 'Todavía no se generó una copia automática.';
  const nextText = last ? new Date(last + config.intervalDays * 86400000).toLocaleString('es-AR') : 'Se generará al activar la función.';
  info.textContent = `${message ? message + ' ' : ''}Último respaldo automático: ${lastText} Próximo respaldo estimado: ${config.enabled ? nextText : 'Automatización desactivada.'}`;
}
export async function saveAutoBackupConfig() {
  const enabled = document.querySelector('#auto-backup-enabled').checked;
  const intervalDays = Number(document.querySelector('#auto-backup-frequency').value);
  localStorage.setItem(AUTO_BACKUP_KEY, JSON.stringify({enabled, intervalDays, updatedAt:new Date().toISOString()}));
  if (enabled && !localStorage.getItem(AUTO_BACKUP_LAST_KEY)) {
    try {
      await downloadBackupFile('automatico');
      localStorage.setItem(AUTO_BACKUP_LAST_KEY, String(Date.now()));
      updateAutoBackupInfo('Configuración guardada. Se descargó la primera copia automática.');
    } catch (error) {
      console.error(error);
      updateAutoBackupInfo('Configuración guardada, pero no se pudo descargar la primera copia. Revisá los permisos del navegador.');
    }
    return;
  }
  updateAutoBackupInfo('Configuración guardada.');
}
export async function runScheduledBackup() {
  const config = readAutoBackupConfig();
  if (!config.enabled) return;
  const last = Number(localStorage.getItem(AUTO_BACKUP_LAST_KEY) || 0);
  if (last && Date.now() - last < config.intervalDays * 86400000) return;
  try {
    await downloadBackupFile('automatico');
    localStorage.setItem(AUTO_BACKUP_LAST_KEY, String(Date.now()));
    localStorage.setItem('sigestec-auto-backup-result', 'ok');
  } catch (error) {
    console.error('No se pudo generar el respaldo automático:', error);
    localStorage.setItem('sigestec-auto-backup-result', 'error');
  }
}
function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}
async function sha256Hex(value) {
  if (!globalThis.crypto?.subtle) throw new Error('Este navegador no permite verificar SHA-256 en este contexto. Abrí SIGESTEC desde HTTPS o localhost.');
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2,'0')).join('');
}
// Cuántos registros de la copia reemplazarían a uno distinto y cuántos son nuevos (Cambio 124).
async function restoreImpact(backup) {
  let changed = 0, added = 0;
  for (const name of BACKUP_STORES) {
    const key = name === 'settings' ? 'key' : 'id';
    const current = new Map((await all(name)).map(r => [String(r?.[key]), stableStringify(r)]));
    for (const record of (backup.stores?.[name] || [])) {
      const prev = current.get(String(record?.[key]));
      if (prev === undefined) added++; else if (prev !== stableStringify(record)) changed++;
    }
  }
  return { changed, added };
}
async function collectBackupStores() {
  const stores = {};
  for (const name of BACKUP_STORES) stores[name] = await all(name);
  return stores;
}
export async function buildBackup(kind = 'manual') {
  const stores = await collectBackupStores();
  const payload = stableStringify(stores);
  return {
    format:'SIGESTEC_BACKUP', formatVersion:2, appVersion:(globalThis.document?.querySelector('meta[name="application-version"]')?.content||''), databaseVersion:14,
    backupType:kind, createdAt:new Date().toISOString(), stores,
    integrity:{algorithm:'SHA-256',digest:await sha256Hex(payload),recordCount:BACKUP_STORES.reduce((n,name)=>n+stores[name].length,0),storeCount:BACKUP_STORES.length}
  };
}
function triggerBackupDownload(backup, kind) {
  const blob = new Blob([JSON.stringify(backup, null, 2)], {type:'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href=url;
  a.download=`SIGESTEC-respaldo-${kind}-${new Date().toISOString().replace(/[:.]/g,'-')}.json`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}
async function downloadBackupFile(kind = 'manual') {
  const backup = await buildBackup(kind);
  triggerBackupDownload(backup,kind);
  return backup;
}
export async function exportBackup() {
  const status = document.querySelector('#backup-status');
  try {
    const backup = await downloadBackupFile('manual');
    status.textContent = `Copia descargada: ${backup.integrity.recordCount} registros, con control para detectar si el archivo se daña. Guardalo también en otro dispositivo o almacenamiento externo.`;
  } catch (error) {
    console.error(error); status.textContent = `No se pudo generar el respaldo: ${error.message}`;
  }
}
function validateBackupStructure(backup) {
  const optional = new Set(['instruments','labor_regions','labor_quotes','labor_custom_items','materials','material_lists','document_archives','unifilar_configs','receipts','trash','refrigeration_records','gas_records','construction_records','plumbing_records']);
  if (!backup || backup.format!=='SIGESTEC_BACKUP' || ![1,2].includes(backup.formatVersion) || !backup.stores || typeof backup.stores!=='object') throw new Error('Formato de respaldo no reconocido.');
  for (const name of BACKUP_STORES) {
    const records=backup.stores[name];
    if (records===undefined && optional.has(name) && (backup.formatVersion===1 || name==='receipts' || name==='trash' || name==='refrigeration_records' || name==='gas_records' || name==='construction_records' || name==='plumbing_records')) continue;
    if (!Array.isArray(records)) throw new Error(`El almacén ${name} falta o no contiene una lista válida.`);
    const key=name==='settings'?'key':'id'; const seen=new Set();
    for (const record of records) {
      if (!record || typeof record!=='object' || Array.isArray(record) || !Object.prototype.hasOwnProperty.call(record,key) || record[key]===null || record[key]===undefined || record[key]==='') throw new Error(`Hay un registro inválido en ${name}: falta ${key}.`);
      const id=String(record[key]); if(seen.has(id)) throw new Error(`El respaldo contiene identificadores duplicados en ${name}: ${id}.`); seen.add(id);
    }
  }
  return BACKUP_STORES.reduce((n,name)=>n+(backup.stores[name]?.length||0),0);
}
async function verifyBackupIntegrity(backup) {
  if (backup.formatVersion===1) return {verified:false,message:'Copia de una versión anterior de SIGESTEC: se puede leer, pero no tiene control de daños.'};
  if (backup.integrity?.algorithm!=='SHA-256' || typeof backup.integrity.digest!=='string') throw new Error('El respaldo v2 no contiene una firma de integridad reconocible.');
  const actual=await sha256Hex(stableStringify(backup.stores));
  if(actual!==backup.integrity.digest) throw new Error('El archivo de la copia está dañado o fue modificado. No se restauró nada.');
  const count=BACKUP_STORES.reduce((n,name)=>n+(backup.stores[name]?.length||0),0);
  if(count!==backup.integrity.recordCount) throw new Error('El conteo de registros no coincide con el manifiesto del respaldo.');
  return {verified:true,message:'El archivo de la copia está completo y sin daños.'};
}
export async function importBackup(event) {
  const file = event.target.files?.[0];
  const status = document.querySelector('#backup-status');
  if (!file) return;
  try {
    if(file.size>100*1024*1024) throw new Error('El archivo supera el límite preventivo de 100 MB.');
    const backup=JSON.parse(await file.text());
    await restoreBackupObject(backup,status);
  } catch(error) { console.error(error); status.textContent=`No se restauró el archivo: ${error.message}`; }
  finally { event.target.value=''; }
}
// Cambio 126: restaurar una copia ya leída (de un archivo o de la nube). Devuelve false si el usuario canceló.
export async function restoreBackupObject(backup,status,{origin='archivo'}={}) {
    validateBackupStructure(backup);
    const integrity=await verifyBackupIntegrity(backup);
    // Cambio 124: la copia preventiva solo se descarga si restaurar va a REEMPLAZAR datos distintos de los actuales.
    // Si la copia es igual a lo que ya hay (o solo agrega registros), no se descarga nada: antes bajaba un archivo idéntico.
    const impact=await restoreImpact(backup);
    const syncCfg=(await (await import('./db.js')).get('sync_state','sync-config'))?.value;
    const syncNote=syncCfg?.enabled?'\n\nLa sincronización está activa: si la copia tiene una versión distinta de la que está en tu cuenta, te vamos a preguntar cuál conservar (no se pisa nada en tus otros equipos sin que elijas).':'';
    const impactText=impact.changed?`Va a reemplazar ${impact.changed} ${impact.changed===1?'registro que hoy es distinto':'registros que hoy son distintos'}${impact.added?` y agregar ${impact.added}`:''}. Antes se descarga una copia del estado actual por las dudas.`:impact.added?`Va a agregar ${impact.added} ${impact.added===1?'registro':'registros'}. No cambia nada de lo que ya tenés.`:'La copia es igual a lo que ya tenés: no cambia nada.';
    const originText=origin==='nube'?`Copia en la nube del ${new Date(backup.createdAt).toLocaleString('es-AR')}.\n\n`:'';
    const confirmed=confirm(`${originText}${integrity.message}\n\n${impactText}${syncNote}\n\n¿Restaurar?`);
    if(!confirmed)return false;
    // Punto de recuperación del estado actual, solo si se va a reemplazar algo. Si falla su generación, no se toca la base.
    if(impact.changed){const safetyBackup=await buildBackup('previo-restauracion');triggerBackupDownload(safetyBackup,'previo-restauracion');}
    const db=await (await import('./db.js')).openDB();
    await new Promise((resolve,reject)=>{
      const tx=db.transaction(BACKUP_STORES,'readwrite');
      for(const name of BACKUP_STORES){const store=tx.objectStore(name);for(const record of (backup.stores[name]||[]))store.put(record);}
      tx.oncomplete=resolve; tx.onerror=()=>reject(tx.error||new Error('Falló la restauración.')); tx.onabort=()=>reject(tx.error||new Error('La restauración fue cancelada.'));
    });
    const {reconcileTrash}=await import('./trash.js'); const reconciled=await reconcileTrash();
    // Cambio 122: la restauración escribe sin pasar por la cola de sincronización; la próxima sincronización compara todo.
    await (await import('./sync.js')).requestFullReconcile().catch(()=>{});
    if(status)status.textContent=`Restauración completada: ${impact.changed} reemplazados y ${impact.added} agregados. ${integrity.message}${impact.changed?' Se descargó una copia del estado anterior por las dudas.':''}${reconciled.removed?` ${reconciled.removed} elemento(s) de la papelera volvieron a estar activos y se quitaron de ella.`:''} Recargá SIGESTEC.`;
    return true;
}
export async function checkDataIntegrity() {
  const report=document.querySelector('#integrity-report'); if(!report)return;
  report.textContent='Revisando tus datos…';
  // Cambio 124: el resultado se muestra con nombres que el usuario reconoce, sin nombres internos.
  const L={refrigeration_records:'Registros de refrigeración',gas_records:'Registros de gas',construction_records:'Registros de construcción',plumbing_records:'Registros de plomería',clients:'Clientes',properties:'Inmuebles',jobs:'Trabajos',settings:'Configuración',dpms_calculations:'Cálculos DPMS',measurements:'Mediciones',srt_protocols:'Protocolos SRT',instruments:'Instrumentos',labor_regions:'Regiones de precios',labor_quotes:'Presupuestos',labor_custom_items:'Ítems de mano de obra',materials:'Materiales',material_lists:'Listados de materiales',document_archives:'Documentos emitidos',unifilar_configs:'Unifilares',receipts:'Recibos',trash:'Papelera'};
  const S={clients:'un cliente',properties:'un inmueble',jobs:'un trabajo',dpms_calculations:'un cálculo DPMS',measurements:'una medición',srt_protocols:'un protocolo SRT',material_lists:'un listado de materiales',labor_quotes:'un presupuesto',unifilar_configs:'un unifilar',receipts:'un recibo'};
  const T={clients:'su cliente',jobs:'su trabajo'};
  try {
    const data=await collectBackupStores();
    const counts=BACKUP_STORES.map(name=>`${name}: ${data[name].length}`);
    const ids={}; let duplicateCount=0; const issues=[];
    for(const name of BACKUP_STORES){const key=name==='settings'?'key':'id';ids[name]=new Set();for(const row of data[name]){const id=row?.[key];if(id===undefined||id===null){issues.push(`${L[name]||name}: un registro sin identificar`);continue;}const token=String(id);if(ids[name].has(token)){duplicateCount++;issues.push(`${L[name]||name}: un registro repetido`);}ids[name].add(token);}}
    const refs=[['properties','clientId','clients'],['jobs','clientId','clients'],['dpms_calculations','jobId','jobs'],['measurements','jobId','jobs'],['srt_protocols','jobId','jobs'],['material_lists','clientId','clients'],['labor_quotes','clientId','clients'],['receipts','clientId','clients'],['unifilar_configs','jobId','jobs']];
    let broken=0;for(const [store,field,target] of refs){for(const row of data[store]){if(row?.[field]&&!ids[target].has(String(row[field]))){broken++;issues.push(`${S[store]||store} quedó sin ${T[target]||target}`);}}}
    report.textContent=`Revisión terminada: ${BACKUP_STORES.reduce((n,k)=>n+data[k].length,0)} registros (${BACKUP_STORES.filter(k=>data[k].length).map(k=>`${L[k]||k}: ${data[k].length}`).join(' · ')}). ${issues.length?`Para revisar: ${issues.slice(0,8).join(' · ')}${issues.length>8?` y ${issues.length-8} más`:''}.`:'Todo en orden: no hay registros repetidos ni datos sueltos.'}`;
  }catch(error){console.error(error);report.textContent=`No se pudo completar la revisión: ${error.message}`;}
}
