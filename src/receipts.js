// Cambio 183 (v0.6.41): recibos de cobro. Datos, numeración, importe en letras y saldo de cada presupuesto.
// El recibo es un comprobante interno entre el técnico y el cliente: siempre lleva «DOCUMENTO NO VÁLIDO COMO FACTURA»
// (RG AFIP 1415) y no reemplaza a la factura cuando la ley la exige.
import { all, get, put } from './db.js';
import { quotePricing } from './labor-pricing.js';

export const RECEIPT_STORE = 'receipts';
export const RECEIPT_LEGEND = 'DOCUMENTO NO VÁLIDO COMO FACTURA';
export const RECEIPT_NOTE = 'Comprobante interno de pago entre las partes. No reemplaza a la factura cuando la ley la exige.';
export const PAYMENT_METHODS = Object.freeze({ cash: 'Efectivo', transfer: 'Transferencia', other: 'Otro medio' });

const round2 = n => Math.round((Number(n) || 0) * 100) / 100;
export const receiptAmount = r => Math.max(0, round2(r?.amount));
export const paymentLabel = r => r?.paymentMethod === 'other' ? (String(r.paymentOther || '').trim() || PAYMENT_METHODS.other) : (PAYMENT_METHODS[r?.paymentMethod] || PAYMENT_METHODS.cash);

/* ─────────── Importe en letras ─────────── */
const UNITS = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiuno', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'];
const TENS = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
const HUNDREDS = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];
// apoc: «un» en vez de «uno» cuando sigue «mil» o «millones» (veintiún mil, treinta y un millones).
function upTo999(n, apoc) {
  if (n === 0) return '';
  if (n === 100) return 'cien';
  const h = Math.floor(n / 100), r = n % 100, out = [];
  if (h) out.push(HUNDREDS[h]);
  if (r) {
    if (r < 30) out.push(apoc && r === 1 ? 'un' : apoc && r === 21 ? 'veintiún' : UNITS[r]);
    else { const t = Math.floor(r / 10), u = r % 10; out.push(u ? `${TENS[t]} y ${apoc && u === 1 ? 'un' : UNITS[u]}` : TENS[t]); }
  }
  return out.join(' ');
}
function upToMillion(n, apoc) {
  const th = Math.floor(n / 1000), rest = n % 1000, out = [];
  if (th === 1) out.push('mil'); else if (th) out.push(`${upTo999(th, true)} mil`);
  if (rest) out.push(upTo999(rest, apoc));
  return out.join(' ');
}
export function integerToWords(value) {
  const n = Math.floor(Math.abs(Number(value) || 0));
  if (n === 0) return 'cero';
  if (n >= 1e12) return String(n);
  const millions = Math.floor(n / 1e6), rest = n % 1e6, out = [];
  if (millions === 1) out.push('un millón'); else if (millions) out.push(`${upToMillion(millions, true)} millones`);
  if (rest) out.push(upToMillion(rest, false));
  return out.join(' ');
}
/** «pesos ciento veinte mil» o «pesos mil quinientos con 50/100». */
export function amountInWords(value) {
  const n = round2(Math.abs(Number(value) || 0));
  const whole = Math.floor(n), cents = Math.round((n - whole) * 100);
  return `pesos ${integerToWords(whole)}${cents ? ` con ${String(cents).padStart(2, '0')}/100` : ''}`;
}

/* ─────────── Saldo de un presupuesto ─────────── */
const receiptOrder = (a, b) => String(a.date || '').localeCompare(String(b.date || '')) || String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
export const quoteTotal = quote => round2(quotePricing(quote || {}).final);
/** Estado de cobro: total del presupuesto, cobrado y saldo. status: unpaid | partial | paid. */
export function quoteBalance(quote, receipts = []) {
  const total = quoteTotal(quote);
  const mine = receipts.filter(r => r && r.quoteId && r.quoteId === quote?.id);
  const paid = round2(mine.reduce((s, r) => s + receiptAmount(r), 0));
  const balance = round2(Math.max(0, total - paid));
  const status = paid <= 0 ? 'unpaid' : paid + 0.005 >= total ? 'paid' : 'partial';
  return { total, paid, balance, status, count: mine.length, extra: round2(Math.max(0, paid - total)) };
}
export function balanceLabel(b, money) {
  if (!b) return '';
  if (b.status === 'paid') return b.extra > 0 ? `Cobrado (${money(b.extra)} más que el total)` : 'Cobrado';
  if (b.status === 'partial') return `Cobrado en parte: ${money(b.paid)} de ${money(b.total)} · saldo ${money(b.balance)}`;
  return 'Sin cobrar';
}
/** Lo cobrado ANTES de este recibo en el mismo presupuesto (por fecha y momento de creación). */
export function paidBefore(receipt, receipts = []) {
  if (!receipt?.quoteId) return 0;
  return round2(receipts.filter(r => r.quoteId === receipt.quoteId && r.id !== receipt.id && receiptOrder(r, receipt) < 0).reduce((s, r) => s + receiptAmount(r), 0));
}

/* ─────────── Numeración propia: R-0001/2026 ─────────── */
export function duplicateReceiptNumbers(receipts = []) {
  const seen = new Map();
  for (const r of receipts) { const n = String(r?.number || '').trim(); if (n) seen.set(n, (seen.get(n) || 0) + 1); }
  return new Set([...seen].filter(([, c]) => c > 1).map(([n]) => n));
}
async function refreshFromOtherDevices() {
  try {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    const sync = await import('./sync.js'); const cfg = await sync.getSyncConfig();
    if (!cfg?.enabled) return;
    await Promise.race([sync.syncNow({ reason: 'receipt-number' }), new Promise(resolve => setTimeout(resolve, 6000))]);
  } catch (_) { /* sin sincronización se numera con lo local */ }
}
export async function nextReceiptNumber(dateValue) {
  await refreshFromOtherDevices();
  const year = String(dateValue || new Date().toISOString().slice(0, 10)).slice(0, 4);
  const key = `receipt_sequence_${year}`;
  const saved = Number((await get('settings', key))?.value) || 0;
  const pattern = new RegExp(`^R-(\\d{4,})/${year}$`);
  const highest = (await all(RECEIPT_STORE)).reduce((max, r) => { const m = String(r.number || '').match(pattern); return m ? Math.max(max, Number(m[1]) || 0) : max; }, 0);
  const next = Math.max(saved, highest) + 1;
  await put('settings', { key, value: next });
  return `R-${String(next).padStart(4, '0')}/${year}`;
}
export async function renumberReceipt(id) {
  const r = await get(RECEIPT_STORE, id);
  if (!r) throw new Error('No se encontró el recibo.');
  const number = await nextReceiptNumber(r.date || new Date().toISOString().slice(0, 10));
  const updated = { ...r, number, previousNumbers: [...(r.previousNumbers || []), r.number].filter(Boolean), updatedAt: new Date().toISOString() };
  await put(RECEIPT_STORE, updated);
  return updated;
}

/* ─────────── Armado ─────────── */
const today = () => new Date().toISOString().slice(0, 10);
export function clientPayer(client) {
  if (!client) return { payerName: '', payerDocument: '', payerAddress: '' };
  const name = client.type === 'company' ? (client.legalName || client.tradeName || '') : `${client.firstName || ''} ${client.lastName || ''}`.trim();
  return { payerName: name, payerDocument: client.type === 'company' ? (client.taxId || '') : (client.document || client.taxId || ''), payerAddress: [client.address, client.locality].filter(Boolean).join(', ') };
}
export function quoteSnapshot(quote) {
  if (!quote) return null;
  return { number: quote.number || '', title: quote.title || '', total: quoteTotal(quote), items: (quote.items || []).map(x => ({ name: x.name, type: x.type || 'labor', unit: x.unit || '', quantity: Number(x.quantity) || 0, unitPrice: Number(x.unitPrice) || 0 })) };
}
export function quoteConcept(quote, balance) {
  const what = `${quote.title ? `${quote.title} · ` : ''}presupuesto N.º ${quote.number || 'sin número'}`;
  return balance && balance.paid > 0 ? `Pago a cuenta de ${what}` : `Pago de ${what}`;
}
/** Recibo nuevo. Con presupuesto: toma cliente, inmueble, trabajo, concepto y propone cobrar el saldo. */
export function newReceipt({ tradeId = 'electricity', quote = null, client = null, receipts = [] } = {}) {
  const r = { id: '', number: '', tradeId, date: today(), clientId: client?.id || quote?.clientId || '', propertyId: quote?.propertyId || '', jobId: quote?.jobId || '', quoteId: quote?.id || '', ...clientPayer(client), concept: '', amount: '', paymentMethod: 'cash', paymentOther: '', reference: '', showQuoteDetail: false, quoteSnapshot: null, notes: '' };
  if (quote) { const b = quoteBalance(quote, receipts); r.concept = quoteConcept(quote, b); r.amount = b.balance || ''; r.quoteSnapshot = quoteSnapshot(quote); r.tradeId = quote.tradeId || tradeId; }
  return r;
}
