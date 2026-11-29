export const TRADE_CATALOG = Object.freeze([
  {id:'electricity',label:'Electricidad',state:'Disponible'},
  {id:'refrigeration',label:'Refrigeración',state:'Espacio inicial'},
  {id:'plumbing',label:'Plomería',state:'Espacio inicial'},
  {id:'gas',label:'Gas',state:'Espacio inicial'},
  {id:'construction',label:'Construcción',state:'Espacio inicial'}
]);
const LEGACY_TRADE_ALIASES = Object.freeze({air_conditioning:'refrigeration',masonry:'construction'});
const canonicalTradeId = id => LEGACY_TRADE_ALIASES[id] || id;
const TRADE_IDS = new Set(TRADE_CATALOG.map(item=>item.id));
export function normalizeWorkspaceConfig(value={}) {
  const source=Array.isArray(value.activeTrades)?value.activeTrades:['electricity'];
  const activeTrades=[...new Set(source.map(canonicalTradeId).filter(id=>TRADE_IDS.has(id)))];
  if(!activeTrades.length)activeTrades.push('electricity');
  const requested=canonicalTradeId(value.currentTrade);
  const currentTrade=activeTrades.includes(requested)?requested:activeTrades[0];
  return {activeTrades,currentTrade};
}
export function tradeLabel(id){
  const canonical=canonicalTradeId(id);
  return TRADE_CATALOG.find(item=>item.id===canonical)?.label||'Otro oficio';
}
export function getJobTradeId(job={}) {
  // specialty es el dato funcional original; tradeId complementa el vínculo nuevo.
  return canonicalTradeId(job.specialty || job.tradeId || 'electricity');
}
export function filterJobsByTrade(jobs=[],tradeId='') {
  const selected=tradeId?canonicalTradeId(tradeId):'';
  return selected ? jobs.filter(job=>getJobTradeId(job)===selected) : [...jobs];
}
