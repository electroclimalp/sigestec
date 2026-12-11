// Cambio 171: «Mi firma» en Mi perfil. La firma se dibuja en la pantalla (dedo, lápiz o mouse) o se importa una imagen
// (PNG o JPG). Se guarda como imagen PNG con fondo transparente en settings 'identity' (campo signature), que viaja a
// los otros equipos con la sincronización y entra en los respaldos, igual que el logotipo.
// Es la imagen de la firma manuscrita, NO una firma digital con validez legal (Ley 25.506).
import { get, put } from './db.js';

const MAX_W = 900, MAX_H = 300;

/** Recorta lo transparente alrededor del trazo y achica a MAX_W × MAX_H. Devuelve un PNG o '' si no hay trazo. */
export function trimToPng(canvas, pad = 8) {
  const ctx = canvas.getContext('2d'); const { width: w, height: h } = canvas;
  const data = ctx.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] > 16) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return '';
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1, scale = Math.min(1, MAX_W / cw, MAX_H / ch);
  const out = document.createElement('canvas'); out.width = Math.max(1, Math.round(cw * scale)); out.height = Math.max(1, Math.round(ch * scale));
  out.getContext('2d').drawImage(canvas, x0, y0, cw, ch, 0, 0, out.width, out.height);
  return out.toDataURL('image/png');
}

/** Pasa a transparente el fondo claro de una foto o escaneo (papel blanco), con borde suave. */
export function clearLightBackground(canvas) {
  const ctx = canvas.getContext('2d'); const img = ctx.getImageData(0, 0, canvas.width, canvas.height); const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    if (lum >= 225) d[i + 3] = 0;
    else if (lum > 170) d[i + 3] = Math.min(d[i + 3], Math.round(255 * (225 - lum) / 55));
  }
  ctx.putImageData(img, 0, 0);
}

const hasTransparency = canvas => { const d = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data; for (let i = 3; i < d.length; i += 4 * 7) if (d[i] < 250) return true; return false; };
const loadImage = src => new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => fail(new Error('Imagen no válida')); i.src = src; });
const fileToDataURL = file => new Promise((ok, fail) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => fail(r.error); r.readAsDataURL(file); });

async function saveSignature(signature) {
  const latest = (await get('settings', 'identity'))?.value || {};
  const value = { ...latest }; if (signature) value.signature = signature; else delete value.signature;
  await put('settings', { key: 'identity', value });
  return value;
}

export async function renderSignaturePanel(panel) {
  const current = (await get('settings', 'identity'))?.value?.signature || '';
  panel.innerHTML = `<p class="eyebrow">MI FIRMA</p><h2>Firma para los documentos</h2>
    <p class="muted">Dibujá tu firma o importá una foto o escaneo (PNG o JPG; mejor con fondo blanco o transparente). Cuando generes un presupuesto, constancia, protocolo o informe, en la barra de arriba del documento elegís si la agregás. Si lo vas a imprimir para firmar a mano, dejala sin marcar.</p>
    <div class="signature-current" id="signature-current" ${current ? '' : 'hidden'}><span class="muted">Firma guardada:</span><img id="signature-image" alt="Tu firma guardada" ${current ? `src="${current}"` : ''}></div>
    <div class="signature-pad-wrap"><canvas id="signature-pad" width="900" height="300" aria-label="Recuadro para dibujar la firma"></canvas><span class="signature-pad-hint" aria-hidden="true">Firmá acá</span></div>
    <div class="appearance-actions"><button type="button" class="secondary" id="signature-clear">Borrar el trazo</button><button type="button" class="primary" id="signature-save">Guardar la firma dibujada</button>
    <label class="secondary signature-import">Importar imagen<input type="file" id="signature-file" accept="image/png,image/jpeg,image/webp" hidden></label>
    <button type="button" class="secondary" id="signature-remove" ${current ? '' : 'disabled'}>Quitar la firma</button></div>
    <p class="local-note" id="signature-status" role="status" aria-live="polite"></p>
    <p class="local-note">Es la imagen de tu firma, no una firma digital certificada (Ley 25.506). Si usás la sincronización, también aparece en tus otros equipos.</p>`;
  const pad = panel.querySelector('#signature-pad'), ctx = pad.getContext('2d'), status = panel.querySelector('#signature-status');
  const hint = panel.querySelector('.signature-pad-hint');
  let drawing = false, drawn = false, last = null;
  const point = e => { const r = pad.getBoundingClientRect(); return { x: (e.clientX - r.left) * pad.width / r.width, y: (e.clientY - r.top) * pad.height / r.height }; };
  const style = () => { ctx.lineWidth = 4.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#10213a'; };
  pad.addEventListener('pointerdown', e => { e.preventDefault(); pad.setPointerCapture?.(e.pointerId); drawing = true; last = point(e); style(); ctx.beginPath(); ctx.arc(last.x, last.y, 2, 0, Math.PI * 2); ctx.fillStyle = '#10213a'; ctx.fill(); drawn = true; hint.hidden = true; });
  pad.addEventListener('pointermove', e => { if (!drawing) return; e.preventDefault(); const p = point(e); style(); ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke(); last = p; });
  const stop = () => { drawing = false; };
  pad.addEventListener('pointerup', stop); pad.addEventListener('pointercancel', stop); pad.addEventListener('pointerleave', stop);
  const clear = () => { ctx.clearRect(0, 0, pad.width, pad.height); drawn = false; hint.hidden = false; };
  const show = (sig, msg) => {
    const box = panel.querySelector('#signature-current'), img = panel.querySelector('#signature-image');
    if (sig) { img.src = sig; box.hidden = false; } else { img.removeAttribute('src'); box.hidden = true; }
    panel.querySelector('#signature-remove').disabled = !sig; status.textContent = msg; status.classList.remove('error');
  };
  const fail = msg => { status.textContent = msg; status.classList.add('error'); };
  panel.querySelector('#signature-clear').onclick = clear;
  panel.querySelector('#signature-save').onclick = async () => {
    if (!drawn) return fail('Primero dibujá tu firma en el recuadro.');
    const png = trimToPng(pad); if (!png) return fail('Primero dibujá tu firma en el recuadro.');
    try { await saveSignature(png); clear(); show(png, 'Firma guardada. Ya la podés agregar en tus documentos.'); } catch (e) { console.error(e); fail('No se pudo guardar la firma.'); }
  };
  const fileInput = panel.querySelector('#signature-file');
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0]; if (!file) return;
    try {
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) return fail('Formato no compatible. Usá PNG o JPG.');
      if (file.size > 8 * 1024 * 1024) return fail('La imagen supera 8 MB. Elegí una más liviana.');
      const img = await loadImage(await fileToDataURL(file));
      const scale = Math.min(1, 1800 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * scale)); c.height = Math.max(1, Math.round(img.naturalHeight * scale));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      // Una foto o un escaneo trae el papel blanco: se saca para que la firma quede sobre el documento.
      if (!hasTransparency(c)) clearLightBackground(c);
      const png = trimToPng(c, 6); if (!png) return fail('No se encontró la firma en la imagen. Probá con una foto con más contraste.');
      await saveSignature(png); show(png, 'Firma importada y guardada. Revisá que se vea bien.');
    } catch (e) { console.error(e); fail('No se pudo procesar la imagen. Probá con otro PNG o JPG.'); }
    finally { fileInput.value = ''; }
  });
  panel.querySelector('#signature-remove').onclick = async () => {
    if (!confirm('¿Quitar tu firma guardada?')) return;
    try { await saveSignature(''); show('', 'Firma quitada. Los documentos quedan con el espacio para firmar a mano.'); } catch (e) { console.error(e); fail('No se pudo quitar la firma.'); }
  };
}
