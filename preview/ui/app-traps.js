/* ── TRAP MODULE (preview): ovitrap cycles and UV light traps, separate from the larval survey ──
   Traps are fixed points with an automatic code (OT-01, OT-02… / LT-01…) and the GPS of the
   phone when they were registered. An ovitrap goes through one cycle per week:
     set (deployed; collection due after N days, N from Settings on the dashboard, default 7)
     → recovered / lost / damaged / dry (marked by the worker who collects it)
     → read (egg count after the microscope; positive when eggs > 0)
   Ovitrap index = positive / recovered · egg density = mean eggs per positive trap.
   A light-trap reading is one trap on one night: mosquitoes by genus for the hours it ran.
   Everything is kept on the phone and pushed through the offline queue. */
const EST_TRAP_READ='est_trap_readings', EST_TRAP_LAST='est_trap_last', EST_CYCLES='est_trap_cycles';
let _tp={kind:'ovitrap',tab:'set',trap:'',eggs:0,an:0,cx:0,ae:0,ot:0,labFor:''};
const _EST_STAGE={set:'Set',recovered:'Recovered',lost:'Lost',damaged:'Damaged',dry:'Dry',read:'Read'};
function _estTrapReads(){return _estJ(EST_TRAP_READ);}
function _estCycles(){return _estJ(EST_CYCLES);}
function _estOviDays(){const n=parseInt(localStorage.getItem('est_ovi_days')||'7');return n>0?n:7;}
function _estTrapNextCode(kind){const pfx=kind==='light'?'LT-':'OT-';let max=0;_estJ(EST_OT_KEY).filter(t=>(t.kind||'ovitrap')===kind).forEach(t=>{const m=/^(?:OT|LT)-(\d+)$/i.exec(t.trap_code||'');if(m)max=Math.max(max,+m[1]);});return pfx+String(max+1).padStart(2,'0');}
function _estTrapKind(k){_tp.kind=k;_tp.trap='';document.querySelectorAll('#tp-kind .sdf-chip').forEach(b=>b.classList.toggle('active',b.dataset.k===k));const ov=document.getElementById('tp-ovi'),lt=document.getElementById('tp-light'),tabs=document.getElementById('tp-tabs');if(ov)ov.style.display=k==='ovitrap'?'block':'none';if(lt)lt.style.display=k==='light'?'block':'none';if(tabs)tabs.style.display=k==='ovitrap'?'block':'none';_estTrapOptions();_estTrapRender();}
function _estTrapTab(t){_tp.tab=t;document.querySelectorAll('#tp-tabs .sdf-chip').forEach(b=>b.classList.toggle('active',b.dataset.t===t));['set','collect','lab'].forEach(x=>{const el=document.getElementById('tp-'+x);if(el)el.style.display=x===t?'block':'none';});_estTrapRender();}
function _estTrapPlace(){const d=(document.getElementById('tp-district')||{}).value||'',l=((document.getElementById('tp-locality')||{}).value||'').trim();_estJset(EST_TRAP_LAST,{district:d,locality:l});_estTrapOptions();}
function _estTrapLast(){const l=_estJ(EST_TRAP_LAST);return Array.isArray(l)?{}:l;}
function _estTrapOptions(){
  const here=_estHere();const dist=_estTrapLast().district||'';
  let traps=_estJ(EST_OT_KEY).filter(t=>(t.kind||'ovitrap')===_tp.kind&&(!dist||!t.district||t.district===dist));
  traps=traps.map(t=>Object.assign({},t,{_d:here&&t.lat&&t.lng?_estDistM(here.lat,here.lng,+t.lat,+t.lng):1e9})).sort((a,b)=>a._d-b._d);
  const setNow=new Set(_estCycles().filter(c=>c.status==='set').map(c=>c.trap_code));
  const cur=_tp.trap;const sels=[document.getElementById('tp-trap'),document.getElementById('tp-trap-l')].filter(Boolean);if(!sels.length)return;const sel={};
  sels.forEach(s=>{s.innerHTML='<option value="" disabled'+(cur?'':' selected')+'>Select trap…</option>'+traps.slice(0,80).map(t=>'<option value="'+_estEsc(t.trap_code)+'"'+(t.trap_code===cur?' selected':'')+'>'+_estEsc(t.trap_code)+(t.locality?' · '+_estEsc(t.locality):'')+(t._d<1e9?' · '+(t._d<1000?Math.round(t._d)+' m':(t._d/1000).toFixed(1)+' km'):'')+(setNow.has(t.trap_code)?' · set, awaiting collection':'')+'</option>').join('')+'<option value="__new">+ New trap '+_estTrapNextCode(_tp.kind)+' at my GPS</option>';});
  const gps=document.getElementById('tp-gps');if(gps){gps.textContent=here?'GPS ready ±'+(here.acc?Math.round(here.acc):'?')+' m':'Waiting for GPS…';gps.style.color=here?'var(--primary)':'#e65100';}
}
function _estTrapPick(v){
  if(v==='__new'){const here=_estHere();const last=_estTrapLast();const all=_estJ(EST_OT_KEY);const code=_estTrapNextCode(_tp.kind);
    const t={trap_code:code,kind:_tp.kind,district:last.district||'',locality:last.locality||'',lat:here?here.lat:null,lng:here?here.lng:null,gpsAccuracy:here&&here.acc||null,_local:true};all.push(t);_estJset(EST_OT_KEY,all);
    _estQueuePush('ovitraps',[{trap_code:t.trap_code,kind:t.kind,district:t.district,locality:t.locality,lat:t.lat,lng:t.lng,created_by:(window._estUser&&window._estUser.username)||''}],'trap_code');_estFlushPushQueue().catch(()=>{});
    _tp.trap=code;_estTrapOptions();showToast('Trap '+code+' registered'+(here?' at your GPS':' — no GPS fix yet, stand at the trap and set it again later')+' ✓','check');return;}
  _tp.trap=v;
}
function _estTrapCnt(k,d){_tp[k]=Math.max(0,(+_tp[k]||0)+d);const e=document.getElementById('tp-'+k);if(e)e.textContent=_tp[k];const p=document.getElementById('tp-pos');if(p&&k==='eggs')p.textContent=_tp.eggs>0?'Positive':'Negative';const tot=document.getElementById('tp-total');if(tot)tot.textContent=_tp.an+_tp.cx+_tp.ae+_tp.ot;}
/* ovitrap: set (deploy) */
function _estTrapSet(){
  if(_tp.kind!=='ovitrap')return;if(!_tp.trap){showToast('Pick a trap first','warn');return;}
  const t=_estJ(EST_OT_KEY).find(x=>x.trap_code===_tp.trap)||{};const me=(window._estUser&&window._estUser.username)||'';const last=_estTrapLast();
  const cycles=_estCycles();if(cycles.some(c=>c.trap_code===_tp.trap&&c.status==='set')){showToast(_tp.trap+' is already set — collect it first','warn');return;}
  const now=new Date();const due=new Date(now.getTime()+_estOviDays()*864e5);const here=_estHere();
  const row={local_id:'ov-'+_tp.trap+'-'+now.toISOString().slice(0,10),trap_code:_tp.trap,district:t.district||last.district||'',locality:t.locality||last.locality||'',week_start:_estMonday(now),set_at:now.toISOString(),collect_due:due.toISOString(),status:'set',assigned_to:me,read_by:me,eggs:0,positive:false,lat:t.lat||(here&&here.lat)||null,lng:t.lng||(here&&here.lng)||null};
  cycles.unshift(row);_estJset(EST_CYCLES,cycles.slice(0,400));_estQueuePush('ovitrap_readings',[row],'local_id');_estFlushPushQueue().catch(()=>{});
  _tp.trap='';_estTrapOptions();_estTrapRender();try{_estRenderTasks();}catch(e){}
  showToast(row.trap_code+' set · collect by '+due.toLocaleDateString('en-IN',{day:'numeric',month:'short'})+' ✓','check');
}
/* ovitrap: collect (stage) */
function _estTrapStage(local_id,status){
  const cycles=_estCycles();const c=cycles.find(x=>x.local_id===local_id);if(!c)return;const me=(window._estUser&&window._estUser.username)||'';
  c.status=status;c.collected_at=new Date().toISOString();c.read_by=me;if(status!=='recovered'){c.read_date=_estLocalDate();c.eggs=0;c.positive=false;}
  _estJset(EST_CYCLES,cycles);_estQueuePush('ovitrap_readings',[c],'local_id');_estFlushPushQueue().catch(()=>{});
  _estTrapRender();try{_estRenderTasks();}catch(e){}
  showToast(c.trap_code+' marked '+_EST_STAGE[status].toLowerCase()+(status==='recovered'?' — enter the egg count under Lab':'')+' ✓','check');
}
/* ovitrap: lab (egg count) */
function _estTrapLabPick(local_id){_tp.labFor=local_id;_tp.eggs=0;_estTrapCnt('eggs',0);document.querySelectorAll('#tp-lab-list .hli').forEach(el=>el.classList.toggle('on',el.dataset.id===local_id));const f=document.getElementById('tp-lab-form');if(f)f.style.display=local_id?'block':'none';const n=document.getElementById('tp-lab-name');if(n){const c=_estCycles().find(x=>x.local_id===local_id);n.textContent=c?c.trap_code+(c.locality?' · '+c.locality:'')+' · set '+new Date(c.set_at).toLocaleDateString('en-IN',{day:'numeric',month:'short'}):'';}}
function _estTrapLabSave(){
  const cycles=_estCycles();const c=cycles.find(x=>x.local_id===_tp.labFor);if(!c){showToast('Pick a recovered trap first','warn');return;}
  const me=(window._estUser&&window._estUser.username)||'';c.status='read';c.eggs=_tp.eggs;c.positive=_tp.eggs>0;c.lab_at=new Date().toISOString();c.read_date=_estLocalDate();c.read_by=me;
  _estJset(EST_CYCLES,cycles);_estQueuePush('ovitrap_readings',[c],'local_id');_estFlushPushQueue().catch(()=>{});
  _tp.labFor='';_tp.eggs=0;_estTrapCnt('eggs',0);_estTrapRender();showToast(c.trap_code+': '+c.eggs+' eggs · '+(c.positive?'positive':'negative')+' ✓','check');
}
/* light trap: one reading per night */
function _estTrapLog(){
  if(_tp.kind!=='light'){_estTrapSet();return;}
  if(!_tp.trap){showToast('Pick a trap first','warn');return;}
  const t=_estJ(EST_OT_KEY).find(x=>x.trap_code===_tp.trap)||{};const me=(window._estUser&&window._estUser.username)||'';const date=_estLocalDate();const last=_estTrapLast();const dist=t.district||last.district||'',loc=t.locality||last.locality||'';
  const reads=_estTrapReads();const local_id='lt-'+_tp.trap+'-'+date;if(reads.some(r=>r.local_id===local_id)){showToast('A reading for '+_tp.trap+' today is already logged','warn');return;}
  const hours=parseFloat((document.getElementById('tp-hours')||{}).value)||12;const row={local_id,kind:'light',trap_code:_tp.trap,district:dist,locality:loc,trap_date:date,hours,anopheles:_tp.an,culex:_tp.cx,aedes:_tp.ae,other:_tp.ot,total:_tp.an+_tp.cx+_tp.ae+_tp.ot,remark:((document.getElementById('tp-remark')||{}).value||'').trim()||null,read_by:me};
  _estQueuePush('lighttrap_readings',[Object.assign({},row,{kind:undefined})],'local_id');reads.unshift(Object.assign({at:new Date().toISOString(),lat:t.lat||null,lng:t.lng||null},row));_estJset(EST_TRAP_READ,reads.slice(0,500));
  _tp.trap='';_tp.an=0;_tp.cx=0;_tp.ae=0;_tp.ot=0;['an','cx','ae','ot'].forEach(k=>_estTrapCnt(k,0));const rm=document.getElementById('tp-remark');if(rm)rm.value='';
  _estTrapOptions();_estTrapRender();showToast('Light-trap reading logged ✓','check');_estFlushPushQueue().catch(()=>{});
}
/* ovitrap index variables for a date window */
function _estOviStats(from,to){
  const cs=_estCycles().filter(c=>{const d=new Date(c.set_at||c.read_date||0);return d>=from&&d<=to;});
  const set=cs.length,recovered=cs.filter(c=>c.status==='recovered'||c.status==='read').length,lost=cs.filter(c=>c.status==='lost').length,damaged=cs.filter(c=>c.status==='damaged').length,dry=cs.filter(c=>c.status==='dry').length,read=cs.filter(c=>c.status==='read'),pos=read.filter(c=>c.positive);
  return {set,recovered,lost,damaged,dry,read:read.length,positive:pos.length,oi:recovered?pos.length/recovered:null,density:pos.length?pos.reduce((a,c)=>a+(+c.eggs||0),0)/pos.length:null,pendingLab:cs.filter(c=>c.status==='recovered').length,awaiting:cs.filter(c=>c.status==='set').length};
}
function _estTrapRender(){
  const me=((window._estUser&&window._estUser.username)||'').toLowerCase();const cycles=_estCycles();const mine=c=>!me||String(c.assigned_to||c.read_by||'').toLowerCase()===me;
  const fmt=t=>t?new Date(t).toLocaleDateString('en-IN',{day:'numeric',month:'short'}):'—';const dueTxt=c=>{const d=_estDueText({due_at:c.collect_due});return '<b style="color:'+(d.late?'#ef5350':'#e65100')+'">'+_estEsc(d.txt)+'</b>';};
  const q=new Set(_estJ(EST_PUSH_KEY).flatMap(it=>(Array.isArray(it.rows)?it.rows:[it.rows]).map(r=>r&&r.local_id)));const sync=id=>'<span style="color:'+(q.has(id)?'#e65100':'var(--primary)')+'">'+(q.has(id)?'Waiting to sync':'Synced')+'</span>';
  const card=(c,extra)=>'<div class="hli" data-id="'+_estEsc(c.local_id)+'"><div class="hli-hdr" style="cursor:default"><div class="hli-left"><div class="hli-num" style="background:var(--larval);color:#fff;">O</div><div class="hli-info"><div class="hli-name">'+_estEsc(c.trap_code)+(c.locality?' · '+_estEsc(c.locality):'')+'</div><div class="hli-meta"><span>Set '+fmt(c.set_at)+'</span><span>'+_EST_STAGE[c.status]+'</span>'+(c.status==='set'?'<span>'+dueTxt(c)+'</span>':'')+(c.status==='read'?'<span>Eggs '+c.eggs+' · '+(c.positive?'positive':'negative')+'</span>':'')+(c.lat?'<span style="color:var(--larval)">GPS✓</span>':'')+sync(c.local_id)+'</div></div></div></div>'+(extra||'')+'</div>';
  const stageBtns=c=>'<div style="display:flex;gap:6px;padding:0 10px 10px;flex-wrap:wrap;">'+[['recovered','Collected','#2e7d32'],['lost','Lost','#6d4c41'],['damaged','Damaged','#c62828'],['dry','Dry','#ef6c00']].map(([s,l,col])=>'<button onclick="_estTrapStage(\''+_estEsc(c.local_id)+'\',\''+s+'\')" style="flex:1;min-width:70px;height:34px;border-radius:var(--rmd);border:1.5px solid '+col+';background:transparent;color:'+col+';font-size:11px;font-weight:700;cursor:pointer;">'+l+'</button>').join('')+'</div>';
  const setList=document.getElementById('tp-set-list');if(setList){const cs=cycles.filter(c=>c.status==='set'&&mine(c)).sort((a,b)=>new Date(a.collect_due)-new Date(b.collect_due));setList.innerHTML=cs.length?'<div style="font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--osv);margin:12px 0 6px;">Traps now set ('+cs.length+')</div>'+cs.map(c=>card(c)).join(''):'';}
  const colList=document.getElementById('tp-collect-list');if(colList){const cs=cycles.filter(c=>c.status==='set'&&mine(c)).sort((a,b)=>new Date(a.collect_due)-new Date(b.collect_due));colList.innerHTML=cs.length?cs.map(c=>card(c,stageBtns(c))).join(''):'<div style="text-align:center;color:var(--osv);font-size:13px;padding:14px;background:var(--sfc);border-radius:var(--rmd);border:1px dashed var(--olv);">No trap is waiting to be collected.</div>';}
  const labList=document.getElementById('tp-lab-list');if(labList){const cs=cycles.filter(c=>c.status==='recovered'&&mine(c));labList.innerHTML=cs.length?cs.map(c=>'<div onclick="_estTrapLabPick(\''+_estEsc(c.local_id)+'\')" style="cursor:pointer">'+card(c)+'</div>').join(''):'<div style="text-align:center;color:var(--osv);font-size:13px;padding:14px;background:var(--sfc);border-radius:var(--rmd);border:1px dashed var(--olv);">No recovered trap is waiting for its egg count.</div>';if(!cs.some(c=>c.local_id===_tp.labFor)){_tp.labFor='';const f=document.getElementById('tp-lab-form');if(f)f.style.display='none';}}
  const done=document.getElementById('tp-done-list');if(done){const cs=cycles.filter(c=>c.status!=='set'&&c.status!=='recovered').slice(0,20);done.innerHTML=cs.length?'<div style="font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--osv);margin:12px 0 6px;">Completed cycles</div>'+cs.map(c=>card(c)).join(''):'';}
  const sum=document.getElementById('tp-summary');if(sum){const n=new Date();const s=_estOviStats(new Date(n.getTime()-28*864e5),n);sum.innerHTML=_tp.kind==='ovitrap'?'Last 4 weeks: set <b>'+s.set+'</b> · recovered <b>'+s.recovered+'</b> · lost/damaged/dry <b>'+(s.lost+s.damaged+s.dry)+'</b> · positive <b>'+s.positive+'</b> · <b>OI '+(s.oi==null?'—':(s.oi*100).toFixed(0)+'%')+'</b> (positive ÷ recovered) · egg density <b>'+(s.density==null?'—':s.density.toFixed(1))+'</b> eggs per positive trap'+(s.awaiting?' · '+s.awaiting+' awaiting collection':'')+(s.pendingLab?' · '+s.pendingLab+' awaiting egg count':''):(()=>{const wk=_estMonday(new Date());const lt=_estTrapReads().filter(r=>r.kind==='light'&&r.trap_date>=wk);return lt.length?'This week: '+lt.reduce((a,r)=>a+r.total,0)+' mosquitoes in '+lt.length+' trap-night'+(lt.length===1?'':'s'):'No light-trap reading this week';})();}
  const list=document.getElementById('tp-list');if(list){const reads=_estTrapReads().filter(r=>r.kind==='light');list.innerHTML=_tp.kind==='light'?(reads.slice(0,30).map(r=>'<div class="hli"><div class="hli-hdr" style="cursor:default"><div class="hli-left"><div class="hli-num" style="background:#5e35b1;color:#fff;">L</div><div class="hli-info"><div class="hli-name">'+_estEsc(r.trap_code)+' · '+_estEsc(r.trap_date||'')+'</div><div class="hli-meta"><span>An '+r.anopheles+'</span><span>Cx '+r.culex+'</span><span>Ae '+r.aedes+'</span><span>Other '+r.other+'</span><span>'+r.hours+' h</span>'+(r.locality?'<span>'+_estEsc(r.locality)+'</span>':'')+sync(r.local_id)+'</div></div></div></div></div>').join('')||'<div style="text-align:center;color:var(--osv);font-size:13px;padding:14px;background:var(--sfc);border-radius:var(--rmd);border:1px dashed var(--olv);">No light-trap readings yet.</div>'):'';}
}
/* the Case based screen lists collections due and egg counts pending */
function _estTrapTasks(){
  const me=((window._estUser&&window._estUser.username)||'').toLowerCase();
  return _estCycles().filter(c=>(c.status==='set'||c.status==='recovered')&&(!me||String(c.assigned_to||c.read_by||'').toLowerCase()===me)).map(c=>({_kind:'ovitrap',id:c.local_id,due_at:c.status==='set'?c.collect_due:(c.collected_at||c.collect_due),c}));
}
function _estOviTaskCard(t){
  const c=t.c;const d=_estDueText(t);const col=d.late?'#ef5350':'#e65100';
  return '<div class="saved-item" style="border-left:3px solid var(--larval);margin-bottom:8px"><div class="sit-info" style="padding:2px 0"><div class="sit-headline"><span style="font-size:9px;background:rgba(33,150,243,.13);color:var(--larval);padding:1px 6px;border-radius:8px;font-weight:700;flex-shrink:0;">OVITRAP</span><div class="sit-title">'+(c.status==='set'?'Collect ':'Egg count for ')+_estEsc(c.trap_code)+(c.locality?' · '+_estEsc(c.locality):'')+'</div></div>'
    +'<div class="sit-meta">Set '+new Date(c.set_at).toLocaleDateString('en-IN',{day:'numeric',month:'short'})+(c.status==='set'?' · collect by '+new Date(c.collect_due).toLocaleDateString('en-IN',{day:'numeric',month:'short'})+' · <b style="color:'+col+'">'+_estEsc(d.txt)+'</b>':' · recovered '+new Date(c.collected_at).toLocaleDateString('en-IN',{day:'numeric',month:'short'})+' · egg count pending')+(c.district?' · '+_estEsc(c.district):'')+'</div>'
    +(c.status==='set'?'<div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap;">'+[['recovered','Collected','#2e7d32'],['lost','Lost','#6d4c41'],['damaged','Damaged','#c62828'],['dry','Dry','#ef6c00']].map(([s,l,cc])=>'<button onclick="_estTrapStage(\''+_estEsc(c.local_id)+'\',\''+s+'\')" style="flex:1;min-width:70px;height:34px;border-radius:var(--rmd);border:1.5px solid '+cc+';background:transparent;color:'+cc+';font-size:11px;font-weight:700;cursor:pointer;">'+l+'</button>').join('')+'</div>':'<button onclick="showScreen(\'traps\');_estTrapKind(\'ovitrap\');_estTrapTab(\'lab\');_estTrapLabPick(\''+_estEsc(c.local_id)+'\')" style="width:100%;height:36px;margin-top:8px;background:rgba(21,101,192,.08);border:1.5px solid #64b5f6;border-radius:var(--rmd);font-size:12px;font-weight:700;color:#1565c0;cursor:pointer;">Enter egg count</button>')+'</div></div>';
}
/* pull: the cycles assigned to me and the collection delay from Settings */
async function _estPullTraps(){
  if(!navigator.onLine||!window._estUser)return;
  try{const r=await fetch(SB_URL+'/rest/v1/thresholds?select=moderate&idx=eq.OVITRAP',{headers:_sbH()});if(r.ok){const j=await r.json();if(j&&j[0]&&+j[0].moderate>0)localStorage.setItem('est_ovi_days',String(+j[0].moderate));}}catch(e){}
  try{const u=window._estUser.username;const r=await fetch(SB_URL+'/rest/v1/ovitrap_readings?select=*&assigned_to=ilike.'+encodeURIComponent(u)+'&status=in.(set,recovered)&limit=300',{headers:_sbH()});if(!r.ok)return;const rows=await r.json();if(!Array.isArray(rows))return;
    const queued=new Set(_estJ(EST_PUSH_KEY).flatMap(it=>(Array.isArray(it.rows)?it.rows:[it.rows]).map(x=>x&&x.local_id)));const local=_estCycles();
    rows.forEach(row=>{if(!row.local_id||queued.has(row.local_id))return;const i=local.findIndex(c=>c.local_id===row.local_id);if(i>=0)local[i]=Object.assign({},local[i],row);else local.unshift(row);});
    _estJset(EST_CYCLES,local.slice(0,400));_estTrapRender();try{_estRenderTasks();}catch(e){}}catch(e){}
}
function _estTrapScreen(){
  const last=_estTrapLast();const d=document.getElementById('tp-district');if(d&&!d.options.length){const ds=(typeof INDIA_ST!=='undefined'&&INDIA_ST['Andaman and Nicobar Islands'])||['Nicobar','North and Middle Andaman','South Andaman'];d.innerHTML='<option value="" disabled selected>District…</option>'+ds.map(x=>'<option value="'+_estEsc(x)+'">'+_estEsc(x)+'</option>').join('');}
  const dl=document.getElementById('tp-district-l');if(d&&dl&&!dl.options.length)dl.innerHTML=d.innerHTML;
  if(d&&last.district){d.value=last.district;if(dl)dl.value=last.district;}const l=document.getElementById('tp-locality'),ll=document.getElementById('tp-locality-l');if(l&&last.locality&&!l.value)l.value=last.locality;if(ll&&last.locality&&!ll.value)ll.value=last.locality;
  const days=document.getElementById('tp-days');if(days)days.textContent=_estOviDays();
  _estTrapKind(_tp.kind);_estTrapTab(_tp.tab);setTimeout(_estTrapOptions,1500);setTimeout(_estTrapOptions,5000);
}
document.addEventListener('DOMContentLoaded',()=>{const _ss4=window.showScreen;window.showScreen=function(id){const r=_ss4.apply(this,arguments);try{if(id==='traps')_estTrapScreen();}catch(e){}return r;};const _pm2=window._estPullMaster;if(typeof _pm2==='function')window._estPullMaster=async function(){const r=await _pm2.apply(this,arguments);try{await _estPullTraps();}catch(e){}return r;};});
