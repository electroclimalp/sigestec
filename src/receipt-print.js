// Cambio 183 (v0.6.41): PDF del recibo de cobro. Lleva siempre «DOCUMENTO NO VÁLIDO COMO FACTURA» arriba
// y la firma del técnico (opcional, con la barra «Firma y fecha» de la ventana del documento).
import { get, all } from './db.js';
import { captureDocumentSnapshot, documentBrandMarkup, documentFooterMarkup, documentSharedStyles, openDocumentPrintWindow, renderDocumentPrint, signatureBlockMarkup } from './document-engine.js';
import { money, esc, laborTradeLabel } from './labor-shared.js';
import { RECEIPT_LEGEND, RECEIPT_NOTE, RECEIPT_STORE, amountInWords, paymentLabel, paidBefore, quoteTotal, receiptAmount } from './receipts.js';

const fmtDate = iso => { const [y, m, d] = String(iso || '').slice(0, 10).split('-'); return y && m && d ? `${d}/${m}/${y}` : ''; };

export function receiptHtml(r, { identity = {}, quote = null, receipts = [], property = null, job = null, snapshot = null } = {}) {
  const snap = snapshot || captureDocumentSnapshot(identity, 'receipt');
  const amount = receiptAmount(r);
  const qs = r.quoteSnapshot || null;
  const hasQuote = !!(r.quoteId && (quote || qs));
  const total = quote ? quoteTotal(quote) : Number(qs?.total) || 0;
  const before = paidBefore(r, receipts);
  const balance = Math.max(0, Math.round((total - before - amount) * 100) / 100);
  const issuer = [identity.name && identity.tradeName && identity.tradeName !== identity.name ? identity.name : '', identity.taxId ? `CUIT/DNI ${identity.taxId}` : '', identity.license ? `Matrícula ${identity.license}` : '', identity.phone, identity.address || identity.locality].filter(Boolean);
  const items = (qs?.items || []);
  const detail = r.showQuoteDetail && items.length ? `<h3>Detalle del presupuesto${qs.number ? ` N.º ${esc(qs.number)}` : ''}</h3><table><thead><tr><th>Concepto</th><th class="num">Cant.</th><th class="num">Precio unit.</th><th class="num">Subtotal</th></tr></thead><tbody>${items.map(x => `<tr><td>${esc(x.name)}</td><td class="num">${esc(x.quantity)} ${esc(x.unit)}</td>${x.type === 'material' && !(x.unitPrice > 0) ? '<td class="num">A cotizar</td><td class="num">—</td>' : `<td class="num">${money(x.unitPrice)}</td><td class="num">${money(x.quantity * x.unitPrice)}</td>`}</tr>`).join('')}</tbody></table>` : '';
  const account = hasQuote ? `<div class="account"><div><span>Total del presupuesto${qs?.number ? ` N.º ${esc(qs.number)}` : ''}</span><b>${money(total)}</b></div><div><span>Cobrado antes de este recibo</span><b>${money(before)}</b></div><div><span>Este recibo</span><b>${money(amount)}</b></div><div class="saldo"><span>Saldo pendiente</span><b>${money(balance)}</b></div></div>` : '';
  const pay = `${esc(paymentLabel(r))}${r.reference ? ` · Ref.: ${esc(r.reference)}` : ''}`;
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Recibo ${esc(r.number || '')}</title><style>*{box-sizing:border-box}${documentSharedStyles()}
body{font:14px Arial,sans-serif;color:#172b45;margin:35px}.legend{border:2px solid #172b45;text-align:center;font-weight:800;letter-spacing:.06em;padding:7px;margin:0 0 14px;font-size:13px}
.head{display:flex;justify-content:space-between;gap:16px;border-bottom:2px solid #1c5e8a;padding-bottom:14px;margin-bottom:16px}.head h1{margin:0;font-size:26px}.head .no{text-align:right}.head .no b{font-size:18px}
.issuer{color:#52677e;font-size:12px;margin-top:4px}.payer{display:grid;grid-template-columns:2fr 1fr;gap:8px;margin-bottom:14px}.payer div{background:#f3f6f9;border-radius:6px;padding:8px 10px}.payer small{display:block;color:#64748b;font-size:11px}
.body{font-size:16px;line-height:1.6;margin:16px 0;padding:14px;border:1px solid #dce3eb;border-radius:8px}.body .amount{font-size:22px;font-weight:800}
.account{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:14px 0}.account div{border:1px solid #dce3eb;border-radius:6px;padding:8px}.account span{display:block;font-size:11px;color:#64748b}.account b{font-size:15px}.account .saldo{background:#fff7e6;border-color:#e8c36a}
table{width:100%;border-collapse:collapse;margin-top:6px;font-size:12px}th,td{padding:6px;border-bottom:1px solid #dce3eb;text-align:left}th{background:#f1f5f9}.num{text-align:right}h3{font-size:14px;margin:16px 0 4px}
.notes{white-space:pre-wrap;margin-top:12px}.note{margin-top:14px;font-size:11px;color:#64748b}
@media print{body{margin:0}.account{gap:5px}.body{font-size:15px}}</style></head><body>
<div class="legend">${RECEIPT_LEGEND}</div>${documentBrandMarkup(snap, 'Recibo de cobro')}
<div class="head"><div><h1>Recibo</h1><div class="issuer">${issuer.map(esc).join(' · ')}</div><div class="issuer">${esc(laborTradeLabel(r.tradeId))}</div></div><div class="no"><b>N.º ${esc(r.number || 'Borrador')}</b><br>Fecha: ${esc(fmtDate(r.date))}</div></div>
<div class="payer"><div><small>Recibí de</small><b>${esc(r.payerName || 'Sin nombre')}</b>${r.payerAddress ? `<br>${esc(r.payerAddress)}` : ''}${property?.name || property?.address ? `<br><small>Inmueble: ${esc([property.name, property.address].filter(Boolean).join(' · '))}</small>` : ''}${job?.code ? `<small>Trabajo: ${esc(job.code)} · ${esc(job.name || '')}</small>` : ''}</div><div><small>DNI / CUIT</small><b>${esc(r.payerDocument || '—')}</b></div></div>
<div class="body">Recibí la suma de <b>${esc(amountInWords(amount))}</b> <span class="amount">(${money(amount)})</span>${r.concept ? `, en concepto de ${esc(r.concept)}` : ''}.<br>Forma de pago: ${pay}.</div>
${account}${detail}${r.notes ? `<div class="notes"><b>Observaciones</b><br>${esc(r.notes)}</div>` : ''}
${signatureBlockMarkup({ techLabel: 'Firma de quien recibe el pago' })}
<p class="note">${RECEIPT_NOTE}</p>${documentFooterMarkup(snap)}</body></html>`;
}

export async function printReceipt(r) {
  const w = openDocumentPrintWindow();
  if (!w) return alert('El navegador bloqueó la ventana del documento. Permití ventanas emergentes para ver el recibo.');
  const identity = (await get('settings', 'identity'))?.value || {};
  const snapshot = captureDocumentSnapshot(identity, 'receipt');
  const [quote, receipts, property, job] = await Promise.all([r.quoteId ? get('labor_quotes', r.quoteId) : null, all(RECEIPT_STORE), r.propertyId ? get('properties', r.propertyId) : null, r.jobId ? get('jobs', r.jobId) : null]);
  const html = receiptHtml(r, { identity, quote, receipts, property, job, snapshot });
  renderDocumentPrint(w, html, { paper: 'A4', orientation: 'portrait', margin: '10mm', documentType: 'receipt', title: `Recibo ${r.number || ''}`.trim(), identitySnapshot: snapshot, sourceRecordId: r.id || null, sourceStore: RECEIPT_STORE, jobId: r.jobId || null, clientId: r.clientId || null, propertyId: r.propertyId || null });
}
