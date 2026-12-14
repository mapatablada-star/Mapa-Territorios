/* Panel de asignacion rapida. Modulo aislado; no altera el editor o el mapa. */
(function () {
"use strict";
if (window.__quickAssignV1) return;
window.__quickAssignV1 = true;

const $ = id => document.getElementById(id);
const make = (tag, className, content) => {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (content !== undefined) element.textContent = String(content);
  return element;
};
const formatDate = date => date ? String(date).slice(0,10).split("-").reverse().join("/") : "—";
const statusLabels = {available:"Disponible", assigned:"Asignado", done:"Recién completado"};
const state = record => {
  if (record.estado !== "done" || !record.fecha_ultima_visita) return record.estado || "available";
  const start = Date.parse(record.fecha_ultima_visita + "T00:00:00");
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Number.isFinite(start) && Math.floor((today-start)/86400000)>=28 ? "available" : "done";
};
const editable = () => typeof currentUser !== "undefined" && !!currentUser &&
  typeof currentRole !== "undefined" && (currentRole==="admin" || currentRole==="usuario");
const n = value => String(value===null || value===undefined ? "" : value);
const ABC = "ABCDEFGHIJKLMNÑOPQRSTUVWXYZ";
function expandManzanas(value){
 const raw=String(value||"").toUpperCase().replace(/\s+/g,"");
 if(!raw)return null;
 const result=[];
 for(const token of raw.split(",")){
  const range=token.split("-");
  let labels=[];
  if(range.length===1 && /^[A-ZÑ]+[0-9]*$/.test(range[0])) labels=[range[0]];
  else if(range.length===2 && /^[A-ZÑ]$/.test(range[0]) && /^[A-ZÑ]$/.test(range[1])){
   const start=ABC.indexOf(range[0]),end=ABC.indexOf(range[1]);
   if(start<0||end<start)return null;
   labels=[...ABC.slice(start,end+1)];
  }else if(range.length===2){
   const a=range[0].match(/^([A-ZÑ]+)([0-9]+)$/),b=range[1].match(/^([A-ZÑ]+)([0-9]+)$/);
   if(!a||!b||a[1]!==b[1])return null;
   const start=Number(a[2]),end=Number(b[2]);
   if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||end<start||end-start>26)return null;
   labels=Array.from({length:end-start+1},(_,i)=>a[1]+(start+i));
  }else return null;
  for(const label of labels){if(result.includes(label))return null;result.push(label);}
  if(result.length>27)return null;
 }
 return result;
}
const manzanaLabels = t => [...ABC].slice(0,Math.max(1,Math.min(27,Number(t?.manzanas)||1)));
const hasLock = id => typeof otherEditorFor === "function" && !!otherEditorFor(id);
const freshRows = async () => {
  const [a,b] = await Promise.all([
    db.from("territorios").select("id,numero,manzanas,estado,fecha_asignacion,fecha_ultima_visita,asignado_a,persona,observaciones,franja_visita,tipo_dia,updated_at").order("numero"),
    db.from("territorio_partes").select("id,territorio_id,orden,manzanas,estado,fecha_asignacion,fecha_ultima_visita,asignado_a,persona,observaciones,franja_visita,tipo_dia,version").order("territorio_id").order("orden")
  ]);
  if (a.error) throw a.error;
  if (b.error) throw b.error;
  return {territories:a.data||[], parts:b.data||[]};
};

const style=make("style");
style.textContent = [
"#qaOpen{background:#e9f3ff!important;color:#123b66!important;border:1px solid #b8d3ee!important;padding:9px 12px!important;font-weight:800!important;cursor:pointer!important}",
"#qaOpen:hover{background:#fff!important}",
"#qaMask[hidden]{display:none!important}",
"#qaMask{position:fixed;inset:0;background:rgba(8,22,38,.73);z-index:2147483000;display:flex;justify-content:center;align-items:center;padding:12px;box-sizing:border-box}",
"#qaWindow{width:min(1100px,100%);max-height:94vh;overflow:auto;border-radius:18px;background:#f6f9fd;color:#172b45;box-shadow:0 30px 90px rgba(0,0,0,.4);padding:20px;box-sizing:border-box}",
"#qaWindow *{box-sizing:border-box}",
"#qaWindow h2{margin:0;font-size:22px;color:#173450}",
"#qaWindow p{margin:5px 0 12px}",
"#qaWindow button{cursor:pointer;border-radius:9px;padding:9px 12px;font-weight:750;min-height:38px}",
"#qaWindow input,#qaWindow select{border:1px solid #b9cce0;border-radius:8px;padding:8px;width:100%;background:#fff;color:#172b45;min-height:39px}",
"#qaWindow input[type=checkbox]{width:18px;min-height:18px;height:18px;flex:0 0 auto;accent-color:#2475d3}",
"#qaWindow label{font-size:12px;font-weight:750;display:block;color:#385572;margin:0}",
"#qaHead{display:flex;gap:10px;justify-content:space-between;align-items:flex-start;margin-bottom:14px}",
"#qaClose{background:#e8eef4;color:#21405e;border:1px solid #c9d6e4}",
"#qaCols{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,.95fr);gap:14px}",
".qaBlock{border:1px solid #d5e0ed;border-radius:14px;background:#fff;padding:13px;min-width:0}",
".qaBlock h3{margin:0 0 10px;font-size:15px;color:#163a5c}",
".qaLine{display:flex;gap:8px;align-items:center;margin-bottom:10px}",
".qaLine input{flex:1}",
".qaGhost{background:#eaf3fb;color:#1d4d76;border:1px solid #bcd4e9}",
"#qaList{overflow-y:auto;max-height:51vh;border-top:1px solid #e4eaf1}",
".qaTerr{padding:11px 3px;border-bottom:1px solid #e8eef4}",
".qaTerrHead{font-size:13px;font-weight:850;color:#153650;margin-bottom:7px}",
".qaMeta{display:grid;grid-template-columns:1fr 1fr;gap:9px;margin:8px 0 10px}",
".qaMeta>div{min-width:0}",
"@media(max-width:760px){.qaMeta{grid-template-columns:1fr}}",
".qaSplitTools{margin:7px 0 10px;padding:9px;background:#f7faff;border:1px dashed #b8cde2;border-radius:10px}",
".qaSplitGrid{display:flex;flex-wrap:wrap;gap:7px;margin:8px 0}",
".qaSplitGrid label{display:flex!important;align-items:center;gap:5px;padding:6px 9px!important;background:#fff;border:1px solid #cbd9e6;border-radius:8px;cursor:pointer}",
".qaSplitActions{display:flex;gap:7px;flex-wrap:wrap}",
".qaUnifyTools{margin:9px 0 4px;padding:10px;background:#f4f9ff;border:1px solid #bed5ed;border-radius:10px}",
".qaUnifyGrid{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}",
".qaUnifyGrid label{display:flex!important;align-items:center;gap:5px;padding:6px 9px!important;background:#fff;border:1px solid #cbd9e6;border-radius:8px;cursor:pointer}",
".qaUnifyGrid label:has(input:checked){background:#e2efff;border-color:#3980c9;color:#164b7b}",
".qaUnifyGrid label:has(input:disabled){opacity:.4;cursor:not-allowed}",
".qaUnifyButton{background:#1d5f91;color:#fff;border:0}",
".qaUnifyButton:disabled{opacity:.4;cursor:not-allowed}",
".qaChoice{display:flex!important;align-items:center;gap:9px;padding:7px 10px!important;margin:5px 0!important;background:#f5f9fe;border:1px solid #dce8f5;border-radius:9px;cursor:pointer}",
".qaChoice:has(input:checked){background:#e7f2ff;border-color:#86b3e7}",
".qaChoice b{font-size:13px;color:#173c5b}",
".qaChoice small{color:#64748b;font-size:11px}",
".qaTag{display:inline-block;padding:3px 7px;border-radius:6px;font-size:11px;font-weight:800}",
".qaTag.available{background:#def8e8;color:#13683e}",
".qaTag.assigned{background:#dceaff;color:#204fac}",
".qaTag.done{background:#ffe3e5;color:#a2374a}",
".qaField{display:grid;grid-template-columns:1fr 1fr;gap:9px;margin-bottom:10px}",
".qaField>div{min-width:0}",
".qaField label{margin-bottom:4px!important}",
".qaFull{grid-column:1/-1}",
".qaPair{display:grid;grid-template-columns:minmax(0,1fr) 30px minmax(0,1fr);gap:7px;align-items:end;margin-bottom:10px}",
".qaPair>div{min-width:0}",
".qaPair label{margin-bottom:4px!important}",
".qaEq{width:30px!important;min-width:30px!important;height:39px!important;min-height:39px!important;padding:0!important;align-self:end;background:#eaf3fb;color:#1d4d76;border:1px solid #bcd4e9;font-size:15px;line-height:1}",
".qaEq:focus-visible{outline:2px solid #2563eb;outline-offset:2px}",
".qaInputClear{display:grid;grid-template-columns:minmax(0,1fr) 25px;gap:4px;align-items:center}",
".qaClear{width:25px!important;min-width:25px!important;height:25px!important;min-height:25px!important;padding:0!important;border-radius:6px!important;background:#f1f5f9;color:#64748b;border:1px solid #d6e0ea;font-size:13px;line-height:1}",
".qaClear:hover{background:#fee2e2;color:#b91c1c;border-color:#fecaca}",
"#qaPreview{margin-top:14px;padding:12px;background:#fff;border:1px solid #d6e2ee;border-radius:12px}",
"#qaPreviewRows{max-height:27vh;overflow:auto;font-size:12px;line-height:1.5}",
".qaPreviewLine{padding:7px 0;border-bottom:1px solid #e9eef5}",
"#qaMessage{font-weight:750;font-size:12px;line-height:1.5;min-height:18px;margin:10px 0}",
"#qaSave{background:#156f4a;color:white;border:0}",
"#qaSave:disabled{opacity:.42;cursor:not-allowed}",
".qaNote{color:#52677f;font-size:12px;line-height:1.5}",
"@media(max-width:760px){#qaWindow{padding:12px;max-height:97vh}#qaCols{grid-template-columns:1fr}#qaList{max-height:35vh}.qaField{grid-template-columns:1fr}.qaPair{grid-template-columns:minmax(0,1fr) 28px minmax(0,1fr);gap:5px}.qaPair label{font-size:11px!important}}"
].join("\n");
document.head.appendChild(style);

const toolbar=document.querySelector("header .toolbar") || document.querySelector(".toolbar") || document.querySelector("header");
if (!toolbar) return;
const openButton=make("button","","⚡ Asignación rápida");
openButton.id="qaOpen"; openButton.type="button";
toolbar.appendChild(openButton);

const mask=make("div"); mask.id="qaMask"; mask.hidden=true;
mask.setAttribute("role","dialog"); mask.setAttribute("aria-modal","true");
mask.setAttribute("aria-label","Panel de asignación rápida");
const win=make("div"); win.id="qaWindow"; mask.appendChild(win);
win.innerHTML=
'<div id="qaHead"><div><h2>Asignación rápida</h2><p class="qaNote">Seleccioná territorios o partes existentes, revisá y confirmá antes de guardar.</p></div><button type="button" id="qaClose">✕ Cerrar</button></div>'+
'<div id="qaCols"><section class="qaBlock"><h3>1. Elegí los territorios</h3><div class="qaLine"><input id="qaSearch" placeholder="Buscar número, nombre o manzana" aria-label="Buscar territorio"><button type="button" class="qaGhost" id="qaRefresh">Actualizar</button></div><p class="qaNote" id="qaSelected">0 seleccionados</p><div id="qaList"></div></section>'+
'<section class="qaBlock"><h3>2. Completá los datos</h3>'+
'<div class="qaField"><div class="qaFull"><label for="qaAction">Operación</label><select id="qaAction"><option value="assigned">Asignar</option><option value="done">Marcar como completado</option><option value="available">Dejar disponible</option></select></div></div>'+
'<div class="qaPair"><div><label for="qaName">Asignado a</label><div class="qaInputClear"><input id="qaName" maxlength="200" placeholder="Nombre o grupo"><button type="button" class="qaClear" data-clear="qaName" title="Borrar asignado a" aria-label="Borrar asignado a">×</button></div></div><button type="button" class="qaEq" id="qaCopyName" title="Copiar Asignado a a Realizado por" aria-label="Copiar Asignado a a Realizado por">=</button><div><label for="qaPerson">Realizado por</label><div class="qaInputClear"><input id="qaPerson" maxlength="200" placeholder="Nombre"><button type="button" class="qaClear" data-clear="qaPerson" title="Borrar realizado por" aria-label="Borrar realizado por">×</button></div></div></div>'+
'<div class="qaPair"><div><label for="qaAssignedDate">Fecha de asignación</label><div class="qaInputClear"><input type="date" id="qaAssignedDate"><button type="button" class="qaClear" data-clear="qaAssignedDate" title="Borrar fecha de asignación" aria-label="Borrar fecha de asignación">×</button></div></div><button type="button" class="qaEq" id="qaCopyDate" title="Copiar Fecha de asignación a Fecha de visita" aria-label="Copiar Fecha de asignación a Fecha de visita">=</button><div><label for="qaVisitDate">Fecha de visita</label><div class="qaInputClear"><input type="date" id="qaVisitDate"><button type="button" class="qaClear" data-clear="qaVisitDate" title="Borrar fecha de visita" aria-label="Borrar fecha de visita">×</button></div></div></div>'+
'<div class="qaMeta"><div><label for="qaFranja">Momento de visita</label><select id="qaFranja"><option value="">Sin definir</option><option value="manana">☀ Mañana</option><option value="tarde">🌇 Tarde</option></select></div><div><label for="qaTipoDia">Tipo de día</label><select id="qaTipoDia"><option value="">Sin definir</option><option value="semana">Entre semana</option><option value="fin_de_semana">Fin de semana</option></select></div></div>'+
'<p class="qaNote" id="qaHelp">Al asignar, podés registrar el momento del día y si corresponde a un día de semana o fin de semana. Los datos que completes se aplican a todos los seleccionados.</p>'+
'<button type="button" class="qaGhost" id="qaReview">3. Revisar cambios</button>'+
'<div id="qaMessage" role="status" aria-live="polite"></div>'+
'<div id="qaPreview" hidden><b>Vista previa — todavía no se guardó nada</b><div id="qaPreviewRows"></div><p class="qaNote">Se comprobarán nuevamente los datos y permisos antes de guardar. Cada territorio se guarda por separado.</p><button type="button" id="qaSave" disabled>Confirmar y guardar</button></div></section></div>';
document.body.appendChild(mask);

let territories=[],parts=[],selected=new Set(),splitDrafts=new Map(),splitSelections=new Map(),
    unifyDrafts=new Map(),unifyPlans=new Map(),formTouched=new Set(),planned=null,busy=false;
const message=(value,bad=false)=>{const node=$("qaMessage");node.textContent=value||"";node.style.color=bad?"#b91c1c":"#17623f";};
const invalidate=()=>{planned=null;$("qaPreview").hidden=true;$("qaSave").disabled=true;message("");};
const keyFor=(row,isPart)=> (isPart?"p:":"t:")+String(row.id);
const groupParts=id=>parts.filter(p=>String(p.territorio_id)===String(id)).sort((a,b)=>a.orden-b.orden);
const sortedTerritories=()=>territories.slice().sort((a,b)=>Number(a.numero)-Number(b.numero));
function selectedRecords(){
 return [...selected].map(key=>{
  const [type,id]=key.split(":");
  return type==="p" ? parts.find(p=>String(p.id)===id) : territories.find(t=>String(t.id)===id);
 }).filter(Boolean);
}
function syncFieldsFromSelection(){
 const rows=selectedRecords();
 const fields=[
  ["qaName","asignado_a","Nombre o grupo",false],
  ["qaPerson","persona","Nombre",false],
  ["qaAssignedDate","fecha_asignacion","",true],
  ["qaVisitDate","fecha_ultima_visita","",true],
  ["qaFranja","franja_visita","",false],
  ["qaTipoDia","tipo_dia","",false]
 ];
 for(const [inputId,field,emptyPlaceholder,isDate] of fields){
  const input=$(inputId);
  if(formTouched.has(inputId))continue;
  input.placeholder=emptyPlaceholder || (isDate?"":"");
  if(!rows.length){input.value="";continue;}
  const values=rows.map(row=>{
   const value=row[field];
   return value==null?"":(isDate?String(value).slice(0,10):String(value));
  });
  const distinct=[...new Set(values)];
  if(distinct.length===1){
   input.value=distinct[0];
   input.placeholder=emptyPlaceholder;
  }else{
   input.value="";
   input.placeholder=isDate?"Fechas distintas":"Valores distintos";
  }
 }
}
function choice(row,isPart,label){
  const line=make("label","qaChoice");
  const check=make("input");check.type="checkbox";
  const key=keyFor(row,isPart);check.checked=selected.has(key);
  check.setAttribute("aria-label",label);
  check.onchange=()=>{if(check.checked)selected.add(key);else selected.delete(key);invalidate();syncFieldsFromSelection();renderList();};
  const txt=make("span");
  const bold=make("b","",label);
  const detailParts=[];
  if(!isPart) detailParts.push((row.manzanas||1)+" manzana(s)");
  detailParts.push(row.asignado_a?"Asignado a: "+row.asignado_a:"Sin asignar");
  detailParts.push(row.fecha_asignacion?"Fecha: "+formatDate(row.fecha_asignacion):"Sin fecha");
  const detail=make("small","", " · "+detailParts.join(" · "));
  const tag=make("span","qaTag "+state(row),statusLabels[state(row)]||"Disponible");
  txt.append(bold,detail);
  line.append(check,txt,tag);
  return line;
}
function renderList(){
 const list=$("qaList");list.replaceChildren();
 const query=$("qaSearch").value.trim().toLowerCase();
 for (const t of sortedTerritories()){
  const ps=groupParts(t.id);
  const terms=[t.numero,t.asignado_a,t.persona,...ps.flatMap(p=>[p.manzanas,p.asignado_a,p.persona])]
    .join(" ").toLowerCase();
  if(query && !terms.includes(query))continue;
  const card=make("div","qaTerr");
  const title=make("div","qaTerrHead","Territorio "+t.numero+(ps.length?" · "+ps.length+" partes":""));
  card.appendChild(title);
  if(ps.length){
    for(const p of ps)card.appendChild(choice(p,true,"Parte "+p.orden+" · manzanas "+p.manzanas));
    const tid=String(t.id),chosen=unifyDrafts.get(tid)||new Set(),owners=new Map();
    let invalidDivision=false;
    for(const p of ps){
      const labels=expandManzanas(p.manzanas);
      if(!labels){invalidDivision=true;continue;}
      for(const letter of labels){
        if(!owners.has(letter))owners.set(letter,[]);
        owners.get(letter).push(p);
      }
    }
    const tools=make("div","qaUnifyTools");
    tools.appendChild(make("div","qaNote","Para unificar, marcá las manzanas que querés reunir en una sola parte. El estado resultante será el de la operación elegida a la derecha."));
    const grid=make("div","qaUnifyGrid");
    for(const letter of manzanaLabels(t)){
      const hits=owners.get(letter)||[];
      const label=make("label");
      const check=make("input");check.type="checkbox";check.checked=chosen.has(letter);
      check.disabled=!editable()||hits.length!==1;
      check.onchange=()=>{
        const next=new Set(unifyDrafts.get(tid)||[]);
        if(check.checked)next.add(letter);else next.delete(letter);
        if(next.size)unifyDrafts.set(tid,next);else unifyDrafts.delete(tid);
        unifyPlans.delete(tid);invalidate();renderList();
      };
      label.append(check,make("b","",letter));grid.appendChild(label);
    }
    tools.appendChild(grid);
    if(invalidDivision || manzanaLabels(t).some(letter=>(owners.get(letter)||[]).length!==1)){
      tools.appendChild(make("p","qaNote","Hay manzanas faltantes, repetidas o con un formato que no se pudo leer. Actualizá o corregí la división antes de unificar."));
    }
    const unifyButton=make("button","qaUnifyButton",unifyPlans.has(tid)?"Actualizar unificación":"Dejar en estado único");
    unifyButton.type="button";
    unifyButton.disabled=!editable()||!chosen.size||invalidDivision||
      manzanaLabels(t).some(letter=>(owners.get(letter)||[]).length!==1);
    unifyButton.onclick=()=>{
      const conflict=[...selected].some(key=>{
        const [type,id]=key.split(":");
        if(type==="p"){
          const part=parts.find(p=>String(p.id)===id);
          return part && String(part.territorio_id)===tid;
        }
        return id===tid;
      });
      if(conflict){message("Quitá primero la selección normal de este territorio para preparar su unificación.",true);return;}
      unifyPlans.set(tid,[...chosen].sort((a,b)=>ABC.indexOf(a)-ABC.indexOf(b)));
      invalidate();renderList();
      message("Territorio "+t.numero+": manzanas "+[...chosen].join(", ")+" preparadas para dejar en estado único. Revisá los cambios antes de guardar.");
    };
    tools.appendChild(unifyButton);
    if(unifyPlans.has(tid))tools.appendChild(make("p","qaNote","Preparado para unificar: "+unifyPlans.get(tid).join(", ")+". Se aplicará la operación elegida."));
    card.appendChild(tools);
  }else{
    const draft=splitDrafts.get(String(t.id));
    if(!draft){
      card.appendChild(choice(t,false,"Territorio completo"));
      const splitBtn=make("button","qaGhost","✂ Dividir y elegir manzanas");
      splitBtn.type="button";
      splitBtn.onclick=()=>{
        selected.delete("t:"+t.id);
        splitDrafts.set(String(t.id),new Set());
        invalidate();syncFieldsFromSelection();renderList();
      };
      card.appendChild(splitBtn);
    }else{
      const panel=make("div","qaSplitTools");
      panel.appendChild(make("div","qaNote","Marcá las manzanas que querés modificar. Las demás conservarán su estado y sus datos."));
      const grid=make("div","qaSplitGrid");
      const alphabet="ABCDEFGHIJKLMNÑOPQRSTUVWXYZ";
      const count=Math.max(1,Math.min(27,Number(t.manzanas)||1));
      for(const letter of [...alphabet].slice(0,count)){
        const label=make("label");
        const check=make("input");check.type="checkbox";check.checked=draft.has(letter);
        check.onchange=()=>{if(check.checked)draft.add(letter);else draft.delete(letter);};
        label.append(check,make("b","",letter));grid.appendChild(label);
      }
      panel.appendChild(grid);
      const actions=make("div","qaSplitActions");
      const apply=make("button","qaGhost","Usar manzanas seleccionadas");
      apply.type="button";
      apply.onclick=()=>{
        const chosen=[...draft].sort((a,b)=>alphabet.indexOf(a)-alphabet.indexOf(b));
        if(!chosen.length||chosen.length>=count){
          message("Elegí al menos una manzana, pero dejá otra sin seleccionar para conservarla aparte.",true);return;
        }
        splitSelections.set(String(t.id),chosen);
        selected.add("n:"+t.id);
        splitDrafts.delete(String(t.id));
        invalidate();syncFieldsFromSelection();renderList();
      };
      const cancel=make("button","qaGhost","Cancelar");
      cancel.type="button";cancel.onclick=()=>{splitDrafts.delete(String(t.id));renderList();};
      actions.append(apply,cancel);panel.appendChild(actions);card.appendChild(panel);
    }
    if(splitSelections.has(String(t.id))){
      card.appendChild(make("div","qaNote","Selección parcial preparada: manzanas "+splitSelections.get(String(t.id)).join(", ")+"."));
    }
  }
  list.appendChild(card);
 }
 if(!list.children.length)list.appendChild(make("p","qaNote","No se encontraron territorios."));
 const readyUnify=unifyPlans.size;
 $("qaSelected").textContent=selected.size+" seleccionado(s). "+
   (readyUnify?readyUnify+" territorio(s) preparado(s) para dejar en estado único.":"Las divisiones existentes se muestran por manzanas y estado.");
}
async function refresh(){
 if(!editable()){message("Necesitás iniciar sesión como administrador o usuario para usar el panel.",true);return;}
 message("Cargando datos actualizados...");
 const r=await freshRows();
 territories=r.territories;parts=r.parts;
 selected.clear();splitDrafts.clear();splitSelections.clear();unifyDrafts.clear();unifyPlans.clear();
 formTouched.clear();invalidate();syncFieldsFromSelection();renderList();
 message("Lista actualizada. No se modificó ningún territorio.");
}
function resolveNew(old,act,form){
 const next={...old};
 if(act==="assigned"){
  if(!form.name||!form.assignedDate)throw Error("Para asignar, completá «Asignado a» y la fecha de asignación.");
  next.estado="assigned";
  next.asignado_a=form.name;
  next.fecha_asignacion=form.assignedDate;
  next.fecha_ultima_visita=null;
  next.persona="";
 }else if(act==="done"){
  next.estado="done";
  next.asignado_a=form.name||n(old.asignado_a);
  next.fecha_asignacion=form.assignedDate||old.fecha_asignacion||null;
  next.fecha_ultima_visita=form.visitDate||null;
  next.persona=form.person||"";
  if(!next.asignado_a||!next.fecha_asignacion||!next.fecha_ultima_visita||!next.persona)
    throw Error("Para completar, indicá asignado a, fecha de asignación, fecha de visita y realizado por (podés conservar los existentes).");
 }else if(act==="available"){
  next.estado="available";
  next.asignado_a="";
  next.persona="";
  next.fecha_asignacion=null;
  next.fecha_ultima_visita=null;
  next.observaciones="";
  next.franja_visita=null;
  next.tipo_dia=null;
 }
 // Los valores escritos se aplican a todos los seleccionados; al dejar disponible
 // todos los datos complementarios se limpian automáticamente.
 if(act!=="available"){
  next.franja_visita=formTouched.has("qaFranja")
    ? (form.franja||null) : (form.franja||n(old.franja_visita)||null);
  next.tipo_dia=formTouched.has("qaTipoDia")
    ? (form.tipoDia||null) : (form.tipoDia||n(old.tipo_dia)||null);
 }
 if(next.fecha_ultima_visita && next.fecha_asignacion && next.fecha_ultima_visita<next.fecha_asignacion)
   throw Error("La fecha de visita no puede ser anterior a la fecha de asignación.");
 return next;
}
function mergeSelectedRows(rows){
 const common=field=>{
  const values=[...new Set(rows.map(row=>n(row[field])))];
  return values.length===1?values[0]:"";
 };
 const states=[...new Set(rows.map(row=>state(row)))];
 const notes=rows.filter(row=>n(row.observaciones).trim())
  .map(row=>(row.manzanas?row.manzanas+": ":"")+String(row.observaciones).trim());
 return {
  estado:states.length===1?(rows[0].estado||"available"):"available",
  __mixed:states.length>1,
  fecha_asignacion:common("fecha_asignacion")||null,
  fecha_ultima_visita:common("fecha_ultima_visita")||null,
  asignado_a:common("asignado_a"),
  persona:common("persona"),
  franja_visita:common("franja_visita")||null,
  tipo_dia:common("tipo_dia")||null,
  observaciones:[...new Set(notes)].join(" | ").slice(0,3000)
 };
}
const valuesEqual=(a,b)=>["estado","fecha_asignacion","fecha_ultima_visita","asignado_a","persona","observaciones","franja_visita","tipo_dia"].every(k=>n(a[k])===n(b[k]));
async function review(){
 invalidate();
 if(!editable())throw Error("No tenés permiso para modificar territorios.");
 if(!selected.size&&!unifyPlans.size)throw Error("Elegí por lo menos un territorio, una parte o prepará manzanas para dejar en estado único.");
 const form={name:$("qaName").value.trim(),person:$("qaPerson").value.trim(),
  assignedDate:$("qaAssignedDate").value,visitDate:$("qaVisitDate").value,
  franja:$("qaFranja").value,tipoDia:$("qaTipoDia").value};
 const act=$("qaAction").value;
 if(act==="done" && (!form.visitDate || !form.person))
   throw Error("Para completar, indicá la fecha de visita y quién lo realizó.");
 const live=await freshRows();
 const all=new Map(live.territories.map(t=>[String(t.id),t]));
 const byTerr=new Map();
 live.parts.forEach(p=>{
  const id=String(p.territorio_id);
  if(!byTerr.has(id))byTerr.set(id,[]);
  byTerr.get(id).push(p);
 });
 const groups=[];
 for(const [key,idString] of [...selected].map(k=>[k,k.split(":")[1]])){
   let tid,selectedPart=null,isNewSplit=key.startsWith("n:");
   if(key.startsWith("p:")){
     selectedPart=live.parts.find(p=>String(p.id)===idString);
     if(!selectedPart)throw Error("Una parte seleccionada ya no existe. Actualizá la lista.");
     tid=String(selectedPart.territorio_id);
   }else tid=idString;
   const territory=all.get(tid);
   if(!territory)throw Error("Un territorio seleccionado ya no existe.");
   const availableParts=(byTerr.get(tid)||[]).sort((a,b)=>a.orden-b.orden);
   if(isNewSplit){
     if(availableParts.length)throw Error("El territorio ya fue dividido. Actualizá la lista.");
     if(!splitSelections.has(tid))throw Error("La selección de manzanas se perdió. Volvé a elegirlas.");
   }
   if(key.startsWith("t:") && availableParts.length)throw Error("Un territorio pasó a estar dividido. Actualizá la lista.");
   if(key.startsWith("p:") && !availableParts.length)throw Error("La división de un territorio cambió. Actualizá la lista.");
   let group=groups.find(g=>String(g.t.id)===tid);
   if(!group){
     group={t:territory,originalParts:availableParts,changes:new Map(),newSplit:isNewSplit,splitManzanas:isNewSplit?splitSelections.get(tid):null};
     groups.push(group);
   }
   const old=selectedPart||territory;
   if(hasLock(territory.id))throw Error("Otro usuario está editando el territorio "+territory.numero+".");
   const updated=resolveNew(old,act,form);
   if(!valuesEqual(updated,old))group.changes.set(key,{key,old,next:updated});
 }
 for(const [tid,letters] of unifyPlans){
   const territory=all.get(String(tid));
   if(!territory)throw Error("El territorio seleccionado para unificar ya no existe. Actualizá la lista.");
   if(groups.some(g=>String(g.t.id)===String(tid)))
     throw Error("No combines una operación normal y una unificación en el mismo territorio. Quitá una de las dos selecciones.");
   const availableParts=(byTerr.get(String(tid))||[]).slice().sort((a,b)=>a.orden-b.orden);
   if(!availableParts.length)throw Error("El territorio "+territory.numero+" ya no está dividido. Actualizá la lista.");
   if(hasLock(territory.id))throw Error("Otro usuario está editando el territorio "+territory.numero+".");
   const owners=new Map();
   for(const part of availableParts){
     const labels=expandManzanas(part.manzanas);
     if(!labels)throw Error("No se pudieron leer las manzanas del territorio "+territory.numero+".");
     for(const letter of labels){
       if(!owners.has(letter))owners.set(letter,[]);
       owners.get(letter).push(part);
     }
   }
   const expected=manzanaLabels(territory);
   if(expected.some(letter=>(owners.get(letter)||[]).length!==1))
     throw Error("La división del territorio "+territory.numero+" tiene manzanas faltantes o repetidas. Actualizá el panel antes de unificar.");
   const sourceMap=new Map();
   for(const letter of letters){
     const hits=owners.get(letter)||[];
     if(hits.length!==1)throw Error("La manzana "+letter+" del territorio "+territory.numero+" no pertenece a una única parte.");
     sourceMap.set(String(hits[0].id),hits[0]);
   }
   if(sourceMap.size<2)
     throw Error("Las manzanas elegidas ya pertenecen a una misma parte. Seleccioná manzanas de dos o más partes para unificarlas.");
   const old=mergeSelectedRows([...sourceMap.values()]);
   const next=resolveNew(old,act,form);
   const key="u:"+tid;
   groups.push({t:territory,originalParts:availableParts,changes:new Map([[key,{key,old,next}]]),unifyManzanas:letters.slice()});
 }
 const active=groups.filter(g=>g.changes.size>0);
 if(!active.length)throw Error("No hay cambios nuevos para guardar.");
 planned=active;
 const rows=$("qaPreviewRows");rows.replaceChildren();
 let count=0;
 for(const g of active){
   for(const ch of g.changes.values()){
     count++;
     const target=ch.key.startsWith("u:")?"manzanas "+(g.unifyManzanas||[]).join(", ")+" unificadas":
       ch.key.startsWith("p:")?"parte "+ch.old.orden+" ("+ch.old.manzanas+")":
       ch.key.startsWith("n:")?"manzanas "+(g.splitManzanas||[]).join(", "):"territorio completo";
     const before=ch.old.__mixed?"Estados distintos":(statusLabels[state(ch.old)]||ch.old.estado);
     const info="Territorio "+g.t.numero+" · "+target+
      " | "+before+" → "+statusLabels[ch.next.estado]+
      " | Asignado a: "+(ch.next.asignado_a||"—")+
      " | Fecha de asignación: "+formatDate(ch.next.fecha_asignacion)+
      " | Visita: "+formatDate(ch.next.fecha_ultima_visita)+
      " | Realizado por: "+(ch.next.persona||"—")+
      " | Momento: "+(ch.next.franja_visita==="manana"?"Mañana":ch.next.franja_visita==="tarde"?"Tarde":"Sin definir")+
      " | Día: "+(ch.next.tipo_dia==="semana"?"Entre semana":ch.next.tipo_dia==="fin_de_semana"?"Fin de semana":"Sin definir");
     rows.appendChild(make("div","qaPreviewLine",info));
   }
 }
 $("qaPreview").hidden=false;
 $("qaSave").disabled=false;
 message("Revisá "+count+" cambio(s) en "+active.length+" territorio(s) antes de confirmar.");
}
function partsSnapshot(list){
 return list.map(p=>({id:Number(p.id),version:Number(p.version)})).sort((a,b)=>a.id-b.id);
}
async function assertUnchanged(group){
 const tRes=await db.from("territorios").select("id,updated_at").eq("id",group.t.id).single();
 if(tRes.error || !tRes.data || n(tRes.data.updated_at)!==n(group.t.updated_at))
   throw Error("El territorio "+group.t.numero+" fue modificado por otra persona. Revisá nuevamente.");
 const pRes=await db.from("territorio_partes").select("id,version").eq("territorio_id",group.t.id).order("id");
 if(pRes.error)throw pRes.error;
 if(JSON.stringify(partsSnapshot(pRes.data||[]))!==JSON.stringify(partsSnapshot(group.originalParts)))
   throw Error("Las partes del territorio "+group.t.numero+" cambiaron. Revisá nuevamente.");
 if(hasLock(group.t.id))throw Error("Otro usuario está editando el territorio "+group.t.numero+".");
}
async function writeGroup(group,session){
 await assertUnchanged(group);
 if(group.unifyManzanas){
   const changed=[...group.changes.values()][0].next;
   const chosen=new Set(group.unifyManzanas);
   const expected=manzanaLabels(group.t);
   const complete=expected.length===chosen.size&&expected.every(letter=>chosen.has(letter));
   if(complete){
     const response=await fetch("https://pmogqedfxspyudezyvwd.supabase.co/functions/v1/smooth-endpoint",{
       method:"POST",
       headers:{"Content-Type":"application/json","Authorization":"Bearer "+session.access_token},
       body:JSON.stringify({
         accion:"actualizar_territorio",id:group.t.id,numero:group.t.numero,manzanas:group.t.manzanas,
         estado:changed.estado,fecha_asignacion:changed.fecha_asignacion||null,
         fecha_ultima_visita:changed.fecha_ultima_visita||null,asignado_a:changed.asignado_a||"",
         persona:changed.persona||"",observaciones:changed.observaciones||"",
         franja_visita:changed.franja_visita||null,tipo_dia:changed.tipo_dia||null
       })
     });
     const body=await response.json().catch(()=>({}));
     if(!response.ok||!body.ok)throw Error(body.mensaje||body.error||"No se pudo actualizar el territorio "+group.t.numero+".");
     const {error}=await db.rpc("guardar_territorio_partes",{
       p_territorio_id:Number(group.t.id),p_expected:partsSnapshot(group.originalParts),p_partes:[]
     });
     if(error)throw error;
   }else{
     const nextParts=[];
     for(const part of group.originalParts){
       const labels=expandManzanas(part.manzanas);
       if(!labels)throw Error("No se pudieron leer las manzanas de la parte "+part.manzanas+".");
       const remaining=labels.filter(letter=>!chosen.has(letter));
       if(remaining.length){
         nextParts.push({
           id:part.id,manzanas:remaining.join(","),estado:part.estado,
           fecha_asignacion:part.fecha_asignacion||null,fecha_ultima_visita:part.fecha_ultima_visita||null,
           asignado_a:part.asignado_a||"",persona:part.persona||"",observaciones:part.observaciones||"",
           franja_visita:part.franja_visita||null,tipo_dia:part.tipo_dia||null
         });
       }
     }
     nextParts.push({
       id:null,manzanas:expected.filter(letter=>chosen.has(letter)).join(","),
       estado:changed.estado,fecha_asignacion:changed.fecha_asignacion||null,
       fecha_ultima_visita:changed.fecha_ultima_visita||null,asignado_a:changed.asignado_a||"",
       persona:changed.persona||"",observaciones:changed.observaciones||"",
       franja_visita:changed.franja_visita||null,tipo_dia:changed.tipo_dia||null
     });
     const {error}=await db.rpc("guardar_territorio_partes",{
       p_territorio_id:Number(group.t.id),p_expected:partsSnapshot(group.originalParts),p_partes:nextParts
     });
     if(error)throw error;
   }
   return;
 }
 if(group.originalParts.length || group.newSplit){
   const updated=group.newSplit ? (()=>{
     const alphabet="ABCDEFGHIJKLMNÑOPQRSTUVWXYZ";
     const count=Math.max(1,Math.min(27,Number(group.t.manzanas)||1));
     const all=[...alphabet].slice(0,count);
     const chosen=(group.splitManzanas||[]).slice();
     const remainder=all.filter(letter=>!chosen.includes(letter));
     const changed=[...group.changes.values()][0].next;
     const base={estado:group.t.estado||"available",fecha_asignacion:group.t.fecha_asignacion||null,fecha_ultima_visita:group.t.fecha_ultima_visita||null,asignado_a:group.t.asignado_a||"",persona:group.t.persona||"",observaciones:group.t.observaciones||"",franja_visita:group.t.franja_visita||null,tipo_dia:group.t.tipo_dia||null};
     return [
       {id:null,manzanas:chosen.join(","),estado:changed.estado,fecha_asignacion:changed.fecha_asignacion||null,fecha_ultima_visita:changed.fecha_ultima_visita||null,asignado_a:changed.asignado_a||"",persona:changed.persona||"",observaciones:changed.observaciones||"",franja_visita:changed.franja_visita||null,tipo_dia:changed.tipo_dia||null},
       {id:null,manzanas:remainder.join(","),...base}
     ];
   })() : group.originalParts.map(p=>{
     const change=group.changes.get("p:"+p.id);
     const row=change?change.next:p;
     return {id:p.id,manzanas:p.manzanas,estado:row.estado,
       fecha_asignacion:row.fecha_asignacion||null,fecha_ultima_visita:row.fecha_ultima_visita||null,
       asignado_a:row.asignado_a||"",persona:row.persona||"",observaciones:row.observaciones||"",
       franja_visita:row.franja_visita||null,tipo_dia:row.tipo_dia||null};
   });
   const {error}=await db.rpc("guardar_territorio_partes",{
     p_territorio_id:Number(group.t.id),p_expected:partsSnapshot(group.originalParts),p_partes:updated
   });
   if(error)throw error;
 }else{
   const changed=[...group.changes.values()][0].next;
   const res=await fetch("https://pmogqedfxspyudezyvwd.supabase.co/functions/v1/smooth-endpoint",{
     method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+session.access_token},
     body:JSON.stringify({
       accion:"actualizar_territorio",id:group.t.id,numero:group.t.numero,manzanas:group.t.manzanas,
       estado:changed.estado,fecha_asignacion:changed.fecha_asignacion||null,
       fecha_ultima_visita:changed.fecha_ultima_visita||null,
       asignado_a:changed.asignado_a||"",persona:changed.persona||"",
       observaciones:changed.observaciones||"",
       franja_visita:changed.franja_visita||null,tipo_dia:changed.tipo_dia||null
     })
   });
   const body=await res.json().catch(()=>({}));
   if(!res.ok || !body.ok)throw Error(body.mensaje||body.error||"No se pudo guardar el territorio "+group.t.numero+".");
 }
}
async function save(){
 if(!planned || busy || !editable())return;
 const num=[...planned].reduce((a,g)=>a+g.changes.size,0);
 if(!confirm("¿Confirmás "+num+" cambio(s) en "+planned.length+" territorio(s)? Los cambios reales quedarán registrados en Supabase."))return;
 busy=true;$("qaSave").disabled=true;$("qaReview").disabled=true;$("qaRefresh").disabled=true;
 const totalGroups=planned.length;
 let completed=0,failed=null;
 try{
   const s=await db.auth.getSession();
   const session=s.data && s.data.session;
   if(!session)throw Error("La sesión venció. Volvé a iniciar sesión.");
   for(const group of planned){
     message("Guardando territorio "+group.t.numero+"...");
     try{await writeGroup(group,session);completed++;}catch(err){failed=err;break;}
   }
 }catch(err){failed=err;}
 try{await loadTerritories();}catch(err){console.warn("No se pudo actualizar la lista:",err);}
 planned=null;$("qaPreview").hidden=true;
 try{const r=await freshRows();territories=r.territories;parts=r.parts;selected.clear();splitDrafts.clear();splitSelections.clear();unifyDrafts.clear();unifyPlans.clear();formTouched.clear();syncFieldsFromSelection();renderList();}
 catch(err){console.warn("No se pudo actualizar el panel",err);}
 if(failed)message("Se guardaron "+completed+" de "+totalGroups+" territorios seleccionados. Se detuvo la operación: "+(failed.message||failed)+". Revisá los cambios antes de intentar nuevamente.",true);
 else message("Se guardaron "+completed+" territorio(s) correctamente. El mapa y los historiales se actualizaron.");
 busy=false;$("qaReview").disabled=false;$("qaRefresh").disabled=false;
}
function formChanged(id){if(id)formTouched.add(id);invalidate();}
for(const id of ["qaAction","qaName","qaPerson","qaAssignedDate","qaVisitDate","qaFranja","qaTipoDia"]){
  $(id).addEventListener("input",()=>formChanged(id));
  $(id).addEventListener("change",()=>formChanged(id));
}
$("qaAction").addEventListener("change",()=>{
 const op=$("qaAction").value;
 $("qaHelp").textContent=op==="assigned"
  ?"Al asignar podés registrar el momento de visita y el tipo de día. La fecha de visita y «Realizado por» anteriores se limpian; las observaciones se conservan."
  :op==="done"
  ?"Al completar, ingresá la fecha real de visita y quién lo realizó. Podés confirmar o corregir el momento y el tipo de día."
  :"Al dejar disponible se borran automáticamente el responsable, las fechas, quién lo realizó, el momento, el tipo de día y las observaciones. El territorio queda limpio para una nueva asignación.";
});
$("qaSearch").addEventListener("input",renderList);
$("qaCopyName").onclick=()=>{$("qaPerson").value=$("qaName").value;formTouched.add("qaPerson");invalidate();};
$("qaCopyDate").onclick=()=>{$("qaVisitDate").value=$("qaAssignedDate").value;formTouched.add("qaVisitDate");invalidate();};
for(const button of mask.querySelectorAll("[data-clear]")){
 button.onclick=()=>{const field=$(button.dataset.clear);field.value="";formTouched.add(button.dataset.clear);invalidate();field.focus();};
}
$("qaReview").onclick=async()=>{
 try{message("Verificando territorios...");await review();}catch(err){message(err.message||String(err),true);}
};
$("qaSave").onclick=save;
$("qaRefresh").onclick=async()=>{try{await refresh();}catch(err){message(err.message||String(err),true);}};
$("qaClose").onclick=()=>{if(!busy)mask.hidden=true;};
mask.addEventListener("click",event=>{if(event.target===mask && !busy)mask.hidden=true;});
document.addEventListener("keydown",event=>{if(event.key==="Escape" && !busy)mask.hidden=true;});
openButton.onclick=async()=>{
 if(!editable()){alert("Necesitás iniciar sesión como administrador o usuario.");return;}
 const editor=document.getElementById("panel");
 if(editor && editor.classList.contains("show")){alert("Cerrá el editor del territorio antes de utilizar la asignación rápida.");return;}
 mask.hidden=false;
 try{await refresh();$("qaSearch").focus();}catch(err){message(err.message||String(err),true);}
};
})();