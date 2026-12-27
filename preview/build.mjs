// EST v3 — builds BOTH preview/dashboard.html and the live dashboard.html FROM dashboard-base.html
// (the untouched v2.9.22 page). Edit dashboard-base.html or the ui/ files, then run: node preview/build.mjs
// The live pages are never edited: each transform below is an exact-string replacement that
// must match once (a mismatch stops the build), so the preview can be regenerated whenever the
// live page changes.   Run:  node preview/build.mjs
import { readFileSync, writeFileSync, cpSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
import { execSync } from 'node:child_process';
// one version number everywhere (field app, console, APK): 3.0.<number of commits>, so every console change moves the app's number too
const VER = (() => { try{ return '3.0.' + execSync('git rev-list --count HEAD', { cwd: here, stdio:['ignore','pipe','ignore'] }).toString().trim(); }catch(e){ const d = new Date(); return '3.0.' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0'); } })();
writeFileSync(join(here, '..', 'version.txt'), VER + '\n');
const ROOT = join(here, '..');
const V = Date.now().toString(36); // cache-busting stamp: the live service worker caches non-HTML files cache-first
const SBJS = '<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.1/dist/umd/supabase.js" integrity="sha384-FwcSWLQVADltHPNUvAcFYVAWQOxfo21+ooyn1d4/w2k41CctUzs4Fn9o3nO11RE7" crossorigin="anonymous"></script>';
const pinSb = html => { const n = html.split('<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js"></script>').length - 1; if (n !== 1) throw new Error('supabase-js tag not found once: ' + n); return html.replace('<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js"></script>', SBJS); };
const stamp = (html, live) => { html = html.replace(/ui\/(est\.css|est\.js|dash-fixes\.js|dash-preview\.js|dash-v3\.js)"/g, 'ui/$1?v=' + V + '"'); return html; };

function transform(name, src, steps){
  let s = src;
  for (const [label, from, to, count = 1] of steps){
    const n = s.split(from).length - 1;
    if (n !== count) throw new Error(`${name}: step "${label}" expected ${count} match(es), found ${n}`);
    s = s.split(from).join(to);
  }
  return s;
}
const ic = (name) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${{
  dashboard:'<path d="M3 13h8V3H3zM13 21h8V3h-8zM3 21h8v-6H3z"/>',
  bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0"/>',
  map:'<path d="M9 3L3 6v15l6-3 6 3 6-3V3l-6 3zM9 3v15M15 6v15"/>',
  chart:'<path d="M3 3v18h18M7 14l4-4 3 3 5-6"/>',
  larva:'<path d="M12 3c3 4 5 7 5 10a5 5 0 0 1-10 0c0-3 2-6 5-10z"/>',
  mosquito:'<ellipse cx="12" cy="13" rx="2.2" ry="5"/><path d="M12 8V5M10 5l-2-2M14 5l2-2M10 11L4 8M14 11l6-3M10 15l-6 3M14 15l6 3"/>',
  file:'<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M8 13h8M8 17h5"/>',
  check:'<path d="M9 11l3 3 8-8M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
  calendar:'<path d="M3 4h18v18H3zM3 9h18M8 2v4M16 2v4"/>',
  download:'<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  users:'<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  activity:'<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
  settings:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1V21a2 2 0 0 1-4 0 1.6 1.6 0 0 0-2.6-1.1l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.6 1.6 0 0 0 3 13.6H3a2 2 0 0 1 0-4 1.6 1.6 0 0 0 1.5-2.6l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.6 1.6 0 0 0 10 3.1V3a2 2 0 0 1 4 0 1.6 1.6 0 0 0 2.6 1.5l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1A1.6 1.6 0 0 0 21 10h0a2 2 0 0 1 0 4z"/>',
  search:'<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  moon:'<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  refresh:'<path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5"/>',
  logout:'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  menu:'<path d="M3 6h18M3 12h18M3 18h18"/>',
  home:'<path d="M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-7h-6v7H4a1 1 0 0 1-1-1z"/>',
  upload:'<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
  pin:'<path d="M12 22s7-7.5 7-13a7 7 0 1 0-14 0c0 5.5 7 13 7 13z"/><circle cx="12" cy="9" r="2.5"/>',
}[name]}</svg>`;


/* ═══════════════════════ LEGACY LOGINS THROUGH THE DATABASE ═══════════════════════
   The four station logins keep their username + PIN boxes, but the PIN is checked by
   legacy_login() in Supabase (schema v9). On success the function returns the account's
   e-mail and hidden password for one real Supabase sign-in, so every later request runs
   as a signed-in user — what lets schema v10 close the anon key. No PIN lives in the page. */
const legacyLookup = (client) => `
  let email=u.toLowerCase()+EST_EMAIL_DOMAIN, pw=p, legacy=null;
  try{const {data:lg}=await ${client}.rpc('legacy_login',{p_username:u,p_pin:p});
    if(lg&&lg.ok){legacy=lg;email=lg.email;pw=lg.secret;}
    else if(lg&&lg.reason==='locked'){return {ok:false,msg:'Too many wrong PINs — this login is locked for 15 minutes.'};}
  }catch(e){}
  if(!legacy){try{const {data:em}=await ${client}.rpc('signin_email_for',{p_username:u});if(em&&String(em).indexOf('@')>0)email=em;}catch(e){}}`;

/* ═══════════════════════ DASHBOARD ═══════════════════════ */
function buildDashboard(live){
  const src = readFileSync(join(ROOT, 'dashboard-base.html'), 'utf8');
  const sideStart = src.indexOf('<div class="sidebar" id="sidebar">');
  const sideEnd = src.indexOf('<div class="main-wrapper">');
  if (sideStart < 0 || sideEnd < 0) throw new Error('dashboard: sidebar block not found');
  const topStart = src.indexOf('  <div class="topbar">', sideEnd);
  const topEnd = src.indexOf('  <!-- Setup Banner -->', topStart);
  if (topStart < 0 || topEnd < 0) throw new Error('dashboard: topbar block not found');

  const nav = (id, label, icon, go, extra = '') =>
    `    <button class="nav-item eni${id==='overview'?' active':''}" id="nav-${id}" onclick="${go}">${ic(icon)}<span style="flex:1">${label}</span>${extra}</button>\n`;
  const sidebar = `<div class="sidebar eside" id="sidebar">
  <div class="eside-brand"><div class="eside-logo">${ic('mosquito')}</div><div style="min-width:0"><div class="eside-name">EST Console</div><span class="eside-ver">${live ? 'v' + VER : 'v' + VER + ' preview'}</span></div></div>
  <nav class="sb-nav enav">
    <div class="eng">Overview</div>
${nav('overview','Dashboard','dashboard',"switchSection('overview',this)")}${nav('alerts','Alerts','bell',"estGo('alerts',this)",'<span class="pl pl-err" id="nav-alert-count" style="display:none">0</span>')}${nav('maps','Risk map','map',"switchSection('maps',this)")}${nav('analytics','Analytics','chart',"estGo('analytics',this)")}    <div class="eng">Surveillance</div>
${nav('larval','Larval surveys','larva',"switchSection('larval',this)")}${nav('adult','Adult surveys','mosquito',"switchSection('adult',this)")}${nav('manual','Manual entries','file',"switchSection('manual',this)")}${nav('explore','Survey list','search',"estGo('explore',this)")}${nav('traps','Traps','pin',"estGo('traps',this)")}${nav('interventions','Interventions','check',"estGo('interventions',this)")}${nav('cases','Case response','pin',"estGo('cases',this)")}    <div class="eng">Reports</div>
${nav('monthly','Monthly formats','calendar',"estGo('reports',this,'monthly')")}${nav('weekly','Weekly summary','file',"estGo('weekly',this)")}${nav('fieldreport','Field report','users',"estGo('fieldreport',this)")}${nav('team','Team scoreboard','users',"estGo('team',this)")}${nav('risk','Aedes risk report','chart',"estGo('risk',this)")}    <div class="eng">Admin</div>
${nav('users','Users & approvals','users',"switchSection('users',this)",'<span class="pl pl-warn" id="signup-badge" style="display:none">0</span>')}${nav('activity','Field activity','activity',"switchSection('activity',this)")}${nav('data','Case & rainfall data','file',"estGo('data',this)")}${nav('localities','Localities','pin',"estGo('localities',this)")}${nav('audit','Audit log','activity',"estGo('audit',this)")}${nav('settings','Settings & thresholds','settings',"estGo('settings',this)")}  </nav>
  <div class="eside-foot"><div class="eavatar" id="est-avatar">A</div><div style="min-width:0"><div id="est-user-name" style="font-size:13px;font-weight:600;color:var(--e-head);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">Administrator</div><div id="conn-pill" style="font-size:12px;color:var(--e-mut)">Not connected</div></div></div>
</div>
<div class="escrim"></div>

`;
  const topbar = `  <div class="topbar etop">
    <button class="eib ehamb" data-side-toggle aria-label="Menu">${ic('menu')}</button>
    <div class="ecrumb"><span id="bc-group">Overview</span><b id="bc-main">Dashboard</b></div>
    <span class="pl pl-ok" id="est-sync-pill" style="margin-right:8px;display:none"></span>
    <button class="esearch" data-cmdk type="button">${ic('search')}<span>Search surveys, localities, surveyors…</span><kbd>⌘K</kbd></button>
    <button class="eib" onclick="estGo('alerts',document.getElementById('nav-alerts'))" aria-label="Alerts">${ic('bell')}</button>
    <button class="eib" data-theme-toggle data-theme-ic aria-label="Switch theme">${ic('moon')}</button>
    <button class="eib" onclick="loadAll()" aria-label="Refresh" title="Refresh">${ic('refresh')}</button>
    <button class="eib" onclick="doLogout()" aria-label="Sign out" title="Sign out">${ic('logout')}</button>
  </div>

`;
  let out = src.slice(0, sideStart) + sidebar + src.slice(sideEnd, topStart) + topbar + src.slice(topEnd);
  // the live Survey Maps panel is replaced completely by the preview's maps panel (ui/dash-panels.html)
  const mapsA = out.indexOf('    <div class="panel" id="panel-maps">'), mapsB = out.indexOf('    <div class="panel" id="panel-manual">');
  if (mapsA < 0 || mapsB < 0 || mapsB < mapsA) throw new Error('dashboard: maps panel block not found');
  out = out.slice(0, mapsA) + out.slice(mapsB);

  const panels = readFileSync(join(here, 'ui', 'dash-panels.html'), 'utf8');
  out = transform('dashboard', out, [
    ['console version 1', '<span>EST Dashboard v2.9.22</span>', '<span>EST Dashboard v' + VER + '</span>', 2],
    ['console version 2', '<p>Admin Dashboard · v2.9.22</p>', '<p>Admin Dashboard · v' + VER + '</p>'],
    ['user key on the users page', "<div style=\"font-size:11px;color:var(--txt2);\">${((s.full_name||((s.first_name||'')+' '+(s.last_name||'')).trim())||'—').replace(/</g,'&lt;')}</div>", "<div style=\"font-size:11px;color:var(--txt2);\">${((s.full_name||((s.first_name||'')+' '+(s.last_name||'')).trim())||'—').replace(/</g,'&lt;')} <span style=\"font-family:var(--mono);font-size:10.5px;color:var(--muted);\" title=\"System user key (first 8 characters of the account id); the app shows it on Home and saves it with every survey\">· key ${String(s.id||'').replace(/-/g,'').slice(0,8).toUpperCase()}</span></div>"],
    ['title', '<title>EST v2.0 — Database Dashboard</title>', live ? '<title>EST Console — Dashboard</title>' : '<title>EST Console — v3 preview</title>'],
    ['csp first in head', '<meta charset="utf-8">\n', '<meta charset="utf-8">\n'+`<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com https://unpkg.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com https://unpkg.com; font-src 'self' data: https://fonts.gstatic.com; img-src * data: blob:; connect-src 'self' https://fivqdckmtymtuxlhjjoj.supabase.co wss://fivqdckmtymtuxlhjjoj.supabase.co https://archive-api.open-meteo.com https://api.open-meteo.com https://api.github.com https://raw.githubusercontent.com https://server.arcgisonline.com https://*.google.com https://cdn.jsdelivr.net https://cdnjs.cloudflare.com https://unpkg.com https://demotiles.maplibre.org; worker-src 'self' blob:; frame-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'">`+'\n'],
    ['global escaper', '<meta name="viewport" content="width=device-width,initial-scale=1">', '<meta name="viewport" content="width=device-width,initial-scale=1">\n<script>window._estH=function(v){return String(v==null?"":v).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/\'/g,"&#39;");};window._estA=function(v){return encodeURIComponent(String(v==null?"":v)).replace(/\'/g,"%27");};</script>'],
    ['signup delete arg', "onclick=\"deleteSignup('${s.id}','${(s.username||'').replace(/'/g,'')}')\"", "onclick=\"deleteSignup(decodeURIComponent('${_estA(s.id)}'),decodeURIComponent('${_estA(s.username||'')}'))\""],
    ['head: kit', '</head>\n<body', `<link rel="stylesheet" href="ui/est.css">
<style>
  /* preview-only adjustments to the live page's shell classes */
  .topbar.etop{height:auto!important;box-shadow:none!important;padding:0 30px!important;}
  .sidebar.eside{width:var(--e-side)!important;position:sticky!important;top:0;height:100vh;}
  .sidebar .nav-item.eni.active{background:var(--e-sf3)!important;color:var(--e-ink)!important;box-shadow:none!important;transform:none!important;}
  .sidebar .nav-item.eni{color:var(--e-head)!important;border-radius:5px!important;margin:0 0 3px!important;}
  .sidebar .nav-item.eni:hover{background:var(--e-sf2)!important;color:var(--e-head)!important;}
  .sidebar .nav-item.eni svg{width:18px;height:18px;}
  .main-content{max-width:1240px;}
  #login-screen{background:var(--e-bg)!important;background-image:none!important;}
  #login-screen::before{display:none;}
  .lc{background:var(--e-sf)!important;border:1px solid var(--e-bdr)!important;border-radius:var(--e-r)!important;box-shadow:var(--e-shadow)!important;}
  .ll h1,.li-title,.li-feat h3{color:var(--e-head)!important;} .ll p,.li-sub,.li-feat p,.lf-label{color:var(--e-mut)!important;}
  .ll-icon,.li-icon{background:var(--e-acc)!important;border-color:var(--e-acc)!important;box-shadow:none!important;} .ll-icon svg,.li-icon svg{fill:#fff!important;}
  .ll-icon svg line{stroke:#fff!important;}
  .lf-input{background:var(--e-sf2)!important;border-color:var(--e-bdr)!important;color:var(--e-head)!important;border-radius:var(--e-r-sm)!important;font-family:var(--e-font)!important;}
  .lf-rem label{color:var(--e-mut)!important;}
  .login-btn{background:var(--e-acc)!important;color:#fff!important;border-radius:var(--e-r-xs)!important;box-shadow:none!important;text-transform:uppercase;letter-spacing:.05em;font-size:12px!important;}
  .li-fi{background:var(--e-acc-soft)!important;border-color:var(--e-bdr)!important;} .li-chips span{color:var(--e-mut)!important;border-color:var(--e-bdr)!important;}
  #login-screen .ll h1 em,#login-screen .ll h1 span,#login-screen a{color:var(--e-acc)!important;} #login-screen .li-fi svg{stroke:var(--e-acc)!important;fill:none!important;}
  #login-screen button:not(.login-btn){background:var(--e-sf)!important;color:var(--e-head)!important;border:1px solid var(--e-bdr)!important;border-radius:var(--e-r-xs)!important;box-shadow:none!important;}
  #login-screen .li-chips span{font-family:var(--e-font)!important;}
  #an-seasonal{display:none!important;} #risk-card{display:none!important;} #an-risk{display:block!important;}
  #panel-overview .overview-grid,#panel-overview .overview-hdr,#panel-overview #alert-section{display:none!important;}
  /* one type scale for the whole dashboard */
  .main-content h1,.main-content .eh1,.overview-title,.section-head h2,.risk-card-title{font-family:var(--e-font)!important;font-size:20px!important;font-weight:700!important;letter-spacing:-.01em!important;color:var(--e-head)!important;line-height:1.25!important;}
  .main-content h2,.main-content .eh2,.an-chart-hdr span,.ecard-head .eh2,.hs-sidebar-hdr,.pt-title{font-family:var(--e-font)!important;font-size:15px!important;font-weight:700!important;letter-spacing:0!important;color:var(--e-head)!important;line-height:1.3!important;}
  .main-content h3,.main-content .eh3{font-size:14px!important;font-weight:700!important;color:var(--e-head)!important;}
  .esub,.overview-sub,.kpi-sub,.ekpi-sub,.main-content p,.pt-select,.pt-search,.ein,.ebtn,.pt-btn,.tb-btn,.sf-btn,.alert-item{font-family:var(--e-font)!important;font-size:13px!important;line-height:1.5!important;}
  .ekicker,.kpi-label,.ekpi-lab,.eng,.etbl th,.main-content thead th,.elab{font-family:var(--e-font)!important;font-size:11px!important;font-weight:700!important;letter-spacing:.06em!important;text-transform:uppercase!important;}
  .ekpi-val,.kpi-value{font-family:var(--e-font)!important;font-size:26px!important;font-weight:700!important;line-height:1.1!important;}
  .kpi-value.sm{font-size:15px!important;font-weight:600!important;}
  .etbl td,.main-content tbody td,.pl{font-family:var(--e-font)!important;font-size:12.5px!important;}
  .etbl td .esub,.etbl td .pl,.alert-item,.pl{font-size:12px!important;}
  .ebtn,.pt-btn,.tb-btn,.sf-btn,.eseg button{font-size:12px!important;}
  .main-content .section-head h2,.main-content .overview-title{font-size:20px!important;}
  .rp-tbl.ann th{text-align:center;vertical-align:middle;border-right:1px solid var(--e-bdr);white-space:normal;min-width:54px;} .rp-tbl.ann td{border-right:1px solid var(--e-row);}
  .leaflet-container{font-family:var(--e-font);} .leaflet-popup-content{font-size:12.5px;line-height:1.5;}
  .rp-tbl th,.rp-tbl td{white-space:nowrap;font-size:12px;padding:7px 9px!important;}
  .rp-tbl td:nth-child(2){white-space:normal;min-width:160px;max-width:260px;} .rp-tbl td:nth-child(4),.rp-tbl td:nth-child(5){white-space:normal;max-width:190px;}
  .efilters{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px 12px;align-items:end;} .efilters .ein{width:100%;box-sizing:border-box;}
  .etrk-list{display:flex;gap:8px;overflow-x:auto;padding:8px 2px 6px;margin-top:4px;scroll-snap-type:x proximity;} .etrk{flex:0 0 220px;scroll-snap-align:start;text-align:left;background:var(--e-sf);border:1px solid var(--e-bdr);border-radius:6px;padding:8px 10px;cursor:pointer;font-family:var(--e-font);display:flex;flex-direction:column;gap:2px;} .etrk b{font-size:12.5px;color:var(--e-head);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;} .etrk span{font-size:11px;color:var(--e-mut);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;} .etrk.on{border-color:var(--e-acc);background:var(--e-acc-soft);}
  .est-lbl{background:rgba(255,255,255,.85);border:0;box-shadow:none;font-size:10px;font-weight:700;padding:1px 4px;}
  .map-grid{grid-template-columns:minmax(0,1fr) 340px!important;} #map-track-full{margin-top:14px;} #map-track-full .etbl-wrap{overflow-x:visible;}
  .ehome-vec{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;} .evec{text-align:left;cursor:pointer;padding:14px 16px;border:1px solid var(--e-bdr);border-top:4px solid var(--vc);font-family:var(--e-font);background:var(--e-sf);} .evec.on{box-shadow:0 0 0 2px var(--vc) inset;} .evec-h{display:flex;align-items:center;gap:8px;margin-bottom:10px;} .evec-h b{font-size:17px;color:var(--e-head);} .evec-dot{width:10px;height:10px;border-radius:50%;background:var(--vc);} .evec-n{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px 10px;} .evec-n div{display:flex;flex-direction:column;} .evec-n .esub{font-size:10.5px;text-transform:uppercase;letter-spacing:.05em;} .evec-n b{font-size:20px;color:var(--e-head);line-height:1.15;} @media(max-width:1100px){.ehome-vec{grid-template-columns:1fr 1fr;}} @media(max-width:600px){.ehome-vec{grid-template-columns:1fr;}} .trk-tbl th,.trk-tbl td{padding:5px 7px!important;font-size:11.5px!important;white-space:nowrap;} .trk-tbl tr.on td{background:var(--e-acc-soft);}
  @media(max-width:1100px){.map-grid{grid-template-columns:1fr!important;}}
  @media(max-width:900px){.sidebar.eside{position:fixed!important;}}
  @media print{.sidebar,.topbar,.escrim,.ehamb,#est-sync-pill,.ebtn,#setup-banner{display:none!important;} .main-content{overflow:visible!important;height:auto!important;} .main-wrapper,body,html{overflow:visible!important;height:auto!important;} body{background:#fff!important;} .panel{display:none!important;} .panel.active{display:block!important;} .wk-sec{break-inside:avoid;} .ecard{box-shadow:none!important;}}
</style>
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.css" crossorigin="">
<script src="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.js" crossorigin=""></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/leaflet.heat/0.2.0/leaflet-heat.js" crossorigin=""></script>
<script src="ui/est.js" defer></script>
</head>
<body`],
    ['home: filter bar, headline numbers, needs action, map, trends, team, quick buttons', '      <div id="alert-section">', `      <!-- preview: dashboard home -->
      <div class="ehome" id="ehome">
        <div class="ehome-vec" id="ov-vectors"></div>
        <section class="ecard ehome-bar">
          <div class="eseg" id="ex-presets"><button onclick="estExPreset('week',this)">Last 7 days</button><button onclick="estExPreset('30',this)">Last 30 days</button><button class="on" onclick="estExPreset('month',this)">This month</button><button onclick="estExPreset('year',this)">Year to date</button><button onclick="estExPreset('custom',this)">Custom</button></div>
          <div class="ehome-bar-f"><label class="elab" for="ex-from">From</label><input class="ein" type="date" id="ex-from" onchange="estExRender()"></div>
          <div class="ehome-bar-f"><label class="elab" for="ex-to">To</label><input class="ein" type="date" id="ex-to" onchange="estExRender()"></div>
          <div class="ehome-bar-f"><label class="elab" for="ex-dist">District</label><select class="ein" id="ex-dist" onchange="estExRender()"></select></div>
          <div class="esub ehome-bar-sub" id="ex-sub"></div>
        </section>
        <div class="ehome-kpis" id="ov-kpis"></div>
        <div id="ov-score"></div>
        <div class="ehome-2col" id="ov-action"></div>
        <section class="ecard" id="ov-map-card">
          <div class="ehome-head"><div><h2 class="eh2" style="margin:0">Risk map</h2><div class="esub" id="ov-map-sub">Localities graded on the last 30 days of surveys</div></div>
            <div class="ehome-head-acts"><button class="ebtn" onclick="switchSection('maps',document.getElementById('nav-maps'))">Full map</button></div></div>
          <div id="ov-map" class="ehome-map"></div>
          <div id="ov-map-head" class="ehome-legend"></div>
        </section>
        <div class="ehome-2col" id="ov-trends"></div>
        <section class="ecard" id="ov-team"></section>
        <div class="ehome-quick">
          <button class="etile" onclick="estGo('risk',document.getElementById('nav-risk'))"><div class="etile-ic">${ic('larva')}</div><b>Aedes risk report</b><span class="s">District and locality indices, figures, PDF / Excel</span></button>
          <button class="etile teal" onclick="estGo('reports',document.getElementById('nav-monthly'),'monthly')"><div class="etile-ic teal">${ic('calendar')}</div><b>Monthly formats</b><span class="s">Annexure 1 (adult vector) and Annexure 2 (Aedes larval) for a month</span></button>
          <button class="etile" onclick="estGo('reports',document.getElementById('nav-monthly'),'exports')"><div class="etile-ic">${ic('download')}</div><b>Exports</b><span class="s">Excel and CSV of the monthly formats, surveys and officer data</span></button>
        </div>
      </div>
      <div id="alert-section">`],
    ['survey list page', '    <!-- Adult Surveillance Panel -->', `    <!-- preview: survey list (the matching-surveys table and data checks, off the home page) -->
    <div class="panel" id="panel-explore">
      <div class="econtent" style="padding:0;gap:14px;">
        <section class="ecard ecard-p">
          <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:10px">
            <div><h1 class="eh1" style="margin:0 0 2px">Survey list</h1><div class="esub" id="sl-sub">Every field and manual survey that matches the filters, newest first.</div></div>
            <div class="eseg" id="sl-presets"><button onclick="estSlPreset('week',this)">Last 7 days</button><button onclick="estSlPreset('30',this)">Last 30 days</button><button onclick="estSlPreset('month',this)">This month</button><button onclick="estSlPreset('last',this)">Last month</button><button onclick="estSlPreset('year',this)">Year to date</button><button onclick="estSlPreset('all',this)">All dates</button></div>
          </div>
          <div class="efilters">
            <div><label class="elab">From</label><input class="ein" type="date" id="sl-from" onchange="estSlRender()"></div>
            <div><label class="elab">To</label><input class="ein" type="date" id="sl-to" onchange="estSlRender()"></div>
            <div><label class="elab">District</label><select class="ein" id="sl-dist" onchange="estSlRender()"></select></div>
            <div><label class="elab">Data</label><select class="ein" id="sl-mod" onchange="estSlRender()"><option value="all">All surveys</option><option value="larval">Larval (field app)</option><option value="adult">Adult (field app)</option><option value="manual">Manual entries</option></select></div>
            <div><label class="elab">PHC / zone</label><select class="ein" id="sl-zone" onchange="estSlRender()"></select></div>
            <div><label class="elab">Locality</label><input class="ein" id="sl-loc" list="sl-loc-list" placeholder="type to filter" oninput="estSlRender()"><datalist id="sl-loc-list"></datalist></div>
            <div><label class="elab">Species</label><select class="ein" id="sl-species" onchange="estSlRender()"></select></div>
            <div><label class="elab">Station / worker</label><select class="ein" id="sl-worker" onchange="estSlRender()"></select></div>
            <div><label class="elab">Vector section</label><select class="ein" id="sl-vec" onchange="estSlRender()"><option value="all">All sections</option><option value="aedes">Aedes</option><option value="anopheles">Anopheles</option><option value="culex">Culex</option><option value="other">Other vectors</option></select></div>
            <div style="align-self:end"><button class="ebtn" onclick="estSlReset()">Reset</button></div>
          </div>
        </section>
        <div id="sl-loopholes"></div>
        <div id="ex-out"></div>
        <div id="ov-checks"></div>
      </div>
    </div>

    <!-- Adult Surveillance Panel -->`],
    ['analytics v3', '      <div class="an-tabs">\n        <button class="an-tab active" id="antab-seasonal" onclick="switchAnalyticsTab(\'seasonal\')">📈 Seasonal Trends</button>\n        <button class="an-tab" id="antab-risk" onclick="switchAnalyticsTab(\'risk\')">🦟 Aedes Risk Assessment</button>\n      </div>', `      <div id="an-head" style="margin:6px 0 10px;display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap">
        <div><h1 class="eh1" style="margin:0 0 2px">Analytics</h1><div class="esub">Vector indices against WHO / NVBDCP action levels, with cases and rainfall where entered. The period and district here are the same as on the Dashboard.</div></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end">
          <div class="eseg" data-vecseg></div>
          <div class="eseg" id="an-presets"><button onclick="estAnSet('preset','month',this)">This month</button><button onclick="estAnSet('preset','90',this)">90 days</button><button onclick="estAnSet('preset','year',this)">Year to date</button><button onclick="estAnSet('preset','all',this)">All dates</button></div>
          <div><label class="elab">From</label><input class="ein" type="date" id="an-from" style="width:150px" onchange="estAnSet('from',this.value)"></div>
          <div><label class="elab">To</label><input class="ein" type="date" id="an-to" style="width:150px" onchange="estAnSet('to',this.value)"></div>
          <div><label class="elab">District</label><select class="ein" id="an-dist" style="width:180px" onchange="estAnSet('dist',this.value)"></select></div>
        </div>
      </div>
      <div id="an-v3" class="an-section"></div>`],
    ['risk simple view', '      <!-- Aedes Risk Assessment Card -->\n      <div class="risk-card" id="risk-card" style="display:none;">', `      <div id="rk-simple">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:10px">
          <div><div class="eh2" style="margin:0 0 2px" id="rk-title">Aedes breeding risk by locality</div><div class="esub" id="rk-period-label"></div></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <div class="eseg" id="rk-vec"><button class="on" onclick="estRiskVector('dengue',this)">Dengue · Aedes</button><button onclick="estRiskVector('malaria',this)">Malaria · Anopheles</button></div>
            <div class="eseg" id="rk-period"><button onclick="estRiskPeriod('week',this)">This week</button><button class="on" onclick="estRiskPeriod('month',this)">This month</button><button onclick="estRiskPeriod('year',this)">This year</button><button onclick="estRiskPeriod('custom',this)">Custom</button></div>
            <span id="rk-exports"><button class="ebtn ebtn-sm ebtn-primary" onclick="exportRiskPDF()">Export PDF</button> <button class="ebtn ebtn-sm" onclick="exportRiskExcel()">Export Excel</button></span><button class="ebtn ebtn-sm" onclick="switchSection('maps',document.getElementById('nav-maps'))">Open risk map</button>
          </div>
        </div>
        <div id="rk-custom" style="display:none;gap:8px;align-items:end;flex-wrap:wrap;margin-bottom:10px"><div><label class="elab">From</label><input class="ein" type="date" id="rk-from"></div><div><label class="elab">To</label><input class="ein" type="date" id="rk-to"></div><button class="ebtn ebtn-sm" onclick="estRiskPeriod('custom',document.querySelector('#rk-period button:last-child'))">Apply</button></div>
        <div id="rk-summary" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px;font-size:13px"></div>
        <div id="rk-charts"></div>
        <div class="ecard"><div class="etbl-wrap"><table class="etbl"><thead id="rk-head"></thead><tbody id="rk-list"></tbody></table></div></div>
        <div id="rk-legend" class="esub" style="margin:10px 0 0;display:flex;gap:6px;flex-wrap:wrap;align-items:center;font-size:12px"></div>
      </div>
      <!-- Aedes Risk Assessment Card (kept for the PDF / Excel exports; hidden in the preview) -->
      <div class="risk-card" id="risk-card" style="display:none;">`],
    ['manual adult location search', '<select class="pt-select" id="f-manadult-loc" onchange="filterManual(\'adult\')"><option value="">🏘 All Locations</option></select>', '<input class="pt-search" id="f-manadult-loc" list="f-manadult-loc-list" placeholder="🏘 Location — type to search" oninput="filterManual(\'adult\')"><datalist id="f-manadult-loc-list"></datalist>'],
    ['manual larval location search', '<select class="pt-select" id="f-manlarval-loc" onchange="filterManual(\'larval\')"><option value="">🏘 All Locations</option></select>', '<input class="pt-search" id="f-manlarval-loc" list="f-manlarval-loc-list" placeholder="🏘 Location — type to search" oninput="filterManual(\'larval\')"><datalist id="f-manlarval-loc-list"></datalist>'],
    ['panels', '<div class="main-content">\n', '<div class="main-content">\n' + panels],
    ['no service worker', "  navigator.serviceWorker.register('./sw.js',{scope:'./'})", live ? "  navigator.serviceWorker.register('./sw.js',{scope:'./'})" : "  return; // preview: no service worker\n  navigator.serviceWorker.register('./sw.js',{scope:'./'})"],
    // ── review fixes applied to the live code (dashboard only) ──
    // no password in browser storage: remember the username only; a per-tab flag keeps the session until the tab closes
    ['legacy login via db', "  let email=u.toLowerCase()+EST_EMAIL_DOMAIN;\n  try{const {data:prow}=await _sbAuth.from('profiles').select('email').ilike('username',u).maybeSingle();if(prow&&prow.email&&prow.email.indexOf('@')>0)email=prow.email;}catch(e){}\n  let res;try{res=await _sbAuth.auth.signInWithPassword({email,password:p});}catch(e){return null;}", legacyLookup('_sbAuth') + "\n  let res;try{res=await _sbAuth.auth.signInWithPassword({email,password:pw});}catch(e){return null;}"],
    ['legacy flag on profile', "  return {ok:true,profile};\n}\nfunction _sbTableFor(mod,manual)", "  if(legacy)profile.legacy=true;\n  return {ok:true,profile};\n}\nfunction _sbTableFor(mod,manual)"],
    ['legacy method logged', "if(r&&r.ok){_sbLogSignin(u,'supabase');enter();return;}", "if(r&&r.ok){_sbLogSignin(u,r.profile&&r.profile.legacy?'legacy':'supabase');enter();return;}"],
    ['no cached credential list', "function validateDashLogin(u,p){\n  if(!u||!p) return false;", "function validateDashLogin(u,p){\n  return false; // every login goes through Supabase (legacy_login for the station PINs)\n  if(!u||!p) return false;"],
    // ── dates in Indian local time, never UTC (17 Dec items) ──
    ['local date helper', "function _parseSDate(d){", "function _estLocalDate(d){d=d||new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');} // local calendar date; toISOString() gives the UTC date, a day early before 05:30 IST\nfunction _parseSDate(d){"],
    ['normDate local fallback', "  if(!isNaN(p.getTime()))return p.toISOString().slice(0,10);", "  if(!isNaN(p.getTime()))return _estLocalDate(p);"],
    ['risk PDF says when it fell back to all data', "  const _fellBack=!!(range.from||range.to)&&!src.length;\n  if(!src.length)src=allL;", "  const _fellBack=!!(range.from||range.to)&&!src.length;\n  if(!src.length){src=allL;if(range&&range.label)range.label+=' — no survey in this period, all data shown';}"],
    // ── Annexure Excel from the Reports page: the dates picked there, Anopheles species filled, TMHD per 10 man-hours, no sex invented ──
    ['annexure excel uses the reports range (larval)', "function exportMonthlyLarval(){\n  const range=_riskDateRange(_riskPeriod);", "function exportMonthlyLarval(){\n  const range=(window._estRpRange&&window._estRpRange())||_riskDateRange(_riskPeriod);"],
    ['annexure excel uses the reports range (adult)', "function exportMonthlyAdult(){\n  const range=_riskDateRange(_riskPeriod);", "function exportMonthlyAdult(){\n  const range=(window._estRpRange&&window._estRpRange())||_riskDateRange(_riskPeriod);"],
    ['annexure 1 excel rows', "  const dataRows=src.map((s,idx)=>{\n    const tmhd=s.totalManHours>0?parseFloat(((s.totCulex||0)*10/s.totalManHours).toFixed(4)):0;\n    const row=Array(88).fill(0);\n    row[0]=idx+1;row[1]=s.zone||'';row[2]=s.district||'';row[3]=s.location||'';row[4]=s.location||'';\n    row[5]=s.date||'';row[6]='';row[7]=s.totalManHours||0;row[8]=0;\n    row[37]=s.totCulex||0;row[38]=tmhd;\n    return row;\n  });",
      "  r2[2]=H('Counts are totals (male / female not recorded in the field app); PMHD per man-hour, TMHD per 10 man-hours');\n  const hdrAt=i=>(r3vals[i]&&r3vals[i].v)?String(r3vals[i].v):'';\n  const dataRows=src.map((s,idx)=>{\n    const mh=parseFloat(s.totalManHours)||0;\n    const row=Array(88).fill('');\n    row[0]=idx+1;row[1]=s.zone||'';row[2]=s.district||'';row[3]=s.location||'';row[4]=s.location||'';\n    row[5]=s.date||'';row[6]='';row[7]=mh;row[8]=0;\n    const put=(col,n)=>{const isT=col===36||col===39;row[col+1]=(+row[col+1]||0)+n;row[col+2]=mh>0?parseFloat(((+row[col+1])*(isT?10:1)/mh).toFixed(2)):'';};\n    const sp=Array.isArray(s.speciesBreakdown)?s.speciesBreakdown:[];\n    if(sp.length){\n      sp.forEach(x=>{const n=(+x.indoor||0)+(+x.outdoor||0);if(!n)return;let col=-1;for(let c=9;c<81;c+=3){if(hdrAt(c).indexOf(x.name)>=0){col=c;break;}}\n        if(col<0){if(x.isCulex||/CULEX/i.test(x.genus||''))col=36;else if(/OTHER/i.test(x.genus||''))return;else col=39;}\n        put(col,n);});\n    }else{\n      if(+s.totCulex)put(36,+s.totCulex);\n      const nc=s.totNonCulex!=null?(+s.totNonCulex||0):Math.max(0,(+s.totalMosq||0)-(+s.totCulex||0));if(nc)put(39,nc);\n    }\n    return row;\n  });"],
    // ── field activity (officer table): pooled HI / CI instead of averaged percentages ──
    ['officer data pooled counts', "if(!byOfficer[name])byOfficer[name]={name,total:0,larval:0,adult:0,gps:0,his:[],cis:[],positive:0,savedAts:[]};", "if(!byOfficer[name])byOfficer[name]={name,total:0,larval:0,adult:0,gps:0,his:[],cis:[],positive:0,savedAts:[],hEx:0,hPos:0,tC:0,tP:0};"],
    ['officer data pooled sums', "o.positive+=(parseInt(s.totalPositive)||0);}", "o.positive+=(parseInt(s.totalPositive)||0);o.hEx+=_hEx(s);o.hPos+=_hPos(s);o.tC+=_tCont(s);o.tP+=_tPos(s);}"],
    ['officer table pooled indices', "    const hiAvg=avg(o.his),ciAvg=avg(o.cis);", "    const hiAvg=o.hEx?+(o.hPos/o.hEx*100).toFixed(1):null,ciAvg=o.tC?+(o.tP/o.tC*100).toFixed(1):null; // pooled: total positive ÷ total examined"],
    // ── a manual summary duplicating a field survey (same place and day) is left out of the pooled risk figures ──
    ['risk data leaves out duplicate manual entries', "  return[...(s.larval?allLarval:[]),...(s.manual?allManualLarval:[])];", "  return[...(s.larval?allLarval:[]),...(s.manual?allManualLarval.filter(x=>!x._dupOfField):[])];"],
    ['no stored password', "if(rem)localStorage.setItem(DASH_KEY,JSON.stringify({u,p}));else localStorage.removeItem(DASH_KEY);", "localStorage.setItem(DASH_KEY,JSON.stringify({u}));try{sessionStorage.setItem('est_dash_live','1');}catch(e){}"],
    ['session flag sso', "if(s&&s.u&&s.role==='admin'&&c&&c.u===s.u&&c.p&&validateDashLogin(c.u,c.p)){", "if(s&&s.u&&s.role==='admin'&&c&&c.u===s.u&&sessionStorage.getItem('est_dash_live')==='1'){"],
    ['session flag local', `    if(c&&c.u&&c.p&&validateDashLogin(c.u,c.p)){
      document.getElementById('lf-user').value=c.u;
      document.getElementById('lf-pass').value=c.p;
      document.getElementById('lf-rem').checked=true;
      // Pre-fill credentials but require explicit click — do NOT auto-login
      const btn=document.querySelector('.login-btn');
      if(btn){btn.textContent='Continue as '+c.u;btn.style.background='linear-gradient(135deg,#2b9d6c,#1a7a4a)';}
    }`, `    if(c&&c.u){
      document.getElementById('lf-user').value=c.u;
      document.getElementById('lf-rem').checked=true;
      // same browser tab (reload): continue without re-typing; new tab or restart: password required, never stored
      if(sessionStorage.getItem('est_dash_live')==='1'){
        document.getElementById('login-screen').classList.add('gone');
        document.getElementById('app').classList.add('show');
        loadSetup();loadAll();
        return;
      }
    }`],
    ['logout clears flag', "function doLogout(){if(_sbAuth){try{_sbAuth.auth.signOut().catch(()=>{});}catch(e){}}_sbSession=null;localStorage.removeItem(DASH_KEY);", "function doLogout(){if(_sbAuth){try{_sbAuth.auth.signOut().catch(()=>{});}catch(e){}}_sbSession=null;try{sessionStorage.removeItem('est_dash_live');sessionStorage.removeItem('est_dash_tok');}catch(e){}localStorage.removeItem('est_creds');localStorage.removeItem(DASH_KEY);"],
    ['no stored token', "localStorage.setItem('est_dash_cfg',JSON.stringify(GH));", "localStorage.setItem('est_dash_cfg',JSON.stringify({owner:GH.owner,repo:GH.repo}));try{sessionStorage.setItem('est_dash_tok',GH.token||'');}catch(e){}"],
    ['token from session', "if(c){GH={owner:c.owner||'sumit3850',repo:c.repo||'EST-v2.0',token:c.token||''};}", "if(c){GH={owner:c.owner||'sumit3850',repo:c.repo||'EST-v2.0',token:(function(){try{return sessionStorage.getItem('est_dash_tok')||'';}catch(e){return '';}})()};}"],
    ['paged load 1', "let r=await fetch(SB_URL+'/rest/v1/'+t+'?select=data,username,survey_date,location,zone,district&order=created_at.desc',{headers:sbH()});", "let r=await _estPagedFetch(t,'select=data,username,survey_date,location,zone,district&order=created_at.desc');"],
    ['paged load 2', "if(!r.ok)r=await fetch(SB_URL+'/rest/v1/'+t+'?select=data,username&order=created_at.desc',{headers:sbH()});", "if(!r.ok)r=await _estPagedFetch(t,'select=data,username&order=created_at.desc');"],
    ['paged load 3', "const r2=await fetch(SB_URL+'/rest/v1/'+t+'?select=data,username&order=created_at.desc',{headers:sbH()});", "const r2=await _estPagedFetch(t,'select=data,username&order=created_at.desc');"],
    ['record fix + locality alias', "const mapRow=r=>{const d=r.data||{};return {...d,", "const mapRow=r=>{const d=r.data||{};return _estFixRecord({...d,_locRaw:(d.location||r.location||''),"],
    ['record fix close', "        district:(d.district||r.district||'')\n      };};", "        district:(d.district||r.district||'')\n      });};"],
    ['locality alias apply', "        location:(d.location||r.location||''),\n        zone:(d.zone||r.zone||''),", "        location:_estNormLoc((d.location||r.location||''),(d.district||r.district||'')),\n        zone:(d.zone||r.zone||''),"],
    ['pooled headline', "const avgIdx=(key)=>{const v=src.map(s=>parseFloat(s[key])).filter(x=>!isNaN(x)&&x>0);return v.length?v.reduce((a,b)=>a+b,0)/v.length:0;};", "const avgIdx=(key)=>{const hEx=src.reduce((a,s)=>a+_hEx(s),0),hPos=src.reduce((a,s)=>a+_hPos(s),0),tC=src.reduce((a,s)=>a+_tCont(s),0),tP=src.reduce((a,s)=>a+_tPos(s),0);return key==='HI'?(hEx?hPos/hEx*100:0):key==='CI'?(tC?tP/tC*100:0):(hEx>=100?tP/hEx*100:0);};", 3],
    ['threshold mod 1', "const riskLvl=(v,mod,hiT)=>v>=hiT?'high':v>=1?'moderate':v>0?'low':'nodata';", "const riskLvl=(v,mod,hiT)=>v>=hiT?'high':v>=mod?'moderate':v>0?'low':'nodata';"],
    ['threshold mod 2', "const rLvl=(v,mod,hiT)=>v==null?'N/A':v>=hiT?'HIGH RISK':v>=1?'MODERATE':v>0?'LOW RISK':'LOW';", "const rLvl=(v,mod,hiT)=>v==null?'N/A':v>=hiT?'HIGH RISK':v>=mod?'MODERATE':v>0?'LOW RISK':'NIL';"],
    ['threshold mod 3', "const rClr=(v,mod,hiT)=>v==null?'#999':v>=hiT?'#c62828':v>=1?'#1565c0':v>0?'#1b5e20':'#999';", "const rClr=(v,mod,hiT)=>v==null?'#999':v>=hiT?'#c62828':v>=mod?'#1565c0':v>0?'#1b5e20':'#999';"],
    ['threshold mod 4', "const rLvl=(v,mod,hiT)=>v==null?'N/A (< 100 houses)':v>=hiT?'HIGH RISK':v>=1?'MODERATE':v>0?'LOW RISK':'Low';", "const rLvl=(v,mod,hiT)=>v==null?'N/A (< 100 houses)':v>=hiT?'HIGH RISK':v>=mod?'MODERATE':v>0?'LOW RISK':'Nil';"],
    ['legend high', 'High Risk (HI/CI &gt;10 · BI &gt;50)', 'High Risk (HI/CI ≥${_estT.HI.high} · BI ≥${_estT.BI.high})'],
    ['legend mod', 'Moderate</span> (HI/CI 1–10 · BI 1–50)', 'Moderate</span> (HI/CI ${_estT.HI.mod}–${_estT.HI.high} · BI ${_estT.BI.mod}–${_estT.BI.high})'],
    ['legend low', 'Low Risk (HI/CI &lt;1 · BI &lt;1)', 'Low Risk (HI/CI &lt;${_estT.HI.mod} · BI &lt;${_estT.BI.mod})'],
    ['pdf no silent fallback', "  if(!src.length)src=allL;\n  if(!src.length){alert('No risk data to export.');return;}", "  if(!src.length){alert('No larval surveys in the selected period — change the period before exporting.');return;}"],
    ['custom from local', "const fromD=fv?new Date(fv):null;", "const fromD=fv?new Date(fv+'T00:00:00'):null;"],
    ['undated off by default', 'id="risk-inc-undated" checked', 'id="risk-inc-undated"'],
    ['normDate via parser', "function normDate(d){\n  if(!d)return '';", "function normDate(d){\n  if(!d)return '';\n  {const _p=_parseSDate(d);if(_p&&!isNaN(_p))return _p.getFullYear()+'-'+String(_p.getMonth()+1).padStart(2,'0')+'-'+String(_p.getDate()).padStart(2,'0');}"],
    ['overview HI pooled', "document.getElementById('st-hi').textContent=hiVals.length?(hiVals.reduce((a,b)=>a+b,0)/hiVals.length).toFixed(1)+'%':'—';", "document.getElementById('st-hi').textContent=(function(){const L=[...allLarval,...allManualLarval];const h=L.reduce((a,s)=>a+_hEx(s),0),p=L.reduce((a,s)=>a+_hPos(s),0);return h?(p/h*100).toFixed(1)+'%':'—';})();"],
    ['overview HI label', 'Aedes HI% across surveys', 'positive houses ÷ houses, all data'],
    ['overview HI title', '<div class="kpi-label">Avg House Index</div>', '<div class="kpi-label">House Index (all data)</div>'],
    ['alert pooled', "if(avgHI>5)alerts.push({t:'warn',m:`Elevated House Index: avg ${avgHI.toFixed(1)}% — Aedes breeding risk HIGH.`});", "{const _L=[...allLarval,...allManualLarval];const _h=_L.reduce((a,s)=>a+_hEx(s),0),_p=_L.reduce((a,s)=>a+_hPos(s),0);const _hi=_h?_p/_h*100:0;if(_hi>=_estT.HI.high)alerts.push({t:'warn',m:`House Index ${_hi.toFixed(1)}% over all data — at or above the high level (${_estT.HI.high}%).`});}"],
    ['preview script', '</script>\n</body>\n</html>', '</script>\n<script src="ui/dash-fixes.js"></script>\n<script src="ui/dash-preview.js"></script>\n<script src="ui/dash-v3.js"></script>\n<script src="ui/dash-cases.js"></script>\n<script src="ui/dash-ews.js"></script>\n<script src="ui/dash-sections.js"></script>\n<script src="ui/dash-fieldreport.js"></script>\n<script src="ui/dash-spatial.js"></script>\n<script src="ui/dash-team.js"></script>\n<script src="ui/dash-health.js"></script>\n</body>\n</html>'],
  ]);
  // every risk classification reads the settings thresholds instead of the hard-coded 5/10/50
  let nThr = 0; out = out.replace(/\b(rLvl|rClr|riskLvl)\((\w[\w.]*),5,(10|50)\)/g, (m, f, v, hi) => { nThr++; const k = hi === '50' ? 'BI' : /ci/i.test(v.split('.').pop()) ? 'CI' : 'HI'; return `${f}(${v},_estT.${k}.mod,_estT.${k}.high)`; });
  if (nThr < 20) throw new Error('dashboard: expected many threshold call sites, patched ' + nThr);
  // export file names carry the local date, not the UTC date
  const nDn = out.split('new Date().toISOString().slice(0,10)').length - 1; if (nDn < 5) throw new Error('dashboard: date stamps not found: ' + nDn);
  out = out.split('new Date().toISOString().slice(0,10)').join('_estLocalDate()');
  // survey text is data, never markup: inside the live page's render functions every `${obj.field}` /
  // `${obj.field||'-'}` that lands in innerHTML goes through the HTML escaper (CSV/JSON exporters are not listed)
  const ESC_FNS = ['renderAdult', 'renderLarval', 'renderManualAdult', 'renderManualLarval', 'showTrackMap', 'renderCarouselThumbs',
    'buildHotspotMap', 'renderOfficerTable', 'updateRiskCard', 'exportRiskPDF', 'overlay', 'renderAlerts', 'rowHTML', 'renderSignups',
    'renderResets', '_hsRenderRegionTree', 'exportKML'];
  let nEsc = 0;
  for (const fn of ESC_FNS){
    const re = new RegExp('function\\s+' + fn + '\\s*\\(');
    const m = re.exec(out); if (!m) throw new Error('dashboard: escaper could not find function ' + fn);
    const start = m.index; let end = out.indexOf('\nfunction ', start + 1); if (end < 0) end = out.length;
    const e2 = out.indexOf('\n  function ', start + 1); if (e2 > 0 && e2 < end) end = e2;
    const body = out.slice(start, end).replace(/\$\{(?!_est)([A-Za-z_]\w{0,4}\.[A-Za-z_]\w*(?:\|\|(?:'[^'\n]*'|"[^"\n]*"|[\w.]+))?)\}/g, (all, inner) => { nEsc++; return '${_estH(' + inner + ')}'; });
    out = out.slice(0, start) + body + out.slice(end);
  }
  if (nEsc < 60) throw new Error('dashboard: expected many interpolations to escape, patched ' + nEsc);
  // plain variables that hold survey-derived names (district, zone, user, container) inside innerHTML templates
  const PLAIN = [
    ['<td>${lname} ${zoneTag}</td>', '<td>${_estH(lname)} ${zoneTag}</td>'],
    ['<div class="bc-dist-title">${dk}</div>', '<div class="bc-dist-title">${_estH(dk)}</div>'],
    ['<div class="bc-name">${name}</div>', '<div class="bc-name">${_estH(name)}</div>'],
    ['<td>${name}</td><td style="font-weight:700;color:#1a7a4a;">${cnt}</td>', '<td>${_estH(name)}</td><td style="font-weight:700;color:#1a7a4a;">${cnt}</td>'],
    ['<h3>${dk} — Breeding Preferred Containers</h3>', '<h3>${_estH(dk)} — Breeding Preferred Containers</h3>'],
    ['<div class="act-dist-name" title="${dist}">${dist}</div>', '<div class="act-dist-name" title="${_estH(dist)}">${_estH(dist)}</div>'],
    ['<div class="act-user-name">${user}</div>', '<div class="act-user-name">${_estH(user)}</div>'],
    ['<span class="hs-dist-name">${dist}</span>', '<span class="hs-dist-name">${_estH(dist)}</span>'],
    ['<span class="hs-zone-name">${zone}</span>', '<span class="hs-zone-name">${_estH(zone)}</span>'],
    ['<option value="${d}"${d===curD?\'selected\':\'\'}>${d}</option>', '<option value="${_estH(d)}"${d===curD?\'selected\':\'\'}>${_estH(d)}</option>'],
    ['<option value="${z}"${z===cur?\'selected\':\'\'}>${label}</option>', '<option value="${_estH(z)}"${z===cur?\'selected\':\'\'}>${_estH(label)}</option>'],
    ['<div class="intv-card-label">${label}</div>', '<div class="intv-card-label">${_estH(label)}</div>'],
    ['<b>${type===\'zone\'?\'Zone\':\'District\'}:</b> ${name} &nbsp;|&nbsp;', '<b>${type===\'zone\'?\'Zone\':\'District\'}:</b> ${_estH(name)} &nbsp;|&nbsp;'],
  ];
  for (const [a, b] of PLAIN){ const c = out.split(a).length - 1; if (c < 1) throw new Error('dashboard: escaper anchor missing: ' + a.slice(0, 50)); out = out.split(a).join(b); }
  const target = live ? join(ROOT, 'dashboard.html') : join(here, 'dashboard.html');
  // last of all, after the generic escaper above has run: the places it does not reach (click-handler arguments, names built in code)
  out = transform('dashboard security', out, [
    // ── security: every value from the database is cleaned before it is shown; ids and names inside click handlers are URL-encoded ──
    ['sec: signup name', "${(s.username||'').replace(/</g,'&lt;')} ${stBadge(s)}", "${_estH(s.username||'')} ${stBadge(s)}"],
    ['sec: signup full name', "${((s.full_name||((s.first_name||'')+' '+(s.last_name||'')).trim())||'—').replace(/</g,'&lt;')}", "${_estH((s.full_name||((s.first_name||'')+' '+(s.last_name||'')).trim())||'—')}"],
    ['sec: signup contact', "${(s.email||'no email').replace(/</g,'&lt;')} · ${(s.phone||'no phone').replace(/</g,'&lt;')}", "${_estH(s.email||'no email')} · ${_estH(s.phone||'no phone')}"],
    ['sec: licence buttons', "'${(s.username||'').replace(/'/g,'')}'", "decodeURIComponent('${_estA(s.username||'')}')", 3],
    ['sec: approve / hold buttons', "'${_estH(s.id)}'", "decodeURIComponent('${_estA(s.id)}')", 2],
    ['sec: reset rows', "const esc=x=>String(x||'').replace(/</g,'&lt;');", "const esc=x=>_estH(x||'');"],
    ['sec: reset buttons', "'${_estH(r.id)}'", "decodeURIComponent('${_estA(r.id)}')", 2],
    ['sec: zone tag', "(${topZone.toUpperCase()})", "(${_estH(topZone.toUpperCase())})"],
    ['sec: survey delete / edit buttons', "'${String(s.id)}'", "decodeURIComponent('${_estA(s.id)}')", 6],
    ['sec: pupae per house summed as numbers', "s.houses.reduce((t,h)=>t+(h.pupal||0),0)", "s.houses.reduce((t,h)=>t+(+h.pupal||0),0)"],
    ['sec: pupal containers summed as numbers', "(s.houses||[]).reduce((t,h)=>t+(h.pupal||0),0)", "(s.houses||[]).reduce((t,h)=>t+(+h.pupal||0),0)"],
    ['sec: pupae total as a number', "const pupAnCx=s.totalPupae||0", "const pupAnCx=+s.totalPupae||0"],
    ['team: worker names under the collector count (adult and manual adult lists)', '<td>${_estH(s.collectors||1)}</td>', '<td>${_estH(s.collectors||1)}${s.workers?\'<div style="font-size:10px;color:#64748b;white-space:normal;max-width:200px;line-height:1.3">\'+_estH(s.workers)+\'</div>\':\'\'}</td>', 2],
    ['sec: hotspot popup title', "${p.location||p.district||'Survey Site'}", "${_estH(p.location||p.district||'Survey Site')}"],
  ]);
  writeFileSync(target, pinSb(stamp(out, live)));
  console.log((live ? 'dashboard.html (live)' : 'preview/dashboard.html') + ' built:', (out.length/1024).toFixed(0), 'KB');
}


/* ═══════════════════════ FIELD APP (logic only — the design is untouched) ═══════════════════════ */
const NEW_GETGPS = "/* \u2500\u2500 precise location on the first attempt \u2500\u2500\n   A continuous high-accuracy watch starts as soon as the survey form opens (the GPS warms up while the worker types).\n   Every reading that is better than the one we have replaces it; the status shows the live accuracy; the watch stops\n   on its own once the fix is 5 m or better, or after 90 s keeping the best reading. No re-tapping needed. Inside the\n   Android app the native location service is used (window.__estGeoWatch); in a browser navigator.geolocation. */\nconst _estGeo={h:null,best:null,pfx:'',t0:0,timer:null,target:5,limit:90000};\nfunction _estGeoStart(pfx){\n  _estGeoStop();_estGeo.pfx=pfx;_estGeo.best=null;_estGeo.t0=Date.now();\n  const onPos=(lat,lng,acc,ts)=>{\n    if(typeof lat!=='number'||typeof lng!=='number')return;acc=acc||999;\n    if(!_estGeo.best||acc<_estGeo.best.acc){_estGeo.best={lat,lng,acc,ts:ts||Date.now()};gpsOK(pfx,lat,lng,'\u00b1'+Math.round(acc)+'m');}\n    const statEl=document.getElementById(pfx+'-gps-status');\n    if(_estGeo.best.acc<=_estGeo.target){if(statEl)statEl.textContent='Location Locked \u2713 \u00b1'+Math.round(_estGeo.best.acc)+' m';setGpsPill(pfx,'GPS locked \u00b1'+Math.round(_estGeo.best.acc)+' m \u2713','ok');_estGeoStop(true);}\n    else{if(statEl)statEl.textContent='Improving\u2026 best \u00b1'+Math.round(_estGeo.best.acc)+' m (now \u00b1'+Math.round(acc)+' m)';setGpsPill(pfx,'GPS \u00b1'+Math.round(_estGeo.best.acc)+' m \u2014 improving\u2026','warn');}\n  };\n  const onErr=()=>{if(!_estGeo.best){const statEl=document.getElementById(pfx+'-gps-status');if(statEl)statEl.textContent='GPS unavailable';setGpsPill(pfx,'GPS blocked \u2014 allow location, or type the coordinates','err');}};\n  if(window.__estGeoWatch){try{_estGeo.h=window.__estGeoWatch.start(p=>onPos(p.latitude,p.longitude,p.accuracy,p.time),onErr);}catch(e){_estGeo.h=null;}}\n  if(!_estGeo.h&&navigator.geolocation){_estGeo.h={wid:navigator.geolocation.watchPosition(p=>onPos(p.coords.latitude,p.coords.longitude,p.coords.accuracy,Date.now()),onErr,{enableHighAccuracy:true,timeout:30000,maximumAge:0})};}\n  _estGeo.timer=setTimeout(()=>{if(_estGeo.best){const s=document.getElementById(pfx+'-gps-status');if(s)s.textContent='Location Locked \u2713 \u00b1'+Math.round(_estGeo.best.acc)+' m (best in 90 s)';setGpsPill(pfx,'GPS \u00b1'+Math.round(_estGeo.best.acc)+' m (best in 90 s) \u2014 tap to improve','ok');}else{gpsFail(pfx,'No GPS fix in 90 s \u2014 move to open sky and tap again, or type the coordinates');}_estGeoStop(true);},_estGeo.limit);\n}\nfunction _estGeoStop(keep){\n  if(_estGeo.h){try{if(_estGeo.h.wid!=null)navigator.geolocation.clearWatch(_estGeo.h.wid);else if(window.__estGeoWatch)window.__estGeoWatch.stop(_estGeo.h);}catch(e){}_estGeo.h=null;}\n  clearTimeout(_estGeo.timer);_estGeo.timer=null;if(!keep)_estGeo.best=null;\n}\n/* best current fix for tagging a house / dip site: use the warm fix if it is fresh and good, else wait up to 10 s for one */\nfunction _estGeoBest(cb){\n  const fresh=b=>b&&Date.now()-b.ts<45000&&b.acc<=15;\n  if(fresh(_estGeo.best)){cb(_estGeo.best);return;}\n  let done=false;const fin=b=>{if(done)return;done=true;cb(b);};\n  const t=setTimeout(()=>fin(_estGeo.best||TrackRecorder.getLastPos()&&Object.assign({acc:999},TrackRecorder.getLastPos())),10000);\n  if(window.__estGeoWatch){try{const h=window.__estGeoWatch.start(p=>{if(p.accuracy<=15){clearTimeout(t);window.__estGeoWatch.stop(h);fin({lat:p.latitude,lng:p.longitude,acc:p.accuracy,ts:Date.now()});}},()=>{});setTimeout(()=>{try{window.__estGeoWatch.stop(h);}catch(e){}},10500);return;}catch(e){}}\n  if(navigator.geolocation){const w=navigator.geolocation.watchPosition(p=>{if(p.coords.accuracy<=15){clearTimeout(t);navigator.geolocation.clearWatch(w);fin({lat:p.coords.latitude,lng:p.coords.longitude,acc:p.coords.accuracy,ts:Date.now()});}},()=>{},{enableHighAccuracy:true,timeout:10000,maximumAge:0});setTimeout(()=>navigator.geolocation.clearWatch(w),10500);}\n}\nfunction getGPS(pfx){\n  const dot=document.getElementById(pfx+'-gps-dot');\n  if(dot){dot.style.background='rgba(62,207,142,.15)';dot.style.animation='gpsp 1.5s ease-out infinite';}\n  const statEl=document.getElementById(pfx+'-gps-status');\n  const crdEl=document.getElementById(pfx+'-gps-coords');\n  if(statEl)statEl.textContent='Acquiring GPS\u2026 (improves to \u00b15 m)';\n  if(crdEl)crdEl.textContent='Please wait\u2026';\n  setGpsPill(pfx,'Requesting device GPS\u2026','warn');\n  const btn=document.getElementById(pfx+'-gps-btn');if(btn)btn.textContent='\u23f3 Detecting\u2026';\n  if(!navigator.geolocation&&!window.__estGeoWatch){if(statEl)statEl.textContent='Geolocation not supported';gpsFail(pfx,'Geolocation not supported \u2014 enter manually');return;}\n  _estGeoStart(pfx);\n}\n";
const OLD_LBL = "function _lbl(mx,my,txt,r,fc,lc){var cw=txt.toString().length*4.5+7,ch=11,bx=mx+r+2,by=my-5,mo=999;[[r+2,-5],[r+2,-ch-r],[0,-ch-r-1],[-cw-r,-ch-r],[-cw-r,-5],[r+2,r+1],[0,r+1],[-cw-r,r+1]].forEach(function(o){var tx=o[0]+mx,ty=o[1]+my,ov=0;_pb.forEach(function(b){if(tx<b[0]+b[2]&&tx+cw>b[0]&&ty<b[1]+b[3]&&ty+ch>b[1])ov++;});if(ov<mo){mo=ov;bx=tx;by=ty;}});_pb.push([bx,by,cw,ch]);var lcx=mx+(bx>mx?r:-r),lcy=my,ltx=bx+(bx>mx?0:cw),lty=by+ch/2;if(Math.sqrt(Math.pow(ltx-lcx,2)+Math.pow(lty-lcy,2))>4)sv.appendChild(mk('line',{x1:lcx.toFixed(1),y1:lcy.toFixed(1),x2:ltx.toFixed(1),y2:lty.toFixed(1),stroke:lc,'stroke-width':'0.9',opacity:'0.7'}));";
const NEW_LBL = "function _lbl(mx,my,txt,r,fc,lc){var cw=txt.toString().length*4.5+7,ch=11,bx=mx+r+2,by=my-5,best=1e9;var dirs=[[1,0],[1,-1],[0,-1],[-1,-1],[-1,0],[-1,1],[0,1],[1,1]];for(var k=0;k<4;k++){var dist=r+3+k*9;dirs.forEach(function(d){var cx=mx+d[0]*dist*(d[0]&&d[1]?0.8:1),cy=my+d[1]*dist*(d[0]&&d[1]?0.8:1);var tx=d[0]>0?cx:d[0]<0?cx-cw:cx-cw/2,ty=d[1]>0?cy:d[1]<0?cy-ch:cy-ch/2;var scr=k*2;_pb.forEach(function(b){if(tx<b[0]+b[2]+1&&tx+cw>b[0]-1&&ty<b[1]+b[3]+1&&ty+ch>b[1]-1)scr+=100;});_pm.forEach(function(p){if(p[0]>tx-r&&p[0]<tx+cw+r&&p[1]>ty-r&&p[1]<ty+ch+r)scr+=40;});if(tx<1||ty<1||tx+cw>W-1||ty+ch>H-1)scr+=60;if(scr<best){best=scr;bx=tx;by=ty;}});if(best<2)break;}_pb.push([bx,by,cw,ch]);var lcx=Math.max(bx,Math.min(bx+cw,mx)),lcy=Math.max(by,Math.min(by+ch,my));var dx=lcx-mx,dy=lcy-my,dl=Math.sqrt(dx*dx+dy*dy);if(dl>r+1){var ux=dx/dl,uy=dy/dl;sv.appendChild(mk('line',{x1:(mx+ux*r).toFixed(1),y1:(my+uy*r).toFixed(1),x2:lcx.toFixed(1),y2:lcy.toFixed(1),stroke:lc,'stroke-width':'0.9',opacity:'0.85'}));}";
const REC = String.raw`const TrackRecorder=(()=>{
  /* Survey clock + GPS track.
     - The clock runs from the moment the survey form opens until the final Save; opening Review no longer stops it.
     - Time, points and distance are written to localStorage after every point, so a draft re-opened later (or after the
       app was closed) continues the same clock and track instead of starting again.
     - The GPS watch is re-attached whenever the page returns to the foreground; inside the Android app a foreground
       service (background-geolocation plugin, window.__estBgGeo) keeps recording while the screen is locked. */
  let _wid=null,_bg=null,_pts=[],_dist=0,_t0=0,_t1=0,_timer=null,_on=false,_last=null,_mod='';
  const KEYP='est_track_live:';let KEY=KEYP;
  function _hav(a,b,c,d){const R=6371,dA=(c-a)*Math.PI/180,dB=(d-b)*Math.PI/180;const x=Math.sin(dA/2)**2+Math.cos(a*Math.PI/180)*Math.cos(c*Math.PI/180)*Math.sin(dB/2)**2;return R*2*Math.asin(Math.sqrt(x));}
  function _fmt(s){const m=Math.floor(s/60),h=Math.floor(m/60);return h>0?h+':'+String(m%60).padStart(2,'0')+':'+String(s%60).padStart(2,'0'):String(m).padStart(2,'0')+':'+String(s%60).padStart(2,'0');}
  function _ui(){const d=document.getElementById('trk-dist'),t=document.getElementById('trk-time');if(d)d.textContent=_dist.toFixed(2)+' km';if(t)t.textContent=_fmt(Math.max(0,Math.floor((Date.now()-_t0)/1000)));}
  function _persist(){try{localStorage.setItem(KEY,JSON.stringify({mod:_mod,t0:_t0,pts:_pts,dist:_dist,on:_on}));}catch(e){}}
  function _onPos(la,lo,acc,ts){
    if(typeof la!=='number'||typeof lo!=='number')return;
    if((acc||999)>40)return;
    if(_last){const d=_hav(_last.la,_last.lo,la,lo);if(d<0.01)return;if(_last.ts){const dtH=(ts-_last.ts)/3600000;if(dtH>0&&d/dtH>35)return;}_dist+=d;}
    _pts.push({lat:la,lng:lo,ts});_last={la,lo,ts};_ui();_persist();
  }
  function _unwatch(){if(_wid!==null){try{navigator.geolocation.clearWatch(_wid);}catch(e){}_wid=null;}if(_bg){try{window.__estBgGeo.stop(_bg);}catch(e){}_bg=null;}}
  function _watch(){
    _unwatch();
    if(window.__estBgGeo){try{_bg=window.__estBgGeo.start(p=>_onPos(p.latitude,p.longitude,p.accuracy,p.time||Date.now()));return;}catch(e){_bg=null;}}
    if(navigator.geolocation){_wid=navigator.geolocation.watchPosition(pos=>_onPos(pos.coords.latitude,pos.coords.longitude,pos.coords.accuracy,Date.now()),()=>{},{enableHighAccuracy:true,timeout:20000,maximumAge:3000});}
  }
  function _show(on){const bar=document.getElementById('track-rec-bar');if(bar)bar.style.display=on?'flex':'none';document.body.classList.toggle('tracking',!!on);}
  return{
    start(mod){
      mod=mod||(typeof activeModule!=='undefined'&&activeModule)||'';
      if(_on&&(!mod||_mod===mod)){_watch();_show(true);return;}          // same survey: keep the clock and the points
      let saved=null;try{saved=JSON.parse(localStorage.getItem(KEYP+mod)||'null');}catch(e){}
      if(saved&&saved.on&&saved.mod===mod&&saved.t0){                     // a recording interrupted by a reload / app close
        _t0=saved.t0;_pts=Array.isArray(saved.pts)?saved.pts:[];_dist=+saved.dist||0;
        _last=_pts.length?{la:_pts[_pts.length-1].lat,lo:_pts[_pts.length-1].lng,ts:_pts[_pts.length-1].ts}:null;
      }else{_pts=[];_dist=0;_t0=Date.now();_last=null;}
      _t1=0;_on=true;_mod=mod;KEY=KEYP+mod;_persist();
      _show(true);_watch();clearInterval(_timer);_timer=setInterval(_ui,1000);_ui();
    },
    stop(){_unwatch();clearInterval(_timer);_timer=null;if(_on)_t1=Date.now();_on=false;_show(false);try{localStorage.removeItem(KEY);}catch(e){}},
    reset(mod){if(_on&&mod&&_mod&&_mod!==mod)return;this.stop();try{localStorage.removeItem(KEYP+(mod||_mod));}catch(e){}_pts=[];_dist=0;_t0=0;_t1=0;_last=null;_mod='';},
    resume(){if(_on)_watch();},
    isOn(){return _on;},
    getLastPos(){return _pts.length?{lat:_pts[_pts.length-1].lat,lng:_pts[_pts.length-1].lng}:null;},
    getTrack(){const end=_on?Date.now():(_t1||Date.now());const t0=_t0||end;return{waypoints:[..._pts],distanceKm:parseFloat(_dist.toFixed(3)),durationSec:Math.max(0,Math.floor((end-t0)/1000)),startTime:new Date(t0).toISOString(),endTime:new Date(end).toISOString()};},
    pauseGPS(){/* kept for compatibility: recording now continues in the background */}
  };
})();
// The recording must survive screen lock and app switching: re-attach the GPS watch whenever the page is back in front.
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&typeof TrackRecorder!=='undefined')TrackRecorder.resume();});
window.addEventListener('pageshow',()=>{if(typeof TrackRecorder!=='undefined')TrackRecorder.resume();});
window.addEventListener('focus',()=>{if(typeof TrackRecorder!=='undefined')TrackRecorder.resume();});`;
function buildApp(live){
  const src = readFileSync(join(ROOT, 'app-base.html'), 'utf8');
  let out = transform('app', src, [
    ...(live ? [] : [
      ['preview marker', "<link rel=\"manifest\" href=\"./manifest.json\" id=\"pwa-manifest\">", "<link rel=\"manifest\" href=\"../manifest.json\" id=\"pwa-manifest\">\n<script>window.__EST_PREVIEW=true;</script>"],
      ['offline css path', 'href="./offline-styles.css"', 'href="../offline-styles.css"'],
      ['no service worker in preview', "  if (!('serviceWorker' in navigator)) return;\n  if (window.__EST_NATIVE", "  if (!('serviceWorker' in navigator) || window.__EST_PREVIEW) return;\n  if (window.__EST_NATIVE"],
    ]),
    // sign-in: station PINs are checked by the database, and the username → e-mail lookup no longer reads profiles with the anon key
    ['legacy login via db', "  let email=u.toLowerCase()+EST_EMAIL_DOMAIN;\n  try{const {data:prow}=await _sbAuth.from('profiles').select('email').ilike('username',u).maybeSingle();if(prow&&prow.email&&prow.email.indexOf('@')>0)email=prow.email;}catch(e){}\n  let res;try{res=await _sbAuth.auth.signInWithPassword({email,password:p});}catch(e){return null;}", legacyLookup('_sbAuth') + "\n  let res;try{res=await _sbAuth.auth.signInWithPassword({email,password:pw});}catch(e){return null;}"],
    ['station admin may use the app as before', "  if(profile.role==='admin')return bail('Admin accounts can only log in to the dashboard, not the field app.');\n  return {ok:true,profile};", "  if(profile.role==='admin'&&!legacy)return bail('Admin accounts can only log in to the dashboard, not the field app.');\n  if(legacy){profile.legacy=true;try{await _estLegacyRemember(u,p);}catch(e){}}\n  return {ok:true,profile};"],
    ['legacy method logged', "if(sbr&&sbr.ok){result={valid:true,role:sbr.profile.role||'field',source:'supabase'};_sbLogSignin(u,'supabase');}", "if(sbr&&sbr.ok){result={valid:true,role:sbr.profile.role||'field',source:sbr.profile.legacy?'legacy':'supabase'};_sbLogSignin(u,sbr.profile.legacy?'legacy':'supabase');}"],
    // offline: a station login that has signed in online on this device once can still open the app without network
    ['offline verifier before legacy list', "  if(!result){result=validateCredentials(u,p);if(result.valid)_sbLogSignin(u,'legacy');}", "  if(!result){window._estLegacyOk=await _estLegacyVerify(u,p);result=validateCredentials(u,p);if(result.valid)_sbLogSignin(u,'legacy');}"],
    ['tier 1 uses verifier', "    if(local.password===pass) return {valid:true,role:local.role,source:'hardcoded'};", "    if(local.password==null?window._estLegacyOk===true:local.password===pass) return {valid:true,role:local.role,source:'hardcoded'};"],
    ['config never overrides station PINs', "    const idx=VALID_USERS.findIndex(v=>v.username===c.username.trim());\n    if(idx>=0){", "    const idx=VALID_USERS.findIndex(v=>v.username===c.username.trim());\n    if(GRANDFATHERED_USERS.has(c.username.trim())){c={...c};delete c.password;}\n    if(idx>=0){"],
    ['verifier helpers', "const EST_EMAIL_DOMAIN='@est-andaman.in';", "const EST_EMAIL_DOMAIN='@est-andaman.in';\n/* device verifier for offline station sign-in: salted SHA-256 of the PIN, saved only after a successful online sign-in */\nasync function _estLegacyHash(salt,u,p){const b=new TextEncoder().encode(salt+'|'+u.toLowerCase()+'|'+p);const h=await crypto.subtle.digest('SHA-256',b);return Array.from(new Uint8Array(h)).map(x=>x.toString(16).padStart(2,'0')).join('');}\nasync function _estLegacyRemember(u,p){const salt=Array.from(crypto.getRandomValues(new Uint8Array(12))).map(x=>x.toString(16).padStart(2,'0')).join('');const all=JSON.parse(localStorage.getItem('est_legacy_v')||'{}');all[u.toLowerCase()]={salt,hash:await _estLegacyHash(salt,u,p)};localStorage.setItem('est_legacy_v',JSON.stringify(all));}\nasync function _estLegacyVerify(u,p){try{const v=JSON.parse(localStorage.getItem('est_legacy_v')||'{}')[String(u||'').toLowerCase()];if(!v||!p)return false;return (await _estLegacyHash(v.salt,u,p))===v.hash;}catch(e){return false;}}"],
    // ── field logic (review items; design untouched) ──
    // 1. Aedes indices count Aedes breeding only: a house whose identified immatures are all Culex/Anopheles is not Aedes-positive
    ['aedes-only positivity', "  const pupalFromSp=counts.reduce((s,r)=>s+r[1],0);\n  const isHousePositive=(hpDisp?parseInt(hpDisp.textContent)>0:false)||(totPositive>0)||(pupalFromSp>0);", "  const pupalFromSp=counts.reduce((s,r)=>s+r[1],0);\n  // Aedes indices (HI / CI / BI / PI) count Aedes breeding only. When the surveyor identified the immatures of this\n  // house and none were Aedes (Culex / Anopheles only), the house and its containers do not count as Aedes-positive.\n  // Houses with positive containers but no species identified are kept as positive, as before.\n  const spTotal=counts.reduce((s,r)=>s+r[0]+r[1],0);\n  const aedesIdx=LSP.map((sp,i)=>sp.g==='AEDES'?i:-1).filter(i=>i>=0);\n  const aedesTotal=aedesIdx.reduce((s,i)=>s+counts[i][0]+counts[i][1],0);\n  const aedesPupae=aedesIdx.reduce((s,i)=>s+counts[i][1],0);\n  const nonAedesOnly=spTotal>0&&aedesTotal===0;\n  const isHousePositiveAny=(hpDisp?parseInt(hpDisp.textContent)>0:false)||(totPositive>0)||(pupalFromSp>0);\n  const isHousePositive=nonAedesOnly?false:isHousePositiveAny;\n  const totPositiveAedes=nonAedesOnly?0:totPositive;\n  if(nonAedesOnly)contSnap.forEach(c=>{c.positiveAll=c.positive;c.positive=0;});\n  const pupalAedes=spTotal>0?aedesPupae:pupalFromSp;"],
    ['aedes-only house entry', "containers:totExamined,positive:totPositive,pupal:pupalFromSp,dips:0,larvae:0,pupae:0,housePositive:isHousePositive,counts,contDetails:contSnap,", "containers:totExamined,positive:totPositiveAedes,positiveAll:totPositive,pupal:pupalAedes,pupalAll:pupalFromSp,dips:0,larvae:0,pupae:0,housePositive:isHousePositive,housePositiveAny:isHousePositiveAny,speciesIdentified:spTotal>0,nonAedesOnly,counts,contDetails:contSnap,"],
    // 2. location: a device fix or typed coordinates, never a city-level network guess; source and accuracy are stored
    ['gps source on fix', "  state.lat=latF.toFixed(6);state.lng=lngF.toFixed(6);\n  const latV=latF.toFixed(5),lngV=lngF.toFixed(5);", "  state.lat=latF.toFixed(6);state.lng=lngF.toFixed(6);\n  state.gpsSource='device';state.gpsAccuracy=(acc&&/^±(\\d+)m/.test(acc))?parseInt(acc.slice(1)):null;\n  const latV=latF.toFixed(5),lngV=lngF.toFixed(5);"],
    ['gps source manual (live)', "if(!isNaN(lat)&&!isNaN(lng)){const s=pfx==='a'?aS:lS;s.lat=lat.toFixed(6);s.lng=lng.toFixed(6);", "if(!isNaN(lat)&&!isNaN(lng)){const s=pfx==='a'?aS:lS;s.lat=lat.toFixed(6);s.lng=lng.toFixed(6);s.gpsSource='manual';s.gpsAccuracy=null;"],
    ['gps source manual (apply)', "const s=pfx==='a'?aS:lS;s.lat=lat.toFixed(6);s.lng=lng.toFixed(6);document.getElementById(pfx+'-gps-status').textContent='Manual Location';document.getElementById(pfx+'-gps-coords').textContent=lat.toFixed(5)+'N  '+lng.toFixed(5)+'E';setGpsPill(pfx,'Coordinates applied','ok');", "const s=pfx==='a'?aS:lS;s.lat=lat.toFixed(6);s.lng=lng.toFixed(6);s.gpsSource='manual';s.gpsAccuracy=null;document.getElementById(pfx+'-gps-status').textContent='Manual Location';document.getElementById(pfx+'-gps-coords').textContent=lat.toFixed(5)+'N  '+lng.toFixed(5)+'E';setGpsPill(pfx,'Coordinates applied','ok');"],
    ['adult snapshot carries gps source', "collectionPeriod:collPeriodSnap,lat:aS.lat,lng:aS.lng,", "collectionPeriod:collPeriodSnap,lat:aS.lat,lng:aS.lng,gpsSource:aS.gpsSource||'',gpsAccuracy:(aS.gpsAccuracy==null?null:aS.gpsAccuracy),"],
    ['larval snapshot carries gps source', "workers:lS.workers,officers:lS.officers,lat:lS.lat,lng:lS.lng,", "workers:lS.workers,officers:lS.officers,lat:lS.lat,lng:lS.lng,gpsSource:lS.gpsSource||'',gpsAccuracy:(lS.gpsAccuracy==null?null:lS.gpsAccuracy),"],
    // 3. no double save; an adult survey needs a location and at least one collection record before it saves
    ['adult save guard', "function saveAdultSurvey(){TrackRecorder.stop();", "function saveAdultSurvey(){\n  if(window._estSaving)return; // a second tap while the first save runs must not create a second record\n  if(!parseFloat(aS.lat)||!parseFloat(aS.lng)){const p=TrackRecorder.getLastPos()||aS.houses.find(h=>h.lat&&h.lng);if(p){aS.lat=String(p.lat);aS.lng=String(p.lng);aS.gpsSource=aS.gpsSource||'device';}}\n  if(!parseFloat(aS.lat)||!parseFloat(aS.lng)){showToast('No location yet — get a GPS fix (or type the coordinates) before saving','warn');return;}\n  if(!aS.houses.length){showToast('No collection data — log at least one house / station before saving','warn');return;}\n  window._estSaving=true;setTimeout(()=>{window._estSaving=false;},2500);\n  TrackRecorder.stop();"],
    ['larval save guard', "function saveLarvalSurvey(){TrackRecorder.stop();", "function saveLarvalSurvey(){\n  if(window._estSaving)return;\n  window._estSaving=true;setTimeout(()=>{window._estSaving=false;},2500);\n  TrackRecorder.stop();"],
    // ── other field bugs found while building the Android app ──
    // a station whose end time equals its start time counted as 24 hours (the overnight wrap fired on zero)
    ['time wrap only for overnight', "let v=(eh*60+em)-(sh*60+sm);if(v<=0)v+=1440;", "let v=(eh*60+em)-(sh*60+sm);if(v<0)v+=1440;"],
    ['station needs a real duration', "  if(!start||!end){\n    if(twEl)twEl.style.display='flex';\n    if(twMsg)twMsg.textContent=(!start&&!end)?'Start time and End time are both required — tap NOW at start and end of collection.':(!start?'Start time is required — tap NOW when collection begins.':'End time is required — tap NOW when collection ends.')", "  if(!start||!end||start===end){\n    if(twEl)twEl.style.display='flex';\n    if(twMsg)twMsg.textContent=(!start&&!end)?'Start time and End time are both required — tap NOW at start and end of collection.':(!start?'Start time is required — tap NOW when collection begins.':(!end?'End time is required — tap NOW when collection ends.':'End time is the same as the start time — tap NOW on End when the collection is over.'))"],
    // a worker's own surveys uploaded under a differently-cased username (SHIVA-1 vs Shiva-1) never came back to the device
    ['pull own surveys case-insensitively', "?select=data,local_id&username=eq.'+encodeURIComponent(uname)+'&limit='+PAGE", "?select=data,local_id&username=ilike.'+encodeURIComponent(uname)+'&limit='+PAGE"],
    ['permissions case-insensitively', "user_permissions?select=perms&username=eq.'+encodeURIComponent(uname)", "user_permissions?select=perms&username=ilike.'+encodeURIComponent(uname)"],
    // ── PDF map: numbered points with a legend instead of overlapping labels (all three map renderers) ──
    // ── saved folder actions: Sync and Delete together on their own row ──
    // ── email: ask Excel or report first, then hand the chosen file to the mail / share sheet ──
    ['email: choose the file', "function doShareEmail(type){\n  document.getElementById('share-modal').classList.remove('open');\n  const {mod,id}=_shareCtx;", "function doShareEmail(type){\n  const sm=document.getElementById('share-modal');if(sm)sm.classList.remove('open');\n  const {mod,id}=_shareCtx;"],
    ['email: open the choice', "  const modal=document.getElementById('share-modal');\n  const disp=document.getElementById('share-email-disp');\n  if(disp)disp.textContent=(s.district||'survey')+' — '+( s.date||'');\n  if(modal)modal.classList.add('open');\n}", "  const modal=document.getElementById('share-modal');\n  const disp=document.getElementById('share-email-disp');\n  if(disp)disp.textContent=(s.district||'survey')+' — '+( s.date||'');\n  if(modal){modal.classList.add('open');return;}\n  // no chooser in the page: ask which file to attach\n  const xl=confirm('Email this survey.\\n\\nOK = attach the Excel file (.xlsx)\\nCancel = attach the printable report (opens as PDF)');\n  doShareEmail(xl?'csv':'pdf');\n}"],
    ['email: attach the file', "  const subj='EST '+(mod==='adult'?'Adult':'Larval')+' Surveillance — '+s.district+' — '+s.date;\n  if(type==='pdf'){", "  const subj='EST '+(mod==='adult'?'Adult':'Larval')+' Surveillance — '+s.district+' — '+s.date;\n  // build the chosen file and hand it over: inside the Android app the share sheet opens (pick Gmail / Outlook);\n  // in a browser the file is downloaded and the mail window opens so it can be attached\n  const base='EST_'+mod+'_'+(s.date||'survey').replace(/[^0-9A-Za-z-]/g,'')+'_'+s.id;\n  let blob,fname;\n  if(type==='csv'){blob=mod==='adult'?buildAdultXLSX([s],false):buildLarvalXLSX([s],false);fname=base+'.xlsx';}\n  else{const html=mod==='adult'?buildAdultPDFHtml(s):buildLarvalPDFHtml(s);blob=new Blob([html],{type:'text/html'});fname=base+'_report.html';}\n  const body='EST Surveillance Report — '+(mod==='adult'?'Adult':'Larval')+'\\n'+(s.location||'')+', '+(s.district||'')+' — '+(s.date||'')+'\\n\\nThe '+(type==='csv'?'Excel file':'report')+' is attached. (If it is not, pick it from your downloads: '+fname+')';\n  if(window.__nativeSaveBlob){window.__nativeSaveBlob(blob,fname).catch(()=>{});showToast('Choose your mail app in the share sheet','check');return;}\n  dlXLSX(blob,fname);\n  setTimeout(()=>{window.location.href='mailto:?subject='+encodeURIComponent(subj)+'&body='+encodeURIComponent(body);},600);\n  showToast((type==='csv'?'Excel file':'Report')+' downloaded — attach it in the mail window','check');\n  return;\n  if(type==='pdf'){"],
    // ── PDF: no signature block ──
    ['saved card badge on headline 1', "<div class=\"sit-title\">${s.location||'-'}</div></div><div class=\"sit-meta\">${meta}</div></div><div class=\"sit-sync ${_isSynced(s)?'ok':'pend'}\">${mkSvg(_isSynced(s)?'check':'warn',11)} ${_isSynced(s)?('Synced'+(_fmtSyncDT(s.syncedAt)?' '+_fmtSyncDT(s.syncedAt):'')):'Not synced'}</div></div>", "<div class=\"sit-title\">${s.location||'-'}</div><div class=\"sit-sync sit-sync-hl ${_isSynced(s)?'ok':'pend'}\">${mkSvg(_isSynced(s)?'check':'warn',11)} ${_isSynced(s)?('Synced'+(_fmtSyncDT(s.syncedAt)?' '+_fmtSyncDT(s.syncedAt):'')):'Not synced'}</div></div><div class=\"sit-meta\">${meta}</div></div></div>", 2],
    ['saved card css', ".sit-acts{display:flex;gap:5px;flex-wrap:wrap;}", ".sit-acts{display:flex;gap:4px;flex-wrap:nowrap;} .sit-act{flex:1 1 0;min-width:0;justify-content:center;padding:4px 2px;font-size:9.5px;gap:2px;white-space:nowrap;} .sit-act svg{width:11px;height:11px;flex-shrink:0;} .sit-headline .sit-sync-hl{margin-left:auto;align-self:center;} .sit-meta{white-space:normal;word-break:break-word;}"],
    ['pulled surveys carry a sync time', "if(idx<0){arr.push({...d,sbSynced:true,synced:true});addedTotal++;}", "if(idx<0){arr.push({...d,sbSynced:true,synced:true,syncedAt:d.syncedAt||new Date().toISOString()});addedTotal++;}"],
    // ── saved folder: a clean date filter — quick chips (All, Today, Last 7 days, This month, Custom) and a From/To range ──
    ['saved date filter css', ".saved-tabs{display:flex;border-radius:var(--rlg);overflow:hidden;border:1px solid var(--olv);margin-bottom:14px;}", ".saved-tabs{display:flex;border-radius:var(--rlg);overflow:hidden;border:1px solid var(--olv);margin-bottom:14px;}\n.sdf{margin-bottom:12px;}\n.sdf-top{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;}\n.sdf-ttl{font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--osv);}\n.sdf-lbl{font-size:11px;font-weight:600;color:var(--primary);text-align:right;}\n.sdf-chips{display:flex;gap:6px;overflow-x:auto;padding-bottom:2px;scrollbar-width:none;} .sdf-chips::-webkit-scrollbar{display:none;}\n.sdf-chip{height:30px;padding:0 12px;white-space:nowrap;flex:0 0 auto;border-radius:999px;border:1.5px solid var(--olv);background:var(--sf);color:var(--osv);font-size:12px;font-weight:700;font-family:inherit;cursor:pointer;transition:all var(--tr,.15s);}\n.sdf-chip.active{background:var(--adultl);border-color:var(--primary);color:var(--primary);}\n.sdf-range{display:none;align-items:center;gap:8px;margin-top:8px;}\n.sdf-range.on{display:flex;}\n.sdf-date{flex:1;min-width:110px;height:36px;padding:0 10px;border:1.5px solid var(--olv);border-radius:var(--rsm);font-size:12px;color:var(--os);background:var(--sf);font-family:inherit;}\n.sdf-to{font-size:11px;font-weight:600;color:var(--osv);}"],
    ['saved date filter markup', `    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:14px;background:var(--sfc);border:1px solid var(--olv);border-radius:var(--rmd);padding:9px 11px;">
      <span style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--osv);">📅 Survey date</span>
      <input type="date" id="saved-from" onchange="applySavedDateFilter()" style="flex:1;min-width:120px;height:34px;padding:0 8px;border:1.5px solid var(--olv);border-radius:var(--rsm);font-size:12px;color:var(--os);background:var(--sf);">
      <span style="font-size:11px;font-weight:600;color:var(--osv);">to</span>
      <input type="date" id="saved-to" onchange="applySavedDateFilter()" style="flex:1;min-width:120px;height:34px;padding:0 8px;border:1.5px solid var(--olv);border-radius:var(--rsm);font-size:12px;color:var(--os);background:var(--sf);">
      <button onclick="clearSavedDateFilter()" title="Clear date filter" style="height:34px;padding:0 11px;background:var(--sf);border:1.5px solid var(--olv);border-radius:var(--rsm);font-size:13px;font-weight:700;color:var(--osv);cursor:pointer;">✕</button>
    </div>`, `    <div class="sdf" id="saved-date-filter">
      <div class="sdf-chips">
        <button class="sdf-chip active" data-p="all" onclick="setSavedDatePreset('all')">All</button>
        <button class="sdf-chip" data-p="today" onclick="setSavedDatePreset('today')">Today</button>
        <button class="sdf-chip" data-p="week" onclick="setSavedDatePreset('week')">7 days</button>
        <button class="sdf-chip" data-p="month" onclick="setSavedDatePreset('month')">Month</button>
        <button class="sdf-chip" data-p="custom" onclick="setSavedDatePreset('custom')">Custom</button>
      </div>
      <div class="sdf-range" id="saved-custom-range">
        <input type="date" id="saved-from" class="sdf-date" onchange="applySavedDateFilter('custom')">
        <span class="sdf-to">to</span>
        <input type="date" id="saved-to" class="sdf-date" onchange="applySavedDateFilter('custom')">
      </div>
      <div class="sdf-lbl" id="saved-date-label" style="display:none"></div>
    </div>`],
    ['saved date filter js', "function applySavedDateFilter(){renderSavedMod(activeSavedTab||'adult');}\nfunction clearSavedDateFilter(){const f=document.getElementById('saved-from'),t=document.getElementById('saved-to');if(f)f.value='';if(t)t.value='';renderSavedMod(activeSavedTab||'adult');}", `/* saved folder date filter: quick chips set the From/To boxes (local Indian dates); Custom shows the range picker */
let _savedPreset='all';
function _dmyOf(iso){const p=String(iso||'').split('-');return p.length===3?p[2]+'-'+p[1]+'-'+p[0]:iso;}
function setSavedDatePreset(p){
  const f=document.getElementById('saved-from'),t=document.getElementById('saved-to'),rng=document.getElementById('saved-custom-range');
  const now=new Date(),today=_estLocalDate(now);
  _savedPreset=p;
  if(p==='all'){if(f)f.value='';if(t)t.value='';}
  else if(p==='today'){if(f)f.value=today;if(t)t.value=today;}
  else if(p==='week'){const d=new Date(now);d.setDate(d.getDate()-6);if(f)f.value=_estLocalDate(d);if(t)t.value=today;}
  else if(p==='month'){if(f)f.value=_estLocalDate(new Date(now.getFullYear(),now.getMonth(),1));if(t)t.value=today;}
  if(rng)rng.classList.toggle('on',p==='custom');
  document.querySelectorAll('#saved-date-filter .sdf-chip').forEach(b=>b.classList.toggle('active',b.dataset.p===p));
  applySavedDateFilter(p);
}
function applySavedDateFilter(p){
  if(p==='custom'){_savedPreset='custom';document.querySelectorAll('#saved-date-filter .sdf-chip').forEach(b=>b.classList.toggle('active',b.dataset.p==='custom'));}
  const f=document.getElementById('saved-from')?.value||'',t=document.getElementById('saved-to')?.value||'';
  const lbl=document.getElementById('saved-date-label');
  if(lbl){lbl.textContent=!f&&!t?'All dates':f&&t&&f===t?_dmyOf(f):(f?_dmyOf(f):'…')+' to '+(t?_dmyOf(t):'today');}
  renderSavedMod(activeSavedTab||'adult');
}
function clearSavedDateFilter(){setSavedDatePreset('all');}`],
    ['manual larval: positives need examined', "  if(housePos>houses&&houses>0){", "  if(housePos>houses){"],
    ['manual larval: positive containers need examined', "  if(posContainers>containers&&containers>0){", "  if(posContainers>containers){"],
    // ── required fields, irregular-entry check and storage (17 Dec items) ──
    ['larval save: required fields + irregular check', "function saveLarvalSurvey(){\n  if(window._estSaving)return;\n  window._estSaving=true;", "function saveLarvalSurvey(){\n  if(window._estSaving)return;\n  if(!_estLarvalReady())return;\n  const _irr=_estIrregular('larval');if(_irr.length&&!confirm('Please check before saving:\\n\\u2022 '+_irr.join('\\n\\u2022 ')+'\\n\\nSave anyway?'))return;\n  lS.irregularWarnings=_irr;\n  window._estSaving=true;"],
    ['adult save: irregular check', "  if(!aS.houses.length){showToast('No collection data — log at least one house / station before saving','warn');return;}\n  window._estSaving=true;", "  if(!aS.houses.length){showToast('No collection data — log at least one house / station before saving','warn');return;}\n  if(!_estDateOk(aS.date))return;\n  const _irr=_estIrregular('adult');if(_irr.length&&!confirm('Please check before saving:\\n\\u2022 '+_irr.join('\\n\\u2022 ')+'\\n\\nSave anyway?'))return;\n  aS.irregularWarnings=_irr;\n  window._estSaving=true;"],
    ['bottom Review goes through the checks', "  if(key==='review'){TrackRecorder.stop();if(activeModule==='adult'){populateAdultReview();showScreen('adult-review');}else{populateLarvalReview();showScreen('larval-review');}return;}", "  if(key==='review'){if(activeModule==='adult')proceedToAdultReview();else proceedToLarvalReview();return;}"],
    ['bottom Collect needs the survey form first', "  if(key==='collect'){showScreen(activeModule+'-collect');return;}", "  if(key==='collect'){const p=activeModule==='adult'?'a':'l';const miss=['date','district','location'].filter(f=>!((document.getElementById(p+'-'+f)||{}).value||'').trim());if(miss.length){showToast('Fill date, district and place on the survey form first','warn');showScreen(activeModule+'-survey');return;}showScreen(activeModule+'-collect');return;}"],
    ['positive containers cannot exceed checked', "  const contSnap=lContainers.map(c=>({...c}));\n  const totExamined=contSnap.reduce((s,c)=>s+c.examined,0);", "  const contSnap=lContainers.map(c=>({...c}));\n  if(contSnap.some(c=>(c.positive||0)>(c.examined||0))){showToast('Positive containers cannot be more than containers checked — correct the container table','warn');if(btn)btn.disabled=false;return;}\n  const totExamined=contSnap.reduce((s,c)=>s+c.examined,0);"],
    ['station = signed-in login (canonical spelling)', "  window._estUser={username:u, role:result.role};", "  window._estUser={username:(sbr&&sbr.ok&&sbr.profile&&sbr.profile.username)||u, role:result.role};"],
    // ── one rule for BI (blank under 100 houses), PI as houses with pupae, PMHD without Culex, densities per dip ──
    ['app BI blank under 100', "function calcBI(){const n=lS.houses.length,pos=lTotPositive();return n>=100?((pos/n)*100).toFixed(1):n>0?'Nil*':'—';}", "function calcBI(){const n=lS.houses.length,pos=lTotPositive();return n>=100?((pos/n)*100).toFixed(1):'—';} // BI is defined per 100 houses: blank below that"],
    ['app live BI blank under 100', "  if(lbiEl)lbiEl.textContent=curH>0?((curTotP/curH)*100).toFixed(1):'-';", "  if(lbiEl)lbiEl.textContent=curH>=100?((curTotP/curH)*100).toFixed(1):'-';"],
    ['app BI csv note', "'(Positive containers / Total houses) x 100 — valid only when ≥100 houses inspected; shown as Nil* otherwise'", "'(Positive containers / Total houses) x 100 — needs 100 houses inspected; left blank below that'"],
    ['app PI = houses with pupae', "function calcPI(){const n=lS.houses.length,pup=lTotPupal();return n>0?((pup/n)*100).toFixed(1)+'%':'—';}", "function calcPI(){const n=lS.houses.length,pup=lS.houses.filter(h=>(h.pupal||0)>0).length;return n>0?((pup/n)*100).toFixed(1)+'%':'—';} // houses with Aedes pupae ÷ houses"],
    ['app PMHD without Culex', "function calcMHD(){const mh=aManHours(),t=aTotAll();return mh>0?(t/mh).toFixed(2):'—';}", "function aTotPMHD(){let t=0;for(let i=0;i<ANS;i++)if(!ASP[i].cx&&ASP[i].g!=='OTHER VECTORS')t+=aTotSp(i);return t;} // dengue/malaria vectors: Culex (TMHD) and sandflies left out\nfunction calcMHD(){const mh=aManHours(),t=aTotPMHD();return mh>0?(t/mh).toFixed(2):'—';}"],
    ['app PMHD label', "Total Mosq. ÷ (Collectors × Time hrs)", "Non-Culex mosq. ÷ (Collectors × Time hrs)", 2],
    ['app PMHD label HBR', "Total Mosq. ÷ (Volunteers × Time hrs)", "Non-Culex mosq. ÷ (Volunteers × Time hrs)"],
    ['app LD per dip', "function calcLD(){const d=lTotDips(),l=lTotLarvae();return d>0?((l/d)*100).toFixed(1):'—';}\nfunction calcPD(){const d=lTotDips(),p=lTotPupae();return d>0?((p/d)*100).toFixed(1):'—';}", "function calcLD(){const d=lTotDips(),l=lTotLarvae();return d>0?(l/d).toFixed(2):'—';} // larvae per dip (NVBDCP), same as the dashboard\nfunction calcPD(){const d=lTotDips(),p=lTotPupae();return d>0?(p/d).toFixed(2):'—';}"],
    ['app live densities per dip', "  if(ldEl)ldEl.textContent=totD>0?((totL/totD)*100).toFixed(1):'-';\n  if(pdEl)pdEl.textContent=totD>0?((totP2/totD)*100).toFixed(1):'-';\n  if(idEl)idEl.textContent=totD>0?(((totL+totP2)/totD)*100).toFixed(1):'-';", "  if(ldEl)ldEl.textContent=totD>0?(totL/totD).toFixed(2):'-';\n  if(pdEl)pdEl.textContent=totD>0?(totP2/totD).toFixed(2):'-';\n  if(idEl)idEl.textContent=totD>0?((totL+totP2)/totD).toFixed(2):'-';"],
    ['app review immature density per dip', "imdEl.textContent=d>0?(((l+p)/d)*100).toFixed(1):'—';", "imdEl.textContent=d>0?((l+p)/d).toFixed(2):'—';"],
    ['app density labels per dip', "larvae/100 dips", "larvae per dip"],
    ['app density labels per dip 2', "pupae/100 dips", "pupae per dip"],
    ['app csv density formula text', "  r('Larval Density',s.LD,'(Total larvae / Total dips) x 100');\n  r('Pupal Density',s.PD,'(Total pupae / Total dips) x 100');", "  r('Larval Density',s.LD,'Total larvae / Total dips (per dip)');\n  r('Pupal Density',s.PD,'Total pupae / Total dips (per dip)');"],
    ['app excel larval formulas', "      {f:'IFERROR(I'+r+'/H'+r+'*100,0)'},\n      {f:'IFERROR(K'+r+'/J'+r+'*100,0)'},\n      {f:'IFERROR(K'+r+'/H'+r+'*100,0)'},\n      {f:'IFERROR(N'+r+'/H'+r+'*100,0)'},\n      {f:'IFERROR(M'+r+'/L'+r+',0)'},\n      {f:'IFERROR(SUM(N'+r+':O'+r+')/L'+r+',0)'},\n      {f:'IFERROR(SUM(L'+r+':N'+r+')/K'+r+',0)'},", "      {f:'IF(H'+r+'>0,I'+r+'/H'+r+'*100,\"\")'},\n      {f:'IF(J'+r+'>0,K'+r+'/J'+r+'*100,\"\")'},\n      {f:'IF(H'+r+'>=100,K'+r+'/H'+r+'*100,\"\")'},\n      {f:'IF(H'+r+'>0,N'+r+'/H'+r+'*100,\"\")'},\n      {f:'IF(L'+r+'>0,M'+r+'/L'+r+',\"\")'},\n      {f:'IF(L'+r+'>0,O'+r+'/L'+r+',\"\")'},\n      {f:'IF(L'+r+'>0,(M'+r+'+O'+r+')/L'+r+',\"\")'},"],
    ['app excel man-hours header', "'Time Spent (hrs)','Total Male','Total Female','Collectors','PMHD','TMHD'", "'Man-hours (collectors × hrs)','Total Male','Total Female','Collectors','PMHD','TMHD'"],
    ['app local export dates', "new Date().toISOString().slice(0,10)", "_estLocalDate()", 2],
    ['app helpers', "const EST_EMAIL_DOMAIN='@est-andaman.in';", `const EST_EMAIL_DOMAIN='@est-andaman.in';
/* local (Indian) calendar date as YYYY-MM-DD; toISOString() would give the UTC date, a day early before 05:30 */
function _estLocalDate(d){d=d||new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
/* survey date must be a real DD-MM-YYYY date, not in the future */
function _estDateOk(dateStr){const d=_dmyValid(String(dateStr||''));if(!d){showToast('Survey date must be a real date as DD-MM-YYYY','warn');return false;}const p=d.split('-');const dt=new Date(+p[2],+p[1]-1,+p[0]);const t=new Date();t.setHours(23,59,59,999);if(dt>t){showToast('Survey date cannot be in the future','warn');return false;}return true;}
/* a larval survey needs date, place, GPS and at least one house (Aedes) or dip site (An./Cx.) before it is saved */
function _estLarvalReady(){
  if(!_estDateOk(lS.date))return false;
  if(!lS.district||!(lS.location||'').trim()){showToast('Fill district and place on the survey form first','warn');return false;}
  const t=lS.larvalType||'';const nH=lS.houses.length,nD=(lS.dipSites||[]).length;
  if(t==='aedes'?!nH:t==='ancx'?!nD:!(nH||nD)){showToast(t==='ancx'?'Log at least one dip site before saving':'Log at least one house before saving','warn');return false;}
  const hasFix=(parseFloat(lS.lat)&&parseFloat(lS.lng))||lS.houses.some(h=>h.lat&&h.lng)||(lS.dipSites||[]).some(x=>x.lat&&x.lng)||TrackRecorder.getLastPos();
  if(!hasFix){showToast('No location yet — get a GPS fix (or type the coordinates) before saving','warn');return false;}
  if(!parseFloat(lS.lat)||!parseFloat(lS.lng)){const p=TrackRecorder.getLastPos()||lS.houses.find(h=>h.lat&&h.lng)||(lS.dipSites||[]).find(x=>x.lat&&x.lng);if(p){lS.lat=String(p.lat);lS.lng=String(p.lng);lS.gpsSource=lS.gpsSource||'device';}}
  return true;
}
/* entries that look wrong — shown to the worker before saving so they can correct them */
function _estIrregular(mod,live){
  const out=[];
  if(mod==='adult'){
    const hs=aS.houses||[];const mh=aManHours();
    if(!live&&!hs.length)out.push('no house / station logged');
    hs.forEach(h=>{if(!(h.hours>0))out.push(h.houseNo+': no collection time');else if(h.hours>14)out.push(h.houseNo+': '+h.hours.toFixed(1)+' hours of collection looks too long');if((h.total||0)>2000)out.push(h.houseNo+': '+h.total+' mosquitoes in one house looks too many');});
    if(!live&&hs.length&&hs.every(h=>!(h.total||0)))out.push('no mosquito counted in any house');
    if(!live&&!(mh>0))out.push('man-hours are 0');
    if(aS.gpsAccuracy!=null&&aS.gpsAccuracy>50)out.push('GPS accuracy is poor (±'+Math.round(aS.gpsAccuracy)+' m)');
  }else{
    const hs=lS.houses||[],ds=lS.dipSites||[];
    hs.forEach(h=>{if(!(h.containers>0))out.push(h.houseNo+': 0 containers checked');if((h.positive||0)>(h.containers||0))out.push(h.houseNo+': positive containers more than checked');if((h.containers||0)>200)out.push(h.houseNo+': '+h.containers+' containers in one house looks too many');if(h.start&&h.end&&h.start!=='-'&&h.end!=='-'&&h.start===h.end)out.push(h.houseNo+': start and end time are the same');});
    ds.forEach(d=>{if(!(d.dips>0)&&((d.larvae||0)+(d.pupae||0))>0)out.push(d.siteNo+': larvae recorded with 0 dips');if((d.larvae||0)>5000)out.push(d.siteNo+': '+d.larvae+' larvae looks too many');});
    if(!live&&hs.length&&hs.every(h=>!(h.containers||0)))out.push('no container checked in any house');
    if(lS.gpsAccuracy!=null&&lS.gpsAccuracy>50)out.push('GPS accuracy is poor (±'+Math.round(lS.gpsAccuracy)+' m)');
  }
  if(!live){const d=_dmyValid(String((mod==='adult'?aS:lS).date||''));if(d){const p=d.split('-');const age=(Date.now()-new Date(+p[2],+p[1]-1,+p[0]).getTime())/864e5;if(age>60)out.push('survey date is '+Math.round(age)+' days ago');}}
  return out;
}
/* the same checks while the worker enters data on the collect tab: shown in the existing warning box of that
   tab (updated on every count, time or container change), so mistakes are corrected on the spot */
function _estLiveIrregular(mod){
  const box=document.getElementById(mod==='adult'?'a-coll-warn':'l-coll-warn');if(!box)return;
  const msgs=[];
  try{
    if(mod==='adult'){
      const st=(document.getElementById('a-start')||{}).value||'',en=(document.getElementById('a-end')||{}).value||'';
      if(st&&en&&st===en)msgs.push('Current station: end time is the same as the start time');
      else if(st&&en){const h=calcHrs(st,en);if(h>14)msgs.push('Current station: '+h.toFixed(1)+' hours of collection looks too long');}
      const cur=(aS.curCounts||[]).reduce((s,r)=>s+(r[0]||0)+(r[1]||0),0);if(cur>2000)msgs.push('Current station: '+cur+' mosquitoes looks too many');
    }else{
      if((lContainers||[]).some(c=>(c.positive||0)>(c.examined||0)))msgs.push('Current house: positive containers more than containers checked');
      const te=(lContainers||[]).reduce((s,c)=>s+(c.examined||0),0),spc=(lS.curCounts||[]).reduce((s,r)=>s+(r[0]||0)+(r[1]||0),0);
      if(te===0&&(spc>0||(lS.curHousePos||0)>0))msgs.push('Current house: larvae or a positive house recorded with 0 containers checked');
      if(!(lS.curDips>0)&&((lS.curLarvae||0)+(lS.curPupae||0))>0)msgs.push('Current dip site: larvae recorded with 0 dips');
    }
    _estIrregular(mod,true).forEach(m=>msgs.push(m));
  }catch(e){}
  const SVG='<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z"/></svg>';
  if(msgs.length){box.innerHTML=SVG+'Please check: '+msgs.join(' · ');box.style.display='flex';box.dataset.live='1';}
  else if(box.dataset.live==='1'){box.style.display='none';box.dataset.live='';}
}
(function(){
  const w=(name,mod)=>{const f=window[name];if(typeof f!=='function')return;window[name]=function(){const r=f.apply(this,arguments);try{_estLiveIrregular(mod);}catch(e){}return r;};};
  ['updateAdultSummary','updateTimeCalc','chgASp','renderAdultHouses','changeOtherLogCnt'].forEach(n=>w(n,'adult'));
  ['updateContSummary','updateLarvalSummary','chgLSp','changeLarvalCnt','renderDipSites','renderLarvalHouses','changeHousePos'].forEach(n=>w(n,'larval'));
})();
/* ── phone storage: every saved survey, draft and recording is mirrored into IndexedDB (far larger than
   localStorage) and restored from there if localStorage is cleared or full; low space shows a warning ── */
(function(){
  const KEYS=/^(est_adult_saved|est_larval_saved|est_manual_adult_saved|est_manual_larval_saved|est_adult_draft|est_larval_draft|est_track_live:.*)$/;
  const mem={};let db=null;
  function open(){return new Promise(res=>{try{const r=indexedDB.open('est-store',1);r.onupgradeneeded=()=>{r.result.createObjectStore('kv');};r.onsuccess=()=>res(r.result);r.onerror=()=>res(null);}catch(e){res(null);}});}
  function put(k,v){if(!db)return;try{const tx=db.transaction('kv','readwrite');v==null?tx.objectStore('kv').delete(k):tx.objectStore('kv').put(v,k);}catch(e){}}
  function getAll(){return new Promise(res=>{if(!db)return res({});try{const out={};const tx=db.transaction('kv','readonly');const st=tx.objectStore('kv');const rq=st.openCursor();rq.onsuccess=()=>{const c=rq.result;if(c){out[c.key]=c.value;c.continue();}else res(out);};rq.onerror=()=>res(out);}catch(e){res({});}});}
  const LS=Storage.prototype,_set=LS.setItem,_get=LS.getItem,_rm=LS.removeItem;
  LS.setItem=function(k,v){if(this===localStorage&&KEYS.test(k)){mem[k]=String(v);put(k,String(v));try{_set.call(this,k,v);}catch(e){window._estStorageFull=true;showToast&&showToast('Phone storage is full — kept in the app\\'s database; free some space soon','warn');return;}return;}return _set.call(this,k,v);};
  LS.getItem=function(k){if(this===localStorage&&KEYS.test(k)){const v=_get.call(this,k);if(v!=null)return v;return mem[k]!=null?mem[k]:null;}return _get.call(this,k);};
  LS.removeItem=function(k){if(this===localStorage&&KEYS.test(k)){delete mem[k];put(k,null);}return _rm.call(this,k);};
  window._estStoreReady=open().then(async d=>{db=d;if(!db)return;const all=await getAll();let restored=0;Object.keys(all).forEach(k=>{if(!KEYS.test(k))return;mem[k]=all[k];if(_get.call(localStorage,k)==null){try{_set.call(localStorage,k,all[k]);}catch(e){}restored++;}});
    // first run with the mirror: copy what localStorage already holds
    Object.keys(localStorage).forEach(k=>{if(KEYS.test(k)&&all[k]==null){const v=_get.call(localStorage,k);mem[k]=v;put(k,v);}});
    if(restored){try{checkDrafts();}catch(e){}try{renderSaved();}catch(e){}}
    try{if(navigator.storage&&navigator.storage.persist)navigator.storage.persist();}catch(e){}
    try{if(navigator.storage&&navigator.storage.estimate){const e=await navigator.storage.estimate();const free=(e.quota||0)-(e.usage||0);if(e.quota&&(free<50*1048576||e.usage/e.quota>0.85)){const last=+(_get.call(localStorage,'est_space_warned')||0);if(Date.now()-last>86400000){_set.call(localStorage,'est_space_warned',String(Date.now()));setTimeout(()=>showToast('Phone storage is nearly full ('+Math.round(free/1048576)+' MB free) — surveys are safe in the cloud, but free some space','warn'),3000);}}}}catch(e){}
  });
})();`],
    ['draft save failure is visible', "function saveDraft(mod){try{", "function saveDraft(mod){if(window._estStorageFull&&!window._estDraftWarned){window._estDraftWarned=true;showToast('Phone storage is full — the draft is kept in the app\\'s database','warn');}try{"],
    ['house tag: warm fix (adult)', "  if(navigator.geolocation){navigator.geolocation.getCurrentPosition(p=>{const h=aS.houses.find(h=>h.id===entry.id);if(h){h.lat=p.coords.latitude;h.lng=p.coords.longitude;saveDraft('adult');}},()=>{},{enableHighAccuracy:true,maximumAge:5000,timeout:8000});}", "  _estGeoBest(p=>{if(!p)return;const h=aS.houses.find(h=>h.id===entry.id);if(h){h.lat=p.lat;h.lng=p.lng;h.gpsAccuracy=p.acc;saveDraft('adult');}});"],
    ['house tag: warm fix (larval)', "  if(navigator.geolocation){navigator.geolocation.getCurrentPosition(p=>{const h=lS.houses.find(h=>h.id===entry.id);if(h){h.lat=p.coords.latitude;h.lng=p.coords.longitude;saveDraft('larval');}},()=>{},{enableHighAccuracy:true,maximumAge:5000,timeout:8000});}", "  _estGeoBest(p=>{if(!p)return;const h=lS.houses.find(h=>h.id===entry.id);if(h){h.lat=p.lat;h.lng=p.lng;h.gpsAccuracy=p.acc;saveDraft('larval');}});"],
    ['dip tag: warm fix', "  if(navigator.geolocation){navigator.geolocation.getCurrentPosition(p=>{const ds=lS.dipSites.find(ds=>ds.id===entry.id);if(ds){ds.lat=p.coords.latitude;ds.lng=p.coords.longitude;saveDraft('larval');}},()=>{},{enableHighAccuracy:true,maximumAge:5000,timeout:8000});}", "  _estGeoBest(p=>{if(!p)return;const ds=lS.dipSites.find(ds=>ds.id===entry.id);if(ds){ds.lat=p.lat;ds.lng=p.lng;ds.gpsAccuracy=p.acc;saveDraft('larval');}});"],
    ['gps watch stops at save (adult)', "  window._estSaving=true;setTimeout(()=>{window._estSaving=false;},2500);\n  TrackRecorder.stop();saveLastZone('a');", "  window._estSaving=true;setTimeout(()=>{window._estSaving=false;},2500);\n  _estGeoStop();TrackRecorder.stop();saveLastZone('a');"],
    ['gps watch stops at save (larval)', "  window._estSaving=true;setTimeout(()=>{window._estSaving=false;},2500);\n  TrackRecorder.stop();saveLastZone('l');", "  window._estSaving=true;setTimeout(()=>{window._estSaving=false;},2500);\n  _estGeoStop();TrackRecorder.stop();saveLastZone('l');"],
    // ── survey clock and GPS track (review items: time stopped at Review, draft restart wiped the track, GPS paused when hidden) ──
    ['recorder: keep running in Review (adult)', "document.getElementById('a-coll-warn').style.display='none';TrackRecorder.stop();populateAdultReview();showScreen('adult-review');}", "document.getElementById('a-coll-warn').style.display='none';populateAdultReview();showScreen('adult-review');}"],
    ['recorder: keep running in Review (larval)', "  if(warn)warn.style.display='none';TrackRecorder.stop();populateLarvalReview();showScreen('larval-review');", "  if(warn)warn.style.display='none';populateLarvalReview();showScreen('larval-review');"],
    ['recorder: new survey starts a fresh clock', "    if(mode==='new')resetStateOnly(mod);", "    if(mode==='new'){resetStateOnly(mod);TrackRecorder.reset(mod);}"],
    ['recorder: draft resume continues the clock', "  if(mode==='draft'){loadDraft(mod);showScreen(mod+'-collect');TrackRecorder.start();}", "  if(mode==='draft'){loadDraft(mod);showScreen(mod+'-collect');TrackRecorder.start(mod);}"],
    ['recorder: discard draft clears the track', "  resetStateOnly(mod);clearDraft(mod);", "  resetStateOnly(mod);clearDraft(mod);TrackRecorder.reset(mod);"],
    // ── cloud sync: retry every minute while online, and as soon as the connection or the app comes back ──
    // ── case response: tasks on Home and in Saved, survey linked to the case, first house = case point, save closes the task ──
    ['case: code', "const EST_EMAIL_DOMAIN='@est-andaman.in';", "const EST_EMAIL_DOMAIN='@est-andaman.in';\n" + readFileSync(join(here, 'ui', 'app-case.js'), 'utf8')],
    ['case: home tasks', '    <!-- Manual Entry Card -->', '    <div id="est-tasks-home"></div>\n    <!-- Manual Entry Card -->'],
    ['case: saved tasks', '    <div class="saved-tabs">', '    <div id="est-tasks-saved"></div>\n    <div class="saved-tabs">'],
    ['case: collect banner', 'Phase 2 of 3 — House-by-House Inspection</div>', 'Phase 2 of 3 — House-by-House Inspection</div>\n    <div id="est-case-banner" style="display:none"></div>'],
    ['case: snapshot carries the link', "appType:'larval',larvalType:(lS.larvalType||''),v:'2.0'", "appType:'larval',larvalType:(lS.larvalType||''),caseId:lS.caseId||'',caseRef:lS.caseRef||'',taskId:lS.taskId||'',v:'2.0'"],
    ['case: new survey drops the link', "Object.assign(lS,{date:'',state:'',district:'',location:'',workers:'',officers:'',lat:'',lng:'',houses:[],dipSites:[],curHN:1", "Object.assign(lS,{caseId:'',caseRef:'',taskId:'',date:'',state:'',district:'',location:'',workers:'',officers:'',lat:'',lng:'',houses:[],dipSites:[],curHN:1"],
    ['case: save closes the task', "ghAutoSync(s,'larval');", "ghAutoSync(s,'larval');try{_estCaseAfterSave(s);}catch(e){}"],
    ['case: saved card tag 1', "const larvTag=(mod==='larval'&&s.larvalType)?(", "const larvTag=((mod==='larval'&&s.larvalType)?("],
    ['case: saved card tag 2', "'AEDES')+'</span>'):'';", "'AEDES')+'</span>'):'')+((mod==='larval'&&s.caseId)?'<span style=\"font-size:9px;background:rgba(255,152,0,.18);color:#e65100;padding:1px 6px;border-radius:8px;font-weight:700;flex-shrink:0;\">CASE RESPONSE</span>':'');"],
    ['case: pull with the surveys', "const uname=window._estUser.username;", "const uname=window._estUser.username;try{_estPullTasks(true);}catch(e){}"],
    // ── vector sections: master locality drop-down, Case based module (case responses + revisits), ovitraps, breeding-site register, push queue ──
    ['sections: code', "const EST_EMAIL_DOMAIN='@est-andaman.in';", "const EST_EMAIL_DOMAIN='@est-andaman.in';\n" + readFileSync(join(here, 'ui', 'app-sections.js'), 'utf8')],
    ['sections: case based screen', "<div class=\"screen\" id=\"screen-about\">", "<div class=\"screen\" id=\"screen-casebased\">\n  <div class=\"scroll-area\">\n    <div class=\"page-title\">Case based</div>\n    <div style=\"height:3px;width:36px;border-radius:2px;margin-bottom:14px;background:linear-gradient(90deg,#ff9800,#ffb74d);\"></div>\n    <div style=\"display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;\"><span style=\"font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--osv);\" id=\"cb-count\">0 tasks</span><button onclick=\"_estPullMaster(true);_estPullTasks(true);showToast('Refreshing tasks\u2026','check')\" style=\"padding:6px 11px;background:var(--sf);border:1.5px solid var(--olv);border-radius:var(--rmd);font-size:11px;font-weight:700;color:var(--osv);cursor:pointer;\">Refresh</button></div>\n    <div id=\"cb-list\"></div>\n  </div>\n</div>\n\n<div class=\"screen\" id=\"screen-about\">"],
    ['sections: site picker', "      <div class=\"hnum-bar lrv\" style=\"margin-bottom:11px;border-color:rgba(0,107,92,.3);\">", "      <div class=\"field\"><label class=\"flabel\">Registered site (nearest first)</label><div class=\"sel-wrap\"><select id=\"bs-site\" onchange=\"_estBsPick(this.value)\"></select></div><div style=\"font-size:10px;color:var(--osv);margin-top:4px;\" id=\"bs-info\"></div></div>\n      <div id=\"bs-new\" style=\"display:none;background:var(--sfc);border:1px solid var(--olv);border-radius:var(--rmd);padding:10px;margin-bottom:10px;\">\n        <div class=\"field\"><label class=\"flabel\">Site type</label><div class=\"sel-wrap\"><select id=\"bs-new-type\"><option value=\"well\">Well</option><option value=\"pond\">Pond</option><option value=\"tank\">Tank</option><option value=\"drain\">Drain</option><option value=\"channel\">Field channel</option><option value=\"stream\">Stream</option><option value=\"pit\">Pit / puddle</option><option value=\"other\">Other</option></select></div></div>\n        <div class=\"field\"><label class=\"flabel\">Site code (auto if blank)</label><input id=\"bs-new-code\" placeholder=\"BS-001\"></div>\n        <div class=\"field\"><label class=\"flabel\">Approx size</label><input id=\"bs-new-size\" placeholder=\"e.g. 3 x 4 m, 20 m stretch\"></div>\n        <div class=\"field\"><label class=\"flabel\">Water</label><div class=\"sel-wrap\"><select id=\"bs-new-perm\"><option value=\"permanent\">Permanent</option><option value=\"seasonal\">Seasonal</option></select></div></div>\n        <button class=\"btn-p larval-btn\" style=\"height:42px;background:var(--primary);\" onclick=\"_estBsAdd()\">Register site at my GPS</button>\n      </div>\n      <div class=\"hnum-bar lrv\" style=\"margin-bottom:11px;border-color:rgba(0,107,92,.3);\">"],
    ['sections: site fields', "      <div style=\"margin-bottom:8px;\">\n        <div style=\"font-size:11px;font-weight:700;color:var(--osv);text-transform:uppercase;letter-spacing:.07em;margin-bottom:4px;\">Observation / Remarks</div>", "      <div style=\"display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;\">\n        <div class=\"field\"><label class=\"flabel\">Larvae seen</label><div class=\"sel-wrap\"><select id=\"bs-genus\"><option value=\"mixed\">An. + Cx. mixed</option><option value=\"anopheles\">Anopheles</option><option value=\"culex\">Culex</option><option value=\"none\">None</option></select></div></div>\n        <div class=\"field\"><label class=\"flabel\">Larvivorous fish</label><div class=\"sel-wrap\"><select id=\"bs-fish\" onchange=\"_estBsFishUI()\"><option value=\"none\">None</option><option value=\"gambusia\">Gambusia</option><option value=\"native\">Native larvivorous</option><option value=\"other\">Other</option></select></div></div>\n      </div>\n      <div class=\"field\" id=\"bs-fish-sp\" style=\"display:none;\"><label class=\"flabel\">Fish species (optional)</label><input id=\"bs-fish-sp-txt\" placeholder=\"e.g. Aplocheilus\"></div>\n      <div style=\"display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;\">\n        <div class=\"field\"><label class=\"flabel\">Fish introduced today</label><div class=\"sel-wrap\"><select id=\"bs-intro\" onchange=\"_estBsFishUI()\"><option value=\"no\">No</option><option value=\"yes\">Yes</option></select></div></div>\n        <div class=\"field\" id=\"bs-intro-n\" style=\"display:none;\"><label class=\"flabel\">Approx number</label><input id=\"bs-intro-num\" type=\"number\" inputmode=\"numeric\" placeholder=\"50\"></div>\n      </div>\n      <div class=\"field\"><label class=\"flabel\">Other control</label><div class=\"sel-wrap\"><select id=\"bs-control\"><option value=\"none\">None</option><option value=\"larvicide\">Larvicide</option><option value=\"source_reduction\">Source reduction</option></select></div></div>\n      <div style=\"margin-bottom:8px;\">\n        <div style=\"font-size:11px;font-weight:700;color:var(--osv);text-transform:uppercase;letter-spacing:.07em;margin-bottom:4px;\">Observation / Remarks</div>"],
    ['sections: snapshot', "taskId:lS.taskId||'',v:'2.0'", "taskId:lS.taskId||'',ovitraps:lS.ovitraps||[],revisitOf:lS.revisitOf||'',v:'2.0'"],
    ['sections: new survey resets', "Object.assign(lS,{caseId:'',caseRef:'',taskId:'',", "Object.assign(lS,{caseId:'',caseRef:'',taskId:'',ovitraps:[],revisitOf:'',"],
    ['sections: save hook', "try{_estCaseAfterSave(s);}catch(e){}", "try{_estCaseAfterSave(s);}catch(e){}try{_estSectionsAfterSave(s);}catch(e){}"],
    // ── my week, vector chips in Saved, early-warning badge ──
    ['week: code', "const EST_EMAIL_DOMAIN='@est-andaman.in';", "const EST_EMAIL_DOMAIN='@est-andaman.in';\n" + readFileSync(join(here, 'ui', 'app-week.js'), 'utf8')],
    ['week: my week card', '    <div id="est-tasks-saved"></div>', '    <div id="est-myweek"></div>\n    <div id="est-tasks-saved"></div>'],
    ['week: vector chips', '    <div id="saved-adult-panel">', "    <div class=\"sdf\" id=\"est-vec-chips\" style=\"margin-bottom:12px;\"><div class=\"sdf-top\"><span class=\"sdf-ttl\">Section</span></div><div class=\"sdf-chips\"><button class=\"sdf-chip active\" data-v=\"all\" onclick=\"estSavedVec('all')\">All</button><button class=\"sdf-chip\" data-v=\"aedes\" onclick=\"estSavedVec('aedes')\">Aedes</button><button class=\"sdf-chip\" data-v=\"anopheles\" onclick=\"estSavedVec('anopheles')\">Anopheles</button><button class=\"sdf-chip\" data-v=\"culex\" onclick=\"estSavedVec('culex')\">Culex</button><button class=\"sdf-chip\" data-v=\"other\" onclick=\"estSavedVec('other')\">Other</button></div></div>\n    <div id=\"saved-adult-panel\">"],
    ['week: ews list', '    <div id="cb-list"></div>', '    <div id="cb-ews"></div>\n    <div id="cb-list"></div>'],
    ['week: larval snapshot irregular', "revisitOf:lS.revisitOf||'',v:'2.0'", "revisitOf:lS.revisitOf||'',irregular:lS.irregularWarnings||[],v:'2.0'"],
    ['week: adult snapshot irregular', "savedBy:window._estUser?.username||'',appType:'adult',", "savedBy:window._estUser?.username||'',appType:'adult',irregular:aS.irregularWarnings||[],"],
    ['week: larval reset', "ovitraps:[],revisitOf:'',", "ovitraps:[],revisitOf:'',irregularWarnings:[],"],
    ['week: adult reset', "Object.assign(aS,{collType:'resting',", "Object.assign(aS,{irregularWarnings:[],collType:'resting',"],
    // ── owner's corrections 17 Dec: traps as their own module, Manual entry 4th, case screen checklist, action taken ──
    ['traps: code', "const EST_EMAIL_DOMAIN='@est-andaman.in';", "const EST_EMAIL_DOMAIN='@est-andaman.in';\n" + readFileSync(join(here, 'ui', 'app-traps.js'), 'utf8')],
    ['team: code', "const EST_EMAIL_DOMAIN='@est-andaman.in';", "const EST_EMAIL_DOMAIN='@est-andaman.in';\n" + readFileSync(join(here, 'ui', 'app-team.js'), 'utf8')],
    ['team: dissection on the adult review page', '<div id="a-track-preview"></div>', '<div class="sec-hdr"><svg width="17" height="17" viewBox="0 0 24 24" fill="var(--primary)"><path d="M7 2v2h1v14a4 4 0 0 0 8 0V4h1V2H7zm3 2h4v6h-4V4z"/></svg><span class="sec-lbl">Dissection (if done)</span></div><div class="r-card" id="a-dis-card" style="margin-bottom:13px;"><div id="a-dis-who" style="margin-bottom:6px;"></div>' + [['dis','Mosquitoes dissected'],['par','Parous'],['pos','Positive (sporozoite / oocyst)']].map(([k,l]) => '<div style="display:flex;align-items:center;justify-content:space-between;padding:7px 0;"><div style="font-size:12px;font-weight:700;color:var(--os);">' + l + '</div><div class="cnt-row"><button class="cnt-btn" onclick="_estDisCnt(\'' + k + '\',-1)">-</button><div class="cnt-val" id="a-dis-' + k + '" style="min-width:40px;font-size:17px;font-weight:700;">0</div><button class="cnt-btn" onclick="_estDisCnt(\'' + k + '\',1)">+</button><button class="cnt-btn" style="width:auto;padding:0 10px;border-radius:18px;font-size:11px;" onclick="_estDisCnt(\'' + k + '\',10)">+10</button></div></div>').join('') + '<div id="a-dis-total" style="font-size:11px;color:var(--osv);margin-top:4px;"></div></div><div id="a-track-preview"></div>'],
    ['team: dissection saved with the adult survey', "appType:'adult',irregular:aS.irregularWarnings||[],", "appType:'adult',irregular:aS.irregularWarnings||[],dissected:+aS.dissected||0,parous:+aS.parous||0,dissectPos:+aS.dissectPos||0,dissections:aS.dissections||{},"],
    ['team: dissection reset', "Object.assign(aS,{irregularWarnings:[],collType:'resting',", "Object.assign(aS,{irregularWarnings:[],dissected:0,parous:0,dissectPos:0,dissections:{},collType:'resting',"],
    ['team: recheck screen', "<div class=\"screen\" id=\"screen-about\">", "<div class=\"screen\" id=\"screen-recheck\">\n  <div class=\"scroll-area\">\n    <div class=\"page-title\">Recheck houses</div>\n    <div style=\"height:3px;width:36px;border-radius:2px;margin-bottom:12px;background:linear-gradient(90deg,#5e35b1,#b39ddb);\"></div>\n    <div class=\"gps-card\" style=\"padding:10px;margin-bottom:10px;\"><div style=\"display:flex;align-items:center;gap:10px;\"><div id=\"tp-gps-dot\" style=\"width:34px;height:34px;border-radius:50%;background:rgba(94,53,177,.12);display:flex;align-items:center;justify-content:center;flex-shrink:0;\"><svg width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"#5e35b1\"><path d=\"M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z\"/></svg></div><div style=\"flex:1;min-width:0;\"><div id=\"tp-gps-status\" style=\"font-size:12.5px;font-weight:600;color:var(--os);\">GPS not started</div><div id=\"tp-gps-coords\" style=\"font-family:var(--mono);font-size:10px;color:var(--osv);\">Your position proves the recheck</div></div></div><div id=\"tp-gps-pill\" style=\"display:none\"></div><div id=\"tp-gps-acts\" style=\"display:none\"></div></div>\n    <div id=\"rc-head\" style=\"font-size:11px;color:var(--osv);margin-bottom:8px;line-height:1.5;\"></div>\n    <div id=\"rc-list\"></div>\n    <div style=\"height:14px;\"></div>\n  </div>\n</div>\n<div class=\"screen\" id=\"screen-about\">"],
    ['team: who checked the house (larval)', '<button class="btn-p larval-btn" id="l-log-btn"', '<div id="l-who" style="margin-bottom:8px;"></div>\n      <button class="btn-p larval-btn" id="l-log-btn"'],
    ['team: who checked the house (adult)', '<button class="btn-p" id="a-log-btn"', '<div id="a-who" style="margin-bottom:8px;"></div>\n      <button class="btn-p" id="a-log-btn"'],
    ['team: home card', '<div id="est-tasks-home"></div>', '<div id="est-tasks-home"></div>\n    <div id="est-team-home"></div>'],
    ['team: houses not checked', 'Log <span id="l-log-btn-code">HH-001</span></button>', 'Log <span id="l-log-btn-code">HH-001</span></button>\n      <div style="margin-top:8px;"><div style="font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--osv);margin-bottom:5px;">House not checked \u00b7 record and skip</div><div style="display:flex;gap:6px;">' + [['locked','Locked','#6d4c41'],['refused','Refused','#c62828'],['vacant','Vacant','#ef6c00']].map(([k,l,c]) => '<button data-k="' + k + '" onclick="_estSkipHouse(this.dataset.k)" style="flex:1;height:34px;border-radius:var(--rmd);border:1.5px solid ' + c + ';background:transparent;color:' + c + ';font-size:11px;font-weight:700;cursor:pointer;">' + l + '</button>').join('') + '</div><div id="l-skip-line" style="font-size:11px;color:var(--osv);margin-top:5px;line-height:1.5;"></div></div>'],
    ['team: not-checked houses saved with the survey', "houses:lS.houses.map(h=>({...h,counts:h.counts.map(r=>[...r])})),", "houses:lS.houses.map(h=>({...h,counts:h.counts.map(r=>[...r])})),notChecked:(lS.notChecked||[]).slice(),housesNotChecked:(lS.notChecked||[]).length,"],
    ['team: not-checked reset with the survey', "revisitOf:'',irregularWarnings:[],date:''", "revisitOf:'',irregularWarnings:[],notChecked:[],date:''"],
    ['traps: home card', "    <button onclick=\"goTo('about')\"", "    <div class=\"mod-card\" style=\"background:rgba(94,53,177,.08);border-color:rgba(149,117,205,.45);\">\n      <div class=\"mod-hdr\">\n        <div class=\"mod-icon\" style=\"background:rgba(149,117,205,.18);\"><svg width=\"26\" height=\"26\" viewBox=\"0 0 24 24\" fill=\"#b39ddb\"><path d=\"M12 2a5 5 0 0 0-5 5v1H5v2h2v1a5 5 0 0 0 4 4.9V20H8v2h8v-2h-3v-4.1A5 5 0 0 0 17 11v-1h2V8h-2V7a5 5 0 0 0-5-5zm0 2a3 3 0 0 1 3 3v4a3 3 0 0 1-6 0V7a3 3 0 0 1 3-3z\"/></svg></div>\n        <div><div class=\"mod-name\">Traps</div><div style=\"font-size:10px;color:rgba(255,255,255,.5);text-transform:uppercase;letter-spacing:.06em;\">Ovitrap \u00b7 UV light trap</div></div>\n      </div>\n      <div class=\"mod-desc\">Fixed trap points with GPS. <b>Ovitrap</b>: eggs per trap per week, positive or negative (ovitrap index). <b>UV light trap</b>: mosquitoes caught per night by genus. Separate from the larval survey and its densities.</div>\n      <div class=\"mod-btns\">\n        <button class=\"mod-new\" onclick=\"showScreen('traps')\" style=\"background:rgba(149,117,205,.18);border:1.5px solid rgba(149,117,205,.6);color:#d1c4e9;\"><svg width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"currentColor\"><path d=\"M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm5 11h-4v4h-2v-4H7v-2h4V7h2v4h4v2z\"/></svg>Log trap reading</button>\n      </div>\n    </div>\n    <button onclick=\"goTo('about')\\\""],
    ['traps: screen', "<div class=\"screen\" id=\"screen-about\">", "<div class=\"screen\" id=\"screen-traps\">\n  <style>#screen-traps .flabel{font-size:9px;letter-spacing:.1em}#screen-traps .field input,#screen-traps .field select{font-size:12.5px;height:40px}#screen-traps .field textarea{font-size:12.5px;padding:8px 11px}#screen-traps .sdf-chip{font-size:11px;height:27px;padding:0 10px}#screen-traps .hli-name{font-size:12px}#screen-traps .hli-meta{font-size:9.5px}#screen-traps .hli-num{width:28px;height:28px}#screen-traps .zone-other{font-size:12.5px}</style>\n  <div class=\"scroll-area\">\n    <div class=\"page-title\">Traps</div>\n    <div style=\"height:3px;width:36px;border-radius:2px;margin-bottom:14px;background:linear-gradient(90deg,#5e35b1,#b39ddb);\"></div>\n    <div class=\"sdf\" id=\"tp-kind\" style=\"margin-bottom:12px;\"><div class=\"sdf-top\"><span class=\"sdf-ttl\">Trap type</span></div><div class=\"sdf-chips\"><button class=\"sdf-chip active\" data-k=\"ovitrap\" onclick=\"_estTrapKind('ovitrap')\">Ovitrap</button><button class=\"sdf-chip\" data-k=\"light\" onclick=\"_estTrapKind('light')\">UV light trap</button></div></div>\n    <div class=\"sdf\" id=\"tp-tabs\" style=\"margin-bottom:12px;\"><div class=\"sdf-chips\"><button class=\"sdf-chip active\" data-t=\"set\" onclick=\"_estTrapTab('set')\">1 \u00b7 Deployment</button><button class=\"sdf-chip\" data-t=\"collect\" onclick=\"_estTrapTab('collect')\">2 \u00b7 Collection</button><button class=\"sdf-chip\" data-t=\"lab\" onclick=\"_estTrapTab('lab')\">3 \u00b7 Lab \u00b7 egg count</button></div></div>\n        <div id=\"tp-meta\" style=\"background:var(--sfc);border:1px solid var(--olv);border-radius:var(--rmd);padding:11px;margin-bottom:12px;\">\n      <div style=\"font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--osv);margin-bottom:8px;\">Deployment details</div>\n      <div class=\"field\"><label class=\"flabel\">State / UT *</label><div class=\"sel-wrap\"><select id=\"tp-state\" onchange=\"populateDistricts('tp-state','tp-district');_estTrapPlace()\"></select></div></div>\n      <div class=\"field\"><label class=\"flabel\">District *</label><div class=\"sel-wrap\"><select id=\"tp-district\" onchange=\"_estTrapPlace()\"><option value=\"\" disabled selected>Select District\u2026</option></select></div></div>\n      <div class=\"field\"><label class=\"flabel\">Zone</label><div class=\"sel-wrap\"><select id=\"tp-zone\" onchange=\"_estTrapPlace()\"></select></div><input type=\"text\" id=\"tp-zone-other\" class=\"zone-other\" placeholder=\"Enter zone name\u2026\" onchange=\"_estTrapPlace()\"></div>\n      <div class=\"field\"><label class=\"flabel\">Location / site *</label><textarea id=\"tp-locality\" rows=\"2\" placeholder=\"Village, ward, landmark\u2026\" onchange=\"_estTrapPlace()\"></textarea></div>\n      <div class=\"field\"><label class=\"flabel\">Date *</label><input type=\"text\" id=\"tp-date\" placeholder=\"DD-MM-YYYY\" maxlength=\"10\" onchange=\"_estTrapPlace()\"></div>\n      <div class=\"field\"><label class=\"flabel\">Surveillance worker(s) *</label><textarea id=\"tp-workers\" rows=\"2\" placeholder=\"Names of workers\u2026\" onchange=\"_estTrapPlace()\"></textarea></div>\n      <div class=\"field\"><label class=\"flabel\">Senior officer *</label><textarea id=\"tp-officers\" rows=\"2\" placeholder=\"Name\u2026\" onchange=\"_estTrapPlace()\"></textarea></div>\n      <div id=\"tp-err\" style=\"display:none;font-size:12px;color:#c62828;margin-top:4px;\"></div>\n    </div>\n    <div id=\"tp-ovi\">\n      <div id=\"tp-set\">\n        <div class=\"field\"><label class=\"flabel\">Trap (nearest first)</label><div class=\"sel-wrap\"><select id=\"tp-trap\" onchange=\"_estTrapPick(this.value)\" style=\"font-size:12px;\"></select></div></div>\n        <div class=\"field\"><label class=\"flabel\">Trap code \u00b7 automatic (overwrite with your own name if you want)</label><input id=\"tp-code\" placeholder=\"OT-01\" oninput=\"_estTrapCodeEdit(this)\" style=\"font-family:var(--mono);font-weight:700;\"></div>\n        <div class=\"gps-card\" style=\"padding:11px;margin-bottom:10px;\">\n          <div style=\"display:flex;align-items:center;gap:10px;margin-bottom:9px;\">\n            <div id=\"tp-gps-dot\" style=\"width:38px;height:38px;border-radius:50%;background:rgba(94,53,177,.12);display:flex;align-items:center;justify-content:center;flex-shrink:0;\"><svg width=\"17\" height=\"17\" viewBox=\"0 0 24 24\" fill=\"#5e35b1\"><path d=\"M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z\"/></svg></div>\n            <div style=\"flex:1;min-width:0;\"><div id=\"tp-gps-status\" style=\"font-size:12.5px;font-weight:600;color:var(--os);margin-bottom:2px;\">GPS not started</div><div id=\"tp-gps-coords\" style=\"font-family:var(--mono);font-size:10px;color:var(--osv);\">Tap Auto-Detect GPS</div></div>\n          </div>\n          <div id=\"tp-gps-pill\" style=\"font-size:10.5px;font-weight:600;padding:7px 10px;border-radius:var(--rmd);background:#f0f0f0;color:var(--osv);margin-bottom:8px;\">No GPS point yet</div>\n          <div id=\"tp-gps-acts\" style=\"display:flex;gap:7px;\"></div>\n        </div>\n        <div id=\"tp-map\" style=\"margin-bottom:10px;\"></div>\n        <button class=\"btn-p larval-btn\" style=\"height:44px;background:#5e35b1;font-size:13px;\" onclick=\"_estTrapSet()\">Set trap now at my GPS</button>\n        <div id=\"tp-set-list\"></div>\n      </div>\n      <div id=\"tp-collect\" style=\"display:none;\">\n                <div id=\"tp-map-collect\" style=\"margin-bottom:10px;\"></div>\n        <div id=\"tp-collect-list\"></div>\n      </div>\n      <div id=\"tp-lab\" style=\"display:none;\">\n                <div id=\"tp-lab-list\"></div>\n        <div id=\"tp-lab-form\" style=\"display:none;background:var(--sfc);border:1px solid var(--olv);border-radius:var(--rmd);padding:11px;margin:10px 0;\">\n          <div style=\"font-size:11.5px;font-weight:700;color:var(--os);margin-bottom:6px;\" id=\"tp-lab-name\"></div>\n          <div style=\"display:flex;align-items:center;justify-content:space-between;padding:4px 0;\">\n            <div><div style=\"font-size:11.5px;font-weight:700;color:var(--os);\">Eggs counted</div><div style=\"font-size:10px;color:var(--osv);\" id=\"tp-pos\">Negative</div></div>\n            <div class=\"cnt-row\"><button class=\"cnt-btn\" style=\"color:var(--larval);\" onclick=\"_estTrapCnt('eggs',-1)\">-</button><div class=\"cnt-val\" id=\"tp-eggs\" style=\"min-width:40px;font-size:17px;font-weight:700;\">0</div><button class=\"cnt-btn\" style=\"color:var(--larval);\" onclick=\"_estTrapCnt('eggs',1)\">+</button><button class=\"cnt-btn\" style=\"color:var(--larval);width:auto;padding:0 10px;border-radius:18px;font-size:11px;\" onclick=\"_estTrapCnt('eggs',10)\">+10</button></div>\n          </div>\n          <button class=\"btn-p larval-btn\" style=\"height:42px;\" onclick=\"_estTrapLabSave()\">Save egg count</button>\n        </div>\n        <div id=\"tp-done-list\"></div>\n      </div>\n    </div>\n    <div id=\"tp-light\" style=\"display:none;\">\n      <div class=\"field\"><label class=\"flabel\">Trap (nearest first)</label><div class=\"sel-wrap\"><select id=\"tp-trap-l\" onchange=\"_estTrapPick(this.value)\" style=\"font-size:12px;\"></select></div></div>\n      <div style=\"background:var(--sfc);border:1px solid var(--olv);border-radius:var(--rmd);padding:11px;margin-bottom:10px;\">\n        <div class=\"field\"><label class=\"flabel\">Hours the trap ran</label><input id=\"tp-hours\" type=\"number\" inputmode=\"decimal\" value=\"12\" min=\"1\" max=\"24\" step=\"0.5\"></div>\n        <div style=\"display:flex;flex-direction:column;gap:0;background:rgba(94,53,177,.06);border-radius:var(--rsm);overflow:hidden;margin-bottom:8px;\">\n          <div style=\"display:flex;align-items:center;justify-content:space-between;padding:8px 11px;border-bottom:1px solid rgba(94,53,177,.1);\"><div style=\"font-size:12px;font-weight:700;color:var(--os);\">Anopheles</div><div class=\"cnt-row\"><button class=\"cnt-btn\" onclick=\"_estTrapCnt('an',-1)\">-</button><div class=\"cnt-val\" id=\"tp-an\" style=\"min-width:40px;font-size:17px;font-weight:700;\">0</div><button class=\"cnt-btn\" onclick=\"_estTrapCnt('an',1)\">+</button><button class=\"cnt-btn\" style=\"width:auto;padding:0 10px;border-radius:18px;font-size:11px;\" onclick=\"_estTrapCnt('an',10)\">+10</button></div></div>\n          <div style=\"display:flex;align-items:center;justify-content:space-between;padding:8px 11px;border-bottom:1px solid rgba(94,53,177,.1);\"><div style=\"font-size:12px;font-weight:700;color:var(--os);\">Culex</div><div class=\"cnt-row\"><button class=\"cnt-btn\" onclick=\"_estTrapCnt('cx',-1)\">-</button><div class=\"cnt-val\" id=\"tp-cx\" style=\"min-width:40px;font-size:17px;font-weight:700;\">0</div><button class=\"cnt-btn\" onclick=\"_estTrapCnt('cx',1)\">+</button><button class=\"cnt-btn\" style=\"width:auto;padding:0 10px;border-radius:18px;font-size:11px;\" onclick=\"_estTrapCnt('cx',10)\">+10</button></div></div>\n          <div style=\"display:flex;align-items:center;justify-content:space-between;padding:8px 11px;border-bottom:1px solid rgba(94,53,177,.1);\"><div style=\"font-size:12px;font-weight:700;color:var(--os);\">Aedes</div><div class=\"cnt-row\"><button class=\"cnt-btn\" onclick=\"_estTrapCnt('ae',-1)\">-</button><div class=\"cnt-val\" id=\"tp-ae\" style=\"min-width:40px;font-size:17px;font-weight:700;\">0</div><button class=\"cnt-btn\" onclick=\"_estTrapCnt('ae',1)\">+</button><button class=\"cnt-btn\" style=\"width:auto;padding:0 10px;border-radius:18px;font-size:11px;\" onclick=\"_estTrapCnt('ae',10)\">+10</button></div></div>\n          <div style=\"display:flex;align-items:center;justify-content:space-between;padding:8px 11px;\"><div style=\"font-size:12px;font-weight:700;color:var(--os);\">Other genera</div><div class=\"cnt-row\"><button class=\"cnt-btn\" onclick=\"_estTrapCnt('ot',-1)\">-</button><div class=\"cnt-val\" id=\"tp-ot\" style=\"min-width:40px;font-size:17px;font-weight:700;\">0</div><button class=\"cnt-btn\" onclick=\"_estTrapCnt('ot',1)\">+</button><button class=\"cnt-btn\" style=\"width:auto;padding:0 10px;border-radius:18px;font-size:11px;\" onclick=\"_estTrapCnt('ot',10)\">+10</button></div></div>\n        </div>\n        <div style=\"font-size:11px;color:var(--osv);margin-bottom:8px;\">Total <b id=\"tp-total\" style=\"color:var(--os)\">0</b> mosquitoes this trap-night</div>\n        <div class=\"field\"><label class=\"flabel\">Remark</label><input id=\"tp-remark\" placeholder=\"Site, weather, damage\u2026\"></div>\n      </div>\n      <button class=\"btn-p larval-btn\" style=\"height:46px;background:#5e35b1;\" onclick=\"_estTrapLog()\">Log reading</button>\n      <div class=\"sec-hdr\" style=\"margin-top:14px;\"><svg width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"#5e35b1\"><path d=\"M3 13h2v-2H3v2zm0 4h2v-2H3v2zm0-8h2V7H3v2zm4 4h14v-2H7v2zm0 4h14v-2H7v2zM7 7v2h14V7H7z\"/></svg><span class=\"sec-lbl\">Recent readings</span></div>\n      <div id=\"tp-list\"></div>\n    </div>\n  </div>\n</div>\n\n<div class=\"screen\" id=\"screen-about\">"],
    // ── live APK test fixes: one version number, user key, case details + action steps, ovitrap cycles ──
    ['spatial: house points need a good fix and carry their grid square', "_estGeoBest(p=>{if(!p)return;const h=aS.houses.find(h=>h.id===entry.id);if(h){h.lat=p.lat;h.lng=p.lng;h.gpsAccuracy=p.acc;saveDraft('adult');}});", "_estGeoGood('House',p=>{if(!p)return;const h=aS.houses.find(h=>h.id===entry.id);if(h){h.lat=p.lat;h.lng=p.lng;h.gpsAccuracy=p.acc;h.grid_cell=_estGridCell(p.lat,p.lng);saveDraft('adult');}});"],
    ['spatial: larval house points', "_estGeoBest(p=>{if(!p)return;const h=lS.houses.find(h=>h.id===entry.id);if(h){h.lat=p.lat;h.lng=p.lng;h.gpsAccuracy=p.acc;saveDraft('larval');}});", "_estGeoGood('House',p=>{if(!p)return;const h=lS.houses.find(h=>h.id===entry.id);if(h){h.lat=p.lat;h.lng=p.lng;h.gpsAccuracy=p.acc;h.grid_cell=_estGridCell(p.lat,p.lng);saveDraft('larval');}});"],
    ['spatial: dip-site points', "_estGeoBest(p=>{if(!p)return;const ds=lS.dipSites.find(ds=>ds.id===entry.id);if(ds){ds.lat=p.lat;ds.lng=p.lng;ds.gpsAccuracy=p.acc;saveDraft('larval');}});", "_estGeoGood('Dip site',p=>{if(!p)return;const ds=lS.dipSites.find(ds=>ds.id===entry.id);if(ds){ds.lat=p.lat;ds.lng=p.lng;ds.gpsAccuracy=p.acc;ds.grid_cell=_estGridCell(p.lat,p.lng);saveDraft('larval');}});"],
    ['fixes: code', "const EST_EMAIL_DOMAIN='@est-andaman.in';", "const EST_EMAIL_DOMAIN='@est-andaman.in';\n" + readFileSync(join(here, 'ui', 'app-fixes.js'), 'utf8')],
    ['app version', "const APP_VER='2.9.22';", "const APP_VER='" + VER + "';"],
    ['app version labels', 'EST v2.9.22</', 'EST v' + VER + '</', 2],
    ['user key in the footer', '      <span id="dash-bottom-ver">EST v2.0</span>', '      <span id="dash-bottom-ver">EST v2.0</span>\n      <span style="opacity:.35;">·</span>\n      <span id="est-user-key"></span>'],
    ['user key in About', 'v.2.0.60 · Online / Offline · Mobile-First</div>', 'v.2.0.60 · Online / Offline · Mobile-First</div>\n      <div id="est-user-key-about" style="font-family:var(--mono);font-size:11px;color:rgba(255,255,255,.75);margin-top:6px;letter-spacing:.04em;"></div>'],
    ['user key in larval snapshot', "irregular:lS.irregularWarnings||[],", "irregular:lS.irregularWarnings||[],savedByKey:(typeof _estUserKey==='function'?_estUserKey():''),"],
    ['user key in adult snapshot', "irregular:aS.irregularWarnings||[],", "irregular:aS.irregularWarnings||[],savedByKey:(typeof _estUserKey==='function'?_estUserKey():''),"],
    ['case: screens', "<div class=\"screen\" id=\"screen-about\">", "<div class=\"screen\" id=\"screen-casedetail\">\n  <div class=\"scroll-area\">\n    <div class=\"page-title\">Case details</div>\n    <div style=\"height:3px;width:36px;border-radius:2px;margin-bottom:14px;background:linear-gradient(90deg,#ff9800,#ffb74d);\"></div>\n    <div id=\"cd-info\" style=\"background:rgba(255,152,0,.08);border:1.5px solid rgba(255,152,0,.45);border-radius:var(--rmd);padding:10px 11px;margin-bottom:12px;font-size:12px;color:var(--os);line-height:1.5;\"></div>\n    <div class=\"field\"><label class=\"flabel\">Patient name</label><input id=\"cd-name\" placeholder=\"As on the hospital / IDSP record\"></div>\n    <div class=\"field\"><label class=\"flabel\">Phone</label><input id=\"cd-phone\" type=\"tel\" inputmode=\"tel\" placeholder=\"Patient or family phone\"></div>\n    <div class=\"field\"><label class=\"flabel\">Exact location of the house</label><textarea id=\"cd-address\" rows=\"2\" placeholder=\"House number, street, landmark\u2026\"></textarea></div>\n    <div style=\"display:flex;align-items:center;gap:8px;margin-bottom:12px;flex-wrap:wrap;\"><button onclick=\"_estCaseUseGps()\" style=\"height:38px;padding:0 12px;background:rgba(255,152,0,.12);border:1.5px solid rgba(255,152,0,.6);border-radius:var(--rmd);font-size:12px;font-weight:700;color:#e65100;cursor:pointer;\">Use my GPS as the case point</button><span id=\"cd-point\" style=\"font-size:11px;color:var(--osv);flex:1;min-width:160px;\"></span></div>\n    <div style=\"font-size:11px;color:var(--osv);margin-bottom:12px;line-height:1.5;\">These details go to the dashboard with the case. Patient name and phone are seen only by the team; keep them accurate. The larval survey comes next: log the case house first, then every house in the circle.</div>\n    <button class=\"btn-p larval-btn\" style=\"height:48px;background:#e65100;\" onclick=\"_estCaseDetailSave(true)\">Save details &amp; start the larval survey</button>\n    <button onclick=\"_estCaseDetailSave(false)\" style=\"width:100%;height:40px;margin-top:8px;background:var(--sf);border:1.5px solid var(--olv);border-radius:var(--rmd);font-size:12px;font-weight:700;color:var(--osv);cursor:pointer;\">Save details only</button>\n  </div>\n</div>\n\n<div class=\"screen\" id=\"screen-caseaction\">\n  <div class=\"scroll-area\">\n    <div class=\"page-title\">Action taken</div>\n    <div style=\"height:3px;width:36px;border-radius:2px;margin-bottom:14px;background:linear-gradient(90deg,#ff9800,#ffb74d);\"></div>\n    <div style=\"font-size:12px;color:var(--os);margin-bottom:4px;\">Survey saved. Record what was done around this case so the dashboard can compile the response.</div>\n    <div id=\"ca-info\" style=\"font-size:11px;color:var(--osv);margin-bottom:12px;\"></div>\n    <div id=\"ca-list\" style=\"display:flex;flex-direction:column;gap:6px;margin-bottom:12px;\">\n      <label style=\"display:flex;gap:10px;align-items:center;background:var(--sfc);border:1px solid var(--olv);border-radius:var(--rmd);padding:10px 12px;font-size:13px;color:var(--os);\"><input type=\"checkbox\" value=\"source_reduction\" style=\"width:18px;height:18px;\">Source reduction done (containers emptied / covered)</label>\n      <label style=\"display:flex;gap:10px;align-items:center;background:var(--sfc);border:1px solid var(--olv);border-radius:var(--rmd);padding:10px 12px;font-size:13px;color:var(--os);\"><input type=\"checkbox\" value=\"larvicide\" style=\"width:18px;height:18px;\">Larvicide applied (Temephos / Bti)</label>\n      <label style=\"display:flex;gap:10px;align-items:center;background:var(--sfc);border:1px solid var(--olv);border-radius:var(--rmd);padding:10px 12px;font-size:13px;color:var(--os);\"><input type=\"checkbox\" value=\"fogging\" style=\"width:18px;height:18px;\">Fogging / space spray requested</label>\n      <label style=\"display:flex;gap:10px;align-items:center;background:var(--sfc);border:1px solid var(--olv);border-radius:var(--rmd);padding:10px 12px;font-size:13px;color:var(--os);\"><input type=\"checkbox\" value=\"health_education\" style=\"width:18px;height:18px;\">Health education given to the household</label>\n      <label style=\"display:flex;gap:10px;align-items:center;background:var(--sfc);border:1px solid var(--olv);border-radius:var(--rmd);padding:10px 12px;font-size:13px;color:var(--os);\"><input type=\"checkbox\" value=\"referred\" style=\"width:18px;height:18px;\">Referred to PHC / medical officer</label>\n      <label style=\"display:flex;gap:10px;align-items:center;background:var(--sfc);border:1px solid var(--olv);border-radius:var(--rmd);padding:10px 12px;font-size:13px;color:var(--os);\"><input type=\"checkbox\" value=\"none_needed\" style=\"width:18px;height:18px;\">No action needed (no breeding found)</label>\n    </div>\n    <div class=\"field\"><label class=\"flabel\">Notes</label><textarea id=\"ca-notes\" rows=\"2\" placeholder=\"What was done, by whom, quantities\u2026\"></textarea></div>\n    <button class=\"btn-p larval-btn\" style=\"height:48px;background:#e65100;\" onclick=\"_estCaseActionSave()\">Save action taken</button>\n    <button onclick=\"goTo('saved')\" style=\"width:100%;height:40px;margin-top:8px;background:var(--sf);border:1.5px solid var(--olv);border-radius:var(--rmd);font-size:12px;font-weight:700;color:var(--osv);cursor:pointer;\">Later</button>\n  </div>\n</div>\n\n<div class=\"screen\" id=\"screen-about\">"],
    ['case: what to record', "    <div id=\"cb-ews\"></div>", "    <div style=\"background:rgba(255,152,0,.08);border:1.5px solid rgba(255,152,0,.45);border-radius:var(--rmd);padding:10px 11px;margin-bottom:12px;font-size:12px;color:var(--os);line-height:1.5;\"><b style=\"color:#e65100\">What a case response must record</b><br>1. <b>Case details first</b>: patient name, phone and the exact location of the house (open task). 2. GPS at the <b>case house</b> \u2014 log it first, its fix becomes the case point. 3. Survey date (the onset / report date is on the task). 4. <b>All houses within the circle</b> (400 m unless set otherwise). 5. Positive houses and every wet container with its type. 6. <b>Action taken</b> \u2014 asked right after the survey is saved (source reduction, larvicide, fogging, health education, referral). Save within 48 h \u2014 saving closes the task and sends everything to the dashboard. A revisit must cover the same house or site again.</div>\n    <div id=\"cb-ews\"></div>"],
    ['case: action in snapshot', "caseRef:lS.caseRef||'',taskId:lS.taskId||'',", "caseRef:lS.caseRef||'',taskId:lS.taskId||'',caseAction:lS.caseAction||'',"],
    ['case: action reset', "Object.assign(lS,{caseId:'',caseRef:'',taskId:'',", "Object.assign(lS,{caseId:'',caseRef:'',taskId:'',caseAction:'',"],
    ['sync: retry loop', "window.addEventListener('online',()=>{try{_appStatusProbe();}catch(e){}});", "window.addEventListener('online',()=>{try{_appStatusProbe();}catch(e){}});\n/* Saved surveys reach the cloud within a minute: retried every 60 s while online, and right after the connection or the app comes back */\nsetInterval(()=>{try{if(navigator.onLine&&window._estLoggedIn&&typeof sbSyncAll==='function')sbSyncAll().catch(()=>{});}catch(e){}try{if(navigator.onLine&&window._estLoggedIn){_estFlushCaseQueue();_estPullTasks();_estFlushPushQueue();_estPullMaster();}}catch(e){}},60000);\nwindow.addEventListener('online',()=>{setTimeout(()=>{try{if(window._estLoggedIn)sbSyncAll().catch(()=>{});}catch(e){}},2500);});\ndocument.addEventListener('visibilitychange',()=>{try{if(!document.hidden&&navigator.onLine&&window._estLoggedIn)sbSyncAll().catch(()=>{});}catch(e){}});"],
  ]);
  // PDF map labels: house codes stay on the map, placed where they do not overlap (8 directions × 4 distances, scored
  // against other labels, markers and the edge), each joined to its point by a leader line
  { const n = out.split(OLD_LBL).length - 1; if (n !== 3) throw new Error('app: _lbl anchor found ' + n); out = out.split(OLD_LBL).join(NEW_LBL);
    const mkPts = "hArr.forEach(function(h){if(!h.lat||!h.lng)return;var s=sc(+h.lat,+h.lng)"; const m2 = out.split(mkPts).length - 1; if (m2 !== 3) throw new Error('app: marker loop anchor found ' + m2);
    out = out.split(mkPts).join("var _pm=[];hArr.forEach(function(h){if(h.lat&&h.lng)_pm.push(sc(+h.lat,+h.lng));});(typeof dArr!=='undefined'?dArr:[]).forEach(function(d){if(d.lat&&d.lng)_pm.push(sc(+d.lat,+d.lng));});" + mkPts); }
  // the PDF signature block (worker / medical in-charge lines) is removed from every report template
  { let from = 0, nSig = 0; while (true){ const i = out.indexOf('<div class="sig"', from); if (i < 0) break; let depth = 0, j = i; const re = /<div\b|<\/div>/g; re.lastIndex = i; let m; while ((m = re.exec(out))){ depth += m[0] === '</div>' ? -1 : 1; if (depth === 0){ j = re.lastIndex; break; } } if (depth !== 0) throw new Error('app: unbalanced signature block'); out = out.slice(0, i) + out.slice(j); nSig++; from = i; } if (nSig < 5) throw new Error('app: expected the signature blocks, removed ' + nSig); }
  // survey clock + GPS track: the recorder is replaced as a block (see REC)
  const recStart = out.indexOf('const TrackRecorder=(()=>{');
  const recEndMarker = "document.addEventListener('visibilitychange', () => {\n  if (document.hidden && typeof TrackRecorder !== 'undefined') {\n    TrackRecorder.pauseGPS();\n  }\n});";
  const recEnd = out.indexOf(recEndMarker);
  if (recStart < 0 || recEnd < 0 || recEnd < recStart) throw new Error('app: TrackRecorder block not found');
  out = out.slice(0, recStart) + REC + out.slice(recEnd + recEndMarker.length);
  // precise first-attempt GPS: the one-shot getGPS() is replaced by a warm, self-improving watch (see NEW_GETGPS)
  { const a = out.indexOf('function getGPS(pfx){'); const b = out.indexOf('\nfunction changeParam(', a); if (a < 0 || b < 0) throw new Error('app: getGPS block not found'); out = out.slice(0, a) + NEW_GETGPS + out.slice(b + 1); }
  // the network (IP address) location fallback is removed: it placed surveys at the city centre and labelled it as a fix
  const ipStart = out.indexOf("        if(statEl)statEl.textContent='Trying network location...';");
  const ipEndMarker = "        next();\n      },\n      {enableHighAccuracy:false,timeout:10000,maximumAge:60000}";
  const ipEnd = out.indexOf(ipEndMarker);
  if (ipStart < 0 || ipEnd < 0 || ipEnd < ipStart) throw new Error('app: network location block not found');
  out = out.slice(0, ipStart) + "        gpsFail(pfx,'GPS unavailable — move to open sky and retry, or type the coordinates');\n      },\n      {enableHighAccuracy:false,timeout:10000,maximumAge:60000}" + out.slice(ipEnd + ipEndMarker.length);
  if (/freeipapi|ipapi\.co|ip-api\.com/.test(out)) throw new Error('app: a network location service is still referenced');
  // last of all: typed values inside the app's own screen and print templates go through the escaper
  // "Working with" at survey setup: a chip row above the worker box (larval, adult, trap placement), and the people
  // named there are kept with the survey as s.team (login name + ID) beside the s.workers text
  out = transform('app team: working with', out, [
    ['working with: adult host', '</label><textarea id="a-workers"', '</label><div id="a-with"></div><textarea id="a-workers"'],
    ['working with: larval host', '</label><textarea id="l-workers"', '</label><div id="l-with"></div><textarea id="l-workers"'],
    ['working with: trap host', '</label><textarea id="tp-workers"', '</label><div id="tp-with"></div><textarea id="tp-workers"'],
    ['working with: adult team saved', 'aS.workers=wrk;', "aS.workers=wrk;aS.team=(typeof _estParseWorkers==='function')?_estParseWorkers(wrk):[];"],
    ['working with: larval team saved', 'lS.workers=wrk;', "lS.workers=wrk;lS.team=(typeof _estParseWorkers==='function')?_estParseWorkers(wrk):[];"],
  ]);
  out = transform('app security', out, [
    // ── security: every typed value is cleaned before it goes into a screen, a list or a print ──
    ['sec: house numbers', '${h.houseNo}', '${_estEsc(h.houseNo)}', 14],
    ['sec: first house number', "${first?h.houseNo:''}", "${first?_estEsc(h.houseNo):''}", 5],
    ['sec: dip site numbers', '${d.siteNo}', '${_estEsc(d.siteNo)}', 6],
    ['sec: container types', '${ct.name}', '${_estEsc(ct.name)}', 5],
    ['sec: container type row', '${c.name}', '${_estEsc(c.name)}', 1],
    ['sec: species names', '${sp.n}', '${_estEsc(sp.n)}', 15],
    ['sec: other species', '${e.name}', '${_estEsc(e.name)}', 2],
    ['sec: other species remarks', '${e.remarks}', '${_estEsc(e.remarks)}', 1],
    ['sec: house remarks', '${h.remarks}', '${_estEsc(h.remarks)}', 1],
    ['sec: location in lists', "${s.location||'-'}", "${_estEsc(s.location||'-')}", 2],
    ['sec: location in prints', "${s.location||'—'}", "${_estEsc(s.location||'—')}", 12],
    ['sec: district in prints', "${s.district||'—'}", "${_estEsc(s.district||'—')}", 16],
    ['sec: state in prints', "${s.state||'—'}", "${_estEsc(s.state||'—')}", 12],
    ['sec: district in sync note', "${s.district||''}", "${_estEsc(s.district||'')}", 2],
    ['sec: location in share', '${s.location}', '${_estEsc(s.location)}', 3],
    ['sec: district in share', '${s.district}', '${_estEsc(s.district)}', 6],
    ['sec: workers in share', '${s.workers}', '${_estEsc(s.workers)}', 2],
    ['sec: officers in share', '${s.officers}', '${_estEsc(s.officers)}', 2],
  ]);
  writeFileSync(live ? join(ROOT, 'app.html') : join(here, 'app.html'), pinSb(out));
  console.log((live ? 'app.html (live)' : 'preview/app.html') + ' built:', (out.length/1024).toFixed(0), 'KB');
}

/* ═══════════════════════ SIGN-IN PAGE (Operations Console) ═══════════════════════ */
function buildSignin(live){
  const src = readFileSync(join(ROOT, 'signin-base.html'), 'utf8');
  const legacyStart = src.indexOf('/* ══ Legacy EST credentials (config.json + built-in admins) ══ */');
  const legacyEnd = src.indexOf('/* ══ Sign in ══ */');
  if (legacyStart < 0 || legacyEnd < 0) throw new Error('signin: legacy block not found');
  let out = src.slice(0, legacyStart) + `/* ══ Station logins (the old config.json list) now live in the database: legacy_login() checks the PIN ══ */
async function legacyCheck(u,p){
  if(!_sb)return null;
  let lg=null;try{const r=await _sb.rpc('legacy_login',{p_username:u,p_pin:p});lg=r.data;}catch(e){return null;}
  if(!lg||!lg.ok){if(lg&&lg.reason==='locked')return {locked:true};return null;}
  const {data,error}=await _sb.auth.signInWithPassword({email:lg.email,password:lg.secret});
  if(error)return null;
  let profile=null;try{const r=await _sb.from('profiles').select('*').eq('id',data.user.id).single();profile=r.data;}catch(e){}
  return {username:(profile&&profile.username)||lg.username,role:(profile&&profile.role)||lg.role,status:'approved',user:data.user};
}

` + src.slice(legacyEnd);
  out = transform('signin', out, [
    ...(live ? [] : [
      ['manifest path', '<link rel="manifest" href="manifest.json">', '<link rel="manifest" href="../manifest.json">'],
      ['no service worker in preview', "if('serviceWorker' in navigator&&location.protocol.indexOf('http')===0&&", "if(false&&'serviceWorker' in navigator&&location.protocol.indexOf('http')===0&&"],
    ]),
    ['legacy result', "    const legacy=await legacyCheck(u,p);\n    if(legacy){\n      localStorage.setItem('est_console_rem',$('si-rem').checked?'1':'0');\n      storeSSO(legacy.username,p,legacy.role,'legacy');\n      showAcct(legacy,null);\n      return;\n    }", "    const legacy=await legacyCheck(u,p);\n    if(legacy&&legacy.locked){showMsg('si-msg','err','Too many wrong PINs — this login is locked for 15 minutes.');return;}\n    if(legacy){\n      localStorage.setItem('est_console_rem',$('si-rem').checked?'1':'0');\n      storeSSO(legacy.username,p,legacy.role,'legacy');\n      showAcct(legacy,legacy.user);\n      return;\n    }"],
    ['email lookup via rpc', "      const {data:prow}=await _sb.from('profiles').select('email').ilike('username',u).maybeSingle();\n      if(prow&&prow.email&&prow.email.indexOf('@')>0)email=prow.email;", "      const {data:em}=await _sb.rpc('signin_email_for',{p_username:u});\n      if(em&&String(em).indexOf('@')>0)email=em;"],
    ['username check via rpc', "    const {data:taken}=await _sb.from('profiles').select('id').ilike('username',u).maybeSingle();", "    const {data:free}=await _sb.rpc('username_available',{p_username:u});const taken=free===false?{id:true}:null;"],
    ['no password in storage', "    localStorage.setItem('est_creds',JSON.stringify({u,p}));\n    if(role==='admin')localStorage.setItem('est_dash_creds',JSON.stringify({u,p}));", "    localStorage.setItem('est_creds',JSON.stringify({u}));\n    if(role==='admin')localStorage.setItem('est_dash_creds',JSON.stringify({u}));"],
  ]);
  writeFileSync(live ? join(ROOT, 'signin.html') : join(here, 'signin.html'), pinSb(out));
  console.log((live ? 'signin.html (live)' : 'preview/signin.html') + ' built:', (out.length/1024).toFixed(0), 'KB');
}

buildDashboard(false);
buildApp(false);
buildSignin(false);
if (process.argv.includes('--live')){ // preview first; the live page is rebuilt only on request:  node preview/build.mjs --live
  buildDashboard(true);
  buildApp(true);
  buildSignin(true);
  mkdirSync(join(ROOT, 'ui'), { recursive: true });
  cpSync(join(here, 'ui'), join(ROOT, 'ui'), { recursive: true });
  console.log('ui/ copied for the live dashboard');
} else console.log('live dashboard.html left as is (pass --live to rebuild it)');
