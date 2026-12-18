/* ── TRAP MODULE (preview): ovitrap deployment, collection and lab; UV light traps ──
   Deployment ("Set trap") carries the same first-page details as a larval survey: state,
   district, zone, location / site, date, workers, officer, and the GPS fix of the phone at
   each trap. Codes are automatic and plain: the station's first trap of the day is OT-01, the
   next OT-02…; the numbers run on within the day and restart at 01 on a new date. A trap is
   therefore identified by code + date + station. The worker can overwrite the code before setting.
   Collection lists every set trap with its GPS, distance from the phone and a Google Maps link
   so the worker can walk straight to it, then marks it recovered / lost / damaged / dry.
   Lab enters the egg count after the microscope. Ovitrap index = positive ÷ recovered;
   egg density = mean eggs per positive trap. Everything is kept on the phone and pushed
   through the offline queue (ovitraps, ovitrap_readings, lighttrap_readings). */
const EST_TRAP_READ='est_trap_readings', EST_TRAP_LAST='est_trap_last', EST_CYCLES='est_trap_cycles';
let _tp={kind:'ovitrap',tab:'set',trap:'',eggs:0,an:0,cx:0,ae:0,ot:0,labFor:''};
const _EST_STAGE={set:'Set',recovered:'Recovered',lost:'Lost',damaged:'Damaged',dry:'Dry',read:'Read'};
const _EST_MON=['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
function _estTrapReads(){return _estJ(EST_TRAP_READ);}
function _estCycles(){return _estJ(EST_CYCLES);}
function _estOviDays(){const n=parseInt(localStorage.getItem('est_ovi_days')||'7');return n>0?n:7;}
function _estMe(){return (window._estUser&&window._estUser.username)||'';}
function _estTrapDateTag(d){d=d||new Date();return String(d.getDate()).padStart(2,'0')+_EST_MON[d.getMonth()]+String(d.getFullYear()).slice(2);}
/* automatic code: the station's traps of today, numbered from 01 (OT-01, OT-02…); restarts at 01 each day */
function _estTrapNextCode(kind){
  const pfx=kind==='light'?'LT':'OT';const today=_estLocalDate();const me=_estMe().toLowerCase();const re=new RegExp('^'+pfx+'-(\\d+)$','i');
  let max=0;_estJ(EST_OT_KEY).filter(t=>(t.kind||'ovitrap')===kind&&(t.deployed_on||'')===today&&(!me||String(t.created_by||me).toLowerCase()===me)).forEach(t=>{const m=re.exec(t.trap_code||'');if(m)max=Math.max(max,+m[1]);});
  if(kind==='ovitrap')_estCycles().filter(c=>(c.set_date||String(c.set_at||'').slice(0,10))===today&&(!me||String(c.assigned_to||'').toLowerCase()===me)).forEach(c=>{const m=re.exec(c.trap_code||'');if(m)max=Math.max(max,+m[1]);});
  return pfx+'-'+String(max+1).padStart(2,'0');
}
/* a trap's label with its deployment date when it is not today's */
function _estTrapLabel(t){const d=t.deployed_on||t.set_date||'';if(!d||d===_estLocalDate())return t.trap_code;const x=new Date(d+'T00:00:00');return t.trap_code+' · '+x.toLocaleDateString('en-IN',{day:'numeric',month:'short'});}
/* deployment details (the first page), remembered between deployments */
function _estTrapLast(){const l=_estJ(EST_TRAP_LAST);return Array.isArray(l)?{}:l;}
function _estTrapMeta(){
  const g=id=>((document.getElementById(id)||{}).value||'').trim();const zoneSel=document.getElementById('tp-zone');const zone=zoneSel&&zoneSel.value==='Other'?g('tp-zone-other'):g('tp-zone');
  return {state:g('tp-state'),district:g('tp-district'),zone,locality:g('tp-locality'),date:g('tp-date')||todayStr(),workers:g('tp-workers'),officers:g('tp-officers')};
}
function _estTrapPlace(){const m=_estTrapMeta();_estJset(EST_TRAP_LAST,m);const zo=document.getElementById('tp-zone-other');if(zo)zo.style.display=((document.getElementById('tp-zone')||{}).value==='Other')?'block':'none';_estTrapOptions();}
function _estTrapMetaOk(){const m=_estTrapMeta();const miss=[];if(!m.state)miss.push('state');if(!m.district)miss.push('district');if(!m.locality)miss.push('location / site');if(!m.date)miss.push('date');if(!m.workers)miss.push('worker names');if(!m.officers)miss.push('senior officer');const err=document.getElementById('tp-err');if(err){err.style.display=miss.length?'block':'none';err.textContent=miss.length?'Please fill: '+miss.join(', '):'';}return !miss.length;}
function _estTrapKind(k){_tp.kind=k;_tp.trap='';document.querySelectorAll('#tp-kind .sdf-chip').forEach(b=>b.classList.toggle('active',b.dataset.k===k));const ov=document.getElementById('tp-ovi'),lt=document.getElementById('tp-light'),tabs=document.getElementById('tp-tabs');if(ov)ov.style.display=k==='ovitrap'?'block':'none';if(lt)lt.style.display=k==='light'?'block':'none';if(tabs)tabs.style.display=k==='ovitrap'?'block':'none';const meta=document.getElementById('tp-meta');if(meta)meta.style.display=(k==='light'||_tp.tab==='set')?'block':'none';_estTrapOptions();_estTrapRender();}
function _estTrapTab(t){_tp.tab=t;document.querySelectorAll('#tp-tabs .sdf-chip').forEach(b=>b.classList.toggle('active',b.dataset.t===t));['set','collect','lab'].forEach(x=>{const el=document.getElementById('tp-'+x);if(el)el.style.display=x===t?'block':'none';});const meta=document.getElementById('tp-meta');if(meta)meta.style.display=t==='set'?'block':'none';_estTrapRender();}
/* a trap's key: code + deployment date (numbers restart daily, so the date is part of the identity) */
function _estTrapKey(t){return (t.trap_code||'')+'|'+(t.deployed_on||t.set_date||'');}
function _estTrapFind(key){return _estJ(EST_OT_KEY).find(t=>_estTrapKey(t)===key)||null;}
function _estTrapOptions(){
  const here=_estHere();const dist=_estTrapMeta().district||'';const today=_estLocalDate();
  /* the picker lists today's traps of this station (set again / re-fix) and permanent traps without a date */
  let traps=_estJ(EST_OT_KEY).filter(t=>(t.kind||'ovitrap')===_tp.kind&&(!dist||!t.district||t.district===dist)&&(!t.deployed_on||t.deployed_on===today));
  traps=traps.map(t=>Object.assign({},t,{_d:here&&t.lat&&t.lng?_estDistM(here.lat,here.lng,+t.lat,+t.lng):1e9})).sort((a,b)=>a._d-b._d);
  const setNow=new Set(_estCycles().filter(c=>c.status==='set').map(c=>_estTrapKey(c)));
  const cur=_tp.trap;const sels=[document.getElementById('tp-trap'),document.getElementById('tp-trap-l')].filter(Boolean);
  sels.forEach(s=>{s.innerHTML='<option value="__new"'+(cur?'':' selected')+'>+ New trap '+_estTrapNextCode(_tp.kind)+' at my GPS</option>'+traps.slice(0,80).map(t=>{const k=_estTrapKey(t);return '<option value="'+_estEsc(k)+'"'+(k===cur?' selected':'')+'>'+_estEsc(_estTrapLabel(t))+(t.locality?' · '+_estEsc(t.locality):'')+(t._d<1e9?' · '+(t._d<1000?Math.round(t._d)+' m':(t._d/1000).toFixed(1)+' km'):'')+(setNow.has(k)?' · set, awaiting collection':' · set again')+'</option>';}).join('');});
  const code=document.getElementById('tp-code');if(code&&!cur&&!code.dataset.custom)code.value=_estTrapNextCode(_tp.kind);if(code&&cur){const t=_estTrapFind(cur);code.value=t?t.trap_code:cur.split('|')[0];}
  _estTrapGpsCard();
  try{_estTrapMap();}catch(e){}
}
function _estTrapPick(v){if(v==='__new'){_tp.trap='';const code=document.getElementById('tp-code');if(code){code.value=_estTrapNextCode(_tp.kind);delete code.dataset.custom;}}else _tp.trap=v;_estTrapOptions();}
/* the acquired GPS point, shown the way the larval and adult survey pages show it (dot · status · coordinates · pill) */
function _estTrapGpsCard(){
  const dot=document.getElementById('tp-gps-dot'),st=document.getElementById('tp-gps-status'),cr=document.getElementById('tp-gps-coords'),pill=document.getElementById('tp-gps-pill'),acts=document.getElementById('tp-gps-acts');if(!st)return;
  const g=(typeof _estGeo!=='undefined')?_estGeo:null;const live=g&&g.best&&g.best.lat?g.best:null;const sel=_tp.trap?_estTrapFind(_tp.trap):null;
  const fmt=(la,ln)=>(+la).toFixed(5)+'°N, '+(+ln).toFixed(5)+'°E';const mapsBtn=(la,ln)=>'<a href="'+_estGmaps(la,ln)+'" target="_blank" rel="noopener" style="height:36px;padding:0 12px;background:#e8f5e9;border:1.5px solid #43a047;border-radius:var(--rmd);font-size:11px;font-weight:700;color:#2e7d32;display:flex;align-items:center;gap:5px;text-decoration:none;"><svg width="13" height="13" viewBox="0 0 24 24" fill="#2e7d32"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>Maps</a>';
  const retry='<button onclick="getGPS(\'tp\')" id="tp-gps-btn" style="flex:1;height:36px;display:flex;align-items:center;justify-content:center;gap:6px;background:rgba(94,53,177,.07);border:1.5px solid #b39ddb;border-radius:var(--rmd);font-size:11.5px;font-weight:700;color:#5e35b1;cursor:pointer;"><svg width="14" height="14" viewBox="0 0 24 24" fill="#5e35b1"><path d="M12 8c-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4-1.79-4-4-4zm8.94 3A8.994 8.994 0 0 0 13 3.06V1h-2v2.06A8.994 8.994 0 0 0 3.06 11H1v2h2.06A8.994 8.994 0 0 0 11 20.94V23h2v-2.06A8.994 8.994 0 0 0 20.94 13H23v-2h-2.06z"/></svg>'+(live?'Improve GPS':'Auto-Detect GPS')+'</button>';
  if(sel&&parseFloat(sel.lat)&&parseFloat(sel.lng)){
    if(dot){dot.style.animation='none';dot.style.background='rgba(94,53,177,.2)';}
    st.textContent=sel.trap_code+' · trap point ✓'+(sel.gpsAccuracy?' ±'+Math.round(sel.gpsAccuracy)+' m':'');cr.textContent=fmt(sel.lat,sel.lng)+(sel.deployed_on?' · set '+_estTrapLabel(sel).replace(sel.trap_code+' · ','').replace(sel.trap_code,'today'):'');
    if(pill){pill.style.background='#ede7f6';pill.style.color='#4527a0';pill.textContent='Trap point '+fmt(sel.lat,sel.lng)+' ✓ · grid '+_estGridCell(sel.lat,sel.lng)+(live?' · you are '+(()=>{const d=_estDistM(live.lat,live.lng,+sel.lat,+sel.lng);return d<1000?Math.round(d)+' m':(d/1000).toFixed(1)+' km';})()+' away':'');}
    if(acts)acts.innerHTML='<button onclick="_estTrapRefix()" style="flex:1;height:36px;background:#fff3e0;border:1.5px solid #ffb74d;border-radius:var(--rmd);font-size:11.5px;font-weight:700;color:#e65100;cursor:pointer;">Re-fix at my GPS'+(live?' (±'+Math.round(live.acc||0)+' m)':'')+'</button>'+mapsBtn(sel.lat,sel.lng);
    return;
  }
  if(live){
    const locked=live.acc<=(g.target||5)||!g.h;
    if(dot){dot.style.animation=locked?'none':'gpsp 1.5s ease-out infinite';dot.style.background=locked?'rgba(62,207,142,.28)':'rgba(94,53,177,.15)';}
    st.textContent=(locked?'Location Locked ✓':'Improving… best')+' ±'+Math.round(live.acc)+' m';cr.textContent=fmt(live.lat,live.lng)+' · '+new Date(live.ts||Date.now()).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'});
    if(pill){pill.style.background=locked?'#e6f7f4':'#fff8e1';pill.style.color=locked?'var(--primary)':'#7a5c00';pill.textContent='Acquired GPS point '+fmt(live.lat,live.lng)+' ±'+Math.round(live.acc)+' m'+(locked?' ✓':' — improving…')+(live.acc>EST_GPS_MAX_M?' · needs ±'+EST_GPS_MAX_M+' m to set a trap':'')+' · grid '+_estGridCell(live.lat,live.lng);}
    if(acts)acts.innerHTML=retry+mapsBtn(live.lat,live.lng);
  }else{
    if(dot){dot.style.animation=g&&g.h?'gpsp 1.5s ease-out infinite':'none';dot.style.background='rgba(94,53,177,.12)';}
    st.textContent=g&&g.h?'Acquiring GPS… (improves to ±5 m)':'GPS not started';cr.textContent=g&&g.h?'Stand still in the open — please wait…':'Tap Auto-Detect GPS';
    if(pill){pill.style.background='#fff8e1';pill.style.color='#7a5c00';pill.textContent=g&&g.h?'Waiting for the first fix…':'No GPS point yet';}
    if(acts)acts.innerHTML=retry;
  }
}
function _estTrapCodeEdit(el){el.dataset.custom='1';}
function _estTrapCnt(k,d){_tp[k]=Math.max(0,(+_tp[k]||0)+d);const e=document.getElementById('tp-'+k);if(e)e.textContent=_tp[k];const p=document.getElementById('tp-pos');if(p&&k==='eggs')p.textContent=_tp.eggs>0?'Positive':'Negative';const tot=document.getElementById('tp-total');if(tot)tot.textContent=_tp.an+_tp.cx+_tp.ae+_tp.ot;}
/* register a trap at the phone's GPS (code automatic unless overwritten) */
function _estTrapRegister(){
  const here=_estHere();const m=_estTrapMeta();const all=_estJ(EST_OT_KEY);const me=_estMe();const today=_estLocalDate();
  let code=((document.getElementById('tp-code')||{}).value||'').trim()||_estTrapNextCode(_tp.kind);
  const dup=all.find(x=>x.trap_code===code&&(x.deployed_on||'')===today&&String(x.created_by||me).toLowerCase()===me.toLowerCase());if(dup)return dup;
  const t={trap_code:code,kind:_tp.kind,deployed_on:today,state:m.state,district:m.district,zone:m.zone,locality:m.locality,lat:here?here.lat:null,lng:here?here.lng:null,gpsAccuracy:here&&here.acc||null,_grid:here?_estGridCell(here.lat,here.lng):null,created_by:me,_local:true};all.push(t);_estJset(EST_OT_KEY,all);
  _estQueuePush('ovitraps',[{trap_code:t.trap_code,kind:t.kind,deployed_on:today,state:t.state,zone:t.zone,district:t.district,locality:t.locality,lat:t.lat,lng:t.lng,created_by:me}],'trap_code,created_by,deployed_on');
  return t;
}
/* ovitrap deployment */
function _estTrapSet(){
  if(_tp.kind!=='ovitrap')return;if(!_estTrapMetaOk()){showToast('Fill the deployment details first','warn');return;}
  const here=_estHere();if(!here&&!_tp.trap){showToast('Waiting for a GPS fix — stand at the trap and try again','warn');return;}
  if(here&&here.acc>EST_GPS_MAX_M&&(!_tp.trap||!parseFloat((_estTrapFind(_tp.trap)||{}).lat))){showToast('GPS is ±'+Math.round(here.acc)+' m — a trap point needs ±'+EST_GPS_MAX_M+' m or better. Stand still in the open and tap Improve GPS','warn');_estTrapGpsCard();return;}
  const t=_tp.trap?_estTrapFind(_tp.trap):_estTrapRegister();if(!t)return;const key=_estTrapKey(t);
  const cycles=_estCycles();if(cycles.some(c=>_estTrapKey(c)===key&&c.status==='set')){showToast(t.trap_code+' is already set — collect it first','warn');return;}
  const m=_estTrapMeta();const me=_estMe();const now=new Date();const due=new Date(now.getTime()+_estOviDays()*864e5);
  if(here&&(!t.lat||!_tp.trap)){const all=_estJ(EST_OT_KEY);const tt=all.find(x=>_estTrapKey(x)===key);if(tt){tt.lat=here.lat;tt.lng=here.lng;tt.gpsAccuracy=here.acc||null;_estJset(EST_OT_KEY,all);t.lat=tt.lat;t.lng=tt.lng;t.gpsAccuracy=tt.gpsAccuracy;}}
  const row={local_id:'ov-'+t.trap_code+'-'+now.getTime().toString(36),trap_code:t.trap_code,district:m.district,locality:m.locality,week_start:_estMonday(now),set_at:now.toISOString(),collect_due:due.toISOString(),status:'set',assigned_to:me,read_by:me,eggs:0,positive:false,lat:t.lat||(here&&here.lat)||null,lng:t.lng||(here&&here.lng)||null,gps_accuracy:(here&&here.acc)||t.gpsAccuracy||null,state:m.state,zone:m.zone,workers:m.workers,officers:m.officers,set_date:t.deployed_on||_estIsoFromDmy(m.date)};row._grid=_estGridCell(row.lat,row.lng);
  cycles.unshift(row);_estJset(EST_CYCLES,cycles.slice(0,400));_estQueuePush('ovitrap_readings',[row],'local_id');_estFlushPushQueue().catch(()=>{});
  _estJset(EST_TRAP_LAST,m);_tp.trap='';const code=document.getElementById('tp-code');if(code)delete code.dataset.custom;
  _estTrapOptions();_estTrapRender();try{_estRenderTasks();}catch(e){}
  showToast(t.trap_code+' set at '+(row.lat?(+row.lat).toFixed(5)+'N, '+(+row.lng).toFixed(5)+'E':'no GPS')+' · collect by '+due.toLocaleDateString('en-IN',{day:'numeric',month:'short'})+' ✓','check');
}
function _estTrapStage(local_id,status){
  const cycles=_estCycles();const c=cycles.find(x=>x.local_id===local_id);if(!c)return;const me=_estMe();
  c.status=status;c.collected_at=new Date().toISOString();c.read_by=me;if(status!=='recovered'){c.read_date=_estLocalDate();c.eggs=0;c.positive=false;}
  _estJset(EST_CYCLES,cycles);_estQueuePush('ovitrap_readings',[c],'local_id');_estFlushPushQueue().catch(()=>{});
  _estTrapRender();try{_estRenderTasks();}catch(e){}
  showToast(c.trap_code+' marked '+_EST_STAGE[status].toLowerCase()+(status==='recovered'?' — enter the egg count under Lab':'')+' ✓','check');
}
function _estTrapLabPick(local_id){_tp.labFor=local_id;_tp.eggs=0;_estTrapCnt('eggs',0);document.querySelectorAll('#tp-lab-list .hli').forEach(el=>el.classList.toggle('on',el.dataset.id===local_id));const f=document.getElementById('tp-lab-form');if(f)f.style.display=local_id?'block':'none';const n=document.getElementById('tp-lab-name');if(n){const c=_estCycles().find(x=>x.local_id===local_id);n.textContent=c?c.trap_code+(c.locality?' · '+c.locality:'')+' · set '+new Date(c.set_at).toLocaleDateString('en-IN',{day:'numeric',month:'short'}):'';}}
function _estTrapLabSave(){
  const cycles=_estCycles();const c=cycles.find(x=>x.local_id===_tp.labFor);if(!c){showToast('Pick a recovered trap first','warn');return;}
  const me=_estMe();c.status='read';c.eggs=_tp.eggs;c.positive=_tp.eggs>0;c.lab_at=new Date().toISOString();c.read_date=_estLocalDate();c.read_by=me;
  _estJset(EST_CYCLES,cycles);_estQueuePush('ovitrap_readings',[c],'local_id');_estFlushPushQueue().catch(()=>{});
  _tp.labFor='';_tp.eggs=0;_estTrapCnt('eggs',0);_estTrapRender();showToast(c.trap_code+': '+c.eggs+' eggs · '+(c.positive?'positive':'negative')+' ✓','check');
}
/* light trap: one reading per night */
function _estTrapLog(){
  if(_tp.kind!=='light'){_estTrapSet();return;}
  if(!_estTrapMetaOk()){showToast('Fill the details first','warn');return;}
  const here=_estHere();if(!here&&!_tp.trap){showToast('Waiting for a GPS fix — stand at the trap and try again','warn');return;}
  const t=_tp.trap?_estTrapFind(_tp.trap):_estTrapRegister();if(!t)return;
  const m=_estTrapMeta();const me=_estMe();const date=_estIsoFromDmy(m.date);
  const reads=_estTrapReads();const local_id='lt-'+t.trap_code+'-'+date;if(reads.some(r=>r.local_id===local_id)){showToast('A reading for '+t.trap_code+' on this date is already logged','warn');return;}
  const hours=parseFloat((document.getElementById('tp-hours')||{}).value)||12;const row={local_id,kind:'light',trap_code:t.trap_code,district:m.district,locality:m.locality,trap_date:date,hours,anopheles:_tp.an,culex:_tp.cx,aedes:_tp.ae,other:_tp.ot,total:_tp.an+_tp.cx+_tp.ae+_tp.ot,remark:((((document.getElementById('tp-remark')||{}).value||'').trim())+(m.workers?' · '+m.workers:''))||null,read_by:me};
  _estQueuePush('lighttrap_readings',[Object.assign({},row,{kind:undefined})],'local_id');reads.unshift(Object.assign({at:new Date().toISOString(),lat:t.lat||null,lng:t.lng||null},row));_estJset(EST_TRAP_READ,reads.slice(0,500));
  _estJset(EST_TRAP_LAST,m);_tp.trap='';_tp.an=0;_tp.cx=0;_tp.ae=0;_tp.ot=0;['an','cx','ae','ot'].forEach(k=>_estTrapCnt(k,0));const rm=document.getElementById('tp-remark');if(rm)rm.value='';const code=document.getElementById('tp-code');if(code)delete code.dataset.custom;
  _estTrapOptions();_estTrapRender();showToast('Light-trap reading logged ✓','check');_estFlushPushQueue().catch(()=>{});
}
/* ovitrap index variables for a date window */
function _estOviStats(from,to){
  const cs=_estCycles().filter(c=>{const d=new Date(c.set_at||c.read_date||0);return d>=from&&d<=to;});
  const set=cs.length,recovered=cs.filter(c=>c.status==='recovered'||c.status==='read').length,lost=cs.filter(c=>c.status==='lost').length,damaged=cs.filter(c=>c.status==='damaged').length,dry=cs.filter(c=>c.status==='dry').length,read=cs.filter(c=>c.status==='read'),pos=read.filter(c=>c.positive);
  return {set,recovered,lost,damaged,dry,read:read.length,positive:pos.length,oi:recovered?pos.length/recovered:null,density:pos.length?pos.reduce((a,c)=>a+(+c.eggs||0),0)/pos.length:null,pendingLab:cs.filter(c=>c.status==='recovered').length,awaiting:cs.filter(c=>c.status==='set').length};
}
const _estGmaps=(la,ln)=>'https://maps.google.com/?q='+(+la).toFixed(6)+','+(+ln).toFixed(6);
function _estTrapRender(){
  const me=_estMe().toLowerCase();const cycles=_estCycles();const mine=c=>!me||String(c.assigned_to||c.read_by||'').toLowerCase()===me;const here=_estHere();
  const fmt=t=>t?new Date(t).toLocaleString('en-IN',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'—';const dueTxt=c=>{const d=_estDueText({due_at:c.collect_due});return '<b style="color:'+(d.late?'#ef5350':'#e65100')+'">'+_estEsc(d.txt)+'</b>';};
  const q=new Set(_estJ(EST_PUSH_KEY).flatMap(it=>(Array.isArray(it.rows)?it.rows:[it.rows]).map(r=>r&&r.local_id)));const sync=id=>'<span style="color:'+(q.has(id)?'#e65100':'var(--primary)')+'">'+(q.has(id)?'Waiting to sync':'Synced')+'</span>';
  const gpsCell=c=>c.lat&&c.lng?'<span>'+(+c.lat).toFixed(5)+'N, '+(+c.lng).toFixed(5)+'E'+(c.gps_accuracy?' ±'+Math.round(c.gps_accuracy)+' m':'')+'</span>'+(here?'<span>'+(()=>{const d=_estDistM(here.lat,here.lng,+c.lat,+c.lng);return d<1000?Math.round(d)+' m away':(d/1000).toFixed(1)+' km away';})()+'</span>':'')+'<a href="'+_estGmaps(c.lat,c.lng)+'" target="_blank" rel="noopener" style="color:var(--larval);font-weight:700;">Google Maps ↗</a>':'<span style="color:#e65100">no GPS</span>';
  const card=(c,extra)=>'<div class="hli" data-id="'+_estEsc(c.local_id)+'"><div class="hli-hdr" style="cursor:default"><div class="hli-left"><div class="hli-num" style="background:var(--larval);color:#fff;font-size:10px;">'+_estEsc((c.trap_code.match(/^OT-(\d+)/)||[,'O'])[1])+'</div><div class="hli-info"><div class="hli-name">'+_estEsc(_estTrapLabel(c))+(c.locality?' · '+_estEsc(c.locality):'')+'</div><div class="hli-meta"><span>Set '+fmt(c.set_at)+'</span><span>'+_EST_STAGE[c.status]+'</span>'+(c.status==='set'?'<span>'+dueTxt(c)+'</span>':'')+(c.status==='read'?'<span>Eggs '+c.eggs+' · '+(c.positive?'positive':'negative')+'</span>':'')+sync(c.local_id)+'</div><div class="hli-meta" style="margin-top:3px">'+gpsCell(c)+'</div></div></div></div>'+(extra||'')+'</div>';
  const stageBtns=c=>'<div style="display:flex;gap:6px;padding:0 10px 10px;flex-wrap:wrap;">'+[['recovered','Collected','#2e7d32'],['lost','Lost','#6d4c41'],['damaged','Damaged','#c62828'],['dry','Dry','#ef6c00']].map(([s,l,col])=>'<button onclick="_estTrapStage(\''+_estEsc(c.local_id)+'\',\''+s+'\')" style="flex:1;min-width:70px;height:34px;border-radius:var(--rmd);border:1.5px solid '+col+';background:transparent;color:'+col+';font-size:11px;font-weight:700;cursor:pointer;">'+l+'</button>').join('')+'</div>';
  const today=_estLocalDate();
  const setList=document.getElementById('tp-set-list');if(setList){const cs=cycles.filter(c=>c.status==='set'&&mine(c)).sort((a,b)=>new Date(b.set_at)-new Date(a.set_at));const td=cs.filter(c=>(c.set_date||String(c.set_at||'').slice(0,10))===today);setList.innerHTML=cs.length?'<div style="font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--osv);margin:12px 0 6px;">Deployed today: '+td.length+' · all set: '+cs.length+'</div>'+cs.slice(0,30).map(c=>card(c)).join(''):'';}
  const colList=document.getElementById('tp-collect-list');if(colList){const cs=cycles.filter(c=>c.status==='set'&&mine(c)).map(c=>Object.assign({},c,{_d:here&&c.lat&&c.lng?_estDistM(here.lat,here.lng,+c.lat,+c.lng):1e9})).sort((a,b)=>a._d-b._d||new Date(a.collect_due)-new Date(b.collect_due));colList.innerHTML=cs.length?'<div style="font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--osv);margin:4px 0 6px;">'+cs.length+' trap'+(cs.length===1?'':'s')+' to collect · nearest first</div>'+cs.map(c=>card(c,stageBtns(c))).join(''):'<div style="text-align:center;color:var(--osv);font-size:13px;padding:14px;background:var(--sfc);border-radius:var(--rmd);border:1px dashed var(--olv);">No trap is waiting to be collected.</div>';}
  const labList=document.getElementById('tp-lab-list');if(labList){const cs=cycles.filter(c=>c.status==='recovered'&&mine(c));labList.innerHTML=cs.length?cs.map(c=>'<div onclick="_estTrapLabPick(\''+_estEsc(c.local_id)+'\')" style="cursor:pointer">'+card(c)+'</div>').join(''):'<div style="text-align:center;color:var(--osv);font-size:13px;padding:14px;background:var(--sfc);border-radius:var(--rmd);border:1px dashed var(--olv);">No recovered trap is waiting for its egg count.</div>';if(!cs.some(c=>c.local_id===_tp.labFor)){_tp.labFor='';const f=document.getElementById('tp-lab-form');if(f)f.style.display='none';}}
  const done=document.getElementById('tp-done-list');if(done){const cs=cycles.filter(c=>c.status!=='set'&&c.status!=='recovered').slice(0,20);done.innerHTML=cs.length?'<div style="font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--osv);margin:12px 0 6px;">Completed cycles</div>'+cs.map(c=>card(c)).join(''):'';}
  const list=document.getElementById('tp-list');if(list){const reads=_estTrapReads().filter(r=>r.kind==='light');list.innerHTML=_tp.kind==='light'?(reads.slice(0,30).map(r=>'<div class="hli"><div class="hli-hdr" style="cursor:default"><div class="hli-left"><div class="hli-num" style="background:#5e35b1;color:#fff;">L</div><div class="hli-info"><div class="hli-name">'+_estEsc(r.trap_code)+' · '+_estEsc(r.trap_date||'')+'</div><div class="hli-meta"><span>An '+r.anopheles+'</span><span>Cx '+r.culex+'</span><span>Ae '+r.aedes+'</span><span>Other '+r.other+'</span><span>'+r.hours+' h</span>'+(r.locality?'<span>'+_estEsc(r.locality)+'</span>':'')+(r.lat?'<a href="'+_estGmaps(r.lat,r.lng)+'" target="_blank" rel="noopener" style="color:var(--larval);font-weight:700;">Google Maps ↗</a>':'')+sync(r.local_id)+'</div></div></div></div></div>').join('')||'<div style="text-align:center;color:var(--osv);font-size:13px;padding:14px;background:var(--sfc);border-radius:var(--rmd);border:1px dashed var(--olv);">No light-trap readings yet.</div>'):'';}
  try{_estTrapMap();}catch(e){}
}
/* the Case based screen lists collections due and egg counts pending */
function _estTrapTasks(){
  const me=_estMe().toLowerCase();
  return _estCycles().filter(c=>(c.status==='set'||c.status==='recovered')&&(!me||String(c.assigned_to||c.read_by||'').toLowerCase()===me)).map(c=>({_kind:'ovitrap',id:c.local_id,due_at:c.status==='set'?c.collect_due:(c.collected_at||c.collect_due),c}));
}
function _estOviTaskCard(t){
  const c=t.c;const d=_estDueText(t);const col=d.late?'#ef5350':'#e65100';
  return '<div class="saved-item" style="border-left:3px solid var(--larval);margin-bottom:8px"><div class="sit-info" style="padding:2px 0"><div class="sit-headline"><span style="font-size:9px;background:rgba(33,150,243,.13);color:var(--larval);padding:1px 6px;border-radius:8px;font-weight:700;flex-shrink:0;">OVITRAP</span><div class="sit-title">'+(c.status==='set'?'Collect ':'Egg count for ')+_estEsc(c.trap_code)+(c.locality?' · '+_estEsc(c.locality):'')+'</div></div>'
    +'<div class="sit-meta">Set '+new Date(c.set_at).toLocaleDateString('en-IN',{day:'numeric',month:'short'})+(c.status==='set'?' · collect by '+new Date(c.collect_due).toLocaleDateString('en-IN',{day:'numeric',month:'short'})+' · <b style="color:'+col+'">'+_estEsc(d.txt)+'</b>':' · recovered '+new Date(c.collected_at).toLocaleDateString('en-IN',{day:'numeric',month:'short'})+' · egg count pending')+(c.district?' · '+_estEsc(c.district):'')+(c.lat?' · <a href="'+_estGmaps(c.lat,c.lng)+'" target="_blank" rel="noopener" style="color:var(--larval);font-weight:700;">Google Maps ↗</a>':'')+'</div>'
    +(c.status==='set'?'<div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap;">'+[['recovered','Collected','#2e7d32'],['lost','Lost','#6d4c41'],['damaged','Damaged','#c62828'],['dry','Dry','#ef6c00']].map(([s,l,cc])=>'<button onclick="_estTrapStage(\''+_estEsc(c.local_id)+'\',\''+s+'\')" style="flex:1;min-width:70px;height:34px;border-radius:var(--rmd);border:1.5px solid '+cc+';background:transparent;color:'+cc+';font-size:11px;font-weight:700;cursor:pointer;">'+l+'</button>').join('')+'</div>':'<button onclick="showScreen(\'traps\');_estTrapKind(\'ovitrap\');_estTrapTab(\'lab\');_estTrapLabPick(\''+_estEsc(c.local_id)+'\')" style="width:100%;height:36px;margin-top:8px;background:rgba(21,101,192,.08);border:1.5px solid #64b5f6;border-radius:var(--rmd);font-size:12px;font-weight:700;color:#1565c0;cursor:pointer;">Enter egg count</button>')+'</div></div>';
}
/* pull: my open cycles and the collection delay from Settings */
async function _estPullTraps(){
  if(!navigator.onLine||!window._estUser)return;
  try{const r=await fetch(SB_URL+'/rest/v1/thresholds?select=moderate&idx=eq.OVITRAP',{headers:_sbH()});if(r.ok){const j=await r.json();if(j&&j[0]&&+j[0].moderate>0)localStorage.setItem('est_ovi_days',String(+j[0].moderate));}}catch(e){}
  try{const u=window._estUser.username;const r=await fetch(SB_URL+'/rest/v1/ovitrap_readings?select=*&assigned_to=ilike.'+encodeURIComponent(u)+'&status=in.(set,recovered)&limit=300',{headers:_sbH()});if(!r.ok)return;const rows=await r.json();if(!Array.isArray(rows))return;
    const queued=new Set(_estJ(EST_PUSH_KEY).flatMap(it=>(Array.isArray(it.rows)?it.rows:[it.rows]).map(x=>x&&x.local_id)));const local=_estCycles();
    rows.forEach(row=>{if(!row.local_id||queued.has(row.local_id))return;const i=local.findIndex(c=>c.local_id===row.local_id);if(i>=0)local[i]=Object.assign({},local[i],row);else local.unshift(row);});
    _estJset(EST_CYCLES,local.slice(0,400));_estTrapRender();try{_estRenderTasks();}catch(e){}}catch(e){}
}
/* the deployment details form: state / district like the larval form, zone list, last values remembered */
function _estTrapScreen(){
  const last=_estTrapLast();const st=document.getElementById('tp-state');if(st&&st.options.length<2){try{populateStates('tp-state');}catch(e){}}
  const z=document.getElementById('tp-zone');if(z&&!z.options.length){const zs=(typeof ZONES!=='undefined'?ZONES:[]).slice();z.innerHTML='<option value="" disabled selected>Select zone…</option>'+zs.map(x=>'<option value="'+_estEsc(x)+'">'+_estEsc(x)+'</option>').join('')+'<option value="Other">Other</option>';}
  const g=(id,v)=>{const el=document.getElementById(id);if(el&&v&&!el.value)el.value=v;};
  if(st&&last.state)st.value=last.state;try{if(st)populateDistricts('tp-state','tp-district');}catch(e){}
  if(last.district){const d=document.getElementById('tp-district');if(d)d.value=last.district;}
  if(z&&last.zone){if([...z.options].some(o=>o.value===last.zone))z.value=last.zone;else{z.value='Other';g('tp-zone-other',last.zone);}}
  g('tp-locality',last.locality);g('tp-workers',last.workers);g('tp-officers',last.officers);const dt=document.getElementById('tp-date');if(dt&&!dt.value)dt.value=todayStr();
  const zo=document.getElementById('tp-zone-other');if(zo)zo.style.display=(z&&z.value==='Other')?'block':'none';
  _estTrapKind(_tp.kind);_estTrapTab(_tp.tab);setTimeout(_estTrapOptions,1500);setTimeout(_estTrapOptions,5000);
}
/* the warm GPS watch reports with prefix 'tp' on this screen: draw it on the trap GPS card, never on the survey state */
function _estTrapGpsLive(){_estTrapGpsCard();try{_estTrapMap();}catch(e){}}
document.addEventListener('DOMContentLoaded',()=>{const _ss4=window.showScreen;window.showScreen=function(id){const r=_ss4.apply(this,arguments);try{if(id==='traps')_estTrapScreen();}catch(e){}return r;};const _pm2=window._estPullMaster;if(typeof _pm2==='function')window._estPullMaster=async function(){const r=await _pm2.apply(this,arguments);try{await _estPullTraps();}catch(e){}return r;};
  const _gok=window.gpsOK,_gfail=window.gpsFail,_gpill=window.setGpsPill;
  if(typeof _gok==='function')window.gpsOK=function(pfx){if(pfx==='tp'){_estTrapGpsLive();return;}return _gok.apply(this,arguments);};
  if(typeof _gfail==='function')window.gpsFail=function(pfx,msg){if(pfx==='tp'){const st=document.getElementById('tp-gps-status'),cr=document.getElementById('tp-gps-coords'),dot=document.getElementById('tp-gps-dot');if(dot){dot.style.animation='none';dot.style.background='rgba(186,26,26,.1)';}if(st)st.textContent='No GPS fix';if(cr)cr.textContent=msg||'Move to open sky and tap Auto-Detect GPS again';if(typeof _gpill==='function')_gpill('tp',msg||'GPS failed — move to open sky and retry','err');return;}return _gfail.apply(this,arguments);};
  if(typeof _gpill==='function')window.setGpsPill=function(pfx,msg,type){const r=_gpill.apply(this,arguments);if(pfx==='tp'&&type!=='err'){try{_estTrapGpsCard();}catch(e){}}return r;};
});

/* ── where each trap was placed: a real map (OpenStreetMap tiles when online, plain grid offline),
   one pin per trap with its code, you-are-here, scale bar; Web Mercator so pins sit on the tiles ── */
function _estTrapCoord(t){const la=parseFloat(t&&t.lat),ln=parseFloat(t&&t.lng);return la&&ln?la.toFixed(5)+'N, '+ln.toFixed(5)+'E'+(t.gpsAccuracy?' ±'+Math.round(t.gpsAccuracy)+' m':''):'no GPS yet';}
function _estTrapRefix(){
  if(!_tp.trap){showToast('Pick a trap first','warn');return;}const here=_estHere();if(!here){showToast('Waiting for a GPS fix — stand at the trap and try again','warn');return;}
  if(here.acc>EST_GPS_MAX_M){showToast('GPS is ±'+Math.round(here.acc)+' m — wait for ±'+EST_GPS_MAX_M+' m or better before re-fixing','warn');return;}
  const all=_estJ(EST_OT_KEY);const t=all.find(x=>_estTrapKey(x)===_tp.trap);if(!t){showToast('Trap not found','warn');return;}
  t.lat=here.lat;t.lng=here.lng;t.gpsAccuracy=here.acc||null;t._grid=_estGridCell(t.lat,t.lng);_estJset(EST_OT_KEY,all);
  const cycles=_estCycles();cycles.forEach(c=>{if(_estTrapKey(c)===_tp.trap&&c.status==='set'){c.lat=t.lat;c.lng=t.lng;c.gps_accuracy=t.gpsAccuracy;c._grid=t._grid;_estQueuePush('ovitrap_readings',[c],'local_id');}});_estJset(EST_CYCLES,cycles);
  _estQueuePush('ovitraps',[{trap_code:t.trap_code,kind:t.kind||'ovitrap',deployed_on:t.deployed_on||null,district:t.district||'',locality:t.locality||'',lat:t.lat,lng:t.lng,created_by:t.created_by||_estMe()}],t.deployed_on?'trap_code,created_by,deployed_on':'trap_code,created_by');_estFlushPushQueue().catch(()=>{});
  _estTrapOptions();_estTrapRender();showToast(t.trap_code+' pinned at your GPS ±'+(here.acc?Math.round(here.acc):'?')+' m ✓','check');
}
function _estTrapMapPick(key){_tp.trap=key;_estTrapOptions();}
/* Web Mercator helpers (pixel space at a zoom level, 256-px tiles) */
const _estMerc={x:(ln,z)=>(ln+180)/360*256*Math.pow(2,z),y:(la,z)=>{const s=Math.sin(la*Math.PI/180);return (0.5-Math.log((1+s)/(1-s))/(4*Math.PI))*256*Math.pow(2,z);}};
function _estTrapMap(){
  const host=document.getElementById(_tp.tab==='collect'&&_tp.kind==='ovitrap'?'tp-map-collect':'tp-map');if(!host)return;const other=document.getElementById(host.id==='tp-map'?'tp-map-collect':'tp-map');if(other)other.innerHTML='';
  const here=_estHere();const today=_estLocalDate();const cycles=_estCycles();
  const open=new Set(cycles.filter(c=>c.status==='set'||c.status==='recovered').map(c=>_estTrapKey(c)));const setNow=new Set(cycles.filter(c=>c.status==='set').map(c=>_estTrapKey(c)));
  const lastRead={};cycles.forEach(c=>{const k=_estTrapKey(c);if(c.status==='read'&&(!lastRead[k]||(c.lab_at||'')>(lastRead[k].lab_at||'')))lastRead[k]=c;});
  /* deployment tab: today's traps, open cycles and permanent (undated) traps; collection tab: traps waiting to be collected */
  const traps=_estJ(EST_OT_KEY).filter(t=>(t.kind||'ovitrap')===_tp.kind&&parseFloat(t.lat)&&parseFloat(t.lng)).filter(t=>{const k=_estTrapKey(t);return host.id==='tp-map-collect'?setNow.has(k):(!t.deployed_on||t.deployed_on===today||open.has(k)||k===_tp.trap);});
  const pts=traps.map(t=>({la:+t.lat,ln:+t.lng,t}));if(here)pts.push({la:here.lat,ln:here.lng,me:true});
  if(!pts.length){host.innerHTML='<div style="height:150px;display:flex;align-items:center;justify-content:center;border-radius:8px;background:var(--sfc);border:1px dashed var(--olv);font-size:11px;color:var(--osv);text-align:center;padding:0 12px">The map shows a pin for every trap once it has a GPS point</div>';return;}
  const W=340,H=210,PAD=24;
  let minLa=Math.min(...pts.map(p=>p.la)),maxLa=Math.max(...pts.map(p=>p.la)),minLn=Math.min(...pts.map(p=>p.ln)),maxLn=Math.max(...pts.map(p=>p.ln));
  const padLa=Math.max((maxLa-minLa)*0.2,0.0003),padLn=Math.max((maxLn-minLn)*0.2,0.0003/Math.cos(minLa*Math.PI/180));minLa-=padLa;maxLa+=padLa;minLn-=padLn;maxLn+=padLn;
  let z=18;for(;z>2;z--){if(_estMerc.x(maxLn,z)-_estMerc.x(minLn,z)<=W-2*PAD&&_estMerc.y(minLa,z)-_estMerc.y(maxLa,z)<=H-2*PAD)break;}
  const cx=(_estMerc.x(minLn,z)+_estMerc.x(maxLn,z))/2,cy=(_estMerc.y(minLa,z)+_estMerc.y(maxLa,z))/2;const ox=cx-W/2,oy=cy-H/2;
  const X=ln=>_estMerc.x(ln,z)-ox,Y=la=>_estMerc.y(la,z)-oy;
  const mpp=156543.03392*Math.cos(((minLa+maxLa)/2)*Math.PI/180)/Math.pow(2,z);const scaleM=[20,50,100,200,500,1000,2000].find(m=>m/mpp>=50)||5000;const scalePx=scaleM/mpp;
  let g='';const online=navigator.onLine!==false;
  if(online){const tx0=Math.floor(ox/256),tx1=Math.floor((ox+W)/256),ty0=Math.floor(oy/256),ty1=Math.floor((oy+H)/256);const n=Math.pow(2,z);
    for(let tx=tx0;tx<=tx1;tx++)for(let ty=ty0;ty<=ty1;ty++){if(ty<0||ty>=n)continue;const wx=((tx%n)+n)%n;g+='<image href="https://tile.openstreetmap.org/'+z+'/'+wx+'/'+ty+'.png" x="'+(tx*256-ox).toFixed(1)+'" y="'+(ty*256-oy).toFixed(1)+'" width="256" height="256" opacity="0.92"/>';}}
  else{for(let i=1;i<6;i++)g+='<line x1="0" x2="'+W+'" y1="'+(H/6*i).toFixed(1)+'" y2="'+(H/6*i).toFixed(1)+'" stroke="rgba(0,0,0,.05)"/><line y1="0" y2="'+H+'" x1="'+(W/6*i).toFixed(1)+'" x2="'+(W/6*i).toFixed(1)+'" stroke="rgba(0,0,0,.05)"/>';}
  if(here){const hx=X(here.lng),hy=Y(here.lat);const r=here.acc?Math.min(60,Math.max(9,here.acc/mpp)):9;g+='<circle cx="'+hx.toFixed(1)+'" cy="'+hy.toFixed(1)+'" r="'+r.toFixed(1)+'" fill="rgba(33,150,243,.16)" stroke="rgba(33,150,243,.5)" stroke-width="1"/><circle cx="'+hx.toFixed(1)+'" cy="'+hy.toFixed(1)+'" r="4.5" fill="#1565c0" stroke="#fff" stroke-width="2"><title>You are here'+(here.acc?' ±'+Math.round(here.acc)+' m':'')+'</title></circle>';}
  /* labels: right of the pin by default; when that box would leave the map or sit on another label, try below-right, left, below-left */
  const placed=[];const hit=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
  const pinsSorted=traps.slice().sort((a,b)=>Y(+a.lat)-Y(+b.lat));
  pinsSorted.forEach(t=>{const k=_estTrapKey(t);const x=X(+t.lng),y=Y(+t.lat);const on=k===_tp.trap;const col=setNow.has(k)?'#ff9800':lastRead[k]?(lastRead[k].positive?'#e53935':'#2e7d32'):(t.kind==='light'?'#5e35b1':'#1565c0');
    const label=t.trap_code;const w=label.length*6.2+6,h=15;const cands=[{x:x+12,y:y-16},{x:x+8,y:y+3},{x:x-12-w,y:y-16},{x:x-8-w,y:y+3},{x:x-w/2,y:y+3}];
    let box=cands.find(c=>c.x>=2&&c.x+w<=W-2&&c.y>=2&&c.y+h<=H-22&&!placed.some(p=>hit({x:c.x,y:c.y,w,h},p)))||cands[0];box={x:box.x,y:box.y,w,h};placed.push(box);
    g+='<g onclick="_estTrapMapPick(\''+_estEsc(k)+'\')" style="cursor:pointer"><path d="M'+x.toFixed(1)+' '+(y-16).toFixed(1)+' c-6 0 -9 5 -9 9 c0 6 9 16 9 16 s9 -10 9 -16 c0 -4 -3 -9 -9 -9z" fill="'+col+'" stroke="'+(on?'#1c1b1f':'#fff')+'" stroke-width="'+(on?2.2:1.5)+'"/><circle cx="'+x.toFixed(1)+'" cy="'+(y-7.5).toFixed(1)+'" r="2.8" fill="#fff"/><rect x="'+box.x.toFixed(1)+'" y="'+box.y.toFixed(1)+'" width="'+w.toFixed(1)+'" height="'+h+'" rx="3" fill="rgba(255,255,255,.92)" stroke="'+col+'" stroke-width="1"/><text x="'+(box.x+3).toFixed(1)+'" y="'+(box.y+11).toFixed(1)+'" font-size="10" font-weight="700" fill="#1c1b1f" font-family="system-ui,sans-serif">'+_estEsc(label)+'</text><title>'+_estEsc(_estTrapLabel(t)+' · '+_estTrapCoord(t)+(t.locality?' · '+t.locality:''))+'</title></g>';});
  g+='<rect x="8" y="'+(H-20)+'" width="'+(scalePx+46).toFixed(1)+'" height="16" rx="3" fill="rgba(255,255,255,.85)"/><line x1="12" x2="'+(12+scalePx).toFixed(1)+'" y1="'+(H-9)+'" y2="'+(H-9)+'" stroke="#1c1b1f" stroke-width="2"/><text x="'+(16+scalePx).toFixed(1)+'" y="'+(H-7)+'" font-size="9" fill="#37474f" font-family="system-ui,sans-serif">'+(scaleM>=1000?(scaleM/1000)+' km':scaleM+' m')+'</text>';
  if(online)g+='<text x="'+(W-4)+'" y="'+(H-5)+'" font-size="7.5" fill="#546e7a" text-anchor="end" font-family="system-ui,sans-serif">© OpenStreetMap contributors</text>';
  host.innerHTML='<svg viewBox="0 0 '+W+' '+H+'" width="100%" style="display:block;border-radius:8px;background:#e8eef5;border:1px solid var(--olv)">'+g+'</svg><div style="font-size:9.5px;color:var(--osv);margin-top:4px;display:flex;gap:9px;flex-wrap:wrap"><span><i style="display:inline-block;width:7px;height:7px;border-radius:50%;background:#ff9800"></i> set, to collect</span><span><i style="display:inline-block;width:7px;height:7px;border-radius:50%;background:#e53935"></i> last count positive</span><span><i style="display:inline-block;width:7px;height:7px;border-radius:50%;background:#2e7d32"></i> negative</span><span><i style="display:inline-block;width:7px;height:7px;border-radius:50%;background:#1565c0"></i> registered / you</span>'+(online?'':'<span>offline · no base map</span>')+'</div>';
}
