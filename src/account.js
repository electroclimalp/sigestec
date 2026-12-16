// Cambio 118 (v0.6.11): extraído de app.js sin cambios de comportamiento.
import { get, put } from './db.js';
import { showWelcomeTour } from './help.js';
import { signUp, signIn, signOut, requestPasswordReset, startGoogleSignIn, authProviders, deleteMyAccount, getCurrentUser, getPlatformAccess, listMfaFactors, enrollPlatformTotp, verifyPlatformTotp } from './supabase-auth.js';
import { app, safe } from './app-context.js';
import { renderSetup } from './settings.js';
import { wipeLocalData } from './local-wipe.js';
import { oldAddressGateHtml, newAddressGateHtml, bindNewAddressGate } from './mudanza.js';   // Cambio 186

// Pantalla de acceso (primer ingreso), «Cuenta y acceso» y administración de plataforma.
const root = app.root;
const renderHome = (...args) => app.renderHome(...args);
const updateBrand = (...args) => app.updateBrand(...args);

// Cambio 119: mostrar/ocultar contraseña (para no ingresarla mal sin darse cuenta) e ingreso con Google.
export function passwordFieldHtml(mode='login') {
  return `<label>Contraseña<span class="password-field"><input name="password" type="password" autocomplete="${mode==='signup'?'new-password':'current-password'}" minlength="8" required><button type="button" class="secondary password-toggle" aria-pressed="false" aria-label="Mostrar contraseña">Mostrar</button></span></label>${mode==='signup'?'<small class="password-hint">Mínimo 8 caracteres. Tocá «Mostrar» para revisar lo que escribiste.</small>':''}`;
}
export function bindPasswordToggles(container) {
  container.querySelectorAll('.password-toggle').forEach(button => button.onclick = () => {
    const input = button.parentElement.querySelector('input'); const show = input.type === 'password';
    input.type = show ? 'text' : 'password'; button.textContent = show ? 'Ocultar' : 'Mostrar';
    button.setAttribute('aria-pressed', String(show)); button.setAttribute('aria-label', show ? 'Ocultar contraseña' : 'Mostrar contraseña'); input.focus();
  });
}
const GOOGLE_G = '<svg class="google-g" viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z"/><path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-2.9-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.6 10.7l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.6 42.6 14.6 48 24 48z"/></svg>';
export function googleButtonHtml(id) {
  return `<button type="button" class="secondary access-wide google-button" id="${id}">${GOOGLE_G}<span>Continuar con Google</span></button><p class="local-note google-status" id="${id}-status" role="status" aria-live="polite"></p>`;
}
export function bindGoogleButton(button, status) {
  if (!button) return;
  button.onclick = async () => {
    button.disabled = true; if (status) { status.classList.remove('error'); status.textContent = 'Abriendo Google…'; }
    try { await startGoogleSignIn(); }
    catch (error) { if (status) { status.textContent = error.message; status.classList.add('error'); } button.disabled = false; }
  };
}
function providersHtml(user) {
  const names = authProviders(user).map(p => p === 'google' ? 'Google' : p === 'email' ? 'correo y contraseña' : p);
  return names.length ? `<p class="muted account-providers">Ingresás con: ${safe(names.join(' y '))}.</p>` : '';
}

// Cambio 120: enlace a la política de privacidad y eliminación de la propia cuenta.
export function privacyLinkHtml(kind = 'note') {
  const link = '<a href="privacidad.html" target="_blank" rel="noopener">Política de privacidad</a>';
  return kind === 'link' ? link : `<p class="local-note privacy-link">${link}</p>`;
}
function deleteAccountHtml() {
  return `<details class="account-danger" id="account-delete"><summary>Eliminar mi cuenta</summary>
    <p>Se borra tu cuenta de SIGESTEC en el servidor: el correo, el acceso con Google y tus espacios de trabajo en línea. <strong>No se puede deshacer.</strong></p>
    <p>Los datos de este dispositivo (clientes, trabajos, mediciones, presupuestos y demás) <strong>se conservan</strong> y seguís trabajando como invitado, salvo que marques la opción de abajo. Antes de seguir, te conviene descargar una copia de seguridad desde Configuración.</p>
    <label class="account-delete-local"><input type="checkbox" id="account-delete-local"> Borrar también todos los datos de SIGESTEC de este dispositivo</label>
    <label>Para confirmar, escribí <strong>ELIMINAR</strong><input id="account-delete-confirm" autocomplete="off" autocapitalize="characters" spellcheck="false"></label>
    <button type="button" class="danger" id="account-delete-button" disabled>Eliminar cuenta definitivamente</button>
    <p class="local-note" id="account-delete-status" role="status" aria-live="polite"></p></details>`;
}
function bindDeleteAccount(panel, rerender) {
  const input = panel.querySelector('#account-delete-confirm'), button = panel.querySelector('#account-delete-button'), status = panel.querySelector('#account-delete-status'), wipe = panel.querySelector('#account-delete-local');
  input.addEventListener('input', () => { button.disabled = input.value.trim().toUpperCase() !== 'ELIMINAR'; });
  button.onclick = async () => {
    if (wipe.checked && !confirm('También se van a borrar TODOS los datos de SIGESTEC de este dispositivo. ¿Continuar?')) return;
    button.disabled = true; input.disabled = true; status.classList.remove('error'); status.textContent = 'Eliminando la cuenta…';
    try {
      await deleteMyAccount('ELIMINAR');
      app.platformAccess = null; app.currentUser = null;
      if (wipe.checked) { status.textContent = 'Cuenta eliminada. Borrando los datos de este dispositivo…'; await wipeLocalData(); window.location.reload(); return; }
      await put('settings', { key:'access-mode', value:'guest' });
      await rerender('Tu cuenta fue eliminada. Tus datos siguen en este dispositivo y seguís trabajando como invitado.');
    } catch (error) { status.textContent = error.message; status.classList.add('error'); button.disabled = false; input.disabled = false; }
  };
}

export async function renderAccessGate(notice='') {
  root.innerHTML = `<section class="access-gate"><div class="access-card"><div class="access-brand"><img class="brand-logo brand-logo-full" src="icons/logo-sigestec.png?v=136" alt="SIGESTEC · Sistema Integral de Gestión Técnica" width="200" height="200"><h1>Bienvenido a SIGESTEC</h1><p class="muted">Elegí cómo querés comenzar. Podés probar el programa sin crear una cuenta.</p></div>
  ${notice?`<p class="local-note error" role="alert">${safe(notice)}</p>`:''}
  <div class="access-actions">${googleButtonHtml('access-google')}<button class="primary access-wide" id="access-create">Crear cuenta con correo</button><button class="secondary access-wide" id="access-login">Iniciar sesión con correo</button></div>
  <div class="access-separator"><span>O TAMBIÉN</span></div><button class="secondary access-wide" id="access-guest">Ingresar como invitado</button>
  <p class="access-warning"><strong>Modo invitado:</strong> tus datos quedarán guardados localmente en este dispositivo. No se sincronizarán con otros equipos. Activá y conservá copias de seguridad locales para evitar perder información.</p>
  ${oldAddressGateHtml()}${newAddressGateHtml()}
  <div id="access-form-area" hidden></div><p class="access-footnote">Crear una cuenta es opcional. Si elegís registrarte, deberás verificar tu correo electrónico antes de utilizar la cuenta. ${privacyLinkHtml('link')} · <button type="button" class="access-about" id="access-about">Acerca de SIGESTEC</button></p></div></section>`;
  const area=root.querySelector('#access-form-area');
  const renderForm=(mode)=>{
    area.hidden=false;
    area.innerHTML=`<form id="access-auth-form" class="access-auth-form"><h2>${mode==='signup'?'Crear cuenta':'Iniciar sesión'}</h2><label>Correo electrónico<input name="email" type="email" autocomplete="email" required maxlength="254"></label>${passwordFieldHtml(mode)}<div class="backup-actions"><button class="primary" type="submit">${mode==='signup'?'Crear cuenta':'Ingresar'}</button><button class="secondary" type="button" id="access-cancel">Cancelar</button></div><p id="access-auth-status" class="local-note" role="status" aria-live="polite"></p></form>`;
    area.querySelector('#access-cancel').onclick=()=>{area.hidden=true;area.innerHTML='';};
    bindPasswordToggles(area);
    area.querySelector('#access-auth-form').onsubmit=async e=>{
      e.preventDefault(); const button=e.currentTarget.querySelector('[type="submit"]'); const status=area.querySelector('#access-auth-status'); button.disabled=true;
      try {
        const data=Object.fromEntries(new FormData(e.currentTarget));
        if(mode==='signup') { const result=await signUp(data.email.trim(),data.password); if(result.session){await put('settings',{key:'access-mode',value:'account'});await afterAccess();} else {status.textContent='Cuenta creada. Te enviamos un correo: abrilo y confirmá la dirección. Después volvé e iniciá sesión. No podrás ingresar hasta verificarla.';} }
        else { await signIn(data.email.trim(),data.password); await put('settings',{key:'access-mode',value:'account'}); await afterAccess(); }
      } catch(error) { status.textContent=error.message; status.classList.add('error'); }
      finally { button.disabled=false; }
    };
  };
  bindGoogleButton(root.querySelector('#access-google'), root.querySelector('#access-google-status'));
  root.querySelector('#access-create').onclick=()=>renderForm('signup');
  root.querySelector('#access-login').onclick=()=>renderForm('login');
  root.querySelector('#access-guest').onclick=async()=>{await put('settings',{key:'access-mode',value:'guest'});await afterAccess();};
  bindNewAddressGate(root);  // Cambio 186
  root.querySelector('#access-about').onclick=()=>import('./about.js').then(m=>m.renderAbout(root,()=>renderAccessGate()));  // Cambio 146
}
// Cambio 118: «Cuenta y acceso» es una sección de Mi perfil. Dibuja el estado de la cuenta dentro de `panel`;
// rerender(notice) vuelve a dibujar el perfil completo (por ejemplo después de cerrar sesión).
export async function renderAccountAccess(panel, rerender, user) {
  if (user === undefined) user = await getCurrentUser().catch(()=>null);
  const modeRecord = await get('settings','access-mode');
  const isGuest = !user && modeRecord?.value === 'guest';
  if(user){
    panel.innerHTML=`<p class="eyebrow">SESIÓN ACTIVA</p><h2>Cuenta conectada</h2><p><strong>${safe(user.email||'Usuario autenticado')}</strong></p>${providersHtml(user)}<p class="muted">Iniciaste sesión con tu cuenta. Tus datos se guardan en este equipo y, si activás la sincronización entre equipos (más abajo), también en tu cuenta.</p><div class="backup-actions"><button class="secondary" id="account-refresh">Actualizar estado</button><button class="primary" id="account-logout">Cerrar sesión</button></div><p class="local-note" id="account-status" role="status" aria-live="polite"></p>${deleteAccountHtml()}${privacyLinkHtml()}`;
    bindDeleteAccount(panel, rerender);
    panel.querySelector('#account-refresh').onclick=()=>rerender('Estado de sesión actualizado.');
    panel.querySelector('#account-logout').onclick=async()=>{
      const button=panel.querySelector('#account-logout');button.disabled=true;
      try{await signOut();await put('settings',{key:'access-mode',value:'guest'});app.platformAccess=null;await rerender('Sesión cerrada. SIGESTEC continúa en modo local; tus datos no se eliminaron.');}
      catch(error){panel.querySelector('#account-status').textContent=`No se pudo cerrar la sesión: ${error.message}`;button.disabled=false;}
    };
    return;
  }
  panel.innerHTML=`<p class="eyebrow">${isGuest?'MODO INVITADO':'ACCESO'}</p><h2>${isGuest?'Estás trabajando como invitado':'Conectá tu cuenta'}</h2><p class="muted">${isGuest?'Podés crear una cuenta o iniciar sesión cuando quieras. Los registros que ya tenés en este dispositivo se conservan.':'Iniciá sesión o creá una cuenta para habilitar tu identidad en SIGESTEC.'}</p><div class="access-actions">${googleButtonHtml('account-google')}<button class="primary access-wide" id="account-create">Crear cuenta con correo</button><button class="secondary access-wide" id="account-login">Iniciar sesión con correo</button></div><div id="account-form-area" hidden></div><p class="local-note">El acceso a una cuenta no sincroniza automáticamente los datos ni reemplaza la base local. La vinculación y sincronización se habilitarán después de sus pruebas de seguridad.</p>${privacyLinkHtml()}`;
  const area=panel.querySelector('#account-form-area');
  const renderForm=(mode)=>{
    area.hidden=false;
    area.innerHTML=`<form id="account-auth-form" class="access-auth-form"><h3>${mode==='signup'?'Crear cuenta':'Iniciar sesión'}</h3><label>Correo electrónico<input name="email" type="email" autocomplete="email" required maxlength="254"></label>${passwordFieldHtml(mode)}<div class="backup-actions"><button class="primary" type="submit">${mode==='signup'?'Crear cuenta':'Ingresar'}</button><button class="secondary" type="button" id="account-cancel">Cancelar</button>${mode==='login'?'<button class="secondary" type="button" id="account-recover">Recuperar contraseña</button>':''}</div><p id="account-auth-status" class="local-note" role="status" aria-live="polite"></p></form>`;
    area.querySelector('#account-cancel').onclick=()=>{area.hidden=true;area.innerHTML='';};
    bindPasswordToggles(area);
    if(mode==='login') area.querySelector('#account-recover').onclick=async()=>{
      const email=area.querySelector('[name="email"]').value.trim();const status=area.querySelector('#account-auth-status');
      if(!email){status.textContent='Ingresá primero tu correo electrónico.';return;}
      try{await requestPasswordReset(email);status.textContent='Si el correo está registrado, Supabase enviará las instrucciones para restablecer la contraseña.';}catch(error){status.textContent=error.message;status.classList.add('error');}
    };
    area.querySelector('#account-auth-form').onsubmit=async e=>{
      e.preventDefault();const button=e.currentTarget.querySelector('[type="submit"]');const status=area.querySelector('#account-auth-status');button.disabled=true;
      try{const data=Object.fromEntries(new FormData(e.currentTarget));
        if(mode==='signup'){const result=await signUp(data.email.trim(),data.password);if(result.session){await put('settings',{key:'access-mode',value:'account'});await afterAccess();}else{status.textContent='Cuenta creada. Revisá tu correo y confirmá la dirección. Después volvé e iniciá sesión.';}}
        else{await signIn(data.email.trim(),data.password);await put('settings',{key:'access-mode',value:'account'});await afterAccess();}
      }catch(error){status.textContent=error.message;status.classList.add('error');}finally{button.disabled=false;}
    };
  };
  bindGoogleButton(panel.querySelector('#account-google'), panel.querySelector('#account-google-status'));
  panel.querySelector('#account-create').onclick=()=>renderForm('signup');
  panel.querySelector('#account-login').onclick=()=>renderForm('login');
}

// Cambio 142: si el equipo está vacío y la cuenta ya tiene datos, se traen solos (sin volver a cargar «Mi perfil»).
export async function restoreFromAccount({ fromLogin = true } = {}){
  root.innerHTML=`<section class="panel"><p class="eyebrow">TU CUENTA</p><h1>Trayendo tus datos…</h1><p class="muted">Este equipo está vacío y tu cuenta ya tiene datos: los estamos copiando acá. Puede tardar unos segundos.</p></section>`;
  try { const { autoLinkOnLogin } = await import('./sync.js'); return await autoLinkOnLogin({ fromLogin }); }
  catch (e) { console.warn('No se pudieron traer los datos de la cuenta:', e); return null; }
}
// Cambio 143: equipo que ya tiene datos y sesión iniciada: la sincronización se activa sola, sin frenar la pantalla.
export function linkInBackground({ fromLogin = false } = {}){
  return import('./sync.js').then(m => m.autoLinkOnLogin({ fromLogin })).catch(e => { console.warn('No se pudo activar la sincronización:', e); return null; });
}
export async function afterAccess(){
  let identity=await get('settings','identity');
  const user=await getCurrentUser().catch(()=>null);
  if(user && !identity?.value?.completed && (await restoreFromAccount())?.linked) identity=await get('settings','identity');
  app.platformAccess=user?await getPlatformAccess().catch(()=>null):null;
  app.currentUser=user; await app.updateAccountButton(identity?.value||{}, user);
  if(!identity?.value?.completed) await renderSetup();
  else {updateBrand(identity.value);await renderHome();await showWelcomeTour(root);}
  if(user) linkInBackground({ fromLogin:true });
}
function showToast(message){const node=document.createElement('p');node.className='local-note';node.textContent=message;root.prepend(node);}

export async function renderPlatformAdmin() {
  // Revalidación remota en cada entrada: nunca confiar en el estado visual almacenado.
  try { app.platformAccess = await getPlatformAccess(); } catch { app.platformAccess = null; }
  if (!app.platformAccess?.role) {
    root.innerHTML = `<section class="panel"><h1>Acceso restringido</h1><p class="muted">Esta cuenta no tiene permisos de administración de plataforma.</p><button class="secondary" id="platform-back">Volver</button></section>`;
    root.querySelector('#platform-back').onclick=renderHome; return;
  }
  if (app.platformAccess.mfa_required) {
    let factors;
    try { factors = await listMfaFactors(); } catch(error) { root.innerHTML=`<section class="panel"><h1>Verificación adicional</h1><p class="local-note error">${safe(error.message)}</p><button class="secondary" id="platform-back">Volver</button></section>`;root.querySelector('#platform-back').onclick=renderHome;return; }
    const verified=(factors.totp||[]).filter(x=>x.status==='verified');
    root.innerHTML=`<section class="panel settings-panel"><p class="eyebrow">SEGURIDAD DE PLATAFORMA</p><h1>Verificación en dos pasos</h1><p class="muted">La contraseña de tu cuenta identifica tu acceso, pero no reemplaza el segundo factor. Para habilitar privilegios de desarrollador, SIGESTEC exige además un código TOTP independiente.</p><div id="platform-mfa-area"></div><button class="secondary" id="platform-back">Volver al inicio</button></section>`;
    const area=root.querySelector('#platform-mfa-area');
    if(verified.length){
      area.innerHTML=`<p>Tu segundo factor está registrado. Ingresá el código actual de tu autenticador.</p><form id="platform-mfa-form"><label>Código de 6 dígitos<input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required></label><button class="primary" type="submit">Verificar y habilitar administración</button><p id="platform-mfa-status" class="local-note" role="status"></p></form>`;
      area.querySelector('form').onsubmit=async e=>{e.preventDefault();const code=new FormData(e.currentTarget).get('code');const status=area.querySelector('#platform-mfa-status');const btn=e.currentTarget.querySelector('button');btn.disabled=true;try{await verifyPlatformTotp(verified[0].id,code);app.platformAccess=await getPlatformAccess();await renderPlatformAdmin();}catch(err){status.textContent=err.message;}finally{btn.disabled=false;}};
    } else {
      area.innerHTML=`<p>Primero registrá una aplicación autenticadora (Google Authenticator, 1Password, Authy o equivalente). Guardá también el secreto en un gestor seguro.</p><button class="primary" id="platform-enroll">Generar segundo factor</button><div id="platform-enroll-result"></div>`;
      area.querySelector('#platform-enroll').onclick=async()=>{const btn=area.querySelector('#platform-enroll');btn.disabled=true;try{const factor=await enrollPlatformTotp();const qr=factor.totp?.qr_code||'';const src=qr.startsWith('data:')?qr:`data:image/svg+xml;charset=utf-8,${encodeURIComponent(qr)}`;area.querySelector('#platform-enroll-result').innerHTML=`<p>Escaneá este QR con tu autenticador:</p><img alt="QR de configuración TOTP" style="max-width:220px;background:white;padding:10px" src="${safe(src)}"><p><strong>Secreto de recuperación:</strong></p><code>${safe(factor.totp?.secret||'')}</code><form id="platform-enroll-form"><label>Código generado por el autenticador<input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required></label><button class="primary" type="submit">Confirmar segundo factor</button><p id="platform-enroll-status" class="local-note" role="status"></p></form>`;area.querySelector('form').onsubmit=async e=>{e.preventDefault();const status=area.querySelector('#platform-enroll-status');const submit=e.currentTarget.querySelector('button');submit.disabled=true;try{await verifyPlatformTotp(factor.id,new FormData(e.currentTarget).get('code'));app.platformAccess=await getPlatformAccess();await renderPlatformAdmin();}catch(err){status.textContent=err.message;}finally{submit.disabled=false;}};}catch(err){area.querySelector('#platform-enroll-result').textContent=err.message;}finally{btn.disabled=false;}};
    }
    root.querySelector('#platform-back').onclick=renderHome; return;
  }
  root.innerHTML=`<section class="panel settings-panel"><p class="eyebrow">ACCESO PRIVILEGIADO</p><h1>Administración de SIGESTEC</h1><p class="success">Identidad autorizada y segundo factor verificado.</p><dl><dt>Rol</dt><dd>${safe(app.platformAccess.role)}</dd><dt>Identidad</dt><dd>${safe(app.platformAccess.user_id||'Cuenta autenticada')}</dd><dt>Autenticación</dt><dd>Correo + TOTP · AAL2</dd></dl><p class="muted">Los permisos sensibles se validan en Supabase. Esta pantalla no concede ni modifica roles. El acceso al código fuente se protege por separado en GitHub.</p><button class="secondary" id="platform-back">Volver al inicio</button></section>`;
  root.querySelector('#platform-back').onclick=renderHome;
}
