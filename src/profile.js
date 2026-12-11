// Cambio 118 (v0.6.11): Mi perfil. Reúne en un solo lugar la cuenta y el acceso, los datos del usuario,
// el logotipo y los colores propios (paleta generada desde el logotipo). Funciona igual con cuenta o como invitado:
// los datos se guardan en este dispositivo (settings 'identity' y 'appearance').
// Las paletas predefinidas, el tamaño de texto y el estilo de botones siguen en Configuración.
import { get, put } from './db.js';
import { syncProfileCardHtml } from './sync-ui.js';
import { extractBrandPalette, buildBrandPalette } from './brand-colors.js';
import { getCurrentUser } from './supabase-auth.js';
import { app, safe, initials } from './app-context.js';
import { normalizeAppearance, applyAppearance, fileToDataURL, loadImage } from './appearance.js';
import { renderAccountAccess } from './account.js';
import { renderSignaturePanel } from './profile-signature.js';

const root = app.root;
const renderHome = (...args) => app.renderHome(...args);
const updateBrand = (...args) => app.updateBrand(...args);
const navigate = (...args) => app.navigate(...args);


function summaryHtml(identity, user, isGuest) {
  const name = identity.name || identity.tradeName || 'Tu perfil';
  const business = identity.tradeName && identity.tradeName !== identity.name ? identity.tradeName : '';
  const avatar = identity.logo ? `<img class="profile-avatar-logo" src="${safe(identity.logo)}" alt="Logotipo de ${safe(business || name)}">` : `<span class="profile-avatar-initials" aria-hidden="true">${safe(initials(name))}</span>`;
  const access = user ? `<span class="profile-chip profile-chip-account">Cuenta: ${safe(user.email || 'conectada')}</span>` : `<span class="profile-chip">${isGuest ? 'Invitado · datos solo en este dispositivo' : 'Sin cuenta conectada'}</span>`;
  return `<div class="profile-avatar">${avatar}</div><div class="profile-summary-text"><h2>${safe(name)}</h2>${business ? `<p class="welcome-business-name">${safe(business)}</p>` : ''}${access}</div>`;
}

export async function renderProfile(notice='') {
  const record = await get('settings', 'identity'); const v = record?.value || {};
  const user = await getCurrentUser().catch(()=>null);
  app.currentUser = user; await app.updateAccountButton(v, user);
  const isGuest = !user && (await get('settings','access-mode'))?.value === 'guest';
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">MI PERFIL</p><h1>Mi perfil</h1><p class="muted">Tu cuenta, tus datos, tu logotipo y tus colores, en un solo lugar.</p></div><button class="secondary" id="account-back">← Inicio</button></div>
    ${notice?`<p class="local-note error" role="alert">${safe(notice)}</p>`:''}
    <section class="panel settings-panel profile-summary" id="profile-summary">${summaryHtml(v, user, isGuest)}</section>
    <nav class="profile-index" aria-label="Secciones de Mi perfil"><a href="#profile-account">Cuenta y acceso</a><a href="#profile-data">Mis datos</a><a href="#profile-logo">Logotipo</a><a href="#profile-signature">Mi firma</a><a href="#profile-colors">Mis colores</a></nav>
    <section class="panel settings-panel profile-section" id="profile-account"><p class="eyebrow">CUENTA Y ACCESO</p><div id="account-panel"></div></section>
    ${user ? `<section class="panel settings-panel profile-section" id="profile-sync">${await syncProfileCardHtml()}</section>` : ''}
    <section class="panel settings-panel profile-section" id="profile-data"><p class="eyebrow">MIS DATOS</p><h2>Datos del profesional o empresa</h2><p class="muted">Identifican al profesional o empresa y aparecen en los documentos que generes.</p><form id="settings-form"><label>Nombre del profesional / titular<input name="name" required maxlength="120" value="${safe(v.name)}"></label><label>Nombre comercial<input name="tradeName" maxlength="120" value="${safe(v.tradeName)}"></label><div class="form-grid"><label>CUIT / DNI<input name="taxId" maxlength="30" value="${safe(v.taxId)}"></label><label>Teléfono<input name="phone" maxlength="40" value="${safe(v.phone)}"></label></div><label>Email<input name="email" type="email" maxlength="120" value="${safe(v.email || (!v.email && user?.email) || '')}"></label><label>Domicilio<input name="address" maxlength="180" value="${safe(v.address)}"></label><div class="form-grid"><label>Matrícula o registro (opcional)<input name="license" maxlength="60" value="${safe(v.license)}" placeholder="Ej.: 1234 o MP 1234"></label><label>Localidad (para «Lugar y fecha»)<input name="locality" maxlength="80" value="${safe(v.locality)}" placeholder="Ej.: Lago Puelo, Chubut"></label></div><div class="modal-actions"><button class="primary" type="submit">Guardar cambios</button></div></form><p class="local-note">Los datos se almacenan localmente en este navegador.</p></section>
    <section class="panel settings-panel identity-logo-panel profile-section" id="profile-logo"></section>
    <section class="panel settings-panel profile-section signature-panel" id="profile-signature"></section>
    <section class="panel settings-panel appearance-panel profile-section" id="profile-colors"></section>`;
  root.querySelector('#account-back').onclick = renderHome;
  root.querySelector('#open-sync')?.addEventListener('click', () => app.navigate('sync'));
  root.querySelectorAll('.profile-index a').forEach(a => a.onclick = e => { e.preventDefault(); root.querySelector(a.getAttribute('href'))?.scrollIntoView({behavior:'smooth', block:'start'}); });
  const refreshSummary = async () => { const latest = (await get('settings','identity'))?.value || {}; root.querySelector('#profile-summary').innerHTML = summaryHtml(latest, user, isGuest); };

  // Mi firma (Cambio 171)
  await renderSignaturePanel(root.querySelector('#profile-signature'));

  // Cuenta y acceso
  await renderAccountAccess(root.querySelector('#account-panel'), renderProfile, user);

  // Mis colores (se crea antes que el logotipo porque el logotipo le avisa cuando cambia)
  const colors = await renderBrandColors(root.querySelector('#profile-colors'), v.logo || '');

  // Mis datos
  root.querySelector('#settings-form').addEventListener('submit', async e => {
    e.preventDefault();
    const form=e.currentTarget, button=form.querySelector('button[type="submit"]');
    const msg=form.querySelector('.identity-save-status')||document.createElement('p');
    msg.className='success identity-save-status'; msg.setAttribute('role','status'); msg.setAttribute('aria-live','polite');
    if(!msg.parentElement) form.append(msg);
    button.disabled=true; msg.textContent='Guardando cambios…';
    try {
      const latest=await get('settings','identity');
      const submitted=Object.fromEntries(new FormData(form));
      const value={...(latest?.value||v),...submitted,completed:true};
      await put('settings',{key:'identity',value});
      const saved=await get('settings','identity');
      if(!saved?.value || saved.value.name!==value.name || saved.value.tradeName!==value.tradeName) throw new Error('La verificación de identidad no coincide con los datos enviados.');
      updateBrand(saved.value); await refreshSummary();
      msg.textContent='Cambios guardados correctamente.';
    } catch(error) {
      console.error('Error guardando identidad:',error);
      msg.textContent='No se pudieron guardar los cambios. Revisá el almacenamiento del navegador e intentá nuevamente.';
      msg.classList.add('error');
    } finally { button.disabled=false; }
  });

  // Logotipo
  const identityLogoPanel = root.querySelector('#profile-logo');
  identityLogoPanel.innerHTML=`<p class="eyebrow">LOGOTIPO</p><h2>Logotipo de la empresa</h2><p class="muted">Este logo forma parte de la identidad general de tu empresa, independientemente del oficio seleccionado. Aparece en el inicio y en los documentos, y sirve para generar tus colores.</p><label>Seleccionar logotipo<input type="file" id="identity-logo-file" accept="image/png,image/jpeg,image/webp"></label><div class="identity-logo-preview" id="identity-logo-preview" ${v.logo?'':'hidden'}><img id="identity-logo-image" alt="Vista previa del logotipo empresarial"><div><strong>Logotipo guardado</strong><small>Se conserva en la identidad comercial de SIGESTEC.</small></div></div><div class="identity-logo-actions"><button type="button" class="secondary" id="identity-logo-remove" ${v.logo?'':'disabled'}>Quitar logotipo</button><span id="identity-logo-status" class="local-note" role="status" aria-live="polite">${v.logo?'El logotipo está guardado en este dispositivo.':'Todavía no cargaste un logotipo.'}</span></div>`;
  if(v.logo) identityLogoPanel.querySelector('#identity-logo-image').src=v.logo;
  const identityLogoInput=identityLogoPanel.querySelector('#identity-logo-file');
  const identityLogoStatus=identityLogoPanel.querySelector('#identity-logo-status');
  identityLogoInput.addEventListener('change',async()=>{
    const file=identityLogoInput.files?.[0]; if(!file)return;
    if(!['image/png','image/jpeg','image/webp'].includes(file.type)){identityLogoStatus.textContent='Formato no compatible. Usá PNG, JPG o WEBP.';identityLogoInput.value='';return;}
    if(file.size>5*1024*1024){identityLogoStatus.textContent='El archivo supera 5 MB. Elegí una imagen más liviana.';identityLogoInput.value='';return;}
    try{
      const raw=await fileToDataURL(file); const img=await loadImage(raw);
      const maxSide=1200,scale=Math.min(1,maxSide/Math.max(img.naturalWidth||img.width,img.naturalHeight||img.height));
      const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));
      const ctx=canvas.getContext('2d');if(!ctx)throw new Error('No se pudo procesar la imagen.');ctx.drawImage(img,0,0,canvas.width,canvas.height);
      let logo=canvas.toDataURL('image/png');
      // Cambio 124: el logotipo se achica de a poco (sin perder la transparencia) hasta ~650 KB para que los documentos
      // no pesen de más. Un logotipo común no cambia. Desde el Cambio 125 viaja a los otros equipos sea cual sea su tamaño.
      for(let i=0;i<8&&logo.length>650000;i++){const c2=document.createElement('canvas');c2.width=Math.max(1,Math.round(canvas.width*0.8**(i+1)));c2.height=Math.max(1,Math.round(canvas.height*0.8**(i+1)));c2.getContext('2d').drawImage(img,0,0,c2.width,c2.height);logo=c2.toDataURL('image/png');}
      const latest=await get('settings','identity');const identity={...(latest?.value||v),logo};
      await put('settings',{key:'identity',value:identity});
      identityLogoPanel.querySelector('#identity-logo-image').src=logo;identityLogoPanel.querySelector('#identity-logo-preview').hidden=false;
      identityLogoPanel.querySelector('#identity-logo-remove').disabled=false;identityLogoStatus.textContent='Logotipo guardado. Si usás la sincronización, también aparece en tus otros equipos.';
      updateBrand(identity); await refreshSummary(); colors.setSourceLogo(logo);
    }catch(error){console.error(error);identityLogoStatus.textContent='No se pudo procesar el logotipo. Probá con otro PNG o JPG.';}
    finally{identityLogoInput.value='';}
  });
  identityLogoPanel.querySelector('#identity-logo-remove').onclick=async()=>{
    if(!confirm('¿Quitar el logotipo de la identidad de la empresa?'))return;
    const latest=await get('settings','identity');const identity={...(latest?.value||v)};delete identity.logo;
    await put('settings',{key:'identity',value:identity});identityLogoPanel.querySelector('#identity-logo-image').removeAttribute('src');identityLogoPanel.querySelector('#identity-logo-preview').hidden=true;
    identityLogoPanel.querySelector('#identity-logo-remove').disabled=true;identityLogoStatus.textContent='Logotipo quitado. Los demás datos de identidad se conservaron.';updateBrand(identity);
    await refreshSummary(); colors.setSourceLogo('');
  };

}

// Paleta propia generada desde el logotipo (antes «Crear tema desde un logotipo» en Configuración › Apariencia).
// Se guarda en settings 'appearance' como theme 'custom' + customPalette, sin tocar el resto de la apariencia.
async function renderBrandColors(panel, identityLogo) {
  const appearanceRecord = await get('settings', 'appearance');
  let savedAppearance = normalizeAppearance(appearanceRecord?.value || {});
  let generatedBrandPalette = savedAppearance.customPalette || null;
  let sourceLogo = identityLogo || generatedBrandPalette?.logo || '';
  panel.innerHTML = `<div class="appearance-heading"><div><p class="eyebrow">MIS COLORES</p><h2>Colores de mi marca</h2><p class="muted">Generá una paleta a partir de tu logotipo y elegí qué color cumple cada función. El análisis es local: la imagen no se envía a ningún servidor.</p></div><span class="theme-swatch theme-custom" id="brand-current-swatch" aria-hidden="true"><i></i><i></i><i></i></span></div>
    <div class="logo-theme-preview" id="brand-logo-preview" hidden><img id="brand-logo-image" alt="Logotipo usado para los colores"><div><strong id="brand-palette-name">Paleta detectada</strong><div class="brand-palette-swatches" id="brand-palette-swatches"></div></div></div>
    <div class="appearance-actions"><button type="button" class="secondary" id="generate-brand-theme">Generar colores desde mi logotipo</button><button type="button" class="secondary" id="cancel-brand-theme" disabled>Descartar</button><button type="button" class="primary" id="use-brand-theme" disabled>Usar mis colores</button></div>
    <p class="local-note" id="brand-theme-status" role="status" aria-live="polite"></p>
    <p class="local-note" id="brand-theme-current"></p>`;
  const generateBrand = panel.querySelector('#generate-brand-theme');
  const useBrand = panel.querySelector('#use-brand-theme');
  const cancelBrand = panel.querySelector('#cancel-brand-theme');
  const brandStatus = panel.querySelector('#brand-theme-status');
  const roleNames=['Principal','Secundario','Acento','Superficie','Profundo'];
  const roleKeys=['main','secondary','accent','soft','deep'];
  const paintCurrent = () => {
    const sw = panel.querySelector('#brand-current-swatch');
    const p = generatedBrandPalette;
    sw.hidden = !p; if (p) sw.style.background=`linear-gradient(135deg,${p.main} 0 33%,${p.secondary} 33% 66%,${p.accent} 66%)`;
    const using = savedAppearance.theme === 'custom' && savedAppearance.customPalette;
    panel.querySelector('#brand-theme-current').innerHTML = `${using ? 'SIGESTEC está usando tus colores.' : 'SIGESTEC está usando una paleta predefinida.'} <button type="button" class="link-button" id="open-appearance">Elegir una paleta predefinida en Configuración</button>`;
    panel.querySelector('#open-appearance').onclick = () => navigate('settings');
  };
  const setDirty = dirty => { cancelBrand.disabled = !dirty; useBrand.disabled = !dirty || !generatedBrandPalette?.main; };
  const preview = () => { applyAppearance({...savedAppearance, theme:'custom', customPalette:generatedBrandPalette}); setDirty(true); brandStatus.textContent='Vista previa de tus colores: todavía no se guardaron.'; };
  const paintBrandPalette = (palette, detected = palette.detectedColors || [palette.main,palette.secondary,palette.accent]) => {
    const previewBox=panel.querySelector('#brand-logo-preview');
    const img = palette.logo || sourceLogo;
    if(img){panel.querySelector('#brand-logo-image').src=img;previewBox.hidden=false;}
    const swatches=panel.querySelector('#brand-palette-swatches');
    const roles=roleKeys.map((key,i)=>`<option value="${key}">${roleNames[i]}</option>`).join('');
    swatches.innerHTML=detected.map((color,i)=>`<div class="brand-color-edit"><i style="background:${color}"></i><input type="color" data-detected-color="${i}" value="${color}" aria-label="Editar color detectado ${i+1}"><select data-color-role="${i}" aria-label="Asignar función al color ${i+1}">${roles}<option value="ignore">No usar</option></select></div>`).join('');
    const syncBrandAssignments = () => {
      const samples=[...swatches.querySelectorAll('input[type="color"]')].map(x=>x.value.toUpperCase());
      const assignments=[...swatches.querySelectorAll('select[data-color-role]')];
      const next={...generatedBrandPalette,detectedColors:samples,logo:img};
      for(const key of roleKeys){const index=assignments.findIndex(x=>x.value===key);if(index>=0)next[key]=samples[index];}
      generatedBrandPalette=next; paintCurrent();
      panel.querySelector('#brand-palette-name').textContent='Asignaciones de marca · '+roleKeys.map(k=>next[k]).join(' / ');
      if(!assignments.some(x=>x.value==='main')){brandStatus.textContent='Falta asignar un color Principal. Elegilo para poder usar tus colores.';setDirty(true);useBrand.disabled=true;return;}
      preview();
    };
    swatches.querySelectorAll('select[data-color-role]').forEach(select=>select.addEventListener('change',()=>{
      const previous=select.dataset.previousRole||'ignore'; const chosen=select.value;
      if(chosen!=='ignore'){
        const collision=[...swatches.querySelectorAll('select[data-color-role]')].find(other=>other!==select&&other.value===chosen);
        if(collision){collision.value=previous;collision.dataset.previousRole=previous;}
      }
      select.dataset.previousRole=chosen; syncBrandAssignments();
    }));
    swatches.querySelectorAll('input[type="color"]').forEach(input=>input.addEventListener('input',syncBrandAssignments));
    swatches.querySelectorAll('select[data-color-role]').forEach((select,i)=>{
      const match=roleKeys.find(k=>palette[k]===detected[i]);
      select.value=match||(i===0?'main':i===1?'secondary':i===2?'accent':'ignore');
      select.dataset.previousRole=select.value;
    });
    panel.querySelector('#brand-palette-name').textContent='Colores detectados · asigná su función';
  };
  const setSourceLogo = logo => {
    sourceLogo = logo || '';
    generateBrand.disabled = !sourceLogo;
    if (!generatedBrandPalette) brandStatus.textContent = sourceLogo ? 'Generá la paleta para ver los colores de tu logotipo.' : 'Cargá tu logotipo en la sección de arriba para generar tus colores.';
    else if (sourceLogo) brandStatus.textContent = 'Si cambiaste el logotipo, generá de nuevo los colores.';
  };
  generateBrand.onclick = async () => {
    if (!sourceLogo) return;
    try {
      const img = await loadImage(sourceLogo);
      const maxSide=320,scale=Math.min(1,maxSide/Math.max(img.naturalWidth,img.naturalHeight));
      const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
      const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0,canvas.width,canvas.height);
      const detected=extractBrandPalette(ctx.getImageData(0,0,canvas.width,canvas.height));
      const base=buildBrandPalette(detected.slice(0,3),sourceLogo,detected);
      generatedBrandPalette={...base,detectedColors:detected,logo:sourceLogo};
      paintBrandPalette(generatedBrandPalette,detected); paintCurrent(); preview();
      brandStatus.textContent='Se detectaron hasta cinco colores representativos. Elegí cuáles serán principal, secundario, acento o colores de apoyo, y después tocá «Usar mis colores».';
    } catch (error) { console.error(error); brandStatus.textContent='No se pudo analizar el logotipo. Probá cargarlo de nuevo en PNG o JPG.'; }
  };
  useBrand.onclick = async () => {
    if (!generatedBrandPalette?.main) return;
    const value = normalizeAppearance({...savedAppearance, theme:'custom', customPalette:generatedBrandPalette});
    applyAppearance(value); await put('settings',{key:'appearance',value}); savedAppearance = value;
    setDirty(false); paintCurrent(); brandStatus.textContent='Tus colores quedaron aplicados y guardados en este navegador.';
  };
  cancelBrand.onclick = () => {
    applyAppearance(savedAppearance); generatedBrandPalette = savedAppearance.customPalette || null;
    if (generatedBrandPalette) paintBrandPalette(generatedBrandPalette); else { panel.querySelector('#brand-logo-preview').hidden = true; panel.querySelector('#brand-palette-swatches').innerHTML=''; }
    setDirty(false); paintCurrent(); brandStatus.textContent='Se descartó la vista previa.';
  };
  if (generatedBrandPalette) paintBrandPalette(generatedBrandPalette);
  setSourceLogo(sourceLogo); setDirty(false); paintCurrent();
  return { setSourceLogo };
}
