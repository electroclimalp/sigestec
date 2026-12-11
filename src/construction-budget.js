// Cambio 158 (v0.6.31): presupuesto de obra por rubros con análisis de precio.
// Costo directo (materiales + mano de obra) → gastos generales → beneficio → IVA (el «coeficiente de pase» de los
// presupuestos de obra). Los presupuestos de otros oficios de la misma obra se VINCULAN por su total: no se copian ni se
// mezclan sus ítems, y se suman al final con sus propios ajustes e impuestos (regla de Juan: oficios separados por dentro).
import { RUBROS, rubroLabel } from './construction-norms.js';
import { mergeMaterials, num } from './construction-calc.js';
import { quotePricing } from './labor-pricing.js';
import { tradeLabel } from './workspaces.js';

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const money = n => new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(Math.round(Number(n) || 0));
const qtyFmt = n => new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 }).format(Number(n) || 0);
export const matKey = m => `${m.name}|${m.unit}`;
export const DEFAULT_BUDGET = Object.freeze({ gg: 15, profit: 10, tax: 0, mode: 'full', regionId: '', materialPrices: {} });

/** Precio de un material: el que se cargó en la obra, si no el de la biblioteca (mismo nombre y unidad). */
export function materialPrice(m, budget = {}, library = []) {
  const own = budget.materialPrices?.[matKey(m)];
  if (own !== undefined && own !== '' && own !== null) return num(own);
  const lib = library.find(x => x.name === m.name && (!x.unit || x.unit === m.unit));
  return lib && lib.price !== null && lib.price !== undefined && lib.price !== '' ? num(lib.price) : 0;
}
/** Cálculo completo. `laborPrice(item)` devuelve el precio unitario de mano de obra (catálogo + región o el propio). */
export function computeBudget(work = {}, { library = [], laborPrice = () => 0, quotes = [] } = {}) {
  const b = { ...DEFAULT_BUDGET, ...(work.budget || {}) };
  const laborOnly = b.mode === 'labor';
  const items = (work.items || []).filter(i => i.type !== 'link').map(i => {
    const lp = i.laborUnitPrice !== undefined && i.laborUnitPrice !== '' && i.laborUnitPrice !== null ? num(i.laborUnitPrice) : num(laborPrice(i));
    const lq = i.laborQty !== undefined && i.laborQty !== '' ? num(i.laborQty) : num(i.qty);
    const mats = (i.materials || []).map(m => { const p = materialPrice(m, b, library); return { ...m, price: p, total: num(m.qty) * p }; });
    const materialCost = laborOnly ? 0 : mats.reduce((a, m) => a + m.total, 0);
    const laborCost = lq * lp;
    return { ...i, laborUnitPriceUsed: lp, laborQtyUsed: lq, mats, materialCost, laborCost, direct: materialCost + laborCost, unitDirect: num(i.qty) ? (materialCost + laborCost) / num(i.qty) : 0 };
  });
  const links = (work.items || []).filter(i => i.type === 'link').map(i => { const q = quotes.find(x => x.id === i.quoteId); return { ...i, quote: q || null, total: q ? quotePricing(q).final : 0, tradeName: q ? tradeLabel(q.tradeId || 'electricity') : '' }; });
  const byRubro = RUBROS.map(r => ({ ...r, items: items.filter(i => (i.rubro || 'other') === r.id), links: links.filter(l => (l.rubro || 'install') === r.id) }))
    .filter(r => r.items.length || r.links.length).map(r => ({ ...r, direct: r.items.reduce((a, i) => a + i.direct, 0) }));
  const materials = items.reduce((a, i) => a + i.materialCost, 0), labor = items.reduce((a, i) => a + i.laborCost, 0);
  const direct = materials + labor, gg = direct * num(b.gg) / 100, profit = (direct + gg) * num(b.profit) / 100;
  const subtotal = direct + gg + profit, tax = subtotal * num(b.tax) / 100, own = subtotal + tax;
  const linked = links.reduce((a, l) => a + l.total, 0);
  const coefficient = direct ? subtotal / direct : (1 + num(b.gg) / 100) * (1 + num(b.profit) / 100);
  return { budget: b, laborOnly, items, links, byRubro, materials, labor, direct, gg, profit, subtotal, tax, own, linked, total: own + linked, coefficient };
}
/** Lista de materiales consolidada de la obra (sumando todos los ítems). */
export const workMaterials = (work = {}) => mergeMaterials((work.items || []).filter(i => i.type !== 'link').flatMap(i => i.materials || []));

/* ─── Documento: presupuesto por rubros (lo usa la obra y la impresión conjunta) ─── */
export function budgetHtml(work, calc, { detail = true } = {}) {
  const b = calc.budget;
  const rubros = calc.byRubro.map((r, ri) => `<h2>${ri + 1}. ${esc(r.label)}</h2><table><thead><tr><th>Ítem</th><th class="num">Cantidad</th><th class="num">Precio unitario</th><th class="num">Importe</th></tr></thead><tbody>
    ${r.items.map((i, ii) => `<tr><td>${ri + 1}.${ii + 1} ${esc(i.name)}${detail && (i.mats.length || i.laborCost) ? `<br><small class="muted">${[!calc.laborOnly && i.mats.length ? `Materiales ${money(i.materialCost)}` : '', i.laborCost ? `Mano de obra ${money(i.laborCost)}` : ''].filter(Boolean).join(' · ')}</small>` : ''}</td><td class="num">${qtyFmt(i.qty)} ${esc(i.unit)}</td><td class="num">${money(i.unitDirect * calc.coefficient)}</td><td class="num">${money(i.direct * calc.coefficient)}</td></tr>`).join('')}
    ${r.links.map(l => `<tr><td>${esc(l.tradeName ? `Presupuesto de ${l.tradeName}` : 'Presupuesto vinculado')}${l.quote ? ` N.º ${esc(l.quote.number || '')} · ${esc(l.quote.title || '')}` : ' (ya no existe)'}<br><small class="muted">Total del presupuesto de ese oficio, con sus propios ajustes e impuestos.</small></td><td class="num">1 gl</td><td class="num">${money(l.total)}</td><td class="num">${money(l.total)}</td></tr>`).join('')}
    </tbody></table>`).join('');
  return `${rubros || '<p class="muted">Todavía no hay ítems en el cómputo.</p>'}
  <h2>Resumen</h2><table><tbody>
    ${calc.laborOnly ? '<tr><td colspan="2"><b>Presupuesto de mano de obra:</b> los materiales los compra el cliente.</td></tr>' : `<tr><td>Materiales</td><td class="num">${money(calc.materials)}</td></tr>`}
    <tr><td>Mano de obra</td><td class="num">${money(calc.labor)}</td></tr>
    <tr><td><b>Costo directo</b></td><td class="num"><b>${money(calc.direct)}</b></td></tr>
    ${num(b.gg) ? `<tr><td>Gastos generales (${qtyFmt(b.gg)} %)</td><td class="num">${money(calc.gg)}</td></tr>` : ''}
    ${num(b.profit) ? `<tr><td>Beneficio (${qtyFmt(b.profit)} %)</td><td class="num">${money(calc.profit)}</td></tr>` : ''}
    ${num(b.tax) ? `<tr><td>Subtotal</td><td class="num">${money(calc.subtotal)}</td></tr><tr><td>IVA (${qtyFmt(b.tax)} %)</td><td class="num">${money(calc.tax)}</td></tr>` : ''}
    ${calc.links.length ? `<tr><td>Presupuestos de otros oficios vinculados</td><td class="num">${money(calc.linked)}</td></tr>` : ''}
    <tr><td><b>Total</b></td><td class="num"><b>${money(calc.total)}</b></td></tr></tbody></table>
  <p class="note">Los precios unitarios ya incluyen gastos generales y beneficio (coeficiente de pase ${qtyFmt(calc.coefficient)}).</p>`;
}
export function materialsHtml(list = [], { prices = null } = {}) {
  if (!list.length) return '<p class="muted">Sin materiales.</p>';
  return `<table><thead><tr><th>Material</th><th class="num">Cantidad</th>${prices ? '<th class="num">Precio</th><th class="num">Importe</th>' : ''}</tr></thead><tbody>${list.map(m => { const p = prices ? prices(m) : 0; return `<tr><td>${esc(m.name)}</td><td class="num">${qtyFmt(m.qty)} ${esc(m.unit)}</td>${prices ? `<td class="num">${p ? money(p) : 'A cotizar'}</td><td class="num">${p ? money(p * num(m.qty)) : ''}</td>` : ''}</tr>`; }).join('')}</tbody></table>`;
}

/* ─── Exportar a los módulos generales (Presupuestos y Listados de materiales) ─── */
/** Arma un presupuesto de Presupuestos (labor_quotes) con los ítems de la obra. Los precios llevan el coeficiente de pase. */
export function quoteFromWork(work, calc, number) {
  const now = new Date().toISOString(), k = calc.coefficient;
  const items = [];
  for (const r of calc.byRubro) for (const i of r.items) {
    if (i.laborCost) items.push({ type: 'labor', name: `${r.label} · ${i.name} (mano de obra)`, unit: i.laborUnit || i.unit, quantity: Math.round(i.laborQtyUsed * 100) / 100, unitPrice: Math.round(i.laborUnitPriceUsed * k), sourceLabel: i.laborSource || 'Cómputo de obra' });
    if (!calc.laborOnly) for (const m of i.mats) items.push({ type: 'material', name: `${r.label} · ${m.name}`, unit: m.unit, quantity: m.qty, unitPrice: Math.round(m.price * k), sourceLabel: m.price ? 'Precio de la obra o de la biblioteca' : 'Pendiente de cotización' });
  }
  return { id: crypto.randomUUID(), number, tradeId: 'construction', regionId: calc.budget.regionId || '', clientId: work.clientId || '', propertyId: work.propertyId || '', jobId: work.jobId || '',
    title: work.title || 'Obra', date: now.slice(0, 10), notes: `Generado desde el cómputo de la obra «${work.title || ''}». Precios con gastos generales y beneficio incluidos.${calc.links.length ? ' Los presupuestos de otros oficios vinculados no se incluyen: se imprimen aparte o con «Imprimir conjunto».' : ''}`,
    discountMode: 'percent', discountValue: 0, taxRate: num(calc.budget.tax), finalOverride: null, items, sourceWorkId: work.id, createdAt: now, updatedAt: now };
}
export function materialListFromWork(work, clientName = '') {
  const now = new Date().toISOString();
  return { id: crypto.randomUUID(), tradeId: 'construction', title: `Materiales · ${work.title || 'Obra'}`, clientId: work.clientId || '', propertyId: work.propertyId || '', jobId: work.jobId || '', clientName,
    notes: 'Generado desde el cómputo de la obra. Las bolsas y unidades están redondeadas hacia arriba.', items: workMaterials(work).map(m => ({ name: m.name, category: 'Construcción', unit: m.unit, quantity: m.qty, standard: '', brand: '', price: null })),
    sourceWorkId: work.id, createdAt: now, updatedAt: now };
}
