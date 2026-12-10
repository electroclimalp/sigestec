// Cambio 117 (v0.6.10): extraído de labor.js sin cambios de comportamiento.
export const money = n => new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS',maximumFractionDigits:0}).format(Number(n)||0);
export const displayClient = c => c ? (c.type==='company'?(c.legalName||c.tradeName||'Empresa sin nombre'):`${c.firstName||''} ${c.lastName||''}`.trim()||'Cliente sin nombre') : 'Sin cliente';
export const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2,8)}`;
export const normSearch = value => String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es').replace(/[^a-z0-9]+/g,' ').trim();
export const canonicalLaborTrade = id => ({air_conditioning:'refrigeration',masonry:'construction'}[id]||id||'electricity');
export const laborTradeLabel = id => ({electricity:'Electricidad',refrigeration:'Refrigeración',plumbing:'Plomería',gas:'Gas',construction:'Construcción'}[canonicalLaborTrade(id)]||'Otro oficio');
export const recordTrade = record => canonicalLaborTrade(record?.tradeId || 'electricity');
// Cambio 141: aviso breve que no bloquea la pantalla ni la cambia (reemplaza a los alert de «guardado»).
export const flash = message => {
 let el = document.getElementById('sg-flash');
 if (!el) { el = document.createElement('div'); el.id = 'sg-flash'; el.className = 'sg-flash'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); document.body.appendChild(el); }
 el.textContent = message; el.classList.add('show');
 clearTimeout(el._timer); el._timer = setTimeout(() => el.classList.remove('show'), 2800);
};
