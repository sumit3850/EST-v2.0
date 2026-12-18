/* ── MY WEEK, VECTOR SECTIONS IN SAVED, EARLY-WARNING BADGE (preview) ──────
   The worker's own weekly summary (this week / last week) per vector section, a
   vector chip row that filters the Saved folder, and an early-warning badge for
   the worker's area read from ews_alerts (written by the dashboard). */
const EST_DONE_LOG='est_done_log', EST_EWS_KEY='est_ews';
const _EST_VEC_LABEL={aedes:'Aedes',anopheles:'Anopheles',culex:'Culex',other:'Other'};
function _estSurveyVec(s){
  if(s.appType==='larval'||s._manType==='larval'||s._t==='larval'||s._t==='mlarval'){const t=s.larvalType||'';if(t==='aedes')return 'aedes';const ds=s.dipSites||[];if(t==='ancx'||ds.length){const g=ds.map(d=>d.genus||'mixed');return g.length&&g.every(x=>x==='culex')?'culex':'anopheles';}return (parseFloat(s.housesExamined)||(s.houses||[]).length)>0?'aedes':'anopheles';}
  const sp=s.speciesBreakdown||[];const n=g=>sp.filter(x=>(x.genus||'').toUpperCase()===g).reduce((a,x)=>a+(+x.indoor||0)+(+x.outdoor||0),0);const an=n('ANOPHELES'),cx=n('CULEX')+(+s.totCulex||0)*(sp.length?0:1),oth=sp.filter(x=>!/ANOPHELES|CULEX|AEDES/.test((x.genus||'').toUpperCase())).reduce((a,x)=>a+(+x.indoor||0)+(+x.outdoor||0),0);
  if(an>0||(parseFloat(s.totNonCulex)||0)>0&&!sp.length)return 'anopheles';if(cx>0&&!oth)return 'culex';if(oth>0)return 'other';return 'culex';
}
function _estDoneLog(){return _estJ(EST_DONE_LOG);}
function _estLogDone(entry){const l=_estDoneLog();l.push(Object.assign({at:new Date().toISOString()},entry));_estJset(EST_DONE_LOG,l.slice(-300));}
let _estWeekOff=0;
window.estMyWeekShift=function(o){_estWeekOff=o;_estRenderMyWeek();};
function _estWeekBounds(off){const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-((d.getDay()+6)%7)-7*(off||0));return {from:d,to:new Date(d.getTime()+7*864e5-1)};}
function _estMyWeekData(off){
  const {from,to}=_estWeekBounds(off);const me=((window._estUser&&window._estUser.username)||'').toLowerCase();
  const all=[].concat(_estJ(L_SAVED).map(s=>Object.assign({},s,{_t:'larval'})),_estJ(A_SAVED).map(s=>Object.assign({},s,{_t:'adult'})),_estJ(MAN_L_SAVED).map(s=>Object.assign({},s,{_t:'mlarval'})),_estJ(MAN_A_SAVED).map(s=>Object.assign({},s,{_t:'madult'})));
  const inW=s=>{const p=String(s.date||'').split('-');const d=p.length===3&&p[2].length===4?new Date(+p[2],+p[1]-1,+p[0]):new Date(s.date);return d>=from&&d<=to;};
  const mine=all.filter(s=>inW(s)&&(!me||String(s.savedBy||'').toLowerCase()===me||!s.savedBy));
  const by={};['aedes','anopheles','culex','other'].forEach(v=>by[v]={surveys:0,houses:0,posH:0,cont:0,posC:0,sites:0,posS:0,acc:[],irr:0});
  mine.forEach(s=>{const v=_estSurveyVec(s);const o=by[v];o.surveys++;const hs=s.houses||[];o.houses+=hs.length||(parseInt(s.housesExamined)||0);o.posH+=hs.length?hs.filter(h=>h.housePositive||(+h.positive||0)>0).length:(parseInt(s.housePositive)||0);o.cont+=hs.length?hs.reduce((a,h)=>a+(+h.containers||0),0):(parseInt(s.totalContainers)||0);o.posC+=hs.length?hs.reduce((a,h)=>a+(+h.positive||0),0):(parseInt(s.totalPositive)||0);const ds=s.dipSites||[];o.sites+=ds.length;o.posS+=ds.filter(d=>(+d.larvae||0)+(+d.pupae||0)>0).length;hs.concat(ds).forEach(h=>{const a=+h.gpsAccuracy;if(a)o.acc.push(a);});o.irr+=(s.irregular||[]).length;});
  const log=_estDoneLog().filter(e=>{const d=new Date(e.at);return d>=from&&d<=to;});
  const caseOn=log.filter(e=>e.kind==='case'&&e.onTime).length,caseLate=log.filter(e=>e.kind==='case'&&!e.onTime).length;
  const fuDone=log.filter(e=>e.kind==='followup').length;const fuDue=_estJ(EST_FU_KEY).filter(f=>{const d=new Date(f.due_at);return d>=from&&d<=to;}).length+log.filter(e=>e.kind==='followup'&&e.dueAt&&new Date(e.dueAt)>=from&&new Date(e.dueAt)<=to).length;
  const traps=(typeof _estTrapReads==='function'?_estTrapReads():[]).filter(r=>{const d=new Date((r.read_date||r.trap_date||'')+'T00:00:00');return d>=from&&d<=to;});
  const tot=Object.values(by).reduce((a,o)=>{a.surveys+=o.surveys;a.houses+=o.houses;a.posH+=o.posH;a.cont+=o.cont;a.posC+=o.posC;a.sites+=o.sites;a.posS+=o.posS;a.acc=a.acc.concat(o.acc);a.irr+=o.irr;return a;},{surveys:0,houses:0,posH:0,cont:0,posC:0,sites:0,posS:0,acc:[],irr:0});
  return {from,to,by,tot,traps:traps.length,caseOn,caseLate,fuDone,fuDue,accMean:tot.acc.length?tot.acc.reduce((a,b)=>a+b,0)/tot.acc.length:null};
}
function _estRenderMyWeek(){
  const host=document.getElementById('est-myweek');const line=document.getElementById('est-myweek-line');
  const d=_estMyWeekData(_estWeekOff);const lab=d.from.toLocaleDateString('en-IN',{day:'numeric',month:'short'})+' – '+d.to.toLocaleDateString('en-IN',{day:'numeric',month:'short'});
  if(line)line.textContent=(()=>{const t=_estMyWeekData(0);return 'This week: '+t.tot.surveys+' survey'+(t.tot.surveys===1?'':'s')+' · '+t.tot.posH+' positive house'+(t.tot.posH===1?'':'s')+(t.tot.sites?' · '+t.tot.posS+' of '+t.tot.sites+' sites positive':'');})();
  if(!host)return;
  const chip=(o,txt)=>'<button class="sdf-chip'+(_estWeekOff===o?' active':'')+'" onclick="estMyWeekShift('+o+')">'+txt+'</button>';
  const row=(l,o)=>o.surveys?'<tr><td style="font-weight:700;color:var(--os);padding:4px 6px 4px 0;">'+l+'</td><td style="padding:4px 6px;text-align:right;">'+o.surveys+'</td><td style="padding:4px 6px;text-align:right;">'+(l==='Aedes'?o.houses+' / <b style="color:#e53935">'+o.posH+'</b>':o.sites+' / <b style="color:#e53935">'+o.posS+'</b>')+'</td><td style="padding:4px 6px;text-align:right;">'+(l==='Aedes'?o.cont+' / <b style="color:#e53935">'+o.posC+'</b>':'—')+'</td></tr>':'';
  host.innerHTML='<div class="sdf" style="background:var(--sfc);border:1px solid var(--olv);border-radius:var(--rmd);padding:10px 11px;">'
    +'<div class="sdf-top"><span class="sdf-ttl">My week · '+lab+'</span><div class="sdf-chips" style="padding:0">'+chip(0,'This week')+chip(1,'Last week')+'</div></div>'
    +'<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:8px 0;">'+[['Surveys',d.tot.surveys],['Houses',d.tot.houses],['Positive',d.tot.posH],['Sites',d.tot.sites]].map(([l,v])=>'<div style="background:var(--sf);border:1px solid var(--olv);border-radius:var(--rsm);padding:6px 4px;text-align:center;"><div style="font-size:9px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--osv);">'+l+'</div><div style="font-family:var(--mono);font-size:16px;font-weight:700;color:var(--os);">'+v+'</div></div>').join('')+'</div>'
    +'<table style="width:100%;border-collapse:collapse;font-size:11px;color:var(--os);"><thead><tr style="font-size:9px;text-transform:uppercase;letter-spacing:.05em;color:var(--osv);"><th style="text-align:left;padding:2px 0;">Section</th><th style="text-align:right;padding:2px 6px;">Surveys</th><th style="text-align:right;padding:2px 6px;">Houses·sites / +ve</th><th style="text-align:right;padding:2px 6px;">Containers / +ve</th></tr></thead><tbody>'+row('Aedes',d.by.aedes)+row('Anopheles',d.by.anopheles)+row('Culex',d.by.culex)+row('Other',d.by.other)+(d.tot.surveys?'':'<tr><td colspan="4" style="padding:6px 0;color:var(--osv);">No surveys saved in this week.</td></tr>')+'</tbody></table>'
    +'<div style="font-size:11px;color:var(--osv);margin-top:6px;line-height:1.5;">Case responses on time / late: <b style="color:var(--os)">'+d.caseOn+' / '+d.caseLate+'</b> · follow-ups done / due: <b style="color:var(--os)">'+d.fuDone+' / '+d.fuDue+'</b> · trap readings: <b style="color:var(--os)">'+d.traps+'</b>'+(typeof _estOviStats==='function'?(()=>{const o=_estOviStats(d.from,d.to);return o.set?' · ovitraps set '+o.set+', recovered '+o.recovered+', lost/damaged/dry '+(o.lost+o.damaged+o.dry)+', positive '+o.positive+' · OI '+(o.oi==null?'—':(o.oi*100).toFixed(0)+'%')+' · '+(o.density==null?'—':o.density.toFixed(1))+' eggs/positive trap':'';})():'')+' · GPS ±'+(d.accMean==null?'—':Math.round(d.accMean)+' m')+' · irregular warnings saved past: <b style="color:'+(d.tot.irr?'#e65100':'var(--os)')+'">'+d.tot.irr+'</b></div></div>';
}
/* vector chips in Saved: filter the folder by section */
let _estVecFilter='all';
window.estSavedVec=function(v){_estVecFilter=v;document.querySelectorAll('#est-vec-chips .sdf-chip').forEach(b=>b.classList.toggle('active',b.dataset.v===v));try{renderSaved();}catch(e){}};
function _estVecPass(s){return _estVecFilter==='all'||_estSurveyVec(s)===_estVecFilter;}
/* early-warning badge: alert / watch cells near the phone, else in the worker's localities */
async function _estPullEws(){
  if(!navigator.onLine||!window._estUser)return;
  try{const r=await fetch(SB_URL+'/rest/v1/ews_alerts?select=*&order=score.desc&limit=300',{headers:_sbH()});if(!r.ok)return;const rows=await r.json();if(Array.isArray(rows)){_estJset(EST_EWS_KEY,rows);_estRenderEws();}}catch(e){}
}
function _estEwsNear(){
  const rows=_estJ(EST_EWS_KEY).filter(r=>Date.now()-new Date(r.computed_at||0)<8*864e5);const here=_estHere();
  if(here){const near=rows.map(r=>Object.assign({},r,{_d:r.lat&&r.lng?_estDistM(here.lat,here.lng,+r.lat,+r.lng):1e9})).filter(r=>r._d<=2000).sort((a,b)=>a._d-b._d);if(near.length)return {rows:near,how:'within 2 km of you'};}
  const my=new Set();const since=Date.now()-30*864e5;[].concat(_estJ(L_SAVED),_estJ(A_SAVED)).forEach(s=>{if(s.savedAt&&new Date(s.savedAt)>=since&&s.location)my.add(String(s.location).trim().toLowerCase());});
  const mine=rows.filter(r=>my.has(String(r.locality||'').trim().toLowerCase()));if(mine.length)return {rows:mine,how:'in the places you surveyed this month'};
  const dist=new Set();[].concat(_estJ(L_SAVED),_estJ(A_SAVED)).forEach(s=>{if(s.district)dist.add(s.district);});const inD=rows.filter(r=>dist.has(r.district));return {rows:inD,how:inD.length?'in your district':''};
}
function _estRenderEws(){
  const n=_estEwsNear();const alert=n.rows.filter(r=>r.level==='alert').length,watch=n.rows.length-alert;
  const badge=document.getElementById('est-ews-badge');if(badge){badge.style.display=n.rows.length?'block':'none';badge.innerHTML=n.rows.length?'<span style="color:'+(alert?'#ef5350':'#ffb74d')+';font-weight:700;">Early warning '+n.how+':</span> '+(alert?alert+' alert':'')+(alert&&watch?' · ':'')+(watch?watch+' watch':''):'';}
  const list=document.getElementById('cb-ews');if(list)list.innerHTML=n.rows.length?'<div style="font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--osv);margin:4px 0 8px;">Early warning '+n.how+'</div>'+n.rows.slice(0,8).map(r=>'<div class="saved-item" style="border-left:3px solid '+(r.level==='alert'?'#ef5350':'#ffb74d')+';margin-bottom:6px;"><div class="sit-info" style="padding:2px 0"><div class="sit-headline"><span style="font-size:9px;background:'+(r.level==='alert'?'rgba(239,83,80,.15);color:#c62828':'rgba(255,152,0,.18);color:#e65100')+';padding:1px 6px;border-radius:8px;font-weight:700;flex-shrink:0;">'+(r.level==='alert'?'ALERT':'WATCH')+' · '+_estEsc((_EST_VEC_LABEL[r.vector]||r.vector).toUpperCase())+'</span><div class="sit-title">'+_estEsc(r.locality||'')+' · score '+r.score+'</div></div><div class="sit-meta">'+_estEsc(r.district||'')+(r._d!=null&&r._d<1e9?' · '+(r._d<1000?Math.round(r._d)+' m':(r._d/1000).toFixed(1)+' km')+' away':'')+(r.positivity!=null?' · '+Math.round(r.positivity*100)+'% positive of '+(r.n||0):'')+(r.cases?' · '+r.cases+' case'+(r.cases===1?'':'s')+' nearby':'')+' · '+new Date(r.computed_at).toLocaleDateString('en-IN',{day:'numeric',month:'short'})+'</div></div></div>').join('')+'<div style="height:10px"></div>':'';
}
document.addEventListener('DOMContentLoaded',()=>{
  const _sdp=window._savedDatePass;if(typeof _sdp==='function')window._savedDatePass=function(s){return _sdp.apply(this,arguments)&&_estVecPass(s);};
  const _ss3=window.showScreen;window.showScreen=function(id){const r=_ss3.apply(this,arguments);try{if(id==='saved'||id==='dash'||id==='casebased'){_estRenderMyWeek();_estRenderEws();}if(id==='dash')_estPullEws();}catch(e){}return r;};
  const _rt=window._estRenderTasks;if(typeof _rt==='function')window._estRenderTasks=function(){const r=_rt.apply(this,arguments);try{_estRenderMyWeek();_estRenderEws();}catch(e){}return r;};
  const _pm=window._estPullMaster;if(typeof _pm==='function')window._estPullMaster=async function(force){const r=await _pm.apply(this,arguments);try{if(force||!window._estEwsAt||Date.now()-window._estEwsAt>600000){window._estEwsAt=Date.now();await _estPullEws();}}catch(e){}return r;};
  const _cas=window._estCaseAfterSave;if(typeof _cas==='function')window._estCaseAfterSave=function(s){try{if(s&&s.taskId){const t=_estTasks().find(x=>String(x.id)===String(s.taskId));if(t)_estLogDone({kind:'case',taskId:t.id,dueAt:t.due_at,onTime:Date.now()<=new Date(t.due_at).getTime(),vector:t.case&&t.case.disease?({dengue:'aedes',chikungunya:'aedes',malaria:'anopheles',filaria:'culex',je:'culex'})[t.case.disease]||'other':'other'});}}catch(e){}return _cas.apply(this,arguments);};
  const _sas=window._estSectionsAfterSave;if(typeof _sas==='function')window._estSectionsAfterSave=function(s){const before=_estFollowups().map(f=>String(f.id||f.local_id));const r=_sas.apply(this,arguments);try{const after=new Set(_estFollowups().map(f=>String(f.id||f.local_id)));const openBefore=_estJ(EST_FU_KEY);before.forEach(k=>{if(!after.has(k)){const f=openBefore.find(x=>String(x.id||x.local_id)===k)||{};if(!_estDoneLog().some(e=>e.kind==='followup'&&e.key===k))_estLogDone({kind:'followup',key:k,dueAt:f.due_at||null,vector:f.vector||'aedes'});}});}catch(e){}return r;};
  try{_estRenderMyWeek();_estRenderEws();}catch(e){}
});
