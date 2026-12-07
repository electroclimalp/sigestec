// Cambio 117 (v0.6.10): extraído de jobs.js sin cambios de comportamiento.
export const esc = (value = '') => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const clientName = c => c?.type === 'company' ? (c.legalName || c.tradeName || 'Empresa sin nombre') : `${c?.firstName || ''} ${c?.lastName || ''}`.trim() || 'Cliente sin nombre';
export const statusNames = {pending:'Pendiente', in_progress:'En proceso', paused:'Pausado', completed:'Finalizado', cancelled:'Cancelado'};
export const specialtyNames = {electricity:'Electricidad', air_conditioning:'Refrigeración', refrigeration:'Refrigeración', electronics:'Otra especialidad (histórica)', plumbing:'Plomería', gas:'Gas', construction:'Construcción', masonry:'Construcción', other:'Otro'};
export const fmt = value => value ? new Intl.DateTimeFormat('es-AR',{dateStyle:'medium'}).format(new Date(value)) : '—';
export function line(label,value){return value?`<div class="detail-line"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`:'';}
