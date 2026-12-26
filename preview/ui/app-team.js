/* ── TEAM (preview): who I am in the team, today's duty, who checked each house, dissections by
   person, supervisor rechecks, houses not checked, my published score ──
   staff rows (from the console) give every person an ID (MI-01, SW-01, IC-01 …) and link field staff
   under a supervisor. On the phone: the worker's own ID and supervisor; duty for the day (field /
   office / leave / holiday) with GPS, which is the proof of presence for helpers in a joint survey;
   a "checked by" chip on every house so nothing is split or counted twice; dissections entered under
   the person who did them; a Recheck screen for supervisors (a random share of the team's houses to
   revisit, compared with the original result); and the week's score as the console computed it.
   Names and IDs are data from the database, never part of the app. */
const EST_STAFF_KEY='est_staff', EST_DUTY_KEY='est_duty', EST_SCORING_KEY='est_team_scoring', EST_ROLES_KEY='est_team_roles', EST_SCORES_KEY='est_team_scores', EST_RECHECK_POOL='est_recheck_pool', EST_RECHECKS='est_rechecks';
const _EST_SCORE_DEFAULT={dailyTarget:20,sundayOff:true,gpsGoodM:15,recheckPct:5,presenceM:500};
const _EST_ROLES_DEFAULT=[{code:'MI',name:'Malaria Inspector',kind:'supervisor'},{code:'SW',name:'Surveillance Worker',kind:'larval'},{code:'IC',name:'Insect Collector',kind:'entomology'}];
const _EST_DUTY={field:'Field',office:'Office',leave:'Leave',holiday:'Holiday',absent:'Absent'};
function _estScoring(){try{const s=JSON.parse(localStorage.getItem(EST_SCORING_KEY)||'null');return Object.assign({},_EST_SCORE_DEFAULT,s||{});}catch(e){return Object.assign({},_EST_SCORE_DEFAULT);}}
function _estRoles(){try{const r=JSON.parse(localStorage.getItem(EST_ROLES_KEY)||'null');return Array.isArray(r)&&r.length?r:_EST_ROLES_DEFAULT;}catch(e){return _EST_ROLES_DEFAULT;}}
function _estRoleOf(code){return _estRoles().find(r=>r.code===code)||{code:code,name:code||'Staff',kind:'general'};}
function _estStaff(){return _estJ(EST_STAFF_KEY);}
function _estMyStaff(){const me=_estMe().toLowerCase();if(!me)return null;return _estStaff().find(s=>String(s.username||'').toLowerCase()===me)||null;}
function _estIsSupervisor(){const s=_estMyStaff();return !!(s&&_estRoleOf(s.role).kind==='supervisor');}
function _estMyWorkers(){const s=_estMyStaff();if(!s||_estRoleOf(s.role).kind!=='supervisor')return [];return _estStaff().filter(x=>x.inspector_id===s.id&&x.active!==false);}
/* the people who can be tapped on a house: me, my team-mates under the same supervisor (or my team if I supervise),
   plus any names typed in the survey's worker field that are not in the register */
function _estTeamMates(mod){
  const me=_estMe();const s=_estMyStaff();const all=_estStaff().filter(x=>x.active!==false);const out=[];const seen=new Set();
  const add=(u,code,name)=>{const k=String(u||name).toLowerCase();if(!k||seen.has(k))return;seen.add(k);out.push({u:u||'',code:code||'',name:name||u});};
  add(me,s&&s.staff_code,s?s.name:me);
  if(s){const sup=_estRoleOf(s.role).kind==='supervisor'?s.id:s.inspector_id;if(sup)all.filter(x=>x.id!==s.id&&(x.inspector_id===sup||x.id===sup)).forEach(x=>add(x.username,x.staff_code,x.name));}
  const typed=String((mod==='a'?(typeof aS!=='undefined'&&aS.workers):(typeof lS!=='undefined'&&lS.workers))||'').split(/[,;/]+/).map(x=>x.trim()).filter(Boolean);
  typed.forEach(n=>{const hit=all.find(x=>String(x.name||'').toLowerCase()===n.toLowerCase()||String(x.username||'').toLowerCase()===n.toLowerCase());if(hit)add(hit.username,hit.staff_code,hit.name);else add('',"",n);});
  return out;
}
const _estWho={l:'',a:'',d:''};
function _estWhoRow(mod){
  const host=document.getElementById((mod==='d'?'a-dis':mod)+'-who');if(!host)return;const mates=_estTeamMates(mod==='d'?'a':mod);const me=_estMe().toLowerCase();
  if(!_estWho[mod]||!mates.some(m=>(m.u||m.name)===_estWho[mod]))_estWho[mod]=(mates.find(m=>m.u.toLowerCase()===me)||mates[0]||{}).u||(mates[0]||{}).name||'';
  host.innerHTML='<div style="font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--osv);margin-bottom:5px;">'+(mod==='d'?'Dissected by':'Checked by')+' <span style="font-weight:500;text-transform:none;letter-spacing:0;">· tap your own ID'+(mates.length>1&&mod!=='d'?' · helpers mark Field on their own phone here':'')+'</span></div><div class="sdf-chips" style="padding:0;">'+mates.map(m=>{const key=m.u||m.name;return '<button class="sdf-chip'+(_estWho[mod]===key?' active':'')+'" data-k="'+_estEsc(key)+'" onclick="_estWhoPick(\''+mod+'\',this.dataset.k)" style="height:28px;font-size:11px;">'+_estEsc(m.code?m.code+' '+m.name.split(' ')[0]:m.name)+'</button>';}).join('')+'</div>';
}
function _estWhoPick(mod,k){_estWho[mod]=k;_estWhoRow(mod);if(mod==='d')_estDisSync();}
function _estWhoTag(mod,entry){const key=_estWho[mod]||_estMe();const m=_estTeamMates(mod).find(x=>(x.u||x.name)===key);entry.checked_by=key;entry.checked_code=(m&&m.code)||'';return entry;}
/* duty: one status per day with GPS, pushed through the offline queue (upsert on username + date) */
function _estDutyToday(){const d=_estLocalDate();return _estJ(EST_DUTY_KEY).find(x=>x.duty_date===d&&String(x.username||'').toLowerCase()===_estMe().toLowerCase())||null;}
function _estDutySet(status,source){
  const me=_estMe();if(!me)return;const d=_estLocalDate();const all=_estJ(EST_DUTY_KEY).filter(x=>!(x.duty_date===d&&String(x.username||'').toLowerCase()===me.toLowerCase()));
  const here=_estHere();const row={username:me,duty_date:d,status,source:source||'phone',lat:here?here.lat:null,lng:here?here.lng:null,gps_accuracy:here&&here.acc||null,marked_at:new Date().toISOString(),created_by:me};
  all.unshift(row);_estJset(EST_DUTY_KEY,all.slice(0,120));_estQueuePush('duty_log',[row],'username,duty_date');_estFlushPushQueue().catch(()=>{});
  _estRenderTeam();if(source!=='survey')showToast('Today marked: '+_EST_DUTY[status]+(here?' · GPS ±'+Math.round(here.acc||0)+' m':' · no GPS yet')+' ✓','check');
}
/* houses not checked inside the larval survey: locked / refused / vacant, with the house number, GPS and who was there */
function _estSkipHouse(reason){
  if(typeof lS==='undefined')return;const code=hCode(lS.curHN);const here=_estHere();
  lS.notChecked=lS.notChecked||[];lS.notChecked.push(_estWhoTag('l',{houseNo:code,reason,at:new Date().toISOString(),lat:here?here.lat:null,lng:here?here.lng:null,gpsAccuracy:here&&here.acc||null}));
  lS.curHN++;const nc=hCode(lS.curHN);['l-hnum-disp','l-log-btn-code'].forEach(id=>{const el=document.getElementById(id);if(el)el.textContent=nc;});const nn=document.getElementById('l-next-num');if(nn)nn.textContent=lS.curHN;
  try{resetLarvalCurForm();}catch(e){}try{saveDraft('larval');}catch(e){}_estSkipLine();
  showToast(code+' not checked — '+reason+' · next '+nc,'warn');
}
function _estSkipUndo(){if(typeof lS==='undefined'||!(lS.notChecked||[]).length)return;const x=lS.notChecked.pop();if(lS.curHN>1)lS.curHN--;const nc=hCode(lS.curHN);['l-hnum-disp','l-log-btn-code'].forEach(id=>{const el=document.getElementById(id);if(el)el.textContent=nc;});try{saveDraft('larval');}catch(e){}_estSkipLine();showToast(x.houseNo+' removed from not-checked','del');}
function _estSkipLine(){const el=document.getElementById('l-skip-line');if(!el)return;const n=(typeof lS!=='undefined'&&lS.notChecked||[]).length;el.innerHTML=n?'<b>'+n+'</b> not checked: '+lS.notChecked.map(x=>_estEsc(x.houseNo)+' ('+x.reason+')').join(', ')+' · <a href="#" onclick="_estSkipUndo();return false;" style="color:#e65100;font-weight:700;">undo last</a>':'';}
/* dissections, entered under the person who did them */
function _estDisCnt(k,d){if(typeof aS==='undefined')return;const who=_estWho.d||_estMe();aS.dissections=aS.dissections||{};const o=aS.dissections[who]=aS.dissections[who]||{dissected:0,parous:0,pos:0};const key={dis:'dissected',par:'parous',pos:'pos'}[k];o[key]=Math.max(0,(+o[key]||0)+d);if(k==='dis'){o.parous=Math.min(o.parous,o.dissected);o.pos=Math.min(o.pos,o.dissected);}if(k!=='dis'&&o[key]>o.dissected){o[key]=o.dissected;showToast('Cannot exceed the number dissected','warn');}
  aS.dissected=Object.values(aS.dissections).reduce((a,x)=>a+x.dissected,0);aS.parous=Object.values(aS.dissections).reduce((a,x)=>a+x.parous,0);aS.dissectPos=Object.values(aS.dissections).reduce((a,x)=>a+x.pos,0);_estDisSync();try{saveDraft('adult');}catch(e){}}
function _estDisSync(){if(typeof aS==='undefined')return;const who=_estWho.d||_estMe();const o=(aS.dissections||{})[who]||{dissected:0,parous:0,pos:0};[['dis','dissected'],['par','parous'],['pos','pos']].forEach(([k,key])=>{const el=document.getElementById('a-dis-'+k);if(el)el.textContent=+o[key]||0;});const tot=document.getElementById('a-dis-total');if(tot){const all=Object.entries(aS.dissections||{}).filter(([,x])=>x.dissected>0);tot.textContent=all.length>1?'All: '+all.map(([u,x])=>u+' '+x.dissected).join(' · '):'';}}
/* ── supervisor rechecks: a random share of the team's recent houses, revisited and compared ── */
function _estRecheckSample(){
  const W=_estScoring();const pct=Math.max(0,+W.recheckPct||5)/100;const done=new Set(_estJ(EST_RECHECKS).map(r=>r.survey_local_id+'|'+r.house_no));const out=[];
  _estJ(EST_RECHECK_POOL).forEach(s=>{const hs=(s.houses||[]).filter(h=>+h.lat&&+h.lng);if(!hs.length)return;const n=Math.max(1,Math.ceil(hs.length*pct));
    /* deterministic pick: hash of survey id + house no, lowest n */
    const scored=hs.map(h=>{let x=0;const str=s.local_id+'|'+h.houseNo;for(let i=0;i<str.length;i++)x=(x*31+str.charCodeAt(i))>>>0;return {h,x};}).sort((a,b)=>a.x-b.x).slice(0,n);
    scored.forEach(({h})=>out.push({survey_table:s.table,survey_id:s.id,survey_local_id:s.local_id,survey_date:s.survey_date,by:s.username,locality:s.location,district:s.district,house_no:h.houseNo,lat:+h.lat,lng:+h.lng,positive:!!h.housePositive,containers:+h.containers||0,posCont:+h.positive||0,checked_by:h.checked_by||s.username,done:done.has(s.local_id+'|'+h.houseNo)}));});
  const here=_estHere();out.forEach(r=>{r._d=here?_estDistM(here.lat,here.lng,r.lat,r.lng):1e9;});return out.sort((a,b)=>(a.done-b.done)||(a._d-b._d));
}
let _rc={id:'',cont:0,pos:0};
function _estRecheckRender(){
  const host=document.getElementById('rc-list');if(!host)return;const rows=_estRecheckSample();const W=_estScoring();const pool=_estJ(EST_RECHECK_POOL);
  const head=document.getElementById('rc-head');if(head)head.textContent=pool.length?rows.filter(r=>!r.done).length+' house'+(rows.filter(r=>!r.done).length===1?'':'s')+' to recheck · '+(+W.recheckPct||5)+'% of '+pool.reduce((a,s)=>a+(s.houses||[]).length,0)+' houses the team checked in the last 14 days':'No team surveys in the last 14 days yet';
  host.innerHTML=rows.length?rows.slice(0,40).map(r=>{const id=r.survey_local_id+'|'+r.house_no;const open=_rc.id===id;return '<div class="hli"'+(r.done?' style="opacity:.6"':'')+'><div class="hli-hdr" style="cursor:default"><div class="hli-left"><div class="hli-num" style="background:'+(r.done?'#2e7d32':'#5e35b1')+';color:#fff;font-size:10px;">'+_estEsc(r.house_no.replace(/^HH-?0*/,''))+'</div><div class="hli-info"><div class="hli-name">'+_estEsc(r.house_no)+' · '+_estEsc(r.locality||'')+'</div><div class="hli-meta"><span>'+_estEsc(r.checked_by)+' · '+_estEsc(r.survey_date||'')+'</span><span>found '+(r.positive?'<b style="color:#e53935">positive</b>':'negative')+' · '+r.posCont+' of '+r.containers+' containers</span>'+(r._d<1e9?'<span>'+(r._d<1000?Math.round(r._d)+' m':(r._d/1000).toFixed(1)+' km')+' away</span>':'')+'<a href="'+_estGmaps(r.lat,r.lng)+'" target="_blank" rel="noopener" style="color:var(--larval);font-weight:700;">Google Maps ↗</a>'+(r.done?'<span style="color:var(--primary)">rechecked ✓</span>':'')+'</div></div></div></div>'
    +(r.done?'':open?'<div style="padding:0 10px 10px;"><div style="display:flex;align-items:center;justify-content:space-between;padding:4px 0;"><div style="font-size:12px;font-weight:700;color:var(--os);">Containers checked</div><div class="cnt-row"><button class="cnt-btn" onclick="_estRcCnt(\'cont\',-1)">-</button><div class="cnt-val" id="rc-cont" style="min-width:40px;font-size:17px;font-weight:700;">'+_rc.cont+'</div><button class="cnt-btn" onclick="_estRcCnt(\'cont\',1)">+</button></div></div><div style="display:flex;align-items:center;justify-content:space-between;padding:4px 0;"><div style="font-size:12px;font-weight:700;color:var(--os);">Positive containers</div><div class="cnt-row"><button class="cnt-btn" onclick="_estRcCnt(\'pos\',-1)">-</button><div class="cnt-val" id="rc-pos" style="min-width:40px;font-size:17px;font-weight:700;">'+_rc.pos+'</div><button class="cnt-btn" onclick="_estRcCnt(\'pos\',1)">+</button></div></div><button class="btn-p larval-btn" style="height:40px;background:#5e35b1;margin-top:6px;" onclick="_estRecheckSave()">Save recheck at my GPS</button></div>'
    :'<div style="padding:0 10px 10px;"><button onclick="_estRecheckOpen(\''+_estEsc(id)+'\')" style="width:100%;height:34px;border-radius:var(--rmd);border:1.5px solid #b39ddb;background:rgba(94,53,177,.07);color:#5e35b1;font-size:11px;font-weight:700;cursor:pointer;">Recheck this house</button></div>')+'</div>';}).join(''):'<div style="text-align:center;color:var(--osv);font-size:13px;padding:14px;background:var(--sfc);border-radius:var(--rmd);border:1px dashed var(--olv);">Nothing to recheck yet.</div>';
}
function _estRecheckOpen(id){_rc={id,cont:0,pos:0};_estRecheckRender();}
function _estRcCnt(k,d){_rc[k]=Math.max(0,_rc[k]+d);if(_rc.pos>_rc.cont)_rc.pos=_rc.cont;const e=document.getElementById('rc-'+k);if(e)e.textContent=_rc[k];const p=document.getElementById('rc-pos');if(p)p.textContent=_rc.pos;}
function _estRecheckSave(){
  const r=_estRecheckSample().find(x=>x.survey_local_id+'|'+x.house_no===_rc.id);if(!r)return;const here=_estHere();if(!here){showToast('Waiting for a GPS fix — stand at the house and try again','warn');return;}
  if(here.acc>EST_GPS_MAX_M){showToast('GPS is ±'+Math.round(here.acc)+' m — a recheck needs ±'+EST_GPS_MAX_M+' m or better','warn');return;}
  const far=_estDistM(here.lat,here.lng,r.lat,r.lng);if(far>150&&!confirm('You are '+Math.round(far)+' m from the house point. Save anyway?'))return;
  const me=_estMe();const row={local_id:'rc-'+Date.now().toString(36),survey_table:r.survey_table,survey_id:r.survey_id,survey_local_id:r.survey_local_id,house_no:r.house_no,survey_date:r.survey_date,district:r.district,locality:r.locality,original_by:r.checked_by,original_positive:r.positive,original_containers:r.containers,original_positive_containers:r.posCont,recheck_containers:_rc.cont,recheck_positive_containers:_rc.pos,recheck_positive:_rc.pos>0,agree:(_rc.pos>0)===r.positive,lat:here.lat,lng:here.lng,gps_accuracy:here.acc||null,distance_m:Math.round(far),checked_at:new Date().toISOString(),created_by:me};
  const all=_estJ(EST_RECHECKS);all.unshift(row);_estJset(EST_RECHECKS,all.slice(0,300));_estQueuePush('house_rechecks',[row],'local_id');_estFlushPushQueue().catch(()=>{});
  _rc={id:'',cont:0,pos:0};_estRecheckRender();_estRenderTeam();showToast(r.house_no+' rechecked: '+(row.agree?'same result ✓':'different result — noted'),row.agree?'check':'warn');
}
async function _estPullRechecks(){
  if(!navigator.onLine||!_estIsSupervisor())return;const team=_estMyWorkers().map(w=>w.username).filter(Boolean);if(!team.length){_estJset(EST_RECHECK_POOL,[]);return;}
  const since=new Date(Date.now()-14*864e5).toISOString();
  try{const r=await fetch(SB_URL+'/rest/v1/larval_surveys?select=id,username,local_id,data,survey_date,location,district&username=in.('+team.map(u=>'"'+encodeURIComponent(u)+'"').join(',')+')&created_at=gte.'+since+'&order=created_at.desc&limit=120',{headers:_sbH()});if(!r.ok)return;const rows=await r.json();if(!Array.isArray(rows))return;
    _estJset(EST_RECHECK_POOL,rows.map(s=>({table:'larval_surveys',id:s.id,local_id:s.local_id,username:s.username,survey_date:s.survey_date||(s.data||{}).date,location:s.location||(s.data||{}).location,district:s.district||(s.data||{}).district,houses:((s.data||{}).houses||[]).map(h=>({houseNo:h.houseNo,lat:h.lat,lng:h.lng,housePositive:!!h.housePositive,containers:h.containers,positive:h.positive,checked_by:h.checked_by}))})));}catch(e){}
  try{const mine=await fetch(SB_URL+'/rest/v1/house_rechecks?select=local_id,survey_local_id,house_no,agree,checked_at&created_by=ilike.'+encodeURIComponent(_estMe())+'&checked_at=gte.'+since+'&limit=500',{headers:_sbH()});if(mine.ok){const rows=await mine.json();if(Array.isArray(rows)){const local=_estJ(EST_RECHECKS);rows.forEach(x=>{if(!local.some(l=>l.local_id===x.local_id))local.push(x);});_estJset(EST_RECHECKS,local.slice(0,300));}}}catch(e){}
  _estRecheckRender();
}
/* the week's score comes from the console (standardised index against the same role); the phone shows its own rates */
function _estMyScore(off){
  const d=_estMyWeekData(off||0);const {from,to}=d;const me=_estMe().toLowerCase();const W=_estScoring();
  const days={};const dkey=x=>_estLocalDate(x);const all=[].concat(_estJ(L_SAVED),_estJ(A_SAVED)).filter(s=>!me||String(s.savedBy||'').toLowerCase()===me);
  all.forEach(s=>{const p=String(s.date||'').split('-');const x=p.length===3&&p[2].length===4?new Date(+p[2],+p[1]-1,+p[0]):new Date(s.date);if(x>=from&&x<=to)days[dkey(x)]='field';});
  _estJ(EST_DUTY_KEY).filter(r=>String(r.username||'').toLowerCase()===me).forEach(r=>{const x=new Date(r.duty_date+'T00:00:00');if(x>=from&&x<=to&&!days[r.duty_date])days[r.duty_date]=r.status;});
  let fieldDays=0,noEntry=0,working=0;const today=new Date();today.setHours(23,59,59,999);
  for(let x=new Date(from);x<=to&&x<=today;x.setDate(x.getDate()+1)){const dow=x.getDay();if(dow===0&&W.sundayOff!==false)continue;working++;const st=days[dkey(x)];if(st==='field')fieldDays++;else if(!st)noEntry++;}
  let pub=null;try{const j=JSON.parse(localStorage.getItem(EST_SCORES_KEY)||'null');if(j&&j.scores)pub=Object.assign({from:j.from,to:j.to,computed_at:j.computed_at},j.scores[me]||null);if(pub&&pub.t==null)pub=null;}catch(e){}
  const inW=s=>{const p=String(s.date||'').split('-');const x=p.length===3&&p[2].length===4?new Date(+p[2],+p[1]-1,+p[0]):new Date(s.date);return x>=from&&x<=to;};
  const mineHouses=all.filter(s=>s.appType==='larval'&&inW(s)).reduce((a,s)=>a+(s.houses||[]).filter(h=>!h.checked_by||String(h.checked_by).toLowerCase()===me).length,0);
  const ad=all.filter(s=>s.appType==='adult'&&inW(s));const tubes=ad.reduce((a,s)=>a+(s.houses||[]).filter(h=>!h.checked_by||String(h.checked_by).toLowerCase()===me).length,0);const dis=ad.reduce((a,s)=>a+(((s.dissections||{})[_estMe()]||{}).dissected||(+s.dissected||0)),0);
  const rc=_estJ(EST_RECHECKS).filter(r=>{const x=new Date(r.checked_at||0);return x>=from&&x<=to;});
  const why=[];if(fieldDays)why.push(fieldDays+' field day'+(fieldDays===1?'':'s')+' of '+working);if(noEntry)why.push(noEntry+' without entry');if(mineHouses)why.push(mineHouses+' houses under your ID');if(d.tot.posH)why.push(d.tot.posH+' positive');if(tubes)why.push(tubes+' collection tube'+(tubes===1?'':'s'));if(dis)why.push(dis+' dissected');if(rc.length)why.push(rc.length+' recheck'+(rc.length===1?'':'s')+' · '+rc.filter(r=>r.agree).length+' same result');if(d.caseOn+d.caseLate)why.push(d.caseOn+' of '+(d.caseOn+d.caseLate)+' case responses on time');if(d.fuDone)why.push(d.fuDone+' revisits');
  return {pub,why,fieldDays,noEntry,working};
}
/* the Team card on Home */
function _estRenderTeam(){
  const host=document.getElementById('est-team-home');if(!host)return;const me=_estMe();if(!me){host.innerHTML='';return;}
  const s=_estMyStaff();const duty=_estDutyToday();const sc=_estMyScore(0);const workers=_estMyWorkers();const insp=s&&s.inspector_id?_estStaff().find(x=>x.id===s.inspector_id):null;const sup=_estIsSupervisor();
  const role=s?_estRoleOf(s.role):null;const who=s?'<b>'+_estEsc(s.staff_code)+'</b> · '+_estEsc(s.name)+' · '+_estEsc(role.name)+(role.kind==='supervisor'?(workers.length?' · '+workers.length+' in team':''):insp?' · under <b>'+_estEsc(insp.staff_code)+'</b> '+_estEsc(insp.name):''):'Not yet in the team register (the console adds you under Team → People)';
  const chip=(k,l)=>'<button class="sdf-chip'+(duty&&duty.status===k?' active':'')+'" onclick="_estDutySet(\''+k+'\')" style="height:28px;font-size:11px;">'+l+'</button>';
  const dutyTxt=duty?'Today: <b>'+_EST_DUTY[duty.status]+'</b>'+(duty.source==='survey'?' (from your survey)':duty.lat?' · GPS ✓':''):'<span style="color:#e65100">Mark today</span>';
  const team=workers.length?'<div style="margin-top:8px;font-size:11px;color:rgba(255,255,255,.75);line-height:1.6;">'+workers.map(w=>{const dd=_estJ(EST_DUTY_KEY).find(x=>x.duty_date===_estLocalDate()&&String(x.username||'').toLowerCase()===String(w.username||'').toLowerCase());return '<div>'+_estEsc(w.staff_code)+' '+_estEsc(w.name)+' · '+(dd?_EST_DUTY[dd.status]+(dd.lat?' · GPS ✓':''):'<span style="color:#ffb74d">no entry today</span>')+'</div>';}).join('')+'</div>':'';
  const todo=sup?_estRecheckSample().filter(r=>!r.done).length:0;
  host.innerHTML='<div class="mod-card" style="background:rgba(94,53,177,.08);border-color:rgba(94,53,177,.35);">'
    +'<div class="mod-hdr"><div class="mod-icon" style="background:rgba(94,53,177,.15);"><svg width="26" height="26" viewBox="0 0 24 24" fill="#9575cd"><path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5s-3 1.34-3 3 1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/></svg></div>'
    +'<div><div class="mod-name">Team</div><div style="font-size:10px;color:rgba(255,255,255,.5);text-transform:uppercase;letter-spacing:.06em;">'+dutyTxt+(sc.pub?' · score <b style="color:#fff">'+sc.pub.t+'</b> · rank '+sc.pub.rank+' of '+sc.pub.of+(sc.pub.provisional?' · provisional':''):' · score awaits the console')+'</div></div></div>'
    +'<div class="mod-desc">'+who+'<div style="margin-top:6px;font-size:11px;color:rgba(255,255,255,.6);">'+(sc.why.length?sc.why.join(' · '):'No entries this week yet')+(sc.pub?' · 50 = average of your role, computed '+new Date(sc.pub.computed_at).toLocaleDateString('en-IN',{day:'numeric',month:'short'}):'')+'</div>'+team+'</div>'
    +'<div class="sdf-chips" style="padding:0 0 4px;">'+chip('field','Field')+chip('office','Office')+chip('leave','Leave')+chip('holiday','Holiday')+'</div>'
    +(sup?'<div class="mod-btns"><button class="mod-new" onclick="showScreen(\'recheck\')" style="background:rgba(94,53,177,.15);border:1.5px solid rgba(149,117,205,.6);color:#b39ddb;">Recheck houses'+(todo?' ('+todo+')':'')+'</button></div>':'')+'</div>';
}
/* pull the register, the roles, the method, the published scores and the duty of the team */
async function _estPullTeam(){
  if(!navigator.onLine||!window._estUser)return;
  const get=async p=>{try{const r=await fetch(SB_URL+'/rest/v1/'+p,{headers:_sbH()});if(!r.ok)return null;const j=await r.json();return Array.isArray(j)?j:null;}catch(e){return null;}};
  const st=await get('staff?select=id,staff_code,role,name,username,inspector_id,district,daily_target,active&active=eq.true&limit=2000');if(st)_estJset(EST_STAFF_KEY,st);
  const cfg=await get('app_settings?select=key,value&key=in.(team_scoring,team_scores,team_roles)');if(cfg)cfg.forEach(r=>{if(r&&r.value&&typeof r.value==='object')try{localStorage.setItem(r.key==='team_scores'?EST_SCORES_KEY:r.key==='team_roles'?EST_ROLES_KEY:EST_SCORING_KEY,JSON.stringify(r.value));}catch(e){}});
  const me=_estMe();const mine=_estMyWorkers().map(w=>w.username).filter(Boolean).concat(me);
  const since=new Date(Date.now()-35*864e5).toISOString().slice(0,10);
  const duty=await get('duty_log?select=username,duty_date,status,source,lat,lng&duty_date=gte.'+since+'&username=in.('+mine.map(u=>'"'+encodeURIComponent(u)+'"').join(',')+')&limit=2000');
  if(duty){const q=new Set(_estJ(EST_PUSH_KEY).filter(it=>it.table==='duty_log').flatMap(it=>it.rows.map(r=>r.username+'|'+r.duty_date)));const local=_estJ(EST_DUTY_KEY).filter(r=>q.has(r.username+'|'+r.duty_date));_estJset(EST_DUTY_KEY,local.concat(duty.filter(r=>!q.has(r.username+'|'+r.duty_date))).slice(0,400));}
  try{await _estPullRechecks();}catch(e){}
  _estRenderTeam();
}
document.addEventListener('DOMContentLoaded',()=>{
  const _ss6=window.showScreen;window.showScreen=function(id){const r=_ss6.apply(this,arguments);try{if(id==='dash')_estRenderTeam();if(id==='larval-collect'){_estSkipLine();_estWhoRow('l');}if(id==='adult-collect')_estWhoRow('a');if(id==='adult-review'){_estWhoRow('d');_estDisSync();}if(id==='recheck'){_estRecheckRender();try{getGPS('tp');}catch(e){}}}catch(e){}return r;};
  const _pm3=window._estPullMaster;if(typeof _pm3==='function')window._estPullMaster=async function(){const r=await _pm3.apply(this,arguments);try{await _estPullTeam();}catch(e){}return r;};
  /* every logged house carries who checked it */
  const _llh=window.logLarvalHouse;if(typeof _llh==='function')window.logLarvalHouse=function(){const n=lS.houses.length;const r=_llh.apply(this,arguments);try{if(lS.houses.length>n)_estWhoTag('l',lS.houses[lS.houses.length-1]);saveDraft('larval');}catch(e){}return r;};
  const _lah=window.logAdultHouse;if(typeof _lah==='function')window.logAdultHouse=function(){const n=aS.houses.length;const r=_lah.apply(this,arguments);try{if(aS.houses.length>n)_estWhoTag('a',aS.houses[aS.houses.length-1]);saveDraft('adult');}catch(e){}return r;};
  /* a saved survey marks the day as a field day when nothing was marked yet */
  const _sas2=window._estSectionsAfterSave;if(typeof _sas2==='function')window._estSectionsAfterSave=function(s){const r=_sas2.apply(this,arguments);try{if(s&&!_estDutyToday())_estDutySet('field','survey');}catch(e){}return r;};
  const _rt2=window._estRenderTasks;if(typeof _rt2==='function')window._estRenderTasks=function(){const r=_rt2.apply(this,arguments);try{_estRenderTeam();}catch(e){}return r;};
  try{_estRenderTeam();}catch(e){}
});
