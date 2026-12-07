// Cambio 117 (v0.6.10): extraído de jobs.js sin cambios de comportamiento.
import { RCD_DELAY_CLASSES, rcdTripLimits } from './aea-review.js';
import { esc } from './jobs-shared.js';

// Nombres, formularios técnicos por tipo de medición y matriz de ensayos de diferenciales.
export const measurementTypeNames={pat:'Puesta a tierra (PAT)',insulation:'Resistencia de aislación',continuity:'Continuidad de conductores',rcd:'Ensayo de interruptor diferencial',polarity:'Polaridad',visual:'Inspección visual',voltage:'Tensión eléctrica',other:'Otra medición / inspección'};
export const measurementStatusNames={draft:'Borrador',completed:'Completado',observed:'Con observaciones'};
export const measurementDate=v=>v?new Intl.DateTimeFormat('es-AR',{dateStyle:'medium'}).format(new Date(v+'T12:00:00')):'—';
export const technicalForms={
 pat:{title:'Puesta a tierra (PAT)',symbol:'⏚',intro:'Ensayo de resistencia de puesta a tierra. La resistividad del suelo se registra como estudio separado.',fields:[
  ['method','Método de medición','select',['Caída de potencial (3 puntos)','Método del 62 %','Selectivo con pinza y picas','Pinza telurimétrica','Medición de continuidad del conductor de tierra','Otro']],
  ['earthResistance','Resistencia medida de PAT','number','Ω'],['patCriterion','Criterio normativo aplicado','select',['AEA 90364-7-770/2026 · máximo 100 Ω (cuando corresponda)','AEA 90364-7-771 / SRT 900/15 · referencia 40 Ω (verificar ámbito y condición)','Otro criterio documentado']],['expectedResistance','Resistencia máxima admisible según criterio seleccionado','number','Ω'],['electrodeCount','Cantidad de electrodos','number',''],['electrodeType','Tipo de electrodo','text'],['electrodeLength','Longitud del electrodo','number','m'],['auxDistance','Distancia a pica auxiliar','number','m'],['soilCondition','Condición del terreno','select',['Seco','Húmedo','Saturado','Rocoso','Relleno','Otro']],['soilResistivity','Resistividad del suelo (si se midió)','number','Ω·m'],['soilMethod','Método de resistividad','select',['Wenner 4 puntas','Schlumberger','Otro']],['measurementRepeat','Lecturas / repetición','textarea'],['standardReference','Norma, edición y cláusula aplicada','text'],['evaluation','Evaluación técnica','select',['Conforme','No conforme','No evaluado']]
 ]},
 rcd:{title:'Interruptores diferenciales (RCD)',symbol:'IΔn',intro:'Identificá el interruptor diferencial una sola vez y agregá todos los ensayos realizados. Cada prueba queda guardada como una fila independiente dentro del mismo registro.',fields:[
  ['rcdType','Tipo de diferencial','select',['AC','A','F','B']],['rcdDelay','Retardo (Tabla 770.23.II)','select',RCD_DELAY_CLASSES],['ratedCurrent','Corriente diferencial asignada IΔn','number','mA'],['ratedVoltage','Tensión asignada Un','number','V'],['poles','Polos','select',['2P','4P','1P+N','Otros']],['manufacturer','Fabricante','text'],['model','Modelo / referencia','text'],['deviceId','Identificación del ID / circuito','text']
 ]},
 insulation:{title:'Resistencia de aislación',symbol:'MΩ',intro:'Ensayo con megóhmetro. Definí tensión de prueba y puntos de medición; el criterio depende del circuito y la norma aplicable.',fields:[
  ['circuit','Circuito / elemento ensayado','text'],['nominalVoltage','Tensión nominal del circuito','number','V'],['testVoltage','Tensión de ensayo','select',['250 V','500 V','1000 V','2500 V','5000 V','Otra']],['testDuration','Duración del ensayo','number','s'],['testConnection','Conexión / pares ensayados','text'],['insulationValue','Resistencia de aislación medida','number','MΩ'],['expectedMinimum','Resistencia mínima esperada','number','MΩ'],['temperature','Temperatura','number','°C'],['humidity','Humedad relativa','number','%'],['discharge','Descarga posterior verificada','select',['Sí','No','No aplica']],['standardReference','Norma, edición y cláusula aplicada','text'],['evaluation','Evaluación técnica','select',['Conforme','No conforme','No evaluado']]
 ]},
 continuity:{title:'Continuidad eléctrica',symbol:'Ω↔',intro:'Verificación de continuidad de conductores de protección y enlaces equipotenciales.',fields:[
  ['conductor','Conductor / enlace ensayado','text'],['originPoint','Punto de origen','text'],['endPoint','Punto de destino','text'],['testCurrent','Corriente de ensayo','number','mA'],['openVoltage','Tensión en vacío del instrumento','number','V'],['leadCompensation','Compensación de puntas','select',['Realizada','No realizada','No aplica']],['resistance','Resistencia medida','number','Ω'],['expectedMaximum','Resistencia máxima / criterio esperado','number','Ω'],['polarity','Polaridad de medición','select',['Directa','Inversa','Ambas','No aplica']],['standardReference','Norma, edición y cláusula aplicada','text'],['evaluation','Evaluación técnica','select',['Conforme','No conforme','No evaluado']]
 ]},
 voltage:{title:'Tensión y parámetros eléctricos',symbol:'V~',intro:'Mediciones de tensión, frecuencia, secuencia y polaridad.',fields:[
  ['phaseNeutral','Tensión fase-neutro','number','V'],['phaseEarth','Tensión fase-tierra','number','V'],['neutralEarth','Tensión neutro-tierra','number','V'],['phasePhase','Tensión entre fases','number','V'],['frequency','Frecuencia','number','Hz'],['phaseSequence','Secuencia de fases','select',['L1-L2-L3','L1-L3-L2','Incorrecta / otra','No aplica']],['polarity','Polaridad','select',['Correcta','Invertida','No aplica']],['expectedRange','Rango esperado / tolerancia','text'],['standardReference','Norma, edición y cláusula aplicada','text'],['evaluation','Evaluación técnica','select',['Conforme','No conforme','No evaluado']]
 ]},
 visual:{title:'Inspección visual',symbol:'☑',intro:'Lista de verificación documentada. Cada ítem debe poder justificarse con observaciones o evidencia.',fields:[
  ['area','Sector / tablero / instalación','text'],['item','Elemento inspeccionado','text'],['condition','Condición observada','select',['Conforme','No conforme','No aplica','No verificado']],['defect','Defecto / riesgo identificado','textarea'],['recommendation','Acción correctiva recomendada','textarea'],['photoNotes','Referencia de fotografías / evidencias','textarea'],['standardReference','Norma, edición y cláusula aplicada','text'],['evaluation','Evaluación general','select',['Conforme','No conforme','Con observaciones','No evaluado']]
 ]},
 polarity:{title:'Polaridad',symbol:'±',intro:'Comprobación de polaridad y correspondencia de conductores.',fields:[['testPoint','Punto / circuito','text'],['resultPolarity','Resultado','select',['Correcta','Invertida','Indeterminada']],['measuredVoltage','Tensión medida','number','V'],['expectedResult','Resultado esperado','text'],['standardReference','Norma, edición y cláusula aplicada','text'],['evaluation','Evaluación técnica','select',['Conforme','No conforme','No evaluado']]]},
 other:{title:'Otra medición / inspección',symbol:'∿',intro:'Registro técnico complementario.',fields:[['method','Método / procedimiento','text'],['measuredValue','Resultado medido','text'],['expectedResult','Resultado esperado','text'],['standardReference','Norma, edición y cláusula aplicada','text'],['evaluation','Evaluación técnica','select',['Conforme','No conforme','No evaluado']]]}
};
export function technicalField(field,value){const [name,label,type,extra]=field,unit=type==='number'?extra:'';if(type==='select')return `<label>${label}<select data-tech="${name}"><option value="">Seleccionar…</option>${extra.map(x=>`<option value="${esc(x)}" ${value===x?'selected':''}>${esc(x)}</option>`).join('')}</select></label>`;if(type==='textarea')return `<label class="full-field">${label}<textarea data-tech="${name}" rows="2">${esc(value||'')}</textarea></label>`;return `<label>${label}${unit?` <span class="optional">(${unit})</span>`:''}<input data-tech="${name}" type="${type}" value="${esc(value||'')}" ${type==='number'?'step="any"':''}></label>`;}
export function rcdWaveProfiles(type){
 const base=[{wave:'CA sinusoidal',polarity:'Alterna',key:'ac'}];
 if(type==='A'||type==='F'||type==='B')base.push({wave:'CC pulsante',polarity:'Positiva',key:'pulse+'},{wave:'CC pulsante',polarity:'Negativa',key:'pulse-'});
 if(type==='F')base.push({wave:'Frecuencia mixta (compuesta)',polarity:'Según forma de onda',key:'mixed'});
 if(type==='B')base.push({wave:'CC lisa',polarity:'Positiva',key:'smooth+'},{wave:'CC lisa',polarity:'Negativa',key:'smooth-'});
 return base;
}
export function rcdDefaultRows(type,delay=''){
 // v0.6.1: límites de CA sinusoidal según la Tabla 770.23.II de la AEA 90364-7-770 (general, G o S).
 const multipliers=['0,5 × IΔn (no disparo)','1 × IΔn','2 × IΔn','5 × IΔn'],lim=rcdTripLimits(delay),acLimits=[lim.half,lim.x1,lim.x2,lim.x5];
 return rcdWaveProfiles(type).flatMap(profile=>multipliers.map((mode,i)=>({testMode:mode,testMultiplier:['0,5×','1×','2×','5×'][i],wave:profile.wave,polarity:profile.polarity,maxTime:profile.key==='ac'?acLimits[i]:'Según IEC 62423 / norma de producto y método de ensayo'})));
}
export function rcdMatrixRow(test={},index=0){
 const val=(key)=>esc(test[key]??'');
 const mode=test.testMode||'Ensayo adicional';
 return `<tr class="rcd-matrix-row" data-rcd-row>
 <td><input data-rcd-test="wave" value="${val('wave')}" aria-label="Forma de onda" readonly></td>
 <td><input data-rcd-test="polarity" value="${val('polarity')}" aria-label="Polaridad" readonly></td>
 <td><input data-rcd-test="testMode" value="${esc(mode)}" aria-label="Tipo de ensayo"></td>
 <td><input data-rcd-test="testMultiplier" value="${val('testMultiplier')}" aria-label="Multiplicador"></td>
 <td><input data-rcd-test="appliedCurrent" type="number" step="any" value="${val('appliedCurrent')}" placeholder="mA"></td>
 <td><input data-rcd-test="time0" type="number" step="any" value="${val('time0')}" placeholder="ms"></td>
 <td><input data-rcd-test="time180" type="number" step="any" value="${val('time180')}" placeholder="ms"></td>
 <td><input data-rcd-test="maxTime" type="text" value="${val('maxTime')}" aria-label="Límite de referencia"></td>
 <td><select data-rcd-test="evaluation"><option value="">Evaluar</option>${['Conforme','No conforme','No evaluado','No aplica'].map(x=>`<option ${test.evaluation===x?'selected':''}>${x}</option>`).join('')}</select></td>
 <td><button type="button" class="danger" data-remove-rcd-row aria-label="Quitar fila">×</button></td></tr>`;
}
export function rcdMatrixHtml(tests=[],type='AC',tech={}){
 const profiles=rcdWaveProfiles(type),defaults=rcdDefaultRows(type,tech.rcdDelay);
 // Mergear filas guardadas con la matriz mínima que corresponde al tipo actual.
 // Los ensayos anteriores se conservan y las nuevas formas de onda aparecen vacías.
 const saved=tests.map(t=>({...t,wave:t.wave||tech.testWave||'CA sinusoidal',polarity:t.polarity||'Alterna'}));
 const savedByKey=new Map(saved.map(t=>[`${t.wave}|${t.polarity}|${t.testMultiplier}`,t]));
 const rows=defaults.map(t=>({...t,...(savedByKey.get(`${t.wave}|${t.polarity}|${t.testMultiplier}`)||{})}));
 const known=new Set(rows.map(t=>`${t.wave}|${t.polarity}|${t.testMultiplier}`));
 for(const t of saved)if(!known.has(`${t.wave}|${t.polarity}|${t.testMultiplier}`))rows.push(t);
 return `<section class="technical-fields rcd-tests-section"><div class="section-title"><div><h3>Matriz de ensayos del diferencial</h3><p class="muted">La matriz se adapta al tipo de diferencial. Las formas de onda y polaridades habilitadas se generan según la clase seleccionada.</p></div><button type="button" class="primary" id="add-rcd-test">＋ Agregar ensayo adicional</button></div>
 <div class="form-grid rcd-global-settings"><label>Límite de tensión de contacto Uc (ajuste del instrumento; no es tensión nominal ni tensión de ensayo). En viviendas la AEA 90364-7-770 (770.18.4.2) fija 24 V CA: si el instrumento ofrece 25 V o 50 V, usá 25 V.<select data-rcd-global="touchVoltageLimit"><option>25 V</option><option>50 V</option><option>Otro / no aplica</option></select></label><label>Norma / edición / cláusula de referencia<input data-rcd-global="standardReference" value="${esc(tech.standardReference||'')}" placeholder="IEC 61008-1 / IEC 61009-1 / IEC 62423"></label></div>
 <div class="table-wrap"><table class="data-table rcd-matrix"><thead><tr><th>Forma de onda</th><th>Polaridad</th><th>Ensayo</th><th>× IΔn</th><th>Corriente aplicada (mA)</th><th>0° (ms)</th><th>180° (ms)</th><th>Máximo / esperado</th><th>Evaluación</th><th></th></tr></thead><tbody id="rcd-test-list">${rows.map((t,i)=>rcdMatrixRow(t,i)).join('')}</tbody></table></div><p class="muted" id="rcd-test-count">${rows.length} filas · Los límites de CC pulsante, CC lisa y frecuencia mixta dependen del ensayo normativo específico y del instrumento; no se extrapolan los tiempos de CA sinusoidal.</p>
 <section class="rcd-ramp-panel"><div class="section-title"><div><h3>Ensayo de rampa</h3><p class="muted">Función independiente de la matriz por multiplicador. Seleccioná la forma de onda y polaridad admitidas por el instrumento.</p></div></div><div class="form-grid"><label>Forma de corriente residual<select data-rcd-ramp="wave">${profiles.map(p=>`<option>${esc(p.wave)} · ${esc(p.polarity)}</option>`).join('')}</select></label><label>Corriente inicial (mA)<input data-rcd-ramp="startCurrent" type="number" step="any" placeholder="mA"></label><label>Corriente final (mA)<input data-rcd-ramp="endCurrent" type="number" step="any" placeholder="mA"></label><label>Incremento / resolución (mA)<input data-rcd-ramp="stepCurrent" type="number" step="any" placeholder="mA"></label><label>Corriente real de disparo (mA)<input data-rcd-ramp="tripCurrent" type="number" step="any" placeholder="mA"></label><label>Tiempo de disparo (ms)<input data-rcd-ramp="tripTime" type="number" step="any" placeholder="ms"></label><label>Evaluación<select data-rcd-ramp="evaluation"><option value="">Evaluar</option><option>Conforme</option><option>No conforme</option><option>No evaluado</option></select></label></div></section>
 <div class="form-grid"><label>Observaciones de la batería<input data-rcd-global="matrixNotes" value="${esc(tech.matrixNotes||'')}"></label></div></section>`;
}
export function instrumentCategoryForType(type){return ({pat:['pat'],insulation:['insulation'],rcd:['rcd'],continuity:['continuity'],voltage:['voltage','clamp','phase'],polarity:['voltage','phase'],visual:['other'],other:['other']})[type]||['other'];}
