// Cambio 127 (v0.6.21): botón «Compartir» en la vista de impresión de los documentos.
// Se ejecuta DENTRO de la ventana del documento (misma dirección que la app). Arma un PDF con lo que se ve en pantalla
// (html2canvas + jsPDF, en src/vendor, se cargan solo al tocar el botón) y:
// - si el equipo puede compartir archivos (Android, Windows, iPhone), abre el menú de compartir del sistema
//   (WhatsApp, correo, Drive, impresora…);
// - si no puede, descarga el PDF y ofrece abrir WhatsApp o el correo para adjuntarlo.
// «Imprimir / Guardar PDF» sigue igual: es la opción para un PDF con texto seleccionable.
import { get } from './db.js';

const PAPER_MM = { A4: [210, 297], A5: [148, 210], Letter: [215.9, 279.4], Legal: [215.9, 355.6], Oficio: [216, 330] };
const PX_PER_MM = 96 / 25.4;
const MAX_CANVAS_PX = 30000;  // alto máximo seguro de un lienzo en los navegadores

const vendorUrl = file => new URL(`src/vendor/${file}`, document.baseURI || location.href).href;
function loadScript(file, globalName) {
  if (window[globalName]) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = vendorUrl(file); s.onload = () => resolve();
    s.onerror = () => reject(new Error('No se pudo cargar el armado del PDF. Abrí SIGESTEC una vez con Internet para que quede disponible sin conexión.'));
    document.head.append(s);
  });
}

export function pdfFileName(title, date = new Date()) {
  const base = String(title || 'Documento SIGESTEC').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w\s-]+/g, ' ').trim().replace(/\s+/g, '-').slice(0, 80) || 'Documento-SIGESTEC';
  const d = new Date(date); const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return `${base}-${ymd}.pdf`;
}

// Teléfono para WhatsApp solo si ya está con código de país (54…): adivinar la característica es arriesgado.
export function whatsappNumber(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.startsWith('54') && digits.length >= 12 && digits.length <= 13 ? digits : '';
}

async function clientContact(clientId) {
  if (!clientId) return null;
  try {
    const c = await get('clients', clientId);
    if (!c) return null;
    const name = c.type === 'company' ? (c.legalName || c.tradeName || '') : [c.firstName, c.lastName].filter(Boolean).join(' ') || c.name || '';
    return { name, phone: c.whatsapp || c.mobile || c.phone || '', email: c.email || '' };
  } catch { return null; }
}

// Cortes de página pedidos por el documento (por ejemplo, las hojas del protocolo SRT).
function forcedBreaks(root, scale) {
  const top = root.getBoundingClientRect().top;
  const out = [];
  for (const el of root.querySelectorAll('*')) {
    const cs = getComputedStyle(el);
    const after = cs.breakAfter === 'page' || cs.pageBreakAfter === 'always';
    const before = cs.breakBefore === 'page' || cs.pageBreakBefore === 'always';
    if (!after && !before) continue;
    const r = el.getBoundingClientRect();
    if (after) out.push(Math.round((r.bottom - top) * scale));
    if (before) out.push(Math.round((r.top - top) * scale));
  }
  return [...new Set(out)].filter(y => y > 0).sort((a, b) => a - b);
}

// Busca hacia arriba dónde cortar sin partir un renglón: una fila blanca, o justo debajo de una línea horizontal
// (el borde de una fila de tabla).
function rowKind(ctx, width, y) {
  const row = ctx.getImageData(0, y, width, 1).data;
  let dark = 0, nonWhite = 0;
  for (let i = 0; i < row.length; i += 4) { const v = Math.min(row[i], row[i + 1], row[i + 2]); if (v < 245) nonWhite++; if (v < 160) dark++; }
  const n = row.length / 4;
  return nonWhite === 0 ? 'white' : dark / n > 0.5 ? 'line' : 'content';
}
function cleanCut(ctx, width, from, minY) {
  for (let y = from; y > minY; y--) {
    const kind = rowKind(ctx, width, y);
    if (kind === 'white') return y;
    if (kind === 'line') return y + 1;
  }
  return from;
}
// Un corte pedido por el documento puede caer unos píxeles arriba de las letras: se baja hasta una fila blanca.
function whiteBelow(ctx, width, from, maxY) {
  for (let y = from; y < maxY; y++) if (rowKind(ctx, width, y) === 'white') return y;
  return from;
}
function blankBand(ctx, width, from, to) {
  for (let y = from; y < to; y += 2) if (rowKind(ctx, width, y) !== 'white') return false;
  return true;
}

export async function buildPdf({ paper = 'A4', orientation = 'portrait', margin = '10mm' } = {}) {
  await loadScript('html2canvas.min.js', 'html2canvas');
  await loadScript('jspdf.umd.min.js', 'jspdf');
  let [pw, ph] = PAPER_MM[paper] || PAPER_MM.A4;
  if (orientation === 'landscape') [pw, ph] = [ph, pw];
  const m = parseFloat(margin) || 10;
  const contentW = pw - 2 * m, contentH = ph - 2 * m;
  const widthPx = Math.round(contentW * PX_PER_MM);
  const toolbar = document.getElementById('sigestec-print-toolbar');
  const body = document.body;
  const saved = { display: toolbar?.style.display, width: body.style.width, margin: body.style.margin, padding: body.style.padding, bodyDisplay: body.style.display };
  if (toolbar) toolbar.style.display = 'none';
  // flow-root: el margen del primer título queda dentro del cuerpo, así las medidas coinciden con la imagen.
  body.style.width = `${widthPx}px`; body.style.margin = '0'; body.style.padding = '0'; body.style.display = 'flow-root';
  try {
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const height = Math.max(body.scrollHeight, 1);
    const scale = Math.min(2, MAX_CANVAS_PX / height);
    const breaks = forcedBreaks(body, scale);
    const canvas = await window.html2canvas(body, { scale, backgroundColor: '#ffffff', logging: false, useCORS: true, width: widthPx, windowWidth: widthPx, scrollX: 0, scrollY: 0 });
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const pagePx = Math.floor(contentH * PX_PER_MM * scale);
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ unit: 'mm', format: [pw, ph], orientation: orientation === 'landscape' ? 'landscape' : 'portrait', compress: true });
    let y = 0, page = 0;
    while (y < canvas.height - 2) {
      let end = Math.min(y + pagePx, canvas.height);
      const forced = breaks.find(b => b > y + 20 && b <= end);
      if (forced) end = Math.min(whiteBelow(ctx, canvas.width, forced, Math.min(canvas.height, forced + Math.ceil(24 * scale))), y + pagePx);
      else if (end < canvas.height) end = cleanCut(ctx, canvas.width, end, y + Math.floor(pagePx * 0.7));
      if (page && blankBand(ctx, canvas.width, y, end)) { y = end; continue; }  // no agrega hojas en blanco
      const slice = document.createElement('canvas');
      slice.width = canvas.width; slice.height = end - y;
      const sctx = slice.getContext('2d'); sctx.fillStyle = '#fff'; sctx.fillRect(0, 0, slice.width, slice.height);
      sctx.drawImage(canvas, 0, y, canvas.width, end - y, 0, 0, canvas.width, end - y);
      if (page) pdf.addPage([pw, ph], orientation === 'landscape' ? 'landscape' : 'portrait');
      pdf.addImage(slice.toDataURL('image/jpeg', 0.9), 'JPEG', m, m, contentW, (end - y) / scale / PX_PER_MM, undefined, 'FAST');
      y = end; page++;
    }
    return { blob: pdf.output('blob'), pages: page };
  } finally {
    if (toolbar) toolbar.style.display = saved.display || '';
    body.style.width = saved.width; body.style.margin = saved.margin; body.style.padding = saved.padding; body.style.display = saved.bodyDisplay;
  }
}

function downloadFile(file) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a'); a.href = url; a.download = file.name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

const escapeHTML = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Panel de ayuda cuando el equipo no puede compartir archivos directamente (por ejemplo, algunas PC).
function showFallback(panel, { fileName, title, contact }) {
  const text = `${title}${contact?.name ? ` para ${contact.name}` : ''}. Te lo envío en PDF.`;
  const wa = `https://wa.me/${whatsappNumber(contact?.phone)}?text=${encodeURIComponent(text)}`;
  const mail = `mailto:${encodeURIComponent(contact?.email || '')}?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(`${text}\n\n(Adjunto: ${fileName})`)}`;
  panel.hidden = false;
  panel.innerHTML = `<span>Se descargó <strong>${escapeHTML(fileName)}</strong>. Para enviarlo, adjuntalo en:</span>
    <a href="${wa}" target="_blank" rel="noopener" id="sp-share-wa">WhatsApp</a>
    <a href="${mail}" id="sp-share-mail">Correo</a>`;
}

// Lo llama el botón «Compartir» de la barra del documento.
export async function shareCurrentDocument({ paper, orientation, margin, meta = {}, status, panel } = {}) {
  const say = t => { if (status) status.textContent = t; };
  say('Preparando el PDF…');
  const title = meta.title || document.title || 'Documento SIGESTEC';
  const { blob, pages } = await buildPdf({ paper, orientation, margin });
  return deliverPdf({ blob, pages, title, clientId: meta.clientId, status, panel });
}

// Esquema unifilar: el SVG (sin cambios) se pasa a una hoja A4 apaisada o vertical según su forma.
export async function shareSvgAsPdf(svgText, { title = 'Esquema unifilar', clientId = null, status, panel } = {}) {
  const say = t => { if (status) status.textContent = t; };
  say('Preparando el PDF…');
  await loadScript('jspdf.umd.min.js', 'jspdf');
  const url = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const img = await new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => reject(new Error('No se pudo dibujar el esquema.')); i.src = url; });
    const w0 = img.naturalWidth || 1600, h0 = img.naturalHeight || 1100;
    const k = Math.min(3, 3600 / Math.max(w0, h0)) || 1;
    const canvas = document.createElement('canvas'); canvas.width = Math.round(w0 * k); canvas.height = Math.round(h0 * k);
    const ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const landscape = w0 >= h0;
    const [pw, ph] = landscape ? [297, 210] : [210, 297]; const m = 8;
    const fit = Math.min((pw - 2 * m) / w0, (ph - 2 * m) / h0);
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: landscape ? 'landscape' : 'portrait', compress: true });
    pdf.addImage(canvas.toDataURL('image/png'), 'PNG', (pw - w0 * fit) / 2, (ph - h0 * fit) / 2, w0 * fit, h0 * fit, undefined, 'FAST');
    return deliverPdf({ blob: pdf.output('blob'), pages: 1, title, clientId, status, panel });
  } finally { URL.revokeObjectURL(url); }
}

async function deliverPdf({ blob, pages, title, clientId, status, panel }) {
  const say = t => { if (status) status.textContent = t; };
  const file = new File([blob], pdfFileName(title), { type: 'application/pdf' });
  const contact = await clientContact(clientId);
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title, text: `${title}${contact?.name ? ` · ${contact.name}` : ''}` });
      say(`Listo: PDF de ${pages} ${pages === 1 ? 'página' : 'páginas'} compartido.`);
      return { shared: true, pages, file };
    } catch (e) {
      if (e?.name === 'AbortError') { say('No se compartió (cancelado).'); return { cancelled: true }; }
      // Si el sistema rechaza el archivo, se sigue con la descarga.
    }
  }
  downloadFile(file);
  if (panel) showFallback(panel, { fileName: file.name, title, contact });
  say(`PDF de ${pages} ${pages === 1 ? 'página' : 'páginas'} descargado.`);
  return { downloaded: true, pages, file };
}
