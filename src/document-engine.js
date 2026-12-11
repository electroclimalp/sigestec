import { put, get, transact, reqp } from './db.js';

/**
 * Huella del CONTENIDO de un documento emitido, sin la fecha/hora de emisión (pie «Emitido por SIGESTEC · …»)
 * ni marcas ISO de tiempo. Dos emisiones con la misma huella son el mismo documento.
 */
export function archiveFingerprint(html) {
  const text = String(html || '')
    .replace(/<footer class="sigestec-document-footer">[\s\S]*?<\/footer>/g, '')
    .replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/g, '');
  let h1 = 0x811c9dc5, h2 = 0x9e3779b9;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0; h2 = Math.imul(h2 ^ c, 0x85ebca6b) >>> 0; }
  return `${text.length.toString(36)}-${h1.toString(36)}-${h2.toString(36)}`;
}

/**
 * Guarda la copia histórica SOLO si no existe ya una idéntica del mismo documento (mismo tipo, mismo registro de origen
 * y misma huella). Antes (hasta v0.5.97) cada vez que se abría un documento se creaba una copia nueva idéntica.
 * Devuelve el registro guardado, o null si ya existía.
 */
export async function archiveDocument(record) {
  const fingerprint = archiveFingerprint(record.html);
  return transact(['document_archives'], 'readwrite', async stores => {
    const rows = await reqp(stores.document_archives.index('documentType').getAll(record.documentType));
    const same = rows.find(r => (r.sourceRecordId || null) === (record.sourceRecordId || null) && (r.fingerprint || archiveFingerprint(r.html)) === fingerprint);
    if (same) return null;
    const saved = { ...record, fingerprint };
    stores.document_archives.put(saved);
    return saved;
  });
}
// Núcleo común de identidad y presentación para documentos imprimibles.
// El snapshot es inmutable durante esta generación; su persistencia histórica
// requiere que el documento emisor almacene explícitamente el objeto devuelto.
export function captureDocumentSnapshot(identity = {}, documentType = 'technical') {
  const source = identity && typeof identity === 'object' ? identity : {};
  return Object.freeze({
    schemaVersion: 1,
    documentType: String(documentType || 'technical'),
    emittedAt: new Date().toISOString(),
    identity: Object.freeze({
      name: String(source.name || ''),
      tradeName: String(source.tradeName || ''),
      taxId: String(source.taxId || ''),
      phone: String(source.phone || ''),
      email: String(source.email || ''),
      address: String(source.address || ''),
      logo: typeof source.logo === 'string' ? source.logo : ''
    })
  });
}

const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

export function documentBrandMarkup(snapshot, subtitle = 'Documento técnico') {
  const identity = snapshot?.identity || {};
  const name = identity.tradeName || identity.name || 'SIGESTEC';
  const logo = identity.logo ? `<img src="${escapeHTML(identity.logo)}" alt="Logotipo institucional">` : '';
  return `<div class="sigestec-document-brand">${logo}<div><strong>${escapeHTML(name)}</strong><small>${escapeHTML(subtitle)}</small></div></div>`;
}

export function documentFooterMarkup(snapshot) {
  const date = snapshot?.emittedAt ? new Date(snapshot.emittedAt) : new Date();
  const emitted = new Intl.DateTimeFormat('es-AR', {dateStyle:'medium', timeStyle:'short'}).format(date);
  return `<footer class="sigestec-document-footer">Emitido por SIGESTEC · ${escapeHTML(emitted)}</footer>`;
}


// Cambio 171: firma, aclaración, lugar y fecha. Bloque común para los documentos que firma el técnico.
// El bloque sale vacío (para firmar a mano). En la ventana del documento, la barra «Firma y fecha» lo completa
// solo si el usuario lo elige (src/document-signature.js). Cualquier elemento con data-sg-sign="tech" es un lugar
// de firma del técnico y cualquiera con data-sg-place-date es un «Lugar y fecha».
export const PLACE_DATE_BLANK = '______________________________';
export function placeDateMarkup() {
  return `<p class="sg-place-date" data-sg-place-date>Lugar y fecha: <span data-sg-pd>${PLACE_DATE_BLANK}</span></p>`;
}
export function signatureBlockMarkup({ techLabel = 'Firma del técnico', otherLabel = '' } = {}) {
  const box = (label, tech) => `<div class="sg-sign-box"${tech ? ' data-sg-sign="tech"' : ''}><div class="sg-sign-space"></div><div class="sg-sign-line">${escapeHTML(label)}</div>${tech ? '<div class="sg-sign-name" data-sg-name></div>' : ''}</div>`;
  return `<section class="sg-signature-block">${placeDateMarkup()}<div class="sg-signs${otherLabel ? '' : ' sg-signs-single'}">${box(techLabel, true)}${otherLabel ? box(otherLabel, false) : ''}</div></section>`;
}

export function documentSharedStyles() {
  return `.sigestec-document-brand{display:flex;align-items:center;gap:12px;margin-bottom:14px}.sigestec-document-brand img{max-width:115px;max-height:58px;object-fit:contain}.sigestec-document-brand strong{display:block;font-size:16px}.sigestec-document-brand small{display:block;color:#64748b;margin-top:3px}.sigestec-document-footer{margin-top:32px;padding-top:9px;border-top:1px solid #dce3eb;color:#64748b;font-size:10px}`;
}


// Abre una vista de impresión común. La selección afecta únicamente la salida impresa;
// no modifica registros ni preferencias persistentes de SIGESTEC.
export function openDocumentPrintWindow() {
  // Abrir sobre la URL actual evita que Chrome imprima about:blank en el pie.
  // document.open/write reemplaza el contenido manteniendo una URL del mismo origen.
  const win = window.open(window.location.href, '_blank');
  if (!win) return null;
  return win;
}

export function renderDocumentPrint(win, html, defaults = {}) {
  if (!win) return false;
  const paper = ['A4','A5','Letter','Legal','Oficio'].includes(defaults.paper) ? defaults.paper : 'A4';
  const orientation = defaults.orientation === 'landscape' ? 'landscape' : 'portrait';
  const margin = ['6mm','10mm','15mm','20mm'].includes(defaults.margin) ? defaults.margin : '10mm';
  const toolbar = `<nav id="sigestec-print-toolbar" aria-label="Configuración de impresión">
    <strong>Preparar documento</strong>
    <label>Hoja <select id="sp-paper"><option value="A4">A4</option><option value="A5">A5</option><option value="Letter">Carta</option><option value="Legal">Legal</option><option value="Oficio">Oficio</option></select></label>
    <label>Orientación <select id="sp-orientation"><option value="portrait">Vertical</option><option value="landscape">Horizontal</option></select></label>
    <label>Márgenes <select id="sp-margin"><option value="6mm">Estrechos</option><option value="10mm">Normales</option><option value="15mm">Amplios</option><option value="20mm">Extra amplios</option></select></label>
    <button type="button" id="sp-print">Imprimir / Guardar PDF</button>
    <button type="button" id="sp-share" class="sp-share">Compartir</button>
    <span id="sp-share-status" role="status" aria-live="polite"></span>
    <div id="sp-share-panel" hidden></div>
    <div id="sp-sign" hidden aria-label="Firma y fecha"></div>
    <small>«Compartir» arma un PDF para mandarlo por WhatsApp, correo u otra app. Para imprimir, en el diálogo del navegador desactivá «Encabezados y pies de página» para evitar que se agreguen URL y fecha.</small>
  </nav>`;
  const style = `<style id="sigestec-print-config">
    #sigestec-print-toolbar{position:sticky;top:0;z-index:99999;display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:12px 16px;background:#eef4f8;border-bottom:1px solid #cbd8e3;font:13px Arial,sans-serif;color:#17324d;box-shadow:0 2px 8px #0001}
    #sigestec-print-toolbar label{display:flex;align-items:center;gap:5px}#sigestec-print-toolbar select{padding:6px;border:1px solid #9aabba;border-radius:5px;background:#fff;color:#17324d}
    #sigestec-print-toolbar button{padding:8px 13px;border:0;border-radius:5px;background:#1769aa;color:#fff;font-weight:700;cursor:pointer}
    #sigestec-print-toolbar small{flex-basis:100%;color:#52677e}
    #sigestec-print-toolbar button.sp-share{background:#168b5a}#sigestec-print-toolbar button:disabled{opacity:.6;cursor:wait}
    #sp-share-panel{flex-basis:100%;display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:8px 10px;background:#fff;border:1px solid #cbd8e3;border-radius:6px}#sp-share-panel[hidden]{display:none}
    #sp-share-panel a{padding:6px 11px;border-radius:5px;background:#1769aa;color:#fff;text-decoration:none;font-weight:700}#sp-share-panel a#sp-share-wa{background:#168b5a}
    #sp-sign{flex-basis:100%;display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;padding:8px 10px;background:#fff;border:1px solid #cbd8e3;border-radius:6px}#sp-sign[hidden]{display:none}
    #sp-sign input[type=text],#sp-sign input[type=date]{padding:5px 7px;border:1px solid #9aabba;border-radius:5px;font:13px Arial,sans-serif;color:#17324d;max-width:190px}
    #sp-sign .sp-sign-group{display:flex;align-items:center;gap:6px;flex-wrap:wrap}#sp-sign small{flex-basis:auto}
    .sg-signature-block{margin-top:26px;break-inside:avoid;page-break-inside:avoid}.sg-place-date{margin:0 0 6px}
    .sg-signs{display:grid;grid-template-columns:1fr 1fr;gap:40px}.sg-signs-single{grid-template-columns:minmax(0,320px)}
    .sg-sign-space{height:60px;display:flex;align-items:flex-end;justify-content:center}.sg-sign-line{border-top:1px solid #172b45;padding-top:5px;text-align:center}
    .sg-sign-name{text-align:center;font-size:.92em;margin-top:2px}.sg-sign-name:empty{display:none}
    .sg-sign-img{max-height:58px;max-width:90%;object-fit:contain;display:block}
    [data-sg-sign].sg-abs{position:relative}[data-sg-sign].sg-abs>.sg-sign-img{position:absolute;bottom:100%;left:50%;transform:translateX(-50%);max-height:48px;margin-bottom:2px}
    [data-sg-place-date].sg-line{position:relative}.sg-line-fill{position:absolute;bottom:100%;left:0;right:0;text-align:center;margin-bottom:2px;color:#172b45;font-weight:600}
    @page{size:${paper} ${orientation};margin:${margin}}
    @media print{#sigestec-print-toolbar{display:none!important}html,body{margin:0!important;padding:0!important}body{print-color-adjust:exact;-webkit-print-color-adjust:exact}.report{max-width:none!important;margin:0!important;padding:0!important}}
  </style>`;
  let output = String(html || '');
  // Conserva una copia reproducible del documento tal como fue emitido.
  // El registro original nunca se modifica; los metadatos relacionales se pasan desde el emisor.
  const emittedAt = new Date().toISOString();
  const archiveRecord = {
    id: crypto.randomUUID(), schemaVersion: 1, documentType: String(defaults.documentType || 'technical'),
    title: String(defaults.title || (output.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || 'Documento SIGESTEC').replace(/<[^>]+>/g,'').trim()),
    emittedAt, html: output, identitySnapshot: defaults.identitySnapshot || null,
    sourceRecordId: defaults.sourceRecordId || null, jobId: defaults.jobId || null,
    clientId: defaults.clientId || null, propertyId: defaults.propertyId || null,
    sourceStore: defaults.sourceStore || null
  };
  // No bloquea la impresión si el almacenamiento falla; registra el error para diagnóstico.
  // defaults.archive === false: reabrir una copia histórica NO crea otra copia.
  if (defaults.archive !== false && typeof indexedDB !== 'undefined') archiveDocument(archiveRecord).catch(error => console.error('No se pudo guardar el historial documental:', error));
  output = output.replace(/<script>\s*(?:window\.onload\s*=.*?window\.print\(\).*?|window\.addEventListener\('load'.*?window\.print\(\).*?)<\/script>/gis, '');
  output = output.replace('</head>', `${style}</head>`);
  output = output.replace(/<body([^>]*)>/i, `<body$1>${toolbar}`);
  // Cambio 127: datos para «Compartir» (título del archivo y cliente, para sugerir su WhatsApp o correo).
  const shareMeta = JSON.stringify({ title: archiveRecord.title, clientId: archiveRecord.clientId, documentType: archiveRecord.documentType }).replace(/</g, '\\u003c');
  const script = `<script>
    (()=>{const paper=document.getElementById('sp-paper'),orientation=document.getElementById('sp-orientation'),margin=document.getElementById('sp-margin'),cfg=document.getElementById('sigestec-print-config');
    paper.value=${JSON.stringify(paper)};orientation.value=${JSON.stringify(orientation)};margin.value=${JSON.stringify(margin)};
    const update=()=>{const size=paper.value==='Oficio'?(orientation.value==='landscape'?'330mm 216mm':'216mm 330mm'):paper.value.toLowerCase()+' '+orientation.value;cfg.textContent=cfg.textContent.replace(/@page\\s*\\{[^}]*\\}/,'@page{size:'+size+';margin:'+margin.value+'}');};
    paper.addEventListener('change',update);orientation.addEventListener('change',update);margin.addEventListener('change',update);document.getElementById('sp-print').addEventListener('click',()=>{update();window.focus();window.print()});
    const share=document.getElementById('sp-share'),status=document.getElementById('sp-share-status'),panel=document.getElementById('sp-share-panel');
    share.addEventListener('click',async()=>{share.disabled=true;panel.hidden=true;try{const m=await import(new URL('src/document-share.js',document.baseURI).href);await m.shareCurrentDocument({paper:paper.value,orientation:orientation.value,margin:margin.value,meta:${shareMeta},status,panel});}catch(e){console.error(e);status.textContent='No se pudo compartir: '+(e&&e.message||e);}finally{share.disabled=false;}});
    import(new URL('src/document-signature.js',document.baseURI).href).then(m=>m.setupSignatureBar(document.getElementById('sp-sign'))).catch(e=>console.error('Firma:',e));
    })();
  <\/script>`;
  output = output.replace('</body>', `${script}</body>`);
  win.document.open(); win.document.write(output); win.document.close();
  try { win.document.title = win.document.querySelector('title')?.textContent || 'Documento SIGESTEC'; } catch (_) {}
  return true;
}
