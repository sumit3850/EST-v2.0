/* ── VECTOR SECTIONS (preview) ────────────────────────────────────────────
   Master locality list (drop-down, no free typing once the list exists), the
   "Case based" module (case responses + 7-day revisits of positive houses and
   sites), ovitraps inside the Aedes larval survey, the permanent breeding-site
   register inside An./Cx. dipping, and one offline push queue for all of it.
   Tables: localities_master, ovitraps, ovitrap_readings, followups,
   breeding_sites, site_observations (schema v13). Design and sign-in unchanged. */
const EST_LOC_KEY='est_localities',EST_FU_KEY='est_followups',EST_OT_KEY='est_ovitraps',EST_BS_KEY='est_breeding_sites',EST_PUSH_KEY='est_push_queue';
function _estJ(k){try{return JSON.parse(localStorage.getItem(k)||'[]');}catch(e){return [];}}
function _estJset(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}}
const _estEsc=v=>String(v==null?'':v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
function _estDistM(la1,ln1,la2,ln2){const R=6371000,p=Math.PI/180,a=Math.sin((la2-la1)*p/2)**2+Math.cos(la1*p)*Math.cos(la2*p)*Math.sin((ln2-ln1)*p/2)**2;return 2*R*Math.asin(Math.sqrt(a));}
function _estHere(){const g=(typeof _estGeo!=='undefined')?_estGeo:null;if(g&&g.best&&g.best.lat)return {lat:g.best.lat,lng:g.best.lng,acc:g.best.acc};const c=(typeof TrackRecorder!=='undefined'&&TrackRecorder.getLastPos&&TrackRecorder.getLastPos())||null;if(c&&c.lat)return c;const la=parseFloat(lS&&lS.lat),ln=parseFloat(lS&&lS.lng);return la&&ln?{lat:la,lng:ln}:null;}
const _estMonday=d=>{const x=new Date(d);x.setHours(0,0,0,0);x.setDate(x.getDate()-((x.getDay()+6)%7));return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0');};
const _estIsoFromDmy=s=>{const p=String(s||'').split('-');return p.length===3&&p[2].length===4?p[2]+'-'+p[1]+'-'+p[0]:_estLocalDate();};

/* ── offline push queue: rows for any table, retried every minute while online ── */
function _estQueuePush(table,rows,conflict){if(!rows||!rows.length)return;const q=_estJ(EST_PUSH_KEY);q.push({table,rows,conflict:conflict||'local_id',at:Date.now()});_estJset(EST_PUSH_KEY,q);}
async function _estFlushPushQueue(){
  if(!navigator.onLine)return;const q=_estJ(EST_PUSH_KEY);if(!q.length)return;const keep=[];
  for(const it of q){
    try{
      const url=SB_URL+'/rest/v1/'+it.table+(it.conflict?'?on_conflict='+it.conflict:'');
      const clean=x=>Array.isArray(x)?x.map(clean):(x&&typeof x==='object'&&!Array.isArray(x))?Object.fromEntries(Object.entries(x).filter(([k])=>k[0]!=='_')):x;const r=await fetch(url,{method:it.method||'POST',headers:Object.assign({},_sbH(),{'Prefer':it.method==='PATCH'?'return=minimal':'resolution=merge-duplicates,return=minimal'}),body:JSON.stringify(clean(it.rows))});
      if(!r.ok&&r.status!==409)keep.push(it);
    }catch(e){keep.push(it);}
  }
  _estJset(EST_PUSH_KEY,keep);
}
/* ── pulls: master localities, traps, sites, follow-ups (at most every 10 min unless forced) ── */
async function _estPullMaster(force){
  if(!navigator.onLine||!window._estUser||!window._estUser.username)return;
  if(!force&&window._estMasterAt&&Date.now()-window._estMasterAt<600000)return;window._estMasterAt=Date.now();
  const get=async(path)=>{try{const r=await fetch(SB_URL+'/rest/v1/'+path,{headers:_sbH()});if(!r.ok)return null;const j=await r.json();return Array.isArray(j)?j:null;}catch(e){return null;}};
  const loc=await get('localities_master?select=id,district,name,zone,households,lat,lng&active=eq.true&order=name.asc&limit=5000');if(loc)_estJset(EST_LOC_KEY,loc);
  const ot=await get('ovitraps?select=*&active=eq.true&limit=5000');if(ot){const mine=_estJ(EST_OT_KEY).filter(t=>t._local&&!ot.some(x=>x.trap_code===t.trap_code&&(x.deployed_on||'')===(t.deployed_on||'')));_estJset(EST_OT_KEY,ot.concat(mine));}
  const bs=await get('breeding_sites?select=*&active=eq.true&limit=5000');if(bs){const mine=_estJ(EST_BS_KEY).filter(t=>t._local&&!bs.some(x=>x.local_id&&x.local_id===t.local_id));_estJset(EST_BS_KEY,bs.concat(mine));}
  const u=window._estUser.username;
  const fu=await get('followups?select=*&assigned_to=ilike.'+encodeURIComponent(u)+'&status=eq.pending&order=due_at.asc&limit=300');
  if(fu){const closed=new Set(_estJ(EST_PUSH_KEY).filter(it=>it.table==='followups'&&it.method==='PATCH').map(it=>String(it.id)));const mine=_estJ(EST_FU_KEY).filter(f=>f._local&&!fu.some(x=>x.local_id===f.local_id));_estJset(EST_FU_KEY,fu.filter(f=>!closed.has(String(f.id))).concat(mine));}
  try{_estRenderTasks();}catch(e){}try{_estLocRefreshAll();}catch(e){}
}

/* ── master locality drop-down (keeps the text box underneath so every existing read still works) ── */
const _EST_LOC_FORMS={l:'l-district',a:'a-district',ml:'ml-district',ma:'ma-district'};
function _estLocList(district){const all=_estJ(EST_LOC_KEY);return all.filter(x=>!district||x.district===district).map(x=>x.name).filter(Boolean).sort((a,b)=>a.localeCompare(b));}
function _estLocApply(p){
  return; // owner's decision 17 Dec: locality stays free text on the phone; the master list and the mapping tool live on the dashboard
  const ta=document.getElementById(p+'-location');if(!ta)return;const dsel=document.getElementById(_EST_LOC_FORMS[p]);const district=dsel?dsel.value:'';
  const names=_estLocList(district);let sel=document.getElementById(p+'-location-sel');
  if(!names.length){if(sel)sel.parentElement.style.display='none';ta.style.display='';ta.readOnly=false;return;}
  if(!sel){const wrap=document.createElement('div');wrap.className='sel-wrap';wrap.id=p+'-location-wrap';sel=document.createElement('select');sel.id=p+'-location-sel';sel.onchange=()=>{ta.value=sel.value;try{ta.dispatchEvent(new Event('input',{bubbles:true}));ta.dispatchEvent(new Event('change',{bubbles:true}));}catch(e){}};wrap.appendChild(sel);ta.parentElement.insertBefore(wrap,ta.nextSibling);
    if(dsel&&!dsel._estLocHook){dsel._estLocHook=true;dsel.addEventListener('change',()=>setTimeout(()=>_estLocApply(p),0));}}
  const cur=(ta.value||'').trim();const has=names.some(n=>n===cur);
  sel.innerHTML='<option value="" disabled'+(cur?'':' selected')+'>Select locality…</option>'+names.map(n=>'<option value="'+_estEsc(n)+'"'+(n===cur?' selected':'')+'>'+_estEsc(n)+'</option>').join('')+(cur&&!has?'<option value="'+_estEsc(cur)+'" selected>'+_estEsc(cur)+' (not in list)</option>':'');
  sel.parentElement.style.display='';ta.style.display='none';ta.readOnly=true;
}
function _estLocRefreshAll(){Object.keys(_EST_LOC_FORMS).forEach(p=>{const ta=document.getElementById(p+'-location');if(ta&&document.getElementById(p+'-location-sel'))_estLocApply(p);});}

/* ── follow-ups: positive houses / sites get a 7-day revisit for the same worker; closed when resurveyed ── */
function _estFollowups(){return _estJ(EST_FU_KEY).filter(f=>f.status==='pending');}
function _estSectionsAfterSave(s){
  if(!s||s.appType!=='larval')return;const me=s.savedBy||(window._estUser&&window._estUser.username)||'';const now=Date.now();
  // 1. close open revisits that this survey covers (same locality; same house no. or a house / site within 60 m)
  const open=_estJ(EST_FU_KEY);const closedIds=[];
  const pts=(s.houses||[]).map(h=>({no:String(h.houseNo||''),lat:parseFloat(h.lat),lng:parseFloat(h.lng)})).concat((s.dipSites||[]).map(d=>({no:String(d.siteCode||d.siteNo||''),lat:parseFloat(d.lat),lng:parseFloat(d.lng)})));
  open.forEach(f=>{if(f.status!=='pending')return;if(String(f.locality||'').trim().toLowerCase()!==String(s.location||'').trim().toLowerCase())return;
    const hit=pts.some(p=>(f.house_no&&p.no&&p.no.toUpperCase()===String(f.house_no).toUpperCase())||(f.lat&&f.lng&&p.lat&&p.lng&&_estDistM(+f.lat,+f.lng,p.lat,p.lng)<=60))||(s.revisitOf&&(String(s.revisitOf)===String(f.id)||String(s.revisitOf)===String(f.local_id)));
    if(!hit)return;f.status='done';f.done_survey_id=String(s.id);f.done_by=me;f.done_at=new Date(now).toISOString();closedIds.push(f);});
  closedIds.forEach(f=>{const q=_estJ(EST_PUSH_KEY);const sel=f.id?'id=eq.'+encodeURIComponent(f.id):'local_id=eq.'+encodeURIComponent(f.local_id||'');q.push({table:'followups?'+sel,method:'PATCH',id:f.id||f.local_id,conflict:'',rows:{status:'done',done_survey_id:String(s.id),done_by:me,done_at:f.done_at}});_estJset(EST_PUSH_KEY,q);});
  // 2. new revisits for the positives of this survey (not for a revisit that is itself the follow-up, unless still positive — then a fresh 7-day one)
  const due=new Date(now+7*864e5).toISOString();const rows=[];
  (s.houses||[]).forEach(h=>{if(!(h.housePositive||(+h.positive||0)>0||(+h.pupal||0)>0))return;rows.push({local_id:String(s.id)+'-'+String(h.houseNo||''),kind:'house_revisit',vector:'aedes',district:s.district||'',locality:s.location||'',house_no:String(h.houseNo||''),lat:parseFloat(h.lat)||null,lng:parseFloat(h.lng)||null,from_survey_id:String(s.id),assigned_to:me,due_at:due,status:'pending',created_by:me});});
  (s.dipSites||[]).forEach(d=>{if(!((+d.larvae||0)+(+d.pupae||0)>0))return;const g=d.genus||'mixed';rows.push({local_id:String(s.id)+'-'+String(d.siteCode||d.siteNo||''),kind:'site_revisit',vector:g==='culex'?'culex':'anopheles',district:s.district||'',locality:s.location||'',house_no:String(d.siteCode||d.siteNo||''),lat:parseFloat(d.lat)||null,lng:parseFloat(d.lng)||null,from_survey_id:String(s.id),assigned_to:me,due_at:due,status:'pending',created_by:me});});
  const kept=open.filter(f=>f.status==='pending').concat(rows.map(r=>Object.assign({_local:true,created_at:new Date(now).toISOString()},r)));_estJset(EST_FU_KEY,kept);
  if(rows.length)_estQueuePush('followups',rows,'local_id');
  // 3. ovitrap readings and new traps
  const ot=(s.ovitraps||[]);if(ot.length){const wk=_estMonday(new Date(_estIsoFromDmy(s.date)+'T00:00:00'));
    const newTraps=_estJ(EST_OT_KEY).filter(t=>t._local&&ot.some(o=>o.trap_code===t.trap_code)).map(t=>({trap_code:t.trap_code,district:t.district,locality:t.locality,lat:t.lat,lng:t.lng,created_by:me}));if(newTraps.length)_estQueuePush('ovitraps',newTraps,'trap_code');
    _estQueuePush('ovitrap_readings',ot.map(o=>({local_id:String(s.id)+'-'+o.trap_code,trap_code:o.trap_code,district:s.district||'',locality:s.location||'',week_start:wk,read_date:_estIsoFromDmy(s.date),eggs:+o.eggs||0,positive:!!o.positive,survey_id:String(s.id),read_by:me})),'local_id');}
  // 4. breeding-site observations and new sites
  const ds=(s.dipSites||[]).filter(d=>d.siteCode);if(ds.length){
    const newSites=_estJ(EST_BS_KEY).filter(t=>t._local&&ds.some(d=>d.siteCode===t.site_code)).map(t=>({local_id:t.local_id,site_code:t.site_code,site_type:t.site_type,district:t.district,locality:t.locality,lat:t.lat,lng:t.lng,size_text:t.size_text||null,permanence:t.permanence||'permanent',created_by:me}));if(newSites.length)_estQueuePush('breeding_sites',newSites,'local_id');
    _estQueuePush('site_observations',ds.map(d=>({local_id:String(s.id)+'-'+d.siteCode,site_code:d.siteCode,district:s.district||'',locality:s.location||'',obs_date:_estIsoFromDmy(s.date),survey_id:String(s.id),dips:+d.dips||0,larvae:+d.larvae||0,pupae:+d.pupae||0,positive:(+d.larvae||0)+(+d.pupae||0)>0,genus:d.genus||'mixed',fish:d.fish||'none',fish_species:d.fishSpecies||null,fish_introduced:!!d.fishIntroduced,fish_number:d.fishIntroduced?(+d.fishNumber||null):null,control:d.control||'none',remark:d.remark||null,lat:parseFloat(d.lat)||null,lng:parseFloat(d.lng)||null,observed_by:me})),'local_id');}
  _estFlushPushQueue().catch(()=>{});
  try{_estRenderTasks();}catch(e){}
}
function _estStartRevisit(key){
  const f=_estFollowups().find(x=>String(x.id||x.local_id)===String(key));if(!f){showToast('Revisit not found — pull to refresh','warn');return;}
  if(localStorage.getItem(L_DRAFT)&&!confirm('A larval draft is open. Replace it with the revisit?'))return;
  activeModule='larval';resetStateOnly('larval');clearDraft('larval');setLarvalType(f.kind==='site_revisit'?'ancx':'aedes');
  lS.revisitOf=String(f.id||f.local_id);const dt=todayStr();lS.date=dt;lS.district=f.district||'';lS.location=f.locality||'';
  const st=document.getElementById('l-state');if(st&&st.options.length<2)populateStates('l-state');lS.state=(st&&st.value)||'';
  const de=document.getElementById('l-date');if(de)de.value=dt;const lo=document.getElementById('l-location');if(lo)lo.value=lS.location;
  setTimeout(()=>{const di=document.getElementById('l-district');if(di){di.value=lS.district;if(di.value!==lS.district){const o=document.createElement('option');o.value=lS.district;o.textContent=lS.district;di.appendChild(o);di.value=lS.district;}}_estLocApply('l');},80);
  buildLarvalMatrix();buildContainerMatrix();showScreen('larval-survey');setTimeout(()=>{getGPS('l');TrackRecorder.start();},400);
  showToast('Revisit of '+(f.house_no||f.locality)+' — log it first','check');
}
/* the Case based module card on Home and the task screen */
function _estAllTasks(){
  const cases=_estTasks().map(t=>Object.assign({_kind:'case'},t));
  const fus=_estFollowups().map(f=>Object.assign({_kind:'followup'},f));
  const ov=typeof _estTrapTasks==='function'?_estTrapTasks():[];
  return cases.concat(fus,ov).sort((a,b)=>new Date(a.due_at)-new Date(b.due_at));
}
function _estFuCard(f){
  const d=_estDueText(f);const dueCol=d.late?'#ef5350':'#e65100';const vec={aedes:'Aedes',anopheles:'Anopheles',culex:'Culex',other:'Other'}[f.vector]||'';
  const what=f.kind==='site_revisit'?'Breeding site '+_estEsc(f.house_no||''):'House '+_estEsc(f.house_no||'');
  return '<div class="saved-item" style="border-left:3px solid #1565c0;margin-bottom:8px"><div class="sit-info" style="padding:2px 0"><div class="sit-headline"><span style="font-size:9px;background:rgba(21,101,192,.13);color:#1565c0;padding:1px 6px;border-radius:8px;font-weight:700;flex-shrink:0;">REVISIT · '+_estEsc(vec.toUpperCase())+'</span><div class="sit-title">'+what+' · '+_estEsc(f.locality||'')+'</div></div>'
    +'<div class="sit-meta">Positive on the last survey — revisit within 7 days · <b style="color:'+dueCol+'">'+_estEsc(d.txt)+'</b>'+(f.district?' · '+_estEsc(f.district):'')+(f.lat?' · GPS ✓':'')+'</div>'
    +'<button onclick="_estStartRevisit(\''+_estEsc(f.id||f.local_id)+'\')" style="width:100%;height:36px;margin-top:8px;background:rgba(21,101,192,.08);border:1.5px solid #64b5f6;border-radius:var(--rmd);font-size:12px;font-weight:700;color:#1565c0;cursor:pointer;">Start revisit</button></div></div>';
}
function _estRenderTasks(){
  const all=_estAllTasks();const nC=all.filter(t=>t._kind==='case').length,nO=all.filter(t=>t._kind==='ovitrap').length,nF=all.length-nC-nO,late=all.filter(t=>_estDueText(t).late).length;
  const home=document.getElementById('est-tasks-home');
  if(home)home.innerHTML='<div class="mod-card" style="background:rgba(255,152,0,.06);border-color:rgba(255,152,0,.35);">'
    +'<div class="mod-hdr"><div class="mod-icon" style="background:rgba(255,152,0,.13);"><svg width="26" height="26" viewBox="0 0 24 24" fill="#ff9800"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 0 1 0-5 2.5 2.5 0 0 1 0 5z"/></svg></div>'
    +'<div><div class="mod-name">Case based</div><div style="font-size:10px;color:'+(late?'#ef5350':'rgba(255,255,255,.5)')+';text-transform:uppercase;letter-spacing:.06em;">'+(all.length?nC+' case response'+(nC===1?'':'s')+' · '+nF+' revisit'+(nF===1?'':'s')+(nO?' · '+nO+' ovitrap'+(nO===1?'':'s'):'')+(late?' · '+late+' overdue':''):'No open tasks')+'</div></div></div>'
    +'<div class="mod-desc">Surveys around reported cases (dengue, malaria, chikungunya, filaria, JE) within 48 h, 7-day revisits of positive houses and breeding sites, and ovitrap collections and egg counts. Tasks are assigned to this login.<div id="est-myweek-line" style="font-size:11px;color:rgba(255,255,255,.6);margin-top:6px;"></div><div id="est-ews-badge" style="display:none;font-size:11px;margin-top:4px;"></div></div>'
    +'<div class="mod-btns"><button class="mod-new" onclick="showScreen(\'casebased\')" style="background:rgba(255,152,0,.15);border:1.5px solid rgba(255,152,0,.5);color:#ff9800;"><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M3 13h2v-2H3v2zm0 4h2v-2H3v2zm0-8h2V7H3v2zm4 4h14v-2H7v2zm0 4h14v-2H7v2zM7 7v2h14V7H7z"/></svg>Open tasks'+(all.length?' ('+all.length+')':'')+'</button></div></div>';
  const cards=all.map(t=>t._kind==='case'?_estTaskCard(t,false):t._kind==='ovitrap'?_estOviTaskCard(t):_estFuCard(t)).join('');
  const scr=document.getElementById('cb-list');if(scr)scr.innerHTML=all.length?cards:'<div style="text-align:center;color:var(--osv);font-size:13px;padding:22px;">No open tasks. Case responses arrive from the dashboard; revisits are created when a house or site is found positive.</div>';
  const cnt=document.getElementById('cb-count');if(cnt)cnt.textContent=all.length+' task'+(all.length===1?'':'s');
  const saved=document.getElementById('est-tasks-saved');if(saved)saved.innerHTML=all.length?'<div style="font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#e65100;margin-bottom:8px;">Case based tasks</div>'+cards+'<div style="height:14px"></div>':'';
}

/* ── ovitraps (Aedes larval survey): fixed trap points, a reading per trap per week ── */
let _otSel='',_otEggs=0;
function _estOtOptions(){
  const here=_estHere();const dist=lS.district||'',loc=(lS.location||'').trim().toLowerCase();
  let traps=_estJ(EST_OT_KEY).filter(t=>!dist||!t.district||t.district===dist);
  traps=traps.map(t=>Object.assign({},t,{_d:here&&t.lat&&t.lng?_estDistM(here.lat,here.lng,+t.lat,+t.lng):(String(t.locality||'').toLowerCase()===loc?1e6:2e6)})).sort((a,b)=>a._d-b._d);
  const sel=document.getElementById('ot-trap');if(!sel)return;const cur=_otSel;
  sel.innerHTML='<option value="" disabled'+(cur?'':' selected')+'>Select trap…</option>'+traps.slice(0,60).map(t=>'<option value="'+_estEsc(t.trap_code)+'"'+(t.trap_code===cur?' selected':'')+'>'+_estEsc(t.trap_code)+(t.locality?' · '+_estEsc(t.locality):'')+(t._d<1e6?' · '+(t._d<1000?Math.round(t._d)+' m':(t._d/1000).toFixed(1)+' km'):'')+'</option>').join('')+'<option value="__new">+ Add new trap here…</option>';
}
function _estOtPick(v){
  if(v==='__new'){const here=_estHere();const n=_estJ(EST_OT_KEY).length+1;const code=prompt('New ovitrap code:','OT-'+String(n).padStart(3,'0'));if(!code){_otSel='';_estOtOptions();return;}
    const t={trap_code:code.trim(),district:lS.district||'',locality:(lS.location||'').trim(),lat:here?here.lat:null,lng:here?here.lng:null,_local:true};const all=_estJ(EST_OT_KEY);if(!all.some(x=>x.trap_code===t.trap_code))all.push(t);_estJset(EST_OT_KEY,all);_otSel=t.trap_code;_estOtOptions();showToast('Trap '+t.trap_code+' added'+(here?' with GPS':'')+' ✓','check');return;}
  _otSel=v;
}
function _estOtEggs(d){_otEggs=Math.max(0,_otEggs+d);const e=document.getElementById('ot-eggs');if(e)e.textContent=_otEggs;const p=document.getElementById('ot-pos');if(p)p.textContent=_otEggs>0?'Positive':'Negative';}
function _estOtLog(){
  if(!_otSel){showToast('Pick a trap first','warn');return;}
  lS.ovitraps=lS.ovitraps||[];if(lS.ovitraps.some(o=>o.trap_code===_otSel)){showToast('Reading for '+_otSel+' already logged','warn');return;}
  const t=_estJ(EST_OT_KEY).find(x=>x.trap_code===_otSel)||{};
  lS.ovitraps.push({trap_code:_otSel,eggs:_otEggs,positive:_otEggs>0,lat:t.lat||'',lng:t.lng||'',at:new Date().toISOString()});
  _otSel='';_otEggs=0;_estOtEggs(0);_estOtOptions();_estOtRender();saveDraft('larval');showToast('Ovitrap reading logged ✓','check');
}
function _estOtDel(code){lS.ovitraps=(lS.ovitraps||[]).filter(o=>o.trap_code!==code);_estOtRender();saveDraft('larval');}
function _estOtRender(){
  const list=document.getElementById('ot-list');if(!list)return;const ot=lS.ovitraps||[];
  const pos=ot.filter(o=>o.positive).length;const sum=document.getElementById('ot-summary');if(sum)sum.textContent=ot.length?ot.length+' trap'+(ot.length===1?'':'s')+' · '+pos+' positive · OI '+(pos/ot.length*100).toFixed(0)+'% · mean '+(ot.reduce((a,o)=>a+(+o.eggs||0),0)/ot.length).toFixed(1)+' eggs':'No readings this survey';
  list.innerHTML=ot.map((o,i)=>'<div class="hli"><div class="hli-hdr" style="cursor:default"><div class="hli-left"><div class="hli-num" style="background:var(--larval);color:#fff;">'+(i+1)+'</div><div class="hli-info"><div class="hli-name">'+_estEsc(o.trap_code)+'</div><div class="hli-meta"><span>Eggs: '+(+o.eggs||0)+'</span><span style="color:'+(o.positive?'#e53935':'var(--osv)')+'">'+(o.positive?'Positive':'Negative')+'</span>'+(o.lat?'<span style="color:var(--larval);">GPS✓</span>':'')+'</div></div></div><div class="hli-right"><button class="hli-del" onclick="_estOtDel(\''+_estEsc(o.trap_code)+'\')">'+(typeof mkSvg==='function'?mkSvg('del',15):'✕')+'</button></div></div></div>').join('');
}

/* ── breeding-site register (An./Cx. dipping): pick a registered site, nearest first, or add one ── */
let _bsSel='';
function _estBsOptions(){
  const here=_estHere();const dist=lS.district||'',loc=(lS.location||'').trim().toLowerCase();
  let sites=_estJ(EST_BS_KEY).filter(t=>!dist||!t.district||t.district===dist);
  sites=sites.map(t=>Object.assign({},t,{_d:here&&t.lat&&t.lng?_estDistM(here.lat,here.lng,+t.lat,+t.lng):(String(t.locality||'').toLowerCase()===loc?1e6:2e6)})).sort((a,b)=>a._d-b._d);
  const sel=document.getElementById('bs-site');if(!sel)return;const cur=_bsSel;
  sel.innerHTML='<option value="" '+(cur?'':'selected')+'>Unregistered dip site (not in the register)</option>'+sites.slice(0,80).map(t=>'<option value="'+_estEsc(t.site_code)+'"'+(t.site_code===cur?' selected':'')+'>'+_estEsc(t.site_code)+' · '+_estEsc(_EST_SITE_TYPES[t.site_type]||t.site_type)+(t.locality?' · '+_estEsc(t.locality):'')+(t._d<1e6?' · '+(t._d<1000?Math.round(t._d)+' m':(t._d/1000).toFixed(1)+' km'):'')+'</option>').join('')+'<option value="__new">+ Add new site here…</option>';
  const info=document.getElementById('bs-info');if(info){const t=sites.find(x=>x.site_code===cur);info.textContent=t?(_EST_SITE_TYPES[t.site_type]||t.site_type)+(t.size_text?' · '+t.size_text:'')+' · '+(t.permanence==='seasonal'?'seasonal':'permanent')+(t.lat?' · GPS ✓':''):'';}
}
const _EST_SITE_TYPES={well:'Well',pond:'Pond',tank:'Tank',drain:'Drain',channel:'Field channel',stream:'Stream',pit:'Pit / puddle',other:'Other'};
function _estBsPick(v){
  const f=document.getElementById('bs-new');if(v==='__new'){if(f)f.style.display='block';_bsSel='';return;}
  if(f)f.style.display='none';_bsSel=v||'';_estBsOptions();
}
function _estBsAdd(){
  const here=_estHere();const type=(document.getElementById('bs-new-type')||{}).value||'other',size=((document.getElementById('bs-new-size')||{}).value||'').trim(),perm=(document.getElementById('bs-new-perm')||{}).value||'permanent';
  const n=_estJ(EST_BS_KEY).length+1;const code=((document.getElementById('bs-new-code')||{}).value||'').trim()||('BS-'+String(n).padStart(3,'0'));
  if(!here){showToast('Waiting for a GPS fix — stand at the site and try again','warn');return;}
  const t={local_id:'bs-'+Date.now(),site_code:code,site_type:type,district:lS.district||'',locality:(lS.location||'').trim(),lat:here.lat,lng:here.lng,size_text:size,permanence:perm,_local:true};
  const all=_estJ(EST_BS_KEY);if(all.some(x=>x.site_code===code)){showToast('Site code '+code+' exists — pick it from the list','warn');return;}all.push(t);_estJset(EST_BS_KEY,all);
  _bsSel=code;const f=document.getElementById('bs-new');if(f)f.style.display='none';['bs-new-code','bs-new-size'].forEach(id=>{const e=document.getElementById(id);if(e)e.value='';});_estBsOptions();showToast('Site '+code+' registered with GPS ✓','check');
}
function _estBsFishUI(){const v=(document.getElementById('bs-fish')||{}).value;const sp=document.getElementById('bs-fish-sp');if(sp)sp.style.display=(v==='native'||v==='other')?'block':'none';const intro=(document.getElementById('bs-intro')||{}).value;const num=document.getElementById('bs-intro-n');if(num)num.style.display=intro==='yes'?'block':'none';}
function _estBsReadForm(){
  const g=id=>(document.getElementById(id)||{}).value||'';
  return {siteCode:_bsSel||'',genus:g('bs-genus')||'mixed',fish:g('bs-fish')||'none',fishSpecies:(g('bs-fish-sp-txt')||'').trim(),fishIntroduced:g('bs-intro')==='yes',fishNumber:parseInt(g('bs-intro-num'))||0,control:g('bs-control')||'none'};
}
function _estBsResetForm(){_bsSel='';['bs-genus','bs-fish','bs-intro','bs-control'].forEach(id=>{const e=document.getElementById(id);if(e)e.selectedIndex=0;});['bs-fish-sp-txt','bs-intro-num'].forEach(id=>{const e=document.getElementById(id);if(e)e.value='';});_estBsFishUI();_estBsOptions();}
function _estSectionsScreen(id){
  if(id==='larval-collect'){try{_estOtOptions();_estOtRender();_estBsOptions();_estBsFishUI();}catch(e){}}
  if(id==='casebased')_estRenderTasks();
  if(id==='larval-survey')_estLocApply('l');if(id==='adult-survey')_estLocApply('a');if(id==='manual-larval')_estLocApply('ml');if(id==='manual-adult')_estLocApply('ma');
}
document.addEventListener('DOMContentLoaded',()=>{
  const _ss2=window.showScreen;
  window.showScreen=function(id){const r=_ss2.apply(this,arguments);try{_estSectionsScreen(id);if(id==='dash'||id==='saved')_estPullMaster();}catch(e){}return r;};
  const _ld=window.logDipSite;
  if(typeof _ld==='function')window.logDipSite=function(){const n0=(lS.dipSites||[]).length;const extra=_estBsReadForm();const r=_ld.apply(this,arguments);try{if((lS.dipSites||[]).length>n0){const d=lS.dipSites[lS.dipSites.length-1];Object.assign(d,extra);if(extra.siteCode){const t=_estJ(EST_BS_KEY).find(x=>x.site_code===extra.siteCode);if(t&&t.lat&&!d.lat){d.lat=t.lat;d.lng=t.lng;}}saveDraft('larval');renderDipSites();}_estBsResetForm();}catch(e){}return r;};
  const _rds=window.renderDipSites;
  if(typeof _rds==='function')window.renderDipSites=function(){const r=_rds.apply(this,arguments);try{(lS.dipSites||[]).forEach(d=>{if(!d.siteCode&&d.fish==null)return;const el=document.getElementById('hbds'+d.id);if(!el)return;const tags=[d.siteCode?'Registered site '+d.siteCode:'',d.genus&&d.genus!=='mixed'?{anopheles:'Anopheles larvae',culex:'Culex larvae',none:'No larvae'}[d.genus]:'',d.fish&&d.fish!=='none'?'Fish: '+({gambusia:'Gambusia',native:'native larvivorous'+(d.fishSpecies?' ('+d.fishSpecies+')':''),other:'other'+(d.fishSpecies?' ('+d.fishSpecies+')':'')}[d.fish]):'',d.fishIntroduced?'Fish introduced today'+(d.fishNumber?' ('+d.fishNumber+')':''):'',d.control&&d.control!=='none'?{larvicide:'Larvicide applied',source_reduction:'Source reduction'}[d.control]:''].filter(Boolean);if(tags.length)el.insertAdjacentHTML('afterbegin','<div style="font-size:11px;color:var(--os);background:rgba(0,107,92,.06);border-left:3px solid var(--primary);padding:5px 9px;border-radius:0 4px 4px 0;margin-bottom:4px;line-height:1.5;">'+tags.map(_estEsc).join(' · ')+'</div>');});}catch(e){}return r;};
  window.addEventListener('online',()=>{setTimeout(()=>{try{_estFlushPushQueue();_estPullMaster(true);}catch(e){}},3500);});
  try{_estRenderTasks();}catch(e){}
});
