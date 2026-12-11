// Cambio 170 (v0.6.33): recuadro «Actualizar por inflación (IPC del INDEC)» de la pantalla de presupuestos.
import { ipcState, setIpcEnabled, refreshIpc, IPC_SOURCE } from './ipc.js';
import { esc, flash } from './labor-shared.js';

export function ipcPanelHtml() {
  const st = ipcState();
  const when = st.fetchedAt ? new Date(st.fetchedAt).toLocaleDateString('es-AR') : '';
  const origin = st.origin === 'api' || st.origin === 'cache' ? `consultado el ${when}` : 'tabla incluida en la app';
  const text = st.enabled
    ? `Cada valor se lleva desde el mes de su lista hasta ${esc(st.latestLabel)}, el último IPC publicado (${esc(origin)}). El porcentaje aplicado figura en cada tarea. Los precios que cargaste vos y los presupuestos ya armados no cambian.`
    : 'Desactivado: se muestran los valores tal como figuran en cada lista, sin actualizar.';
  const err = st.lastError && st.enabled ? ` No se pudo consultar el INDEC ahora (${esc(st.lastError)}); se usan los últimos datos guardados.` : '';
  const btn = st.enabled ? `<button type="button" class="secondary small" id="ipc-refresh" ${st.refreshing ? 'disabled' : ''}>${st.refreshing ? 'Consultando…' : 'Buscar IPC nuevo'}</button>` : '';
  return `<div class="labor-ipc" data-ipc-panel><div class="labor-ipc-head"><label class="labor-ipc-toggle"><input type="checkbox" id="ipc-enabled" ${st.enabled ? 'checked' : ''}> Actualizar los valores de las listas por inflación (IPC del INDEC)</label>${btn}</div><small>${text}${err}${st.enabled ? ` Fuente: ${esc(IPC_SOURCE)}.` : ''}</small></div>`;
}

export function bindIpcPanel(root, rerender) {
  root.querySelector('#ipc-enabled')?.addEventListener('change', async e => { await setIpcEnabled(e.target.checked); rerender(); });
  root.querySelector('#ipc-refresh')?.addEventListener('click', async e => {
    e.target.disabled = true; e.target.textContent = 'Consultando…';
    const st = await refreshIpc();
    flash(st.lastError ? `No se pudo consultar el INDEC: ${st.lastError}` : `IPC al día: el último publicado es ${st.latestLabel}.`);
    rerender();
  });
}

/** Vuelve a dibujar la pantalla cuando llega un IPC nuevo en segundo plano, mientras el recuadro siga a la vista. */
export function watchIpc(root, rerender) {
  const handler = () => {
    if (!root.isConnected || !root.querySelector('[data-ipc-panel]')) { window.removeEventListener('sigestec:ipc-updated', handler); return; }
    rerender();
  };
  window.addEventListener('sigestec:ipc-updated', handler);
}
