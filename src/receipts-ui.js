// Cambios 183 y 184 (v0.6.41): pantalla de recibos de cobro (lista y editor) y estado de cobro de los presupuestos.
// Se entra desde Presupuestos (pestaña «Recibos», botón «Emitir recibo» de cada presupuesto guardado) y desde la
// ficha del cliente. Guardar no saca de la pantalla (regla de Juan, Cambio 141).
import { all, get, put } from './db.js';
import { moveToTrash } from './trash-ui.js';
import { money, displayClient, esc, uid, laborTradeLabel, recordTrade, flash } from './labor-shared.js';
import { RECEIPT_STORE, RECEIPT_LEGEND, RECEIPT_NOTE, PAYMENT_METHODS, amountInWords, quoteBalance, balanceLabel, clientPayer, newReceipt, quoteConcept, quoteSnapshot, nextReceiptNumber, duplicateReceiptNumbers, renumberReceipt, receiptAmount } from './receipts.js';
import { printReceipt } from './receipt-print.js';

const fmtDate = iso => { const [y, m, d] = String(iso || '').slice(0, 10).split('-'); return y && m && d ? `${d}/${m}/${y}` : ''; };
// Cambio 185: «Cobrar el saldo» solo aparece si el importe no es ya el saldo; si lo es, se explica que falta guardar.
function balanceHint(b, amount, saved) {
  if (!(b.balance > 0)) return '<p class="receipt-balance-note" data-receipt-hint="none">Este presupuesto ya está cobrado completo.</p>';
  if (Math.abs(amount - b.balance) < 0.005) return (saved ? '<p class="receipt-balance-note" data-receipt-hint="saved">✓ Este recibo cobra todo el saldo y ya está guardado.</p>' : '<p class="receipt-balance-note" data-receipt-hint="all">✓ Este recibo cobra todo el saldo. Para que quede, tocá «Guardar recibo» al final.</p>');
  return `<button type="button" class="secondary" id="receipt-pay-balance">Poner el saldo completo como importe (${money(b.balance)})</button>`;
}
const STATUS_CLASS = { unpaid: 'is-unpaid', partial: 'is-partial', paid: 'is-paid' };

/** Rótulo de cobro de un presupuesto guardado (para listas y para el presupuesto en edición). */
export function quotePaymentBadge(quote, receipts) {
  if (!quote?.id) return '';
  const b = quoteBalance(quote, receipts);
  return `<span class="receipt-status ${STATUS_CLASS[b.status]}" data-quote-payment="${esc(b.status)}">${esc(balanceLabel(b, money))}</span>`;
}

/** Botones de Presupuestos: pestaña «Recibos» y «Emitir recibo» / «Recibo» de cada presupuesto guardado. */
export function bindLaborReceipts(root, tradeId, back) {
  const onBack = () => back();
  root.querySelector('#tab-receipts')?.addEventListener('click', () => renderReceipts(root, { tradeId, onBack }));
  root.querySelectorAll('[data-receipt-for]').forEach(b => b.addEventListener('click', () => renderReceipts(root, { tradeId, quoteId: b.dataset.receiptFor, onBack })));
}

/**
 * Pantalla de recibos.
 * opts: tradeId, onBack, quoteId (abre un recibo nuevo para ese presupuesto), receiptId (abre ese recibo),
 * clientId (recibo suelto para ese cliente), startNew (recibo suelto en blanco).
 */
export async function renderReceipts(root, opts = {}) {
  let tradeId = opts.tradeId || 'electricity';
  const onBack = opts.onBack || (() => {});
  const backLabel = opts.backLabel || '← Presupuestos';
  let receipts = [], quotes = [], clients = [];
  const load = async () => { [receipts, quotes, clients] = await Promise.all([all(RECEIPT_STORE), all('labor_quotes'), all('clients')]); };
  await load();

  const showList = async () => {
    await load();
    const mine = receipts.filter(r => recordTrade(r) === tradeId).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    const dup = duplicateReceiptNumbers(receipts);
    const pending = quotes.filter(q => recordTrade(q) === tradeId).map(q => ({ q, b: quoteBalance(q, receipts) })).filter(x => x.b.status === 'partial');
    root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">RECIBOS · ${esc(laborTradeLabel(tradeId))}</p><h1>Recibos de cobro</h1><p class="muted">Constancia de lo que te pagaron. ${esc(RECEIPT_LEGEND.toLocaleLowerCase('es').replace(/^./, c => c.toUpperCase()))}.</p></div><button class="secondary" id="back-receipts">${esc(backLabel)}</button></div>
    <section class="panel receipts-panel"><div class="section-title"><div><h2>Recibos emitidos (${mine.length})</h2><p class="muted">Para cobrar un presupuesto, abrilo en «Presupuestos guardados» y tocá «Emitir recibo». Para un trabajo sin presupuesto, hacé un recibo suelto.</p></div><button class="primary" id="receipt-new">＋ Recibo suelto</button></div>
    ${pending.length ? `<div class="receipt-pending"><h3>Presupuestos con saldo pendiente</h3>${pending.map(({ q, b }) => `<div class="receipt-pending-row"><span><strong>${esc(q.title || 'Presupuesto')} · N.º ${esc(q.number || '')}</strong><small>${esc(displayClient(clients.find(c => c.id === q.clientId)))} · ${esc(balanceLabel(b, money))}</small></span><button class="secondary" data-receipt-quote="${esc(q.id)}">Cobrar saldo</button></div>`).join('')}</div>` : ''}
    <div class="receipt-list">${mine.length ? mine.map(r => `<article class="labor-price-row receipt-row"><div class="labor-price-main"><strong>N.º ${esc(r.number)} · ${esc(r.payerName || 'Sin nombre')}</strong><small>${esc(fmtDate(r.date))} · ${esc(r.concept || 'Sin concepto')}</small>${dup.has(String(r.number || '').trim()) ? `<small class="quote-dup-warning" role="note">⚠ Otro recibo tiene el mismo número (se crearon en dos equipos sin conexión). <button type="button" class="link-button" data-receipt-renumber="${esc(r.id)}">Darle un número nuevo</button></small>` : ''}</div><b>${money(receiptAmount(r))}</b><button class="secondary" data-receipt-open="${esc(r.id)}">Abrir</button><button class="secondary" data-receipt-pdf="${esc(r.id)}">PDF</button><button class="secondary" data-receipt-del="${esc(r.id)}">Eliminar</button></article>`).join('') : '<p class="empty-state">Todavía no hay recibos en este oficio.</p>'}</div></section>`;
    root.querySelector('#back-receipts').onclick = onBack;
    root.querySelector('#receipt-new').onclick = () => showEditor(newReceipt({ tradeId }));
    root.querySelectorAll('[data-receipt-quote]').forEach(b => b.onclick = () => { const q = quotes.find(x => x.id === b.dataset.receiptQuote); if (q) showEditor(newReceipt({ tradeId, quote: q, client: clients.find(c => c.id === q.clientId), receipts })); });
    root.querySelectorAll('[data-receipt-open]').forEach(b => b.onclick = () => { const r = receipts.find(x => x.id === b.dataset.receiptOpen); if (r) showEditor(structuredClone(r)); });
    root.querySelectorAll('[data-receipt-pdf]').forEach(b => b.onclick = () => { const r = receipts.find(x => x.id === b.dataset.receiptPdf); if (r) printReceipt(r); });
    root.querySelectorAll('[data-receipt-del]').forEach(b => b.onclick = async () => { if (await moveToTrash('receipt', b.dataset.receiptDel, 'este recibo')) showList(); });
    root.querySelectorAll('[data-receipt-renumber]').forEach(b => b.onclick = async () => { const r = receipts.find(x => x.id === b.dataset.receiptRenumber); if (!r || !confirm(`¿Darle un número nuevo al recibo N.º ${r.number}? El número anterior queda registrado en el recibo.`)) return; try { const u = await renumberReceipt(r.id); flash(`Nuevo número: ${u.number}`); } catch (e) { alert(e.message); } showList(); });
  };

  const showEditor = async receipt => {
    let r = receipt;
    let savedAmount = receipt.id ? Number(receipt.amount) || 0 : null;
    const tradeQuotes = quotes.filter(q => recordTrade(q) === tradeId || q.id === r.quoteId).sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
    const quoteOf = () => quotes.find(q => q.id === r.quoteId) || null;
    const others = () => receipts.filter(x => x.id !== r.id);
    const paint = () => {
      const q = quoteOf();
      const opt = (v, label, sel) => `<option value="${esc(v)}" ${sel ? 'selected' : ''}>${esc(label)}</option>`;
      root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">RECIBOS · ${esc(laborTradeLabel(tradeId))}</p><h1>${r.number ? `Recibo N.º ${esc(r.number)}` : 'Nuevo recibo'}</h1><p class="muted">${esc(RECEIPT_NOTE)}</p></div><button class="secondary" id="back-receipt-list">← Recibos</button></div>
      <section class="panel receipt-editor"><p class="receipt-legend">${RECEIPT_LEGEND}</p><form id="receipt-form" class="receipt-form">
      <label>Presupuesto que se cobra<select name="quoteId"><option value="">Sin presupuesto (recibo suelto)</option>${tradeQuotes.map(x => opt(x.id, `N.º ${x.number || '—'} · ${x.title || 'Presupuesto'} · ${displayClient(clients.find(c => c.id === x.clientId))}`, x.id === r.quoteId)).join('')}</select></label>
      <div id="receipt-balance"></div>
      <label>Cliente<select name="clientId"><option value="">Otro (escribir los datos abajo)</option>${clients.map(c => opt(c.id, displayClient(c), c.id === r.clientId)).join('')}</select></label>
      <div class="form-grid"><label>Recibí de<input name="payerName" maxlength="140" value="${esc(r.payerName)}" placeholder="Nombre y apellido o razón social"></label><label>DNI / CUIT (opcional)<input name="payerDocument" maxlength="30" value="${esc(r.payerDocument)}"></label></div>
      <label>Domicilio (opcional)<input name="payerAddress" maxlength="180" value="${esc(r.payerAddress)}"></label>
      <label>En concepto de<textarea name="concept" rows="2" maxlength="400" placeholder="Ej. Seña del 50 % · Visita técnica · Carga de gas refrigerante">${esc(r.concept)}</textarea></label>
      <div class="form-grid"><label>Importe recibido ($)<input name="amount" type="number" min="0" step="0.01" inputmode="decimal" value="${esc(r.amount)}" placeholder="0"></label><label>Fecha<input name="date" type="date" value="${esc(r.date)}"></label></div>
      <p class="receipt-words" id="receipt-words"></p>
      <div class="form-grid"><label>Forma de pago<select name="paymentMethod">${Object.entries(PAYMENT_METHODS).map(([k, v]) => opt(k, v, k === (r.paymentMethod || 'cash'))).join('')}</select></label><label id="receipt-other-wrap" ${r.paymentMethod === 'other' ? '' : 'hidden'}>¿Cuál?<input name="paymentOther" maxlength="60" value="${esc(r.paymentOther)}" placeholder="Ej. Cheque, Mercado Pago"></label><label>Referencia (opcional)<input name="reference" maxlength="80" value="${esc(r.reference)}" placeholder="N.º de operación o comprobante"></label></div>
      ${q ? `<label class="receipt-check"><input type="checkbox" name="showQuoteDetail" ${r.showQuoteDetail ? 'checked' : ''}> Mostrar en el recibo el detalle del presupuesto</label>` : ''}
      <label>Observaciones (opcional)<textarea name="notes" rows="2" maxlength="600">${esc(r.notes)}</textarea></label>
      </form><div class="labor-actions"><button class="primary" id="receipt-save">Guardar recibo</button><button class="secondary" id="receipt-print">Guardar y ver PDF</button></div></section>`;
      bind();
    };
    const form = () => root.querySelector('#receipt-form');
    const collect = () => {
      const f = new FormData(form());
      Object.assign(r, { quoteId: f.get('quoteId') || '', clientId: f.get('clientId') || '', payerName: String(f.get('payerName') || '').trim(), payerDocument: String(f.get('payerDocument') || '').trim(), payerAddress: String(f.get('payerAddress') || '').trim(), concept: String(f.get('concept') || '').trim(), amount: f.get('amount') === '' ? '' : Math.max(0, Number(f.get('amount')) || 0), date: f.get('date') || r.date, paymentMethod: f.get('paymentMethod') || 'cash', paymentOther: String(f.get('paymentOther') || '').trim(), reference: String(f.get('reference') || '').trim(), showQuoteDetail: !!f.get('showQuoteDetail'), notes: String(f.get('notes') || '') });
      return r;
    };
    const refreshLive = () => {
      collect();
      root.querySelector('#receipt-words').textContent = Number(r.amount) > 0 ? `Se lee en el recibo: «Recibí la suma de ${amountInWords(r.amount)}».` : '';
      const q = quoteOf(), host = root.querySelector('#receipt-balance');
      if (!q) { host.innerHTML = ''; return; }
      const b = quoteBalance(q, others()), after = Math.max(0, Math.round((b.balance - (Number(r.amount) || 0)) * 100) / 100);
      host.innerHTML = `<div class="receipt-balance"><div><span>Total del presupuesto</span><b>${money(b.total)}</b></div><div><span>Ya cobrado</span><b>${money(b.paid)}</b></div><div><span>Este recibo</span><b>${money(Number(r.amount) || 0)}</b></div><div class="saldo"><span>Saldo después de este recibo</span><b data-receipt-after>${money(after)}</b></div>${balanceHint(b, Number(r.amount) || 0, savedAmount !== null && Math.abs(savedAmount - (Number(r.amount) || 0)) < 0.005)}</div>`;
      host.querySelector('#receipt-pay-balance')?.addEventListener('click', () => { form().amount.value = b.balance; refreshLive(); flash(`Importe: ${money(b.balance)}. Tocá «Guardar recibo» para guardarlo.`); });
    };
    const save = async () => {
      collect();
      if (!r.payerName) { alert('Escribí de quién recibiste el pago.'); form().payerName.focus(); return false; }
      if (!(Number(r.amount) > 0)) { alert('Escribí el importe recibido.'); form().amount.focus(); return false; }
      const q = quoteOf();
      if (q) { r.quoteSnapshot = quoteSnapshot(q); r.propertyId = q.propertyId || ''; r.jobId = q.jobId || ''; if (!r.clientId) r.clientId = q.clientId || ''; } else { r.quoteSnapshot = null; r.showQuoteDetail = false; if (!r.quoteId) { r.propertyId = r.propertyId || ''; r.jobId = r.jobId || ''; } }
      const now = new Date().toISOString();
      if (!r.id) { r.id = uid(); r.createdAt = now; }
      if (!r.number) r.number = await nextReceiptNumber(r.date);
      r.tradeId = tradeId; r.amount = Math.round(Number(r.amount) * 100) / 100; r.updatedAt = now;
      await put(RECEIPT_STORE, structuredClone(r));
      savedAmount = r.amount;
      await load();
      flash(`Recibo N.º ${r.number} guardado.`);
      const h1 = root.querySelector('h1'); if (h1) h1.textContent = `Recibo N.º ${r.number}`;
      refreshLive();
      return true;
    };
    const bind = () => {
      root.querySelector('#back-receipt-list').onclick = showList;
      const f = form();
      f.addEventListener('input', refreshLive);
      f.quoteId.onchange = () => {
        collect(); const q = quoteOf();
        if (q) { const client = clients.find(c => c.id === q.clientId); const b = quoteBalance(q, others()); Object.assign(r, { clientId: q.clientId || r.clientId, ...(client ? clientPayer(client) : {}), concept: quoteConcept(q, b), amount: b.balance || r.amount }); }
        paint();
      };
      f.clientId.onchange = () => { collect(); const c = clients.find(x => x.id === r.clientId); if (c) Object.assign(r, clientPayer(c)); paint(); };
      f.paymentMethod.onchange = () => { root.querySelector('#receipt-other-wrap').hidden = f.paymentMethod.value !== 'other'; };
      root.querySelector('#receipt-save').onclick = save;
      root.querySelector('#receipt-print').onclick = async () => { if (await save()) printReceipt(structuredClone(r)); };
      refreshLive();
    };
    paint();
  };

  // Un recibo o un presupuesto se abren en SU oficio (como en el Cambio 141).
  if (opts.receiptId) { const r = await get(RECEIPT_STORE, opts.receiptId); if (r) { tradeId = recordTrade(r); return showEditor(r); } }
  if (opts.quoteId) { const q = quotes.find(x => x.id === opts.quoteId); if (q) { tradeId = recordTrade(q); return showEditor(newReceipt({ tradeId, quote: q, client: clients.find(c => c.id === q.clientId), receipts })); } }
  if (opts.startNew || opts.clientId) return showEditor(newReceipt({ tradeId, client: clients.find(c => c.id === opts.clientId) || null }));
  return showList();
}
