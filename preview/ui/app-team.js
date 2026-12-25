/* ── TEAM (preview): who I am in the team, today's duty, houses not checked, my score ──
   staff rows (from the console) give each Malaria Inspector and Surveillance Worker an ID
   and link workers under an inspector; the phone shows the worker's own ID and inspector,
   lets the worker mark the day (field / office / leave / holiday), records houses that could
   not be checked (locked / refused / vacant) inside the larval survey, and shows the week's
   score with the same weights the console scoreboard uses. Names and IDs are data from the
   database, never part of the app. */
const EST_STAFF_KEY='est_staff', EST_DUTY_KEY='est_duty', EST_SCORING_KEY='est_team_scoring', EST_ROLES_KEY='est_team_roles';
const _EST_ROLES_DEFAULT=[{code:'MI',name:'Malaria Inspector',kind:'supervisor'},{code:'SW',name:'Surveillance Worker',kind:'larval'},{code:'IC',name:'Insect Collector',kind:'entomology'}];
function _estRoles(){try{const r=JSON.parse(localStorage.getItem(EST_ROLES_KEY)||'null');return Array.isArray(r)&&r.length?r:_EST_ROLES_DEFAULT;}catch(e){return _EST_ROLES_DEFAULT;}}
function _estRoleOf(code){return _estRoles().find(r=>r.code===code)||{code:code,name:code||'Staff',kind:'general'};}
const _EST_SCORE_DEFAULT={dailyTarget:20,sundayOff:true,gpsGoodM:15};
const _EST_DUTY={field:'Field',office:'Office',leave:'Leave',holiday:'Holiday',absent:'Absent'};
function _estScoring(){try{const s=JSON.parse(localStorage.getItem(EST_SCORING_KEY)||'null');return Object.assign({},_EST_SCORE_DEFAULT,s||{});}catch(e){return Object.assign({},_EST_SCORE_DEFAULT);}}
function _estStaff(){return _estJ(EST_STAFF_KEY);}
function _estMyStaff(){const me=_estMe().toLowerCase();if(!me)return null;return _estStaff().find(s=>String(s.username||'').toLowerCase()===me)||null;}
function _estMyWorkers(){const s=_estMyStaff();if(!s||_estRoleOf(s.role).kind!=='supervisor')return [];return _estStaff().filter(x=>x.inspector_id===s.id&&x.active!==false);}
/* dissection counters on the adult review page */
function _estDisCnt(k,d){if(typeof aS==='undefined')return;const key={dis:'dissected',par:'parous',pos:'dissectPos'}[k];aS[key]=Math.max(0,(+aS[key]||0)+d);if(k==='dis'){aS.parous=Math.min(aS.parous||0,aS.dissected);aS.dissectPos=Math.min(aS.dissectPos||0,aS.dissected);}if(k!=='dis'&&aS[key]>(aS.dissected||0)){aS[key]=aS.dissected||0;showToast('Cannot exceed the number dissected','warn');}_estDisSync();try{saveDraft('adult');}catch(e){}}
function _estDisSync(){if(typeof aS==='undefined')return;[['dis','dissected'],['par','parous'],['pos','dissectPos']].forEach(([k,key])=>{const el=document.getElementById('a-dis-'+k);if(el)el.textContent=+aS[key]||0;});}
/* duty: one status per day, pushed through the offline queue (upsert on username + date) */
function _estDutyToday(){const d=_estLocalDate();return _estJ(EST_DUTY_KEY).find(x=>x.duty_date===d&&String(x.username||'').toLowerCase()===_estMe().toLowerCase())||null;}
function _estDutySet(status,source){
  const me=_estMe();if(!me)return;const d=_estLocalDate();const all=_estJ(EST_DUTY_KEY).filter(x=>!(x.duty_date===d&&String(x.username||'').toLowerCase()===me.toLowerCase()));
  const here=_estHere();const row={username:me,duty_date:d,status,source:source||'phone',lat:here?here.lat:null,lng:here?here.lng:null,created_by:me};
  all.unshift(row);_estJset(EST_DUTY_KEY,all.slice(0,120));_estQueuePush('duty_log',[row],'username,duty_date');_estFlushPushQueue().catch(()=>{});
  _estRenderTeam();if(source!=='survey')showToast('Today marked: '+_EST_DUTY[status]+' ✓','check');
}
/* houses not checked inside the larval survey: locked / refused / vacant, with the house number and GPS */
function _estSkipHouse(reason){
  if(typeof lS==='undefined')return;const code=hCode(lS.curHN);const here=_estHere();
  lS.notChecked=lS.notChecked||[];lS.notChecked.push({houseNo:code,reason,at:new Date().toISOString(),lat:here?here.lat:null,lng:here?here.lng:null,gpsAccuracy:here&&here.acc||null});
  lS.curHN++;const nc=hCode(lS.curHN);['l-hnum-disp','l-log-btn-code'].forEach(id=>{const el=document.getElementById(id);if(el)el.textContent=nc;});const nn=document.getElementById('l-next-num');if(nn)nn.textContent=lS.curHN;
  try{resetLarvalCurForm();}catch(e){}try{saveDraft('larval');}catch(e){}_estSkipLine();
  showToast(code+' not checked — '+reason+' · next '+nc,'warn');
}
function _estSkipUndo(){if(typeof lS==='undefined'||!(lS.notChecked||[]).length)return;const x=lS.notChecked.pop();if(lS.curHN>1)lS.curHN--;const nc=hCode(lS.curHN);['l-hnum-disp','l-log-btn-code'].forEach(id=>{const el=document.getElementById(id);if(el)el.textContent=nc;});try{saveDraft('larval');}catch(e){}_estSkipLine();showToast(x.houseNo+' removed from not-checked','del');}
function _estSkipLine(){const el=document.getElementById('l-skip-line');if(!el)return;const n=(typeof lS!=='undefined'&&lS.notChecked||[]).length;el.innerHTML=n?'<b>'+n+'</b> not checked: '+lS.notChecked.map(x=>_estEsc(x.houseNo)+' ('+x.reason+')').join(', ')+' · <a href="#" onclick="_estSkipUndo();return false;" style="color:#e65100;font-weight:700;">undo last</a>':'';}
/* the week's score comes from the console (a standardised index against peers, published to app_settings.team_scores);
   the phone itself can only show its own rates */
const EST_SCORES_KEY='est_team_scores';
function _estMyScore(off){
  const d=_estMyWeekData(off||0);const {from,to}=d;const me=_estMe().toLowerCase();const W=_estScoring();
  const days={};const dkey=x=>_estLocalDate(x);const all=[].concat(_estJ(L_SAVED),_estJ(A_SAVED)).filter(s=>!me||String(s.savedBy||'').toLowerCase()===me);
  all.forEach(s=>{const p=String(s.date||'').split('-');const x=p.length===3&&p[2].length===4?new Date(+p[2],+p[1]-1,+p[0]):new Date(s.date);if(x>=from&&x<=to)days[dkey(x)]='field';});
  _estJ(EST_DUTY_KEY).filter(r=>String(r.username||'').toLowerCase()===me).forEach(r=>{const x=new Date(r.duty_date+'T00:00:00');if(x>=from&&x<=to&&!days[r.duty_date])days[r.duty_date]=r.status;});
  let fieldDays=0,noEntry=0,working=0;const today=new Date();today.setHours(23,59,59,999);
  for(let x=new Date(from);x<=to&&x<=today;x.setDate(x.getDate()+1)){const dow=x.getDay();if(dow===0&&W.sundayOff!==false)continue;working++;const st=days[dkey(x)];if(st==='field')fieldDays++;else if(!st)noEntry++;}
  const cyc=typeof _estCycles==='function'?_estCycles().filter(c=>!me||String(c.assigned_to||c.read_by||'').toLowerCase()===me):[];const inW=t=>{const x=new Date(t||0);return x>=from&&x<=to;};
  const visits=d.tot.houses+d.tot.sites+cyc.filter(c=>inW(c.set_at)).length+cyc.filter(c=>c.collected_at&&inW(c.collected_at)).length+cyc.filter(c=>c.lab_at&&inW(c.lab_at)).length;
  const target=(_estMyStaff()||{}).daily_target||W.dailyTarget||0;const gap=fieldDays&&target?Math.max(0,fieldDays*target-d.tot.houses):0;
  let pub=null;try{const j=JSON.parse(localStorage.getItem(EST_SCORES_KEY)||'null');if(j&&j.scores)pub=Object.assign({from:j.from,to:j.to,computed_at:j.computed_at},j.scores[me]||null);if(pub&&pub.t==null)pub=null;}catch(e){}
  const why=[];if(fieldDays)why.push(fieldDays+' field day'+(fieldDays===1?'':'s')+' of '+working);if(noEntry)why.push(noEntry+' without entry');if(d.tot.houses)why.push(d.tot.houses+' houses'+(fieldDays?' · '+(Math.round(visits/fieldDays*10)/10)+' visits/day':''));const ad=all.filter(s=>s.appType==='adult'&&(()=>{const p=String(s.date||'').split('-');const x=p.length===3&&p[2].length===4?new Date(+p[2],+p[1]-1,+p[0]):new Date(s.date);return x>=from&&x<=to;})());if(ad.length)why.push(ad.length+' collection'+(ad.length===1?'':'s')+(ad.reduce((a,s)=>a+(+s.dissected||0),0)?' · '+ad.reduce((a,s)=>a+(+s.dissected||0),0)+' dissected':''));if(d.tot.posH)why.push(d.tot.posH+' positive');if(d.caseOn+d.caseLate)why.push(d.caseOn+' of '+(d.caseOn+d.caseLate)+' case responses on time');if(d.fuDone)why.push(d.fuDone+' revisits');
  return {pub,why,fieldDays,noEntry,working,visits,target,gap};
}
/* the Team card on Home */
function _estRenderTeam(){
  const host=document.getElementById('est-team-home');if(!host)return;const me=_estMe();if(!me){host.innerHTML='';return;}
  const s=_estMyStaff();const duty=_estDutyToday();const sc=_estMyScore(0);const workers=_estMyWorkers();const insp=s&&s.inspector_id?_estStaff().find(x=>x.id===s.inspector_id):null;
  const role=s?_estRoleOf(s.role):null;const who=s?'<b>'+_estEsc(s.staff_code)+'</b> · '+_estEsc(s.name)+' · '+_estEsc(role.name)+(role.kind==='supervisor'?(workers.length?' · '+workers.length+' in team':''):insp?' · under <b>'+_estEsc(insp.staff_code)+'</b> '+_estEsc(insp.name):''):'Not yet in the team register (the console adds you under Team → People)';
  const chip=(k,l)=>'<button class="sdf-chip'+(duty&&duty.status===k?' active':'')+'" onclick="_estDutySet(\''+k+'\')" style="height:28px;font-size:11px;">'+l+'</button>';
  const dutyTxt=duty?'Today: <b>'+_EST_DUTY[duty.status]+'</b>'+(duty.source==='survey'?' (from your survey)':''):'<span style="color:#e65100">Mark today</span>';
  const team=workers.length?'<div style="margin-top:8px;font-size:11px;color:rgba(255,255,255,.75);line-height:1.6;">'+workers.map(w=>{const dd=_estJ(EST_DUTY_KEY).find(x=>x.duty_date===_estLocalDate()&&String(x.username||'').toLowerCase()===String(w.username||'').toLowerCase());return '<div>'+_estEsc(w.staff_code)+' '+_estEsc(w.name)+' · '+(dd?_EST_DUTY[dd.status]:'<span style="color:#ffb74d">no entry today</span>')+'</div>';}).join('')+'</div>':'';
  host.innerHTML='<div class="mod-card" style="background:rgba(94,53,177,.08);border-color:rgba(94,53,177,.35);">'
    +'<div class="mod-hdr"><div class="mod-icon" style="background:rgba(94,53,177,.15);"><svg width="26" height="26" viewBox="0 0 24 24" fill="#9575cd"><path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5s-3 1.34-3 3 1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/></svg></div>'
    +'<div><div class="mod-name">Team</div><div style="font-size:10px;color:rgba(255,255,255,.5);text-transform:uppercase;letter-spacing:.06em;">'+dutyTxt+(sc.pub?' · score <b style="color:#fff">'+sc.pub.t+'</b> · rank '+sc.pub.rank+' of '+sc.pub.of+(sc.pub.provisional?' · provisional':''):' · score awaits the console')+'</div></div></div>'
    +'<div class="mod-desc">'+who+'<div style="margin-top:6px;font-size:11px;color:rgba(255,255,255,.6);">'+(sc.why.length?sc.why.join(' · '):'No entries this week yet')+(sc.gap?' · '+sc.gap+' houses short of '+sc.target+' a day':'')+(sc.pub?' · score 50 = team average, computed '+new Date(sc.pub.computed_at).toLocaleDateString('en-IN',{day:'numeric',month:'short'}):'')+'</div>'+team+'</div>'
    +'<div class="sdf-chips" style="padding:0 0 4px;">'+chip('field','Field')+chip('office','Office')+chip('leave','Leave')+chip('holiday','Holiday')+'</div></div>';
}
/* pull the register and the scoring weights with the master data */
async function _estPullTeam(){
  if(!navigator.onLine||!window._estUser)return;
  const get=async p=>{try{const r=await fetch(SB_URL+'/rest/v1/'+p,{headers:_sbH()});if(!r.ok)return null;const j=await r.json();return Array.isArray(j)?j:null;}catch(e){return null;}};
  const st=await get('staff?select=id,staff_code,role,name,username,inspector_id,district,daily_target,active&active=eq.true&limit=2000');if(st)_estJset(EST_STAFF_KEY,st);
  const cfg=await get('app_settings?select=key,value&key=in.(team_scoring,team_scores,team_roles)');if(cfg)cfg.forEach(r=>{if(r&&r.value&&typeof r.value==='object')try{localStorage.setItem(r.key==='team_scores'?EST_SCORES_KEY:r.key==='team_roles'?EST_ROLES_KEY:EST_SCORING_KEY,JSON.stringify(r.value));}catch(e){}});
  const me=_estMe();const mine=_estMyWorkers().map(w=>w.username).filter(Boolean).concat(me);
  const since=new Date(Date.now()-35*864e5).toISOString().slice(0,10);
  const duty=await get('duty_log?select=username,duty_date,status,source&duty_date=gte.'+since+'&username=in.('+mine.map(u=>'"'+encodeURIComponent(u)+'"').join(',')+')&limit=2000');
  if(duty){const q=new Set(_estJ(EST_PUSH_KEY).filter(it=>it.table==='duty_log').flatMap(it=>it.rows.map(r=>r.username+'|'+r.duty_date)));const local=_estJ(EST_DUTY_KEY).filter(r=>q.has(r.username+'|'+r.duty_date));_estJset(EST_DUTY_KEY,local.concat(duty.filter(r=>!q.has(r.username+'|'+r.duty_date))).slice(0,400));}
  _estRenderTeam();
}
document.addEventListener('DOMContentLoaded',()=>{
  const _ss6=window.showScreen;window.showScreen=function(id){const r=_ss6.apply(this,arguments);try{if(id==='dash')_estRenderTeam();if(id==='larval-collect')_estSkipLine();if(id==='adult-review')_estDisSync();}catch(e){}return r;};
  const _pm3=window._estPullMaster;if(typeof _pm3==='function')window._estPullMaster=async function(){const r=await _pm3.apply(this,arguments);try{await _estPullTeam();}catch(e){}return r;};
  /* a saved survey marks the day as a field day when nothing was marked yet */
  const _sas2=window._estSectionsAfterSave;if(typeof _sas2==='function')window._estSectionsAfterSave=function(s){const r=_sas2.apply(this,arguments);try{if(s&&!_estDutyToday())_estDutySet('field','survey');}catch(e){}return r;};
  const _rt2=window._estRenderTasks;if(typeof _rt2==='function')window._estRenderTasks=function(){const r=_rt2.apply(this,arguments);try{_estRenderTeam();}catch(e){}return r;};
  try{_estRenderTeam();}catch(e){}
});
