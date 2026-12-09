// Cambio 118 (v0.6.11): extraído de app.js sin cambios de comportamiento.
import { get, put } from './db.js';
import { TRADE_CATALOG } from './workspaces.js';
import { showWelcomeTour } from './help.js';
import { renderTrash } from './trash-ui.js';
import { getAuthSession } from './supabase-auth.js';
import { app, safe } from './app-context.js';
import { normalizeAppearance, applyAppearance } from './appearance.js';
import { readAutoBackupConfig, updateAutoBackupInfo, saveAutoBackupConfig, exportBackup, importBackup, checkDataIntegrity } from './backup.js';
import { renderCloudBackupSection } from './cloud-backup-ui.js';

// Configuración inicial (primer inicio) y pantalla de Configuración.
const root = app.root;
const renderHome = (...args) => app.renderHome(...args);
const updateBrand = (...args) => app.updateBrand(...args);
const navigate = (...args) => app.navigate(...args);
const saveWorkspaceConfig = (...args) => app.saveWorkspaceConfig(...args);

export async function renderSetup() {
  root.innerHTML = `<section class="setup-wrap"><div class="setup-card"><p class="eyebrow">PRIMER INICIO</p><h1>Configuremos tu espacio de trabajo</h1><p class="muted">Estos datos identifican al profesional o empresa y podrán aparecer en los documentos que generes. Podés modificarlos más adelante desde Mi perfil.</p>
  <form id="setup-form"><label>Nombre del profesional / titular<input name="name" required maxlength="120" placeholder="Tu nombre o empresa"></label><label>Nombre comercial <span class="optional">(opcional)</span><input name="tradeName" maxlength="120"></label><div class="form-grid"><label>CUIT / DNI <span class="optional">(opcional)</span><input name="taxId" maxlength="30"></label><label>Teléfono<input name="phone" maxlength="40"></label></div><label>Email<input name="email" type="email" maxlength="120"></label><label>Domicilio <span class="optional">(opcional)</span><input name="address" maxlength="180"></label><div class="modal-actions"><button class="primary" type="submit">Guardar y comenzar →</button></div></form></div></section>`;
  // Cambio 119: si ya hay cuenta (por ejemplo, recién ingresado con Google), propone nombre y correo de la cuenta.
  const sessionUser = (await getAuthSession({refresh:false}).catch(()=>null))?.user;
  if (sessionUser) { const f = root.querySelector('#setup-form'); const meta = sessionUser.user_metadata || {}; if (meta.full_name || meta.name) f.elements.name.value = meta.full_name || meta.name; if (sessionUser.email) f.elements.email.value = sessionUser.email; }
  root.querySelector('#setup-form').addEventListener('submit', async e => { e.preventDefault(); const value = Object.fromEntries(new FormData(e.currentTarget)); value.completed = true; await put('settings', {key:'identity', value}); updateBrand(value); await renderHome(); await showWelcomeTour(root); });
}
export async function renderSettings() {
  const record = await get('settings', 'identity'); const v = record?.value || {};
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">PREFERENCIAS</p><h1>Configuración</h1><p class="muted">Oficios, apariencia, respaldo y preferencias.</p></div><button class="secondary" id="back-home">← Inicio</button></div><section class="panel settings-panel profile-link-panel"><div class="profile-link-copy"><p class="eyebrow">MI PERFIL</p><h2>${safe(v.name || v.tradeName || 'Tu perfil')}</h2><p class="muted">Tus datos, tu logotipo, tus colores y tu cuenta están en Mi perfil.</p></div><button class="primary" id="open-profile">Editar perfil</button></section><p class="local-note">Los datos se almacenan localmente en este navegador.</p>`;
  root.querySelector('#open-profile').onclick = () => navigate('profile');
  const appearanceRecord = await get('settings', 'appearance');
  const appearance = normalizeAppearance(appearanceRecord?.value || {});
  const appearancePanel = document.createElement('section');
  appearancePanel.className = 'panel settings-panel appearance-panel';
  appearancePanel.innerHTML = `<div class="appearance-heading"><div><p class="eyebrow">PERSONALIZACIÓN</p><h2>Apariencia</h2><p class="muted">Elegí un estilo equilibrado y ajustá los colores y la comodidad de lectura.</p></div><span class="appearance-preview-mark" aria-hidden="true">Aa</span></div><form id="appearance-form"><fieldset class="appearance-fieldset"><legend>Estilo visual</legend><div class="theme-options">
      <label class="theme-choice"><input type="radio" name="theme" value="corporate" ${appearance.theme==='corporate'?'checked':''}><span class="theme-swatch theme-corporate"><i></i><i></i><i></i></span><strong>Corporativo</strong><small>Identidad original SIGESTEC</small></label>
      <label class="theme-choice"><input type="radio" name="theme" value="light" ${appearance.theme==='light'?'checked':''}><span class="theme-swatch theme-light"><i></i><i></i><i></i></span><strong>Claro</strong><small>Azul pizarra y coral</small></label>
      <label class="theme-choice"><input type="radio" name="theme" value="dark" ${appearance.theme==='dark'?'checked':''}><span class="theme-swatch theme-dark"><i></i><i></i><i></i></span><strong>Oscuro</strong><small>Grafito y turquesa</small></label>
      <label class="theme-choice"><input type="radio" name="theme" value="tech" ${appearance.theme==='tech'?'checked':''}><span class="theme-swatch theme-tech"><i></i><i></i><i></i></span><strong>Tecnológico</strong><small>Grafito y ámbar</small></label>
      <label class="theme-choice"><input type="radio" name="theme" value="ocean" ${appearance.theme==='ocean'?'checked':''}><span class="theme-swatch theme-ocean"><i></i><i></i><i></i></span><strong>Océano</strong><small>Azul y coral</small></label>
      <label class="theme-choice"><input type="radio" name="theme" value="natural" ${appearance.theme==='natural'?'checked':''}><span class="theme-swatch theme-natural"><i></i><i></i><i></i></span><strong>Natural</strong><small>Verde salvia y piedra</small></label>
      <label class="theme-choice"><input type="radio" name="theme" value="violet" ${appearance.theme==='violet'?'checked':''}><span class="theme-swatch theme-violet"><i></i><i></i><i></i></span><strong>Violeta</strong><small>Violeta y turquesa</small></label>
      <label class="theme-choice"><input type="radio" name="theme" value="rose" ${appearance.theme==='rose'?'checked':''}><span class="theme-swatch theme-rose"><i></i><i></i><i></i></span><strong>Rosa</strong><small>Fucsia y granate</small></label>
      <label class="theme-choice"><input type="radio" name="theme" value="warm" ${appearance.theme==='warm'?'checked':''}><span class="theme-swatch theme-warm"><i></i><i></i><i></i></span><strong>Cálido</strong><small>Camel, arena y azul pizarra</small></label>
    <label class="theme-choice custom-theme-choice" id="custom-theme-choice" hidden><input type="radio" name="theme" value="custom"><span class="theme-swatch theme-custom"><i></i><i></i><i></i></span><strong>Mi marca</strong><small>Paleta adaptable a tu logotipo</small></label></div></fieldset><div class="form-grid appearance-controls"><label>Estilo de botones<select name="buttonStyle"><option value="filled" ${appearance.buttonStyle==='filled'?'selected':''}>Relleno · color pleno</option><option value="soft" ${appearance.buttonStyle==='soft'?'selected':''}>Suave · tonos equilibrados</option><option value="outline" ${appearance.buttonStyle==='outline'?'selected':''}>Contorno · discreto</option></select></label><label>Tamaño de texto<select name="textSize"><option value="normal" ${appearance.textSize==='normal'?'selected':''}>Normal</option><option value="large" ${appearance.textSize==='large'?'selected':''}>Grande · lectura cómoda</option></select></label><label>Espaciado<select name="density"><option value="comfortable" ${appearance.density==='comfortable'?'selected':''}>Cómodo</option><option value="normal" ${appearance.density==='normal'?'selected':''}>Normal</option><option value="compact" ${appearance.density==='compact'?'selected':''}>Compacto</option></select></label></div><p class="local-note brand-theme-hint" id="brand-theme-hint">${appearance.customPalette?'«Mi marca» usa los colores de tu logotipo.':'Podés crear una paleta con los colores de tu logotipo.'} <button type="button" class="link-button" id="edit-brand-colors">Editar mis colores en Mi perfil</button></p><div class="appearance-footer"><p class="local-note">Podés probar los cambios antes de aplicarlos. La apariencia guardada no cambia hasta que confirmes.</p><div class="appearance-actions"><div class="appearance-actions-left"><button type="button" class="secondary" id="reset-appearance">Restablecer</button><button type="button" class="secondary" id="cancel-appearance">Cancelar</button></div><div class="appearance-actions-right"><span id="appearance-status" class="success" role="status" aria-live="polite"></span><button type="button" class="primary" id="apply-appearance">Aplicar tema</button></div></div></div></form>`;
  const appearanceForm = appearancePanel.querySelector('#appearance-form');
  const savedAppearance = normalizeAppearance(appearanceRecord?.value || {});
  const readAppearance = () => {const value=Object.fromEntries(new FormData(appearanceForm));if(savedAppearance.customPalette)value.customPalette=savedAppearance.customPalette;return normalizeAppearance(value);};
  const setAppearanceForm = value => { for (const [key,val] of Object.entries(value)) { const control=appearanceForm.elements[key]; if (!control) continue; if (control instanceof RadioNodeList) [...control].forEach(item => item.checked=item.value===val); else control.value=val; } };
  const previewAppearance = () => { applyAppearance(readAppearance()); appearancePanel.querySelector('#appearance-status').textContent='Vista previa: todavía no se guardaron los cambios.'; };
  appearanceForm.addEventListener('change', previewAppearance);
  // Cambio 118: los colores propios se crean en Mi perfil. Acá solo se elige si usarlos («Mi marca») o una paleta predefinida.
  const savedPalette = appearance.customPalette || null;
  if(savedPalette){
    appearancePanel.querySelector('#custom-theme-choice').hidden=false;
    appearancePanel.querySelector('.theme-custom').style.background=`linear-gradient(135deg,${savedPalette.main} 0 33%,${savedPalette.secondary} 33% 66%,${savedPalette.accent} 66%)`;
    if(appearance.theme==='custom') appearanceForm.elements.theme.value='custom';
  }
  appearancePanel.querySelector('#edit-brand-colors').onclick = () => navigate('profile');

  appearancePanel.querySelector('#apply-appearance').onclick = async () => { const value=readAppearance(); applyAppearance(value); await put('settings',{key:'appearance',value}); appearancePanel.querySelector('#appearance-status').textContent='Tema aplicado y guardado en este navegador.'; };
  appearancePanel.querySelector('#cancel-appearance').onclick = () => { setAppearanceForm(savedAppearance); applyAppearance(savedAppearance); appearancePanel.querySelector('#appearance-status').textContent='Se descartó la vista previa.'; };
  appearancePanel.querySelector('#reset-appearance').onclick = () => { const value=normalizeAppearance({}); setAppearanceForm(value); previewAppearance(); };
  root.querySelector('#back-home').onclick = renderHome;
  const backupPanel = document.createElement('section');
  backupPanel.className = 'panel settings-panel backup-panel';
  backupPanel.innerHTML = `<h2>Respaldo de datos</h2><p class="muted">Descargá una copia de todo lo que cargaste: clientes, inmuebles, trabajos, cálculos, unifilares, mediciones, protocolos, instrumentos, precios, materiales, presupuestos, documentos emitidos, tu perfil y la papelera. El archivo queda en tu equipo, donde vos elijas; SIGESTEC no lo manda a ningún lado. (Si usás la sincronización entre equipos, tus datos además ya están en tu cuenta.)</p><div class="backup-actions"><button type="button" class="primary" id="export-backup">Descargar copia de seguridad</button><button type="button" class="secondary" id="import-backup">Restaurar desde archivo</button><button type="button" class="secondary" id="check-integrity">Verificar integridad de datos</button><button type="button" class="secondary" id="open-trash">Papelera</button><input type="file" id="backup-file" accept=".json,application/json" hidden></div><p class="local-note">La restauración incorpora los registros del respaldo. Si encuentra registros con el mismo identificador, reemplaza esos registros. No borra los demás datos.</p><div class="backup-automation"><h3>Respaldo automático en un archivo</h3><p class="muted">Además de la copia en la nube, SIGESTEC puede generar y descargar una copia en este equipo cuando abras la aplicación y se cumpla el intervalo elegido.</p><label class="backup-toggle"><input type="checkbox" id="auto-backup-enabled"> Activar respaldo automático</label><label>Frecuencia<select id="auto-backup-frequency"><option value="1">Todos los días</option><option value="7">Cada 7 días</option><option value="15">Cada 15 días</option><option value="30">Cada 30 días</option></select></label><p id="auto-backup-info" class="local-note" aria-live="polite"></p><button type="button" class="secondary" id="save-auto-backup">Guardar configuración automática</button><p class="muted backup-caveat">Importante: el navegador debe permitir las descargas automáticas. La copia se guarda en la carpeta de descargas del dispositivo; no protege frente a la pérdida del dispositivo ni sustituye guardar otra copia en un lugar externo.</p></div><p id="backup-status" class="success" role="status" aria-live="polite"></p><div id="integrity-report" class="local-note" role="status" aria-live="polite"></div>`;
  const tradesPanel = document.createElement('section');
  tradesPanel.className = 'panel settings-panel trade-settings';
  tradesPanel.innerHTML = `<h2>Oficios y espacios de trabajo</h2><p class="muted">Activá los oficios que realizás. Podés cambiar de espacio desde el selector permanente de la cabecera, sin volver a Configuración. Clientes e inmuebles son compartidos; cada trabajo conserva su oficio.</p><div class="trade-toggle-list">${TRADE_CATALOG.map(t=>`<label class="backup-toggle trade-toggle"><input type="checkbox" data-active-trade="${t.id}" ${app.workspaceConfig.activeTrades.includes(t.id)?'checked':''} > <span><strong>${t.label}</strong><small>${t.state==='Disponible'?'Herramientas disponibles':t.state==='Espacio inicial'?'Espacio habilitable; herramientas específicas en preparación':''}</small></span></label>`).join('')}</div><p class="local-note" id="trade-settings-status" role="status" aria-live="polite">Activar un oficio no duplica clientes ni inmuebles. Los trabajos nuevos se guardarán con el oficio elegido.</p>`;
  root.querySelector('.settings-panel').after(tradesPanel);
  tradesPanel.querySelectorAll('[data-active-trade]').forEach(input=>input.addEventListener('change',async()=>{
    const active=new Set(app.workspaceConfig.activeTrades);
    if(input.checked) active.add(input.dataset.activeTrade); else active.delete(input.dataset.activeTrade);
    if(!active.size){input.checked=true;tradesPanel.querySelector('#trade-settings-status').textContent='Debe quedar al menos un oficio activo.';return;}
    const list=[...active]; const current=list.includes(app.workspaceConfig.currentTrade)?app.workspaceConfig.currentTrade:list[0];
    await saveWorkspaceConfig({activeTrades:list,currentTrade:current});
    tradesPanel.querySelectorAll('[data-active-trade]').forEach(el=>el.checked=app.workspaceConfig.activeTrades.includes(el.dataset.activeTrade));
    tradesPanel.querySelector('#trade-settings-status').textContent='Oficios guardados. Podés cambiar de espacio desde el selector de la cabecera.';
  }));
  root.querySelector('.settings-panel').after(backupPanel);
  root.querySelector('.settings-panel').after(appearancePanel);
  root.querySelector('#export-backup').onclick = exportBackup;
  root.querySelector('#import-backup').onclick = () => root.querySelector('#backup-file').click();
  root.querySelector('#backup-file').onchange = importBackup;
  root.querySelector('#check-integrity').onclick = checkDataIntegrity;
  root.querySelector('#open-trash').onclick = () => renderTrash(root, () => navigate('settings'), { eyebrow: 'CONFIGURACIÓN' });
  const autoConfig = readAutoBackupConfig();
  root.querySelector('#auto-backup-enabled').checked = autoConfig.enabled;
  root.querySelector('#auto-backup-frequency').value = String(autoConfig.intervalDays);
  updateAutoBackupInfo();
  root.querySelector('#save-auto-backup').onclick = saveAutoBackupConfig;
  // Cambio 126: copia automática en la nube (antes del respaldo automático que descarga un archivo).
  await renderCloudBackupSection(backupPanel, { before: backupPanel.querySelector('.backup-automation') });
}
