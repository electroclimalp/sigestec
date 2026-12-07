import { get, put, all } from './db.js';

const DEVICE_KEY = 'primary-device';
const SYNCABLE_STORES = Object.freeze([
  'clients','properties','jobs','dpms_calculations','measurements','instruments',
  'labor_regions','labor_custom_items','materials','material_lists','labor_quotes','srt_protocols'
]);

function uuid() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  throw new Error('Este navegador no permite generar identificadores seguros. Abrí SIGESTEC desde HTTPS o localhost.');
}

export async function getOrCreateDevice() {
  let device = await get('sync_devices', DEVICE_KEY);
  if (device) return device;
  device = { id: DEVICE_KEY, deviceId: uuid(), label: `${navigator.userAgentData?.platform || navigator.platform || 'Dispositivo'} · ${new Date().toLocaleDateString('es-AR')}`, createdAt: new Date().toISOString(), protocolVersion: 1 };
  await put('sync_devices', device);
  return device;
}

export async function getSyncReadiness() {
  const device = await getOrCreateDevice();
  const [outbox, conflicts, state] = await Promise.all([all('sync_outbox'), all('sync_conflicts'), get('sync_state','connection')]);
  return {
    device,
    pending: outbox.filter(x => x.status !== 'acknowledged').length,
    conflicts: conflicts.filter(x => x.status !== 'resolved').length,
    configured: Boolean(state?.value?.supabaseUrl && state?.value?.supabaseAnonKey),
    lastConnectionCheck: state?.value?.lastConnectionCheck || null,
    connected: false,
    syncEnabled: false
  };
}

export { SYNCABLE_STORES };
