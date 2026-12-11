// Cambio 133 (v0.6.26): utilidades compartidas por los registros de Refrigeración (cálculos, equipos y planillas).
import { all, get } from './db.js';
import { getJobTradeId } from './workspaces.js';

export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const num = v => { const n = Number(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
export const fmtN = (n, d = 0) => new Intl.NumberFormat('es-AR', { maximumFractionDigits: d, minimumFractionDigits: 0 }).format(Number(n) || 0);
export const today = () => new Date().toISOString().slice(0, 10);
export const fmtDate = v => (v ? new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium' }).format(new Date(`${String(v).slice(0, 10)}T12:00:00`)) : '—');
export const clientName = c => (!c ? 'Sin cliente' : c.type === 'company' ? (c.legalName || c.tradeName || 'Empresa sin nombre') : `${c.firstName || ''} ${c.lastName || ''}`.trim() || 'Cliente sin nombre');
export const KCAL_TO_W = 1.163;
export const STORE = 'refrigeration_records';

export async function loadContext(tradeId = 'refrigeration') {   // Cambio 150: también lo usa Gas
  const [clients, properties, jobs, identity] = await Promise.all([all('clients'), all('properties'), all('jobs'), get('settings', 'identity')]);
  return { clients, properties, jobs: jobs.filter(j => getJobTradeId(j) === tradeId), identity: identity?.value || {} };
}

/** Selectores de cliente, inmueble y trabajo (solo trabajos del oficio del contexto). `v` trae clientId, propertyId y jobId. */
export function linkFieldsHtml(ctx, v = {}, { requireClient = true } = {}) {
  const clients = ctx.clients.slice().sort((a, b) => clientName(a).localeCompare(clientName(b), 'es'));
  return `<div class="form-grid rf-link">
    <label>Cliente${requireClient ? '' : ' <span class="optional">(opcional)</span>'}<select name="clientId" ${requireClient ? 'required' : ''}><option value="">Elegir cliente…</option>${clients.map(c => `<option value="${esc(c.id)}" ${c.id === v.clientId ? 'selected' : ''}>${esc(clientName(c))}</option>`).join('')}</select></label>
    <label>Inmueble <span class="optional">(opcional)</span><select name="propertyId"></select></label>
    <label>Trabajo <span class="optional">(opcional)</span><select name="jobId"></select></label>
  </div>`;
}
export function bindLinkFields(form, ctx, v = {}) {
  const c = form.querySelector('[name=clientId]'), p = form.querySelector('[name=propertyId]'), j = form.querySelector('[name=jobId]');
  const fill = () => {
    const pv = p.value || v.propertyId || '', jv = j.value || v.jobId || '';
    const props = ctx.properties.filter(x => x.clientId === c.value);
    p.innerHTML = '<option value="">Sin inmueble</option>' + props.map(x => `<option value="${esc(x.id)}" ${x.id === pv ? 'selected' : ''}>${esc(x.name || 'Inmueble')} · ${esc(x.address || x.locality || '')}</option>`).join('');
    const jobs = ctx.jobs.filter(x => x.clientId === c.value && (!p.value || !x.propertyId || x.propertyId === p.value));
    j.innerHTML = '<option value="">Sin trabajo</option>' + jobs.map(x => `<option value="${esc(x.id)}" ${x.id === jv ? 'selected' : ''}>${esc(x.code || '')} · ${esc(x.name || 'Trabajo')}</option>`).join('');
  };
  c.addEventListener('change', () => { v = {}; p.value = ''; j.value = ''; fill(); });
  p.addEventListener('change', () => { v = { ...v, jobId: '' }; fill(); });
  fill();
}
export const linkLabel = (ctx, r) => {
  const c = ctx.clients.find(x => x.id === r.clientId), p = ctx.properties.find(x => x.id === r.propertyId);
  return [clientName(c), p ? (p.name || p.address) : ''].filter(Boolean).join(' · ');
};
export const printStyles = () => `*{box-sizing:border-box}body{font:12px Arial,sans-serif;color:#172b45;margin:28px}h1{font-size:21px;margin:0 0 4px}h2{font-size:14px;margin:18px 0 6px;color:#1c5e8a;border-bottom:1px solid #dce3eb;padding-bottom:4px}.muted{color:#66758a}.grid{display:grid;grid-template-columns:1fr 1fr;gap:4px 18px}.row{display:flex;justify-content:space-between;gap:10px;border-bottom:1px dotted #dce3eb;padding:3px 0}.row span{color:#52677e}table{width:100%;border-collapse:collapse;margin-top:6px}th,td{border-bottom:1px solid #dce3eb;padding:5px 6px;text-align:left;vertical-align:top}th{background:#f1f5f9}td.num,th.num{text-align:right}.total{font-size:17px;font-weight:bold;margin-top:12px}.signs{display:grid;grid-template-columns:1fr 1fr;gap:40px;margin-top:46px}.signs div{border-top:1px solid #172b45;padding-top:5px;text-align:center}.note{font-size:10px;color:#64748b;margin-top:14px}@media print{body{margin:0}}`;
export const row = (label, value) => (value !== undefined && value !== null && value !== '' ? `<div class="row"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>` : '');
