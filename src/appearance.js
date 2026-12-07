// Cambio 118 (v0.6.11): extraído de app.js sin cambios de comportamiento.
import { normalizeHexColor } from './brand-colors.js';

const APPEARANCE_DEFAULTS = {theme:'corporate', accent:'teal', buttonStyle:'filled', textSize:'normal', density:'comfortable'};
export function normalizeAppearance(value={}) {
  const allowed = {theme:['corporate','tech','light','dark','ocean','natural','violet','rose','warm','custom'],accent:['teal','blue','indigo','green'],textSize:['normal','large'],density:['comfortable','normal','compact'],buttonStyle:['filled','soft','outline']};
  const out={}; for (const [key,values] of Object.entries(allowed)) out[key]=values.includes(value[key])?value[key]:APPEARANCE_DEFAULTS[key];
  if(value.customPalette&&normalizeHexColor(value.customPalette.main)) {
    const legacySecondary=normalizeHexColor(value.customPalette.secondary||value.customPalette.contrast)||'#087F83';
    const palette={main:normalizeHexColor(value.customPalette.main),secondary:legacySecondary,accent:normalizeHexColor(value.customPalette.accent||value.customPalette.contrast)||legacySecondary,soft:normalizeHexColor(value.customPalette.soft)||'#E8EEF2',deep:normalizeHexColor(value.customPalette.deep)||'#19344E'};
    out.customPalette={...palette,logo:typeof value.customPalette.logo==='string'?value.customPalette.logo:'',detectedColors:Array.isArray(value.customPalette.detectedColors)?value.customPalette.detectedColors.map(normalizeHexColor).filter(Boolean).slice(0,8):[palette.main,palette.secondary,palette.accent]};
  }
  return out;
}
export function fileToDataURL(file){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(file);});}
export function loadImage(src){return new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=reject;i.src=src;});}
export function contrastText(hex){const n=parseInt(hex.slice(1),16),c=[n>>16,(n>>8)&255,n&255].map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;});return .2126*c[0]+.7152*c[1]+.0722*c[2]>.42?'#172536':'#ffffff';}

export function applyAppearance(value={}) {
  const a=normalizeAppearance(value); const root=document.documentElement;
  root.dataset.theme=a.theme; root.dataset.accent=a.accent;
  ['--header','--navy','--hero','--accent','--accent-strong','--accent-soft','--button-secondary','--button-secondary-text','--nav-active','--primary-button-text','--shadow-tint'].forEach(k=>root.style.removeProperty(k));
  if(a.theme==='custom'&&a.customPalette){
    const p=a.customPalette;
    root.style.setProperty('--header',p.deep); root.style.setProperty('--navy',p.deep); root.style.setProperty('--hero',p.secondary);
    root.style.setProperty('--accent',p.main); root.style.setProperty('--accent-strong',p.deep); root.style.setProperty('--accent-soft',p.soft);
    root.style.setProperty('--button-secondary',p.secondary); root.style.setProperty('--button-secondary-text',contrastText(p.secondary)); root.style.setProperty('--nav-active',p.soft);
    root.style.setProperty('--primary-button-text',contrastText(p.main)); root.style.setProperty('--shadow-tint',p.deep);
  }
  root.dataset.buttonStyle=a.buttonStyle; root.dataset.textSize=a.textSize; root.dataset.density=a.density;
  const themeColor=document.querySelector('meta[name="theme-color"]');
  if(themeColor) themeColor.content=getComputedStyle(root).getPropertyValue('--header').trim() || '#19344e';
}
