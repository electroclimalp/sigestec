// Cambio 125 (v0.6.19): archivos grandes de la sincronización (documentos emitidos, logotipos, adjuntos).
// Un texto muy largo de un registro (por ejemplo una imagen o el HTML de un documento emitido) no viaja dentro
// del registro: se guarda aparte en Supabase Storage y el registro lleva una referencia. Lo mismo un registro que,
// aun así, sigue siendo demasiado grande (más de ~900 KB): viaja completo como archivo.
// Módulo puro: la subida y la descarga se reciben como funciones (las pone sync.js; las pruebas las simulan).

export const BLOB_BUCKET = 'sigestec-archivos';
export const BLOB_MIN_CHARS = 100000;              // textos de 100 000 caracteres o más viajan aparte
export const MAX_INLINE_PAYLOAD_CHARS = 900000;    // el servidor acepta hasta 1 MiB por registro
const REF = '$sigestecBlob';
const WHOLE = '$sigestecPayload';

export const isBlobRef = v => Boolean(v && typeof v === 'object' && !Array.isArray(v) && typeof v[REF] === 'string');
export const isWholeRef = v => Boolean(v && typeof v === 'object' && !Array.isArray(v) && typeof v[WHOLE] === 'string');

// Huella corta (cyrb53) de un texto: sirve para comparar sin descargar.
export function textHash(str) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) { const ch = str.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}:${str.length}`;
}

export async function sha256Hex(text) {
  const data = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

// Forma comparable: un texto grande y su referencia valen lo mismo (la huella del texto).
export function comparableBlobs(value) {
  if (typeof value === 'string') return value.length >= BLOB_MIN_CHARS ? { $b: textHash(value) } : value;
  if (!value || typeof value !== 'object') return value;
  if (isBlobRef(value)) return { $b: value.h };
  if (Array.isArray(value)) return value.map(comparableBlobs);
  const out = {};
  for (const k of Object.keys(value)) out[k] = comparableBlobs(value[k]);
  return out;
}

export function hasBlobRefs(value) {
  if (!value || typeof value !== 'object') return false;
  if (isBlobRef(value) || isWholeRef(value)) return true;
  return (Array.isArray(value) ? value : Object.values(value)).some(hasBlobRefs);
}

export const blobPath = (workspaceId, sha) => `${workspaceId}/${sha}`;

// Reemplaza los textos grandes por referencias y sube lo que haga falta.
// upload(path, text) debe aceptar que el archivo ya exista. wholeHash: huella del registro completo (contentHash).
export async function externalizePayload(payload, { workspaceId, upload, wholeHash }) {
  const pending = [];
  const walk = v => {
    if (typeof v === 'string') { if (v.length < BLOB_MIN_CHARS) return v; const ref = { [REF]: '', h: textHash(v), n: v.length }; pending.push([ref, v]); return ref; }
    if (!v || typeof v !== 'object') return v;
    if (Array.isArray(v)) return v.map(walk);
    const out = {};
    for (const k of Object.keys(v)) out[k] = walk(v[k]);
    return out;
  };
  const out = walk(payload);
  for (const [ref, text] of pending) { ref[REF] = await sha256Hex(text); await upload(blobPath(workspaceId, ref[REF]), text); }
  const json = JSON.stringify(out);
  if (json.length <= MAX_INLINE_PAYLOAD_CHARS) return out;
  const sha = await sha256Hex(json);
  await upload(blobPath(workspaceId, sha), json);
  return { [WHOLE]: sha, h: wholeHash, n: json.length };
}

// Vuelve a armar el registro completo descargando los archivos. download(path) devuelve el texto.
export async function internalizePayload(payload, { workspaceId, download }) {
  if (!hasBlobRefs(payload)) return payload;
  if (isWholeRef(payload)) {
    const json = await download(blobPath(workspaceId, payload[WHOLE]));
    return internalizePayload(JSON.parse(json), { workspaceId, download });
  }
  const walk = async v => {
    if (!v || typeof v !== 'object') return v;
    if (isBlobRef(v)) {
      const text = await download(blobPath(workspaceId, v[REF]));
      if (typeof v.n === 'number' && text.length !== v.n) throw new Error('Un archivo de la nube llegó incompleto. Se vuelve a intentar en la próxima sincronización.');
      return text;
    }
    if (Array.isArray(v)) return Promise.all(v.map(walk));
    const out = {};
    for (const k of Object.keys(v)) out[k] = await walk(v[k]);
    return out;
  };
  return walk(payload);
}
