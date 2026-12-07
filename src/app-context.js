// Cambio 118 (v0.6.11): estado y funciones compartidas entre app.js y los módulos de cuenta, configuración y perfil.
// app.js registra renderHome, navigate, updateBrand y saveWorkspaceConfig al cargar.
export const app = {
  root: document.querySelector('#app'),
  workspaceConfig: {activeTrades:['electricity'],currentTrade:'electricity'},
  platformAccess: null,
  currentUser: null,
  renderHome: async () => {}, navigate: async () => {}, updateBrand: () => {}, saveWorkspaceConfig: async () => {}, updateAccountButton: async () => {}
};
// Iniciales para el avatar cuando no hay logotipo (Cambio 119).
export const initials = (text='') => String(text).trim().split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toLocaleUpperCase('es')).join('') || '?';
export function safe(v='') { return String(v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
