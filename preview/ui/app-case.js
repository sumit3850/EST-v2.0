/* ── CASE RESPONSE (preview) ─────────────────────────────────────────────
   Tasks created on the dashboard ("Survey around case, within 48 h") reach the
   worker they are assigned to: shown on Home and in Saved with a mini map of the
   response circle. Opening one starts a normal Aedes larval survey linked to the
   case; the first house logged is the case house and its GPS becomes the case's
   exact point. Saving the survey closes the task and syncs it (queued while
   offline, retried every minute). Tables: cases, response_tasks (schema v12). */
const EST_TASKS_KEY='est_tasks', EST_CASE_QUEUE='est_case_queue';
function _estTasks(){try{return JSON.parse(localStorage.getItem(EST_TASKS_KEY)||'[]');}catch(e){return [];}}
function _estCaseQueue(){try{return JSON.parse(localStorage.getItem(EST_CASE_QUEUE)||'[]');}catch(e){return [];}}
const _EST_DISEASE={dengue:'Dengue',malaria:'Malaria',chikungunya:'Chikungunya',other:'Other'};
/* pull this login's open tasks (at most every 5 min unless forced) */
async function _estPullTasks(force){
  if(!navigator.onLine||!window._estUser||!window._estUser.username)return;
  if(!force&&window._estTasksAt&&Date.now()-window._estTasksAt<300000)return;
  window._estTasksAt=Date.now();
  const u=window._estUser.username;
  try{
    const r=await fetch(SB_URL+'/rest/v1/response_tasks?select=*&assigned_to=ilike.'+encodeURIComponent(u)+'&status=eq.pending&order=due_at.asc&limit=100',{headers:_sbH()});
    if(!r.ok)return;
    const rows=await r.json();if(!Array.isArray(rows))return;
    const ids=[...new Set(rows.map(t=>t.case_id).filter(Boolean))];let cs=[];
    if(ids.length){const r2=await fetch(SB_URL+'/rest/v1/cases?select=*&id=in.('+ids.map(encodeURIComponent).join(',')+')',{headers:_sbH()});if(r2.ok){const j=await r2.json();if(Array.isArray(j))cs=j;}
      try{const r3=await fetch(SB_URL+'/rest/v1/case_patient?select=case_id,patient_name,phone&case_id=in.('+ids.map(encodeURIComponent).join(',')+')',{headers:_sbH()});if(r3.ok){const pj=await r3.json();if(Array.isArray(pj))pj.forEach(p=>{const c=cs.find(x=>x.id===p.case_id);if(c){c.patient_name=c.patient_name||p.patient_name;c.phone=c.phone||p.phone;}});}}catch(e){}}
    const queued=new Set(_estCaseQueue().map(q=>String(q.taskId)));
    const list=rows.filter(t=>!queued.has(String(t.id))).map(t=>Object.assign({},t,{case:cs.find(c=>c.id===t.case_id)||null}));
    localStorage.setItem(EST_TASKS_KEY,JSON.stringify(list));
    _estRenderTasks();
  }catch(e){}
}
/* closes queued while offline or when the cloud was unreachable */
async function _estFlushCaseQueue(){
  if(!navigator.onLine)return;
  const q=_estCaseQueue();if(!q.length)return;
  const keep=[];
  for(const it of q){
    let ok=false;
    try{
      const by=(window._estUser&&window._estUser.username)||it.by||'';
      if(it.patch){const r0=await fetch(SB_URL+'/rest/v1/cases?id=eq.'+encodeURIComponent(it.caseId),{method:'PATCH',headers:Object.assign({},_sbH(),{'Prefer':'return=minimal'}),body:JSON.stringify(it.patch)});if(!r0.ok)keep.push(it);continue;}
      const r=await fetch(SB_URL+'/rest/v1/response_tasks?id=eq.'+encodeURIComponent(it.taskId),{method:'PATCH',headers:Object.assign({},_sbH(),{'Prefer':'return=minimal'}),body:JSON.stringify({status:'done',survey_id:String(it.surveyId),done_by:by,done_at:it.at})});
      ok=r.ok;
      if(ok&&it.caseId&&it.lat&&it.lng){
        const r2=await fetch(SB_URL+'/rest/v1/cases?id=eq.'+encodeURIComponent(it.caseId),{method:'PATCH',headers:Object.assign({},_sbH(),{'Prefer':'return=minimal'}),body:JSON.stringify({lat:it.lat,lng:it.lng,point_source:'house'})});
        if(!r2.ok)ok=false;
      }
    }catch(e){ok=false;}
    if(!ok)keep.push(it);
  }
  localStorage.setItem(EST_CASE_QUEUE,JSON.stringify(keep));
  if(keep.length<q.length)showToast('Case response synced ✓','check');
}
/* a saved larval survey that was started from a task closes it */
function _estCaseAfterSave(s){
  if(!s||!s.caseId||!s.taskId)return;
  const h=(s.houses||[]).find(x=>parseFloat(x.lat)&&parseFloat(x.lng));
  const q=_estCaseQueue();
  q.push({taskId:s.taskId,caseId:s.caseId,surveyId:s.id,lat:h?+parseFloat(h.lat).toFixed(6):null,lng:h?+parseFloat(h.lng).toFixed(6):null,at:new Date().toISOString(),by:s.savedBy||''});
  localStorage.setItem(EST_CASE_QUEUE,JSON.stringify(q));
  localStorage.setItem(EST_TASKS_KEY,JSON.stringify(_estTasks().filter(t=>String(t.id)!==String(s.taskId))));
  _estRenderTasks();
  showToast(h?'Case response recorded — the case point is '+(s.houses[0]&&s.houses[0].houseNo||'the first house')+' ✓':'Case response recorded ✓','check');
  _estFlushCaseQueue().catch(()=>{});
  try{document.getElementById('success-modal').classList.remove('open');}catch(e){}
  _estCaseActionOpen(s);
}
/* step 3: action taken, recorded after the survey and compiled on the dashboard */
let _estActionFor=null;
function _estCaseActionOpen(s){
  _estActionFor=s;const pre=String(s.caseAction||'').split(',').filter(Boolean);
  document.querySelectorAll('#ca-list input[type=checkbox]').forEach(cb=>{cb.checked=pre.includes(cb.value);});const n=document.getElementById('ca-notes');if(n)n.value='';
  const info=document.getElementById('ca-info');if(info)info.textContent=(s.location||'')+' · '+(s.houses||[]).length+' houses · '+(s.houses||[]).filter(h=>h.housePositive||(+h.positive||0)>0).length+' positive'+(s.caseRef?' · ref '+s.caseRef:'');
  showScreen('caseaction');
}
function _estCaseActionSave(){
  const s=_estActionFor;if(!s){goTo('saved');return;}
  const picked=[...document.querySelectorAll('#ca-list input[type=checkbox]:checked')].map(cb=>cb.value);const notes=((document.getElementById('ca-notes')||{}).value||'').trim();
  if(!picked.length){showToast('Tick at least one action (or "No action needed")','warn');return;}
  try{const arr=JSON.parse(localStorage.getItem(L_SAVED)||'[]');const i=arr.findIndex(x=>String(x.id)===String(s.id));if(i>=0){arr[i].caseAction=picked.join(',');arr[i].caseActionNotes=notes;localStorage.setItem(L_SAVED,JSON.stringify(arr));if(arr[i].sbSynced){arr[i].sbSynced=false;localStorage.setItem(L_SAVED,JSON.stringify(arr));}}}catch(e){}
  if(s.caseId){const q=_estCaseQueue();q.push({taskId:'',caseId:s.caseId,surveyId:String(s.id),patch:{action_taken:picked.join(','),action_notes:notes||null,action_at:new Date().toISOString()},at:new Date().toISOString(),by:(window._estUser&&window._estUser.username)||''});localStorage.setItem(EST_CASE_QUEUE,JSON.stringify(q));_estFlushCaseQueue().catch(()=>{});}
  _estActionFor=null;showToast('Action taken recorded ✓','check');try{sbSyncAll().catch(()=>{});}catch(e){}goTo('saved');
}
function _estDueText(t){
  const ms=new Date(t.due_at)-Date.now();if(isNaN(ms))return{txt:'',late:false};
  const h=Math.abs(ms)/3600e3;const f=h<1?Math.round(h*60)+' min':h<48?Math.round(h)+' h':Math.round(h/24)+' d';
  return ms<0?{txt:'Overdue by '+f,late:true}:{txt:'Due in '+f,late:false};
}
/* mini map: the response circle, the case point and this login's past houses nearby */
function _estTaskMap(t,dark){
  const c=t.case||{};const lat=parseFloat(c.lat),lng=parseFloat(c.lng);const R=+c.radius_m||400;
  const W=320,H=120;
  if(!lat||!lng)return '<div style="height:'+H+'px;display:flex;align-items:center;justify-content:center;border-radius:8px;background:'+(dark?'rgba(255,255,255,.06)':'var(--sfc)')+';font-size:11px;color:'+(dark?'rgba(255,255,255,.55)':'var(--osv)')+';text-align:center;padding:0 12px">No map point yet — the first house you log becomes the case point</div>';
  const degLat=R*1.5/111320,degLng=degLat/Math.cos(lat*Math.PI/180)*(W/H);
  const X=ln=>(ln-(lng-degLng))/(2*degLng)*W,Y=la=>H-(la-(lat-degLat))/(2*degLat)*H;const rpx=R/111320/(2*degLat)*H;
  let pts='';
  try{const mine=JSON.parse(localStorage.getItem(L_SAVED)||'[]');const key=String(c.locality||'').trim().toLowerCase();
    mine.filter(s=>String(s.location||'').trim().toLowerCase()===key).forEach(s=>(s.houses||[]).forEach(h=>{const a=parseFloat(h.lat),b=parseFloat(h.lng);if(a&&b&&Math.abs(a-lat)<degLat&&Math.abs(b-lng)<degLng)pts+='<circle cx="'+X(b).toFixed(1)+'" cy="'+Y(a).toFixed(1)+'" r="2.5" fill="'+(h.housePositive?'#ef5350':'#90a4ae')+'"/>';}));}catch(e){}
  return '<svg viewBox="0 0 '+W+' '+H+'" width="100%" height="'+H+'" style="display:block;border-radius:8px;background:'+(dark?'rgba(255,255,255,.06)':'#e8eef5')+'">'+pts+'<circle cx="'+(W/2)+'" cy="'+(H/2)+'" r="'+rpx.toFixed(1)+'" fill="#ff9800" fill-opacity=".14" stroke="#ff9800" stroke-width="2"/><circle cx="'+(W/2)+'" cy="'+(H/2)+'" r="5" fill="#ff9800" stroke="#fff" stroke-width="1.5"/><text x="8" y="'+(H-8)+'" font-size="10" fill="'+(dark?'rgba(255,255,255,.6)':'#546e7a')+'">'+R+' m around the case'+(c.point_source==='house'?' · case house':'')+'</text></svg>';
}
function _estTaskCard(t,dark){
  const c=t.case||{};const d=_estDueText(t);const dis=_EST_DISEASE[c.disease]||c.disease||'Case';
  const esc=v=>String(v==null?'':v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const sub=[c.district,c.address,c.case_ref?'Ref '+c.case_ref:''].filter(Boolean).map(esc).join(' · ');
  const dueCol=d.late?'#ef5350':(dark?'#ffb74d':'#e65100');
  if(dark)return '<div class="mod-card" style="background:rgba(255,152,0,.07);border-color:rgba(255,152,0,.45);">'
    +'<div class="mod-hdr"><div class="mod-icon" style="background:rgba(255,152,0,.15);"><svg width="26" height="26" viewBox="0 0 24 24" fill="#ff9800"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 0 1 0-5 2.5 2.5 0 0 1 0 5z"/></svg></div>'
    +'<div style="min-width:0"><div class="mod-name">Case response</div><div style="font-size:10px;color:'+dueCol+';text-transform:uppercase;letter-spacing:.06em;font-weight:700;">'+esc(dis)+' · '+esc(d.txt)+'</div></div></div>'
    +'<div class="mod-desc">'+esc(t.task||'Survey around case, within 48 h')+' — <b style="color:#fff">'+esc(c.locality||t.locality||'')+'</b>'+(sub?'<br><span style="font-size:11px;opacity:.8">'+sub+'</span>':'')+'</div>'
    +'<div style="margin:0 0 10px">'+_estTaskMap(t,true)+'</div>'
    +'<div class="mod-btns"><button class="mod-new" style="background:rgba(255,152,0,.18);border:1.5px solid rgba(255,152,0,.6);color:#ffb74d;" onclick="_estStartCaseSurvey(\''+esc(t.id)+'\')"><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm5 11h-4v4h-2v-4H7v-2h4V7h2v4h4v2z"/></svg>Start survey around case</button></div></div>';
  return '<div class="saved-item" style="border-left:3px solid #ff9800;margin-bottom:8px"><div class="sit-info" style="padding:2px 0"><div class="sit-headline"><span style="font-size:9px;background:rgba(255,152,0,.18);color:#e65100;padding:1px 6px;border-radius:8px;font-weight:700;flex-shrink:0;">CASE RESPONSE</span><div class="sit-title">'+esc(dis)+' · '+esc(c.locality||t.locality||'')+'</div></div>'
    +'<div class="sit-meta">'+esc(t.task||'Survey around case, within 48 h')+' · <b style="color:'+dueCol+'">'+esc(d.txt)+'</b>'+(sub?' · '+sub:'')+(c.case_date?' · onset / report '+esc(String(c.case_date).split('-').reverse().join('-')):'')+'</div>'
    +'<div style="font-size:11px;color:var(--osv);margin-top:4px;line-height:1.45;"><b style="color:var(--os)">Record:</b> GPS at the case house (log it first) · survey date · all houses within '+(c.radius_m||400)+' m · positive houses and containers · action taken</div>'
    +'<div style="margin:8px 0 6px">'+_estTaskMap(t,false)+'</div>'
    +'<button onclick="_estStartCaseSurvey(\''+esc(t.id)+'\')" style="width:100%;height:36px;background:rgba(255,152,0,.12);border:1.5px solid rgba(255,152,0,.6);border-radius:var(--rmd);font-size:12px;font-weight:700;color:#e65100;cursor:pointer;">Start survey around case</button></div></div>';
}
/* _estRenderTasks: see app-sections.js (Case based module card, task screen, Saved strip) */
/* start the Aedes larval survey for a task: date, district and locality are filled in, the survey carries the case link */
/* step 1: the case details (patient name, phone, exact location) — shown before the larval form */
let _estCaseOpen='';
function _estStartCaseSurvey(taskId){
  const t=_estTasks().find(x=>String(x.id)===String(taskId));if(!t){showToast('Task not found — pull to refresh','warn');return;}
  const c=t.case||{};_estCaseOpen=String(taskId);
  const g=(id,v)=>{const el=document.getElementById(id);if(el)el.value=v||'';};
  g('cd-name',c.patient_name);g('cd-phone',c.phone);g('cd-address',c.address);
  const info=document.getElementById('cd-info');if(info)info.innerHTML='<b style="color:#e65100">'+_estEsc(_EST_DISEASE[c.disease]||c.disease||'Case')+'</b> · '+_estEsc(c.locality||t.locality||'')+(c.district?', '+_estEsc(c.district):'')+(c.case_date?' · onset / report <b>'+_estEsc(String(c.case_date).split('-').reverse().join('-'))+'</b>':'')+(c.case_ref?' · ref '+_estEsc(c.case_ref):'')+' · circle '+(c.radius_m||400)+' m';
  const pt=document.getElementById('cd-point');if(pt)pt.textContent=c.lat&&c.lng?'Case point: '+(c.point_source==='house'?'case house (GPS)':c.point_source==='map'?'placed on the map':'centre of the locality')+' · '+(+c.lat).toFixed(5)+', '+(+c.lng).toFixed(5):'No map point yet';
  showScreen('casedetail');
}
function _estCaseUseGps(){const here=_estHere();if(!here){showToast('Waiting for a GPS fix — stand at the house and try again','warn');return;}const t=_estTasks().find(x=>String(x.id)===_estCaseOpen);if(!t||!t.case)return;t.case.lat=here.lat;t.case.lng=here.lng;t.case.point_source='house';t.case._pointDirty=true;const all=_estTasks().map(x=>String(x.id)===_estCaseOpen?t:x);localStorage.setItem(EST_TASKS_KEY,JSON.stringify(all));const pt=document.getElementById('cd-point');if(pt)pt.textContent='Case point: your GPS now ±'+(here.acc?Math.round(here.acc):'?')+' m · '+here.lat.toFixed(5)+', '+here.lng.toFixed(5);showToast('Case point set from your GPS ✓','check');}
function _estCaseDetailSave(startSurvey){
  const t=_estTasks().find(x=>String(x.id)===_estCaseOpen);if(!t){showToast('Task not found','warn');return;}const c=t.case||(t.case={});
  const v=id=>((document.getElementById(id)||{}).value||'').trim();const patch={patient_name:v('cd-name')||null,phone:v('cd-phone')||null,address:v('cd-address')||null};
  if(c._pointDirty){patch.lat=c.lat;patch.lng=c.lng;patch.point_source=c.point_source||'house';delete c._pointDirty;}
  Object.assign(c,patch);localStorage.setItem(EST_TASKS_KEY,JSON.stringify(_estTasks().map(x=>String(x.id)===_estCaseOpen?t:x)));
  if(c.id){const q=_estCaseQueue();q.push({taskId:'',caseId:c.id,surveyId:'',patch,at:new Date().toISOString(),by:(window._estUser&&window._estUser.username)||''});localStorage.setItem(EST_CASE_QUEUE,JSON.stringify(q));_estFlushCaseQueue().catch(()=>{});}
  showToast('Case details saved ✓','check');
  if(startSurvey)_estStartCaseSurveyNow(_estCaseOpen);
}
/* step 2: the larval survey around the case */
function _estStartCaseSurveyNow(taskId){
  const t=_estTasks().find(x=>String(x.id)===String(taskId));if(!t){showToast('Task not found — pull to refresh','warn');return;}
  const c=t.case||{};
  if(localStorage.getItem(L_DRAFT)&&!confirm('A larval draft is open. Replace it with the survey around this case?'))return;
  activeModule='larval';resetStateOnly('larval');clearDraft('larval');setLarvalType('aedes');
  lS.caseId=c.id||t.case_id||'';lS.caseRef=c.case_ref||'';lS.taskId=t.id;
  const dt=todayStr();lS.date=dt;lS.district=c.district||t.district||'';lS.location=c.locality||t.locality||'';
  const st=document.getElementById('l-state');if(st&&st.options.length<2)populateStates('l-state');
  lS.state=(st&&st.value)||'';
  const de=document.getElementById('l-date');if(de)de.value=dt;
  const lo=document.getElementById('l-location');if(lo)lo.value=lS.location;
  setTimeout(()=>{const di=document.getElementById('l-district');if(di){di.value=lS.district;if(di.value!==lS.district){const o=document.createElement('option');o.value=lS.district;o.textContent=lS.district;di.appendChild(o);di.value=lS.district;}}},80);
  buildLarvalMatrix();buildContainerMatrix();
  showScreen('larval-survey');
  setTimeout(()=>{getGPS('l');TrackRecorder.start();},400);
  showToast('Case response: log the case house first','check');
}
const _EST_CASE_ACTIONS={'':'Not yet','source_reduction':'Source reduction done','larvicide':'Larvicide applied','fogging':'Fogging / space spray requested','health_education':'Health education given','referred':'Referred to PHC / MO','none_needed':'No action needed'};
function _estCaseSetAction(v){lS.caseAction=v;try{saveDraft('larval');}catch(e){}_estCaseBanner();}
function _estCaseBanner(){
  const b=document.getElementById('est-case-banner');if(!b)return;
  if(!lS.caseId){b.style.display='none';b.innerHTML='';return;}
  const t=_estTasks().find(x=>String(x.id)===String(lS.taskId));const c=(t&&t.case)||{};
  const hs=lS.houses||[];const n=hs.length;const first=hs[0];const gps=!!(first&&parseFloat(first.lat)&&parseFloat(first.lng));const pos=hs.filter(h=>h.housePositive||(+h.positive||0)>0).length;const cont=hs.reduce((a,h)=>a+(+h.containers||0),0);const R=c.radius_m||400;
  const tick=(ok,txt)=>'<div style="display:flex;gap:7px;align-items:flex-start;font-size:12px;line-height:1.45;"><span style="flex:none;width:16px;height:16px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:10px;font-weight:700;background:'+(ok?'#2e7d32':'rgba(0,0,0,.08)')+';color:'+(ok?'#fff':'var(--osv)')+';margin-top:1px;">'+(ok?'✓':'')+'</span><span>'+txt+'</span></div>';
  b.style.display='block';
  b.innerHTML='<div style="background:rgba(255,152,0,.1);border:1.5px solid rgba(255,152,0,.5);border-radius:var(--rmd);padding:10px 11px;margin-bottom:12px;color:var(--os);">'
    +'<div style="font-size:12px;margin-bottom:7px;"><b style="color:#e65100">Case response</b> · '+(_EST_DISEASE[c.disease]||'')+' case · '+String(lS.location||'').replace(/</g,'&lt;')+(c.case_date?' · onset / report '+String(c.case_date).split('-').reverse().join('-'):'')+(lS.caseRef?' · ref '+String(lS.caseRef).replace(/</g,'&lt;'):'')+'</div>'
    +'<div style="font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--osv);margin-bottom:5px;">Must record</div>'
    +'<div style="display:flex;flex-direction:column;gap:4px;">'
    +tick(!!lS.date,'Survey date: '+(lS.date||'—'))
    +tick(gps,'GPS of the case house — log the <b>case house first</b> (HH-001); its fix becomes the case point'+(gps?' ✓ ±'+(first.gpsAccuracy?Math.round(first.gpsAccuracy)+' m':'?'):''))
    +tick(n>0,'Houses covered within '+R+' m of the case: <b>'+n+'</b> logged'+(n&&n<10?' — cover all houses in the circle':''))
    +tick(n>0,'Positive houses: <b>'+pos+'</b> · containers checked: <b>'+cont+'</b> (every wet container, with type)')
    +tick(!!lS.caseAction,'Action taken: <select onchange="_estCaseSetAction(this.value)" style="height:28px;border:1.5px solid var(--olv);border-radius:var(--rsm);font-size:12px;color:var(--os);background:var(--sf);padding:0 6px;">'+Object.keys(_EST_CASE_ACTIONS).map(k=>'<option value="'+k+'"'+(k===(lS.caseAction||'')?' selected':'')+'>'+_EST_CASE_ACTIONS[k]+'</option>').join('')+'</select>')
    +'</div><div style="font-size:11px;color:var(--osv);margin-top:7px;">Save within 48 h of the case entry. Saving closes the task and sends the survey, the case point and the action to the dashboard.</div></div>';
}
document.addEventListener('DOMContentLoaded',()=>{
  const _ss=window.showScreen;
  window.showScreen=function(id){const r=_ss.apply(this,arguments);try{if(id==='dash'||id==='saved'){_estRenderTasks();_estPullTasks();}if(id==='larval-collect'||id==='larval-survey')_estCaseBanner();}catch(e){}return r;};
  const _lh=window.logLarvalHouse;if(typeof _lh==='function')window.logLarvalHouse=function(){const r=_lh.apply(this,arguments);try{_estCaseBanner();}catch(e){}return r;};
  try{_estRenderTasks();}catch(e){}
  window.addEventListener('online',()=>{setTimeout(()=>{try{_estFlushCaseQueue();_estPullTasks(true);}catch(e){}},3000);});
});
