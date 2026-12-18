/* ── FIXES FROM THE LIVE APK TEST (preview) ──────────────────────────────
   1. The survey clock and GPS path run only inside a survey: they stop at save and
      when the worker leaves the survey screens unsaved (reopening starts a new clock).
   3. The Android back button goes one screen back; it leaves the app only from Home.
   5. The worker's system user key (first 8 characters of the account id) is shown on
      Home and in About, and saved with every survey. */
const _EST_SURVEY_SCREENS=/^(adult|larval)-(survey|collect|review)$/;
const _estHist=[];
window.__estBack=function(){
  try{const open=document.querySelector('.modal-ov.open');if(open){open.classList.remove('open');return true;}}catch(e){}
  const cur=(document.querySelector('.screen.active:not(#splash)')||{}).id||'';
  if(!cur||cur==='screen-dash'||!window._estLoggedIn)return false;           // on Home: let Android close the app
  _estHist.pop();const prev=_estHist.pop()||'dash';
  if(prev==='saved')goTo('saved');else showScreen(prev);
  return true;
};
function _estUserKey(){try{const ss=(typeof _sbSession!=='undefined'&&_sbSession)||window._sbSession;const id=ss&&ss.user&&ss.user.id;return id?String(id).replace(/-/g,'').slice(0,8).toUpperCase():'';}catch(e){return '';}}
function _estShowUserKey(){const k=_estUserKey();const u=(window._estUser&&window._estUser.username)||'';['est-user-key','est-user-key-about'].forEach(id=>{const el=document.getElementById(id);if(el)el.textContent=k?(u?u+' · ':'')+'user key '+k:'';});}
document.addEventListener('DOMContentLoaded',()=>{
  const _ss5=window.showScreen;
  window.showScreen=function(id){
    const prev=(document.querySelector('.screen.active:not(#splash)')||{}).id||'';
    const r=_ss5.apply(this,arguments);
    try{
      if(_estHist[_estHist.length-1]!==id)_estHist.push(id);if(_estHist.length>30)_estHist.shift();
      // leaving the survey screens unsaved: stop the clock, the path and the warm GPS watch
      if(_EST_SURVEY_SCREENS.test(prev.replace('screen-',''))&&!_EST_SURVEY_SCREENS.test(id)){try{TrackRecorder.stop();}catch(e){}try{_estGeoStop();}catch(e){}}
      // back inside a survey (draft continue, Survey/Collect tabs): a fresh clock if none is running
      if(_EST_SURVEY_SCREENS.test(id)&&!document.body.classList.contains('tracking')&&typeof activeModule!=='undefined'&&activeModule){try{TrackRecorder.start(activeModule);}catch(e){}}
      if(id==='traps'){try{_estGeoStart('l');}catch(e){}}else if(prev==='screen-traps'){try{_estGeoStop();}catch(e){}}
      _estShowUserKey();
    }catch(e){}
    return r;
  };
  window.addEventListener('popstate',()=>{try{__estBack();}catch(e){}});
  try{_estShowUserKey();}catch(e){}
});
