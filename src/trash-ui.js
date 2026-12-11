// SIGESTEC · Pantalla de la papelera. Usa las mismas clases que el resto de la app (page-heading, panel, history-row).
import { canTrash, trashRecord, listTrash, restoreFromTrash, purgeFromTrash, emptyTrash } from './trash.js';

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const when = iso => new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
const STORE_NAMES = { dpms_calculations: 'cálculo(s) DPMS', measurements: 'medición(es)', srt_protocols: 'protocolo(s) SRT', unifilar_configs: 'esquema(s) unifilar(es)', settings: 'dimensionamiento(s) TP–TS', document_archives: 'copia(s) del documento', refrigeration_records: 'planilla(s) o cálculo(s) de refrigeración', gas_records: 'planilla(s) de gas', construction_records: 'registro(s) de la obra', plumbing_records: 'planilla(s) de plomería' };
export const cascadeText = cascade => Object.entries(cascade || {}).map(([s, n]) => `${n} ${STORE_NAMES[s] || s}`).join(', ');
const extra = cascadeText;
const STATUS = { active: '', trash: ' (también en la papelera)', purged: ' (ya no existe)' };
const relationText = rels => (rels || []).map(r => `${r.title}: ${r.label || 'sin nombre'}${STATUS[r.status] || ''}`).join(' · ');

/**
 * Acción "Eliminar" de cualquier módulo: verifica bloqueos, informa qué se lleva consigo, pide confirmación y mueve a la papelera.
 * Devuelve true si el registro quedó en la papelera. `name` es cómo lo ve el usuario en ese módulo; `note`, una aclaración opcional.
 */
export async function moveToTrash(kind, id, name, { note = '', ...options } = {}) {
  const check = await canTrash(kind, id);
  if (!check.ok) { alert(check.message); return false; }
  const also = extra(check.cascade);
  if (!confirm(`¿Eliminar ${name}?${note ? ` ${note}` : ''}${also ? ` También se enviarán a la papelera: ${also}.` : ''} Podés restaurarlo desde la Papelera.`)) return false;
  const result = await trashRecord(kind, id, options);
  if (!result.ok) { alert(result.message); return false; }
  return true;
}

export async function renderTrash(root, goBack, { onChange, eyebrow = 'GESTIÓN DE REGISTROS' } = {}) {
  const entries = await listTrash();
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">${esc(eyebrow)}</p><h1>Papelera</h1><p class="muted">Lo que eliminás se guarda acá. Podés restaurarlo o eliminarlo definitivamente. Con la sincronización activa, la papelera es la misma en todos tus equipos: lo que borrás en el teléfono lo podés recuperar desde la PC, y al revés.</p></div><button class="secondary" id="trash-back">← Volver</button></div>
  <section class="panel"><div class="section-title"><div><h2>Elementos eliminados</h2><p class="muted">${entries.length} ${entries.length === 1 ? 'elemento' : 'elementos'}</p></div>${entries.length ? '<button class="secondary" id="trash-empty">Vaciar papelera</button>' : ''}</div>
  ${entries.length ? entries.map(e => `<div class="history-row" data-trash="${esc(e.id)}"><div class="client-info"><strong>${esc(e.label)}</strong><small>${esc(e.kindTitle)} · Origen: ${esc(e.module || e.kindTitle)} · eliminado el ${esc(when(e.deletedAt))}</small>${e.relations?.length ? `<small class="trash-relations">Relacionado con: ${esc(relationText(e.relations))}</small>` : ''}${extra(e.cascade) ? `<small>También incluye ${esc(extra(e.cascade))}</small>` : ''}${e.dependents?.length ? `<small>En la papelera dependen de este: ${esc(e.dependents.map(d => d.label).join(', '))}</small>` : ''}</div><div class="row-actions"><button class="secondary" data-restore="${esc(e.id)}">Restaurar</button><button class="danger" data-purge="${esc(e.id)}">Eliminar definitivamente</button></div></div>`).join('') : '<p class="muted">La papelera está vacía.</p>'}
  </section>`;
  const refresh = async () => { await renderTrash(root, goBack, { onChange, eyebrow }); onChange?.(); };
  root.querySelector('#trash-back').onclick = goBack;
  root.querySelector('#trash-empty')?.addEventListener('click', async () => {
    // Confirmación reforzada: hay que escribir VACIAR.
    const typed = prompt(`Se eliminarán definitivamente los ${entries.length} elementos de la papelera, con todo lo que incluyen. Esta acción no se puede deshacer.\n\nEscribí VACIAR para confirmar.`);
    if (String(typed || '').trim().toUpperCase() !== 'VACIAR') return;
    await emptyTrash(); await refresh();
  });
  root.querySelectorAll('[data-restore]').forEach(b => b.onclick = async () => {
    const id = b.dataset.restore; let options = {}; let r = await restoreFromTrash(id, options);
    if (!r.ok && r.reason === 'parent-in-trash' && confirm(`${r.message}\n\n¿Restaurar también esos elementos?`)) { options = { ...options, withParents: true }; r = await restoreFromTrash(id, options); }
    if (!r.ok && r.reason === 'name-conflict') {
      if (!confirm(`${r.message}\n\nAceptar: restaurarlo igual (quedarán dos con el mismo nombre).\nCancelar: dejarlo en la papelera.`)) return refresh();
      options = { ...options, onNameConflict: 'keep' }; r = await restoreFromTrash(id, options);
    }
    if (!r.ok && r.reason === 'code-conflict') {
      const renumber = confirm(`${r.message}\n\nAceptar: asignar el próximo código libre.\nCancelar: dejar el trabajo en la papelera.`);
      if (renumber) r = await restoreFromTrash(id, { ...options, onCodeConflict: 'renumber' });
    }
    if (!r.ok) { if (r.reason !== 'code-conflict') alert(r.message); return refresh(); }
    if (r.renumbered?.length) alert(`Se restauró con un código nuevo: ${r.renumbered.map(x => `${x.from} → ${x.to}`).join(', ')}.`);
    await refresh();
  });
  root.querySelectorAll('[data-purge]').forEach(b => b.onclick = async () => {
    const entry = entries.find(e => e.id === b.dataset.purge);
    const also = extra(entry.cascade);
    if (!confirm(`¿Eliminar definitivamente «${entry.label}»?${also ? ` Se borrará también: ${also}.` : ''} Esta acción no se puede deshacer.`)) return;
    let r = await purgeFromTrash(entry.id);
    if (!r.ok && r.reason === 'has-trashed-dependents' && confirm(`${r.message}\n\n¿Eliminar todo junto?`)) r = await purgeFromTrash(entry.id, { cascade: true });
    if (!r.ok) alert(r.message);
    await refresh();
  });
}
