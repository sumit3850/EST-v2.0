/* ── TRAP MODULE (preview): ovitraps and UV light traps, separate from the larval survey ──
   Fixed trap points (code, kind, GPS, locality). A reading is one trap on one date:
   ovitrap = eggs this week (positive when > 0); light trap = mosquitoes by genus for
   the hours the trap ran. Readings are kept on the phone and pushed through the
   offline queue to ovitrap_readings / lighttrap_readings. */
const EST_TRAP_READ='est_trap_readings', EST_TRAP_LAST='est_trap_last';
let _tp={kind:'ovitrap',trap:'',eggs:0,hours:12,an:0,cx:0,ae:0,ot:0};
function _estTrapReads(){return _estJ(EST_TRAP_READ);}
function _estTrapKind(k){_tp.kind=k;_tp.trap='';document.querySelectorAll('#tp-kind .sdf-chip').forEach(b=>b.classList.toggle('active',b.dataset.k===k));const ov=document.getElementById('tp-ovi'),lt=document.getElementById('tp-light');if(ov)ov.style.display=k==='ovitrap'?'block':'none';if(lt)lt.style.display=k==='light'?'block':'none';_estTrapOptions();}
function _estTrapPlace(){const d=(document.getElementById('tp-district')||{}).value||'',l=((document.getElementById('tp-locality')||{}).value||'').trim();_estJset(EST_TRAP_LAST,{district:d,locality:l});_estTrapOptions();}
function _estTrapOptions(){
  const here=_estHere();const last=_estJ(EST_TRAP_LAST);const dist=Array.isArray(last)?'':(last.district||'');
  let traps=_estJ(EST_OT_KEY).filter(t=>(t.kind||'ovitrap')===_tp.kind&&(!dist||!t.district||t.district===dist));
  traps=traps.map(t=>Object.assign({},t,{_d:here&&t.lat&&t.lng?_estDistM(here.lat,here.lng,+t.lat,+t.lng):1e9})).sort((a,b)=>a._d-b._d);
  const sel=document.getElementById('tp-trap');if(!sel)return;const cur=_tp.trap;
  sel.innerHTML='<option value="" disabled'+(cur?'':' selected')+'>Select trap…</option>'+traps.slice(0,80).map(t=>'<option value="'+_estEsc(t.trap_code)+'"'+(t.trap_code===cur?' selected':'')+'>'+_estEsc(t.trap_code)+(t.locality?' · '+_estEsc(t.locality):'')+(t._d<1e9?' · '+(t._d<1000?Math.round(t._d)+' m':(t._d/1000).toFixed(1)+' km'):'')+'</option>').join('')+'<option value="__new">+ Add new trap at my GPS…</option>';
}
function _estTrapPick(v){
  if(v==='__new'){const here=_estHere();const last=_estJ(EST_TRAP_LAST);const all=_estJ(EST_OT_KEY);const n=all.filter(t=>(t.kind||'ovitrap')===_tp.kind).length+1;const pfx=_tp.kind==='light'?'LT-':'OT-';const code=prompt('New '+(_tp.kind==='light'?'light trap':'ovitrap')+' code:',pfx+String(n).padStart(3,'0'));if(!code){_tp.trap='';_estTrapOptions();return;}
    if(all.some(x=>x.trap_code===code.trim())){showToast('Trap code exists — pick it from the list','warn');_tp.trap=code.trim();_estTrapOptions();return;}
    const t={trap_code:code.trim(),kind:_tp.kind,district:(Array.isArray(last)?'':last.district)||'',locality:(Array.isArray(last)?'':last.locality)||'',lat:here?here.lat:null,lng:here?here.lng:null,_local:true};all.push(t);_estJset(EST_OT_KEY,all);
    _estQueuePush('ovitraps',[{trap_code:t.trap_code,kind:t.kind,district:t.district,locality:t.locality,lat:t.lat,lng:t.lng,created_by:(window._estUser&&window._estUser.username)||''}],'trap_code');_estFlushPushQueue().catch(()=>{});
    _tp.trap=t.trap_code;_estTrapOptions();showToast('Trap '+t.trap_code+' added'+(here?' with GPS':' (no GPS yet)')+' ✓','check');return;}
  _tp.trap=v;
}
function _estTrapCnt(k,d){_tp[k]=Math.max(0,(+_tp[k]||0)+d);const e=document.getElementById('tp-'+k);if(e)e.textContent=_tp[k];const p=document.getElementById('tp-pos');if(p&&k==='eggs')p.textContent=_tp.eggs>0?'Positive':'Negative';const tot=document.getElementById('tp-total');if(tot)tot.textContent=_tp.an+_tp.cx+_tp.ae+_tp.ot;}
function _estTrapLog(){
  if(!_tp.trap){showToast('Pick a trap first','warn');return;}
  const t=_estJ(EST_OT_KEY).find(x=>x.trap_code===_tp.trap)||{};const me=(window._estUser&&window._estUser.username)||'';const date=_estLocalDate();const last=_estJ(EST_TRAP_LAST);const dist=t.district||(Array.isArray(last)?'':last.district)||'',loc=t.locality||(Array.isArray(last)?'':last.locality)||'';
  const reads=_estTrapReads();const local_id=(_tp.kind==='light'?'lt-':'ot-')+_tp.trap+'-'+date;if(reads.some(r=>r.local_id===local_id)){showToast('A reading for '+_tp.trap+' today is already logged','warn');return;}
  let row;if(_tp.kind==='ovitrap'){row={local_id,kind:'ovitrap',trap_code:_tp.trap,district:dist,locality:loc,week_start:_estMonday(new Date()),read_date:date,eggs:_tp.eggs,positive:_tp.eggs>0,read_by:me};_estQueuePush('ovitrap_readings',[Object.assign({},row,{kind:undefined})],'local_id');}
  else{const hours=parseFloat((document.getElementById('tp-hours')||{}).value)||12;row={local_id,kind:'light',trap_code:_tp.trap,district:dist,locality:loc,trap_date:date,hours,anopheles:_tp.an,culex:_tp.cx,aedes:_tp.ae,other:_tp.ot,total:_tp.an+_tp.cx+_tp.ae+_tp.ot,remark:((document.getElementById('tp-remark')||{}).value||'').trim()||null,read_by:me};_estQueuePush('lighttrap_readings',[Object.assign({},row,{kind:undefined})],'local_id');}
  reads.unshift(Object.assign({at:new Date().toISOString(),lat:t.lat||null,lng:t.lng||null},row));_estJset(EST_TRAP_READ,reads.slice(0,500));
  _tp.trap='';_tp.eggs=0;_tp.an=0;_tp.cx=0;_tp.ae=0;_tp.ot=0;['eggs','an','cx','ae','ot'].forEach(k=>_estTrapCnt(k,0));const rm=document.getElementById('tp-remark');if(rm)rm.value='';
  _estTrapOptions();_estTrapRender();showToast((row.kind==='light'?'Light-trap':'Ovitrap')+' reading logged ✓','check');_estFlushPushQueue().catch(()=>{});
}
function _estTrapDel(local_id){if(!confirm('Remove this reading from the phone? (A reading already synced stays in the cloud.)'))return;_estJset(EST_TRAP_READ,_estTrapReads().filter(r=>r.local_id!==local_id));_estTrapRender();}
function _estTrapRender(){
  const list=document.getElementById('tp-list'),sum=document.getElementById('tp-summary');if(!list)return;const reads=_estTrapReads();
  const wk=_estMonday(new Date());const ov=reads.filter(r=>r.kind==='ovitrap'&&r.week_start===wk),lt=reads.filter(r=>r.kind==='light'&&r.trap_date>=wk);
  if(sum)sum.textContent=(ov.length?'This week: '+ov.length+' ovitrap'+(ov.length===1?'':'s')+' · OI '+(ov.filter(r=>r.positive).length/ov.length*100).toFixed(0)+'% · '+(ov.reduce((a,r)=>a+(+r.eggs||0),0)/ov.length).toFixed(1)+' eggs/trap':'No ovitrap reading this week')+(lt.length?' · light traps: '+lt.reduce((a,r)=>a+r.total,0)+' mosquitoes in '+lt.length+' trap-night'+(lt.length===1?'':'s'):'');
  const q=new Set(_estJ(EST_PUSH_KEY).flatMap(it=>(Array.isArray(it.rows)?it.rows:[it.rows]).map(r=>r&&r.local_id)));
  list.innerHTML=reads.slice(0,40).map((r,i)=>'<div class="hli"><div class="hli-hdr" style="cursor:default"><div class="hli-left"><div class="hli-num" style="background:'+(r.kind==='light'?'#5e35b1':'var(--larval)')+';color:#fff;">'+(r.kind==='light'?'L':'O')+'</div><div class="hli-info"><div class="hli-name">'+_estEsc(r.trap_code)+' · '+_estEsc(r.read_date||r.trap_date||'')+'</div><div class="hli-meta">'+(r.kind==='light'?'<span>An '+r.anopheles+'</span><span>Cx '+r.culex+'</span><span>Ae '+r.aedes+'</span><span>Other '+r.other+'</span><span>'+r.hours+' h</span>':'<span>Eggs: '+r.eggs+'</span><span style="color:'+(r.positive?'#e53935':'var(--osv)')+'">'+(r.positive?'Positive':'Negative')+'</span>')+(r.locality?'<span>'+_estEsc(r.locality)+'</span>':'')+'<span style="color:'+(q.has(r.local_id)?'#e65100':'var(--primary)')+'">'+(q.has(r.local_id)?'Waiting to sync':'Synced')+'</span></div></div></div><div class="hli-right"><button class="hli-del" onclick="_estTrapDel(\''+_estEsc(r.local_id)+'\')">'+(typeof mkSvg==='function'?mkSvg('del',15):'✕')+'</button></div></div></div>').join('')||'<div style="text-align:center;color:var(--osv);font-size:13px;padding:14px;background:var(--sfc);border-radius:var(--rmd);border:1px dashed var(--olv);">No trap readings yet.</div>';
}
function _estTrapScreen(){
  const last=_estJ(EST_TRAP_LAST);const d=document.getElementById('tp-district');if(d&&!d.options.length){const ds=(typeof INDIA_ST!=='undefined'&&INDIA_ST['Andaman and Nicobar Islands'])||['Nicobar','North and Middle Andaman','South Andaman'];d.innerHTML='<option value="" disabled selected>District…</option>'+ds.map(x=>'<option value="'+_estEsc(x)+'">'+_estEsc(x)+'</option>').join('');}
  if(d&&!Array.isArray(last)&&last.district)d.value=last.district;const l=document.getElementById('tp-locality');if(l&&!Array.isArray(last)&&last.locality&&!l.value)l.value=last.locality;
  _estTrapKind(_tp.kind);_estTrapRender();try{getGPS&&typeof _estGeoStart==='function'&&_estGeoStart('l');}catch(e){}
}
document.addEventListener('DOMContentLoaded',()=>{const _ss4=window.showScreen;window.showScreen=function(id){const r=_ss4.apply(this,arguments);try{if(id==='traps')_estTrapScreen();}catch(e){}return r;};});
