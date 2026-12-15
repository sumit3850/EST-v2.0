// EST v3 preview — builds preview/dashboard.html and preview/app.html FROM the live pages.
// The live pages are never edited: each transform below is an exact-string replacement that
// must match once (a mismatch stops the build), so the preview can be regenerated whenever the
// live page changes.   Run:  node preview/build.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..');
const V = Date.now().toString(36); // cache-busting stamp: the live service worker caches non-HTML files cache-first
const stamp = html => html.replace(/ui\/(est\.css|est\.js|dash-preview\.js|app-preview\.js)"/g, 'ui/$1?v=' + V + '"');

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

/* ═══════════════════════ DASHBOARD ═══════════════════════ */
function buildDashboard(){
  const src = readFileSync(join(ROOT, 'dashboard.html'), 'utf8');
  const sideStart = src.indexOf('<div class="sidebar" id="sidebar">');
  const sideEnd = src.indexOf('<div class="main-wrapper">');
  if (sideStart < 0 || sideEnd < 0) throw new Error('dashboard: sidebar block not found');
  const topStart = src.indexOf('  <div class="topbar">', sideEnd);
  const topEnd = src.indexOf('  <!-- Setup Banner -->', topStart);
  if (topStart < 0 || topEnd < 0) throw new Error('dashboard: topbar block not found');

  const nav = (id, label, icon, go, extra = '') =>
    `    <button class="nav-item eni${id==='overview'?' active':''}" id="nav-${id}" onclick="${go}">${ic(icon)}<span style="flex:1">${label}</span>${extra}</button>\n`;
  const sidebar = `<div class="sidebar eside" id="sidebar">
  <div class="eside-brand"><div class="eside-logo">${ic('mosquito')}</div><div style="min-width:0"><div class="eside-name">EST Console</div><span class="eside-ver">v3.0 preview</span></div></div>
  <nav class="sb-nav enav">
    <div class="eng">Overview</div>
${nav('overview','Dashboard','dashboard',"switchSection('overview',this)")}${nav('alerts','Alerts','bell',"estGo('alerts',this)",'<span class="pl pl-err" id="nav-alert-count" style="display:none">0</span>')}${nav('maps','Risk map','map',"switchSection('maps',this)")}${nav('analytics','Analytics','chart',"switchSection('analytics',this)")}    <div class="eng">Surveillance</div>
${nav('larval','Larval surveys','larva',"switchSection('larval',this)")}${nav('adult','Adult surveys','mosquito',"switchSection('adult',this)")}${nav('manual','Manual entries','file',"switchSection('manual',this)")}${nav('interventions','Interventions','check',"estGo('interventions',this)")}    <div class="eng">Reports</div>
${nav('monthly','Monthly formats','calendar',"estGo('reports',this,'monthly')")}${nav('exports','Exports','download',"estGo('reports',this,'exports')")}    <div class="eng">Admin</div>
${nav('users','Users & approvals','users',"switchSection('users',this)",'<span class="pl pl-warn" id="signup-badge" style="display:none">0</span>')}${nav('activity','Field activity','activity',"switchSection('activity',this)")}${nav('settings','Settings & thresholds','settings',"estGo('settings',this)")}  </nav>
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

  const panels = readFileSync(join(here, 'ui', 'dash-panels.html'), 'utf8');
  out = transform('dashboard', out, [
    ['title', '<title>EST v2.0 — Database Dashboard</title>', '<title>EST Console — v3 preview</title>'],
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
  @media(max-width:900px){.sidebar.eside{position:fixed!important;}}
</style>
<script src="ui/est.js" defer></script>
</head>
<body`],
    ['panels', '<div class="main-content">\n', '<div class="main-content">\n' + panels],
    ['no service worker', "  navigator.serviceWorker.register('./sw.js',{scope:'./'})", "  return; // preview: no service worker\n  navigator.serviceWorker.register('./sw.js',{scope:'./'})"],
    ['preview script', '</script>\n</body>\n</html>', '</script>\n<script src="ui/dash-preview.js"></script>\n</body>\n</html>'],
  ]);
  writeFileSync(join(here, 'dashboard.html'), stamp(out));
  console.log('preview/dashboard.html built:', (out.length/1024).toFixed(0), 'KB');
}

/* ═══════════════════════ FIELD APP ═══════════════════════ */
function buildApp(){
  const src = readFileSync(join(ROOT, 'app.html'), 'utf8');
  const cut = (startMark, endMark, from = 0) => { const a = src.indexOf(startMark, from), b = src.indexOf(endMark, a + 1); if (a < 0 || b < 0) throw new Error('app: block not found: ' + startMark); return [a, b]; };
  const [dashA, dashB] = cut('<div class="screen" id="screen-dash">', '<!-- HEADER -->');
  const [hdrA, hdrB0] = cut('<header id="app-header">', '</header>'); const hdrB = hdrB0 + '</header>'.length;
  const [navA, navB0] = cut('<nav id="app-nav">', '</nav>'); const navB = navB0 + '</nav>'.length;

  const home = `<div class="screen" id="screen-dash">
  <div class="dash-scroll ehome">
    <div class="ehome-top">
      <div class="eavatar" id="home-avatar">FO</div>
      <div style="flex:1;min-width:0"><div id="home-greet" style="font-size:15px;font-weight:700;color:var(--e-head);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">Good morning</div><div id="home-date" class="esub"></div></div>
      <button class="eib" data-theme-toggle data-theme-ic aria-label="Switch theme">${ic('moon')}</button>
      <button class="eib" onclick="syncAll()" aria-label="Sync now" title="Sync now">${ic('refresh')}</button>
    </div>
    <div id="home-sync-line" style="display:flex;align-items:center;gap:8px;margin:4px 0 14px;font-size:12px"></div>

    <div class="ecard ecard-p" style="margin-bottom:14px">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px"><div class="ekicker" style="margin:0">Today's plan</div><span class="esub" id="home-plan-count"></span></div>
      <div id="home-plan"></div>
      <!-- live draft/continue controls (ids used by the app's draft logic) -->
      <div style="display:none"><button id="adult-cont-btn" style="display:none;" onclick="startModule('adult','draft')">Continue</button><button id="larval-cont-btn" style="display:none;" onclick="startModule('larval','draft')">Continue</button><span id="adult-draft-pill" style="display:none;"><span id="adult-draft-txt">Draft exists</span></span><span id="larval-draft-pill" style="display:none;"><span id="larval-draft-txt">Draft exists</span></span></div>
    </div>

    <div class="ekicker">Start a survey</div>
    <div class="etiles">
      <button class="etile" onclick="startModule('larval','new')"><div class="etile-ic">${ic('larva')}</div><b>Larval survey</b><span class="s">Houses &amp; containers · HI CI BI PI</span></button>
      <button class="etile" onclick="startModule('adult','new')"><div class="etile-ic teal">${ic('mosquito')}</div><b>Adult survey</b><span class="s">PMHD · HBR · landing rate</span></button>
      <button class="etile" onclick="openManualEntry()"><div class="etile-ic warn">${ic('file')}</div><b>Manual entry</b><span class="s">From paper registers</span></button>
      <button class="etile" onclick="goTo('saved')"><div class="etile-ic grey">${ic('download')}</div><b>Saved &amp; sync</b><span class="s">Review, export, upload</span></button>
    </div>

    <div class="ecard" style="margin-top:14px;padding:12px 14px;display:flex;align-items:center;gap:10px;font-size:12px;color:var(--e-mut)">
      <span id="dash-sub-ver">EST v2.9.23</span><span>·</span><span style="display:inline-flex;align-items:center;gap:5px;"><span id="app-sb-dot" style="width:7px;height:7px;border-radius:50%;background:var(--e-bdr2);"></span><span id="app-sb-txt">cloud: checking…</span></span><span>·</span><span id="app-net-txt">network: —</span>
      <span style="flex:1"></span><button class="ebtn ebtn-sm" onclick="goTo('about')">About <span id="dash-about-ver" style="display:none">EST v2.9.23</span></button>
    </div>
    <div id="app-status-footer" style="display:none"><span id="dash-bottom-ver">EST v2.0</span></div>
    <div style="display:flex;gap:8px;margin-top:12px"><button class="ebtn" style="flex:1" onclick="estSignOut()">Sign out</button><button class="ebtn" style="flex:1;color:var(--e-err)" onclick="estDeleteAccount()">Delete my account</button></div>
    <div style="height:90px"></div>
  </div>
</div>

`;
  const header = `<header id="app-header" class="ephone-head">
  <button class="eib" onclick="goTo('dash')" aria-label="Home">${ic('home')}</button>
  <div class="hbrand" style="flex:1;min-width:0"><div style="min-width:0"><div class="htitle" style="font-family:var(--e-font);font-size:14px">EST</div><div class="hsub" style="font-family:var(--e-font)">Field app · v3 preview</div></div><div class="hmod-badge adult" id="hmod-badge">Adult</div></div>
  <button class="eib" data-theme-toggle data-theme-ic aria-label="Switch theme">${ic('moon')}</button>
  <button class="eib sync-btn" onclick="syncAll()" aria-label="Sync now" title="Sync now"><svg id="sync-icon" width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M12 4V1L8 5l4 4V6c3.31 0 6 2.69 6 6 0 1.01-.25 1.97-.7 2.8l1.46 1.46C19.54 15.03 20 13.57 20 12c0-4.42-3.58-8-8-8zm0 14c-3.31 0-6-2.69-6-6 0-1.01.25-1.97.7-2.8L5.24 7.74C4.46 8.97 4 10.43 4 12c0 4.42 3.58 8 8 8v3l4-4-4-4v3z"/></svg></button>
</header>`;
  const nav = `<nav id="app-nav" class="ephone-nav">
  <button class="ebn" id="nav-home" onclick="goTo('dash')">${ic('home')}Home</button>
  <button class="ebn" id="nav-survey" onclick="goTo('survey')">${ic('larva')}Survey</button>
  <button class="ebn" id="nav-saved" onclick="goTo('saved')"><span style="position:relative">${ic('upload')}<span class="pl pl-warn" id="nav-sync-count" style="position:absolute;top:-6px;left:14px;display:none;padding:0 5px;height:16px;line-height:16px;font-size:10px">0</span></span>To sync</button>
  <button class="ebn" id="nav-map" onclick="showScreen('map')">${ic('map')}Map</button>
  <button class="ebn" id="nav-more" onclick="goTo('about')">${ic('menu')}More</button>
</nav>`;
  const mapScreen = `<!-- ══ MAP (preview) ══ -->
<div class="screen" id="screen-map">
  <div class="scroll-area">
    <div class="page-title">Map</div>
    <div class="esub" style="margin-bottom:12px">Points saved on this device, drawn offline. Open any survey in Google Maps when online.</div>
    <div class="ecard" style="padding:8px;margin-bottom:8px"><canvas id="est-map-canvas" style="width:100%;height:260px;display:block;border-radius:6px"></canvas></div>
    <div class="esub" id="est-map-sum" style="margin-bottom:12px"></div>
    <div id="est-map-list"></div>
    <div style="height:20px"></div>
  </div>
</div>

<!-- ══ SAVED ══ -->`;

  let out = src.slice(0, dashA) + home + src.slice(dashB, hdrA) + header + src.slice(hdrB, navA) + nav + src.slice(navB);
  // 3-step header on the six survey screens (adult + larval × details / houses / review)
  const stepRe = /<div class="stepper">(?:<div class="step-bar[^"]*"><\/div>){3}<\/div>\n\s*<div class="stepper-lbl">Phase (\d) of 3 — [^<]*<\/div>/g;
  let nSteps = 0;
  out = out.replace(stepRe, (m, n) => { nSteps++; n = +n; const st = (k, label) => `<span data-step="${k}" class="${k < n ? 'done' : k === n ? 'cur' : 'todo'}"><i>${k < n ? '✓' : k}</i> ${label}</span>`; return `<div class="estep">${st(1, 'Details')}<span class="ln${n > 1 ? ' done' : ''}"></span>${st(2, 'Houses')}<span class="ln${n > 2 ? ' done' : ''}"></span>${st(3, 'Review')}</div>`; });
  if (nSteps !== 6) throw new Error('app: expected 6 steppers, replaced ' + nSteps);

  const [ixA, ixB] = [out.indexOf('<!-- HI/CI/BI BELOW counts -->'), out.indexOf('      <!-- SPECIES IDENTIFIED -->')];
  if (ixA < 0 || ixB < 0) throw new Error('app: live index block not found');
  const strip = `<!-- live index strip (preview) -->
        <div class="ecard eix" style="padding:10px 6px;margin-top:4px">
          <div><span>HI %</span><b id="live-hi">-</b></div><div><span>CI %</span><b id="live-ci">-</b></div><div><span>BI</span><b id="live-bi">-</b></div><div><span>PI %</span><b id="live-pi">-</b></div>
        </div>
        <div class="esub" style="margin-top:6px;font-size:11px">Running values include the house being entered · pupae in this house: <b id="live-pupae">0</b></div>
      </div>

`;
  out = out.slice(0, ixA) + strip + out.slice(ixB);

  out = transform('app', out, [
    ['title', '<title>EST — Entomological Surveillance Tool</title>', '<title>EST Field — v3 preview</title>'],
    ['head: kit', '</head>\n<body>\n<!-- ══ SPLASH ══ -->', `<link rel="stylesheet" href="ui/est.css">
<style>
  /* preview-only re-skin of the live field app */
  body,.screen{background:var(--e-bg)!important;font-family:var(--e-font)!important;}
  .scroll-area{padding-top:calc(60px + 14px)!important;padding-bottom:calc(68px + 28px)!important;}
  .ephone-head .hmod-badge{margin-left:8px;white-space:nowrap;font-size:9px;padding:3px 8px;flex-shrink:0;}
  .ephone-head .hbrand{overflow:hidden;} .ephone-head .hsub{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:120px;}
  .ephone-head .sync-btn{width:38px;height:38px;}
  #splash{background:var(--e-bg)!important;} .sbg{display:none!important;}
  #splash [style*="color:#fff"],#splash [style*="rgba(255,255,255"],#splash [style*="rgba(133,240,190"]{color:var(--e-head)!important;}
  #splash > div > div:first-child{background:var(--e-acc)!important;border-color:transparent!important;box-shadow:var(--e-shadow)!important;}
  #splash a{color:var(--e-acc)!important;} #splash #splash-ver{font-family:var(--e-font)!important;}
  .login-card{background:var(--e-sf)!important;border:1px solid var(--e-bdr)!important;border-radius:var(--e-r)!important;box-shadow:var(--e-shadow)!important;backdrop-filter:none!important;}
  .login-label,.remember-row label{color:var(--e-mut)!important;}
  .login-inp{background:var(--e-sf2)!important;border:1px solid var(--e-bdr)!important;color:var(--e-head)!important;font-family:var(--e-font)!important;border-radius:var(--e-r-sm)!important;}
  .login-inp::placeholder{color:var(--e-mut3)!important;}
  .launch-btn{background:var(--e-acc)!important;color:#fff!important;border-radius:var(--e-r-sm)!important;box-shadow:none!important;font-family:var(--e-font)!important;font-weight:700!important;letter-spacing:.05em;}
  #install-app-btn{background:var(--e-sf)!important;border:1px solid var(--e-bdr)!important;color:var(--e-head)!important;border-radius:var(--e-r-sm)!important;}
  #offline-login-badge{background:var(--e-warn-soft)!important;color:var(--e-warn)!important;border-color:transparent!important;}
  .ehome{padding:14px 16px 0!important;} .ehome-top{display:flex;align-items:center;gap:10px;margin-bottom:6px;}
  .etiles{display:grid;grid-template-columns:1fr 1fr;gap:10px;} .etile{text-align:left;cursor:pointer;font-family:var(--e-font);}
  .etile-ic.warn{background:var(--e-warn-soft);color:var(--e-warn);} .etile-ic.grey{background:var(--e-sf2);color:var(--e-mut);}
  .eplan{display:flex;flex-direction:column;align-items:flex-start;gap:4px;width:100%;text-align:left;background:var(--e-sf2);border:1px solid var(--e-bdr);border-radius:var(--e-r-sm);padding:10px 12px;margin-bottom:8px;cursor:pointer;font-family:var(--e-font);}
  .eplan b{font-size:13px;color:var(--e-head);}
  .page-title{font-size:18px!important;} .page-accent{display:none!important;}
  .estep{margin:0 -16px 14px;}
  .btn-p,.btn-p.larval-btn{background:var(--e-acc)!important;color:#fff!important;border-radius:var(--e-r-sm)!important;box-shadow:none!important;height:48px!important;font-size:14px!important;}
  .btn-s,.btn-s.larval-s{border-radius:var(--e-r-sm)!important;border-width:1px!important;}
  .hec-card,.hec-card.lrv,.gps-card,.r-card,.idx-card,.idx-card.lv,.saved-item{border-radius:var(--e-r)!important;border:1px solid var(--e-bdr)!important;box-shadow:var(--e-shadow)!important;background:var(--e-sf)!important;}
  .idx-card.hl,.idx-card.lv.hl{background:var(--e-acc-soft)!important;}
  .field input,.field select,.field textarea{border-radius:var(--e-r-sm)!important;border-width:1px!important;}
  .mtbl thead tr,.mtbl.lrv thead tr{background:var(--e-sf2)!important;} .mtbl thead th{color:var(--e-mut)!important;background:transparent!important;}
  .hnum-bar,.hnum-bar.lrv{background:var(--e-sf2)!important;border:1px solid var(--e-bdr)!important;border-radius:var(--e-r-sm)!important;}
  .stab.active.larval,.stab.active.adult{background:var(--e-acc-soft)!important;color:var(--e-acc)!important;}
  .hmod-badge.adult{background:var(--e-teal-soft)!important;color:var(--e-teal)!important;} .hmod-badge.larval{background:var(--e-acc-soft)!important;color:var(--e-acc)!important;}
  .ephone-nav .ebn.on{color:var(--e-acc);}
  .alert.warn{background:var(--e-warn-soft)!important;color:var(--e-warn)!important;border-color:transparent!important;border-radius:var(--e-r-sm)!important;}
</style>
<script src="ui/est.js" defer></script>
</head>
<body>
<!-- ══ SPLASH ══ -->`],
    ['container pupae column', '<th class="lrv2">Positive</th>\n            </tr></thead>\n            <tbody id="l-cont-body"></tbody>', '<th class="lrv2">Positive</th>\n              <th class="lrv2" style="background:rgba(196,60,60,.85)">Pupae</th>\n            </tr></thead>\n            <tbody id="l-cont-body"></tbody>'],
    ['review pupae column', '<th>Examined</th><th>Positive</th></tr></thead><tbody id="r-l-cont-body">', '<th>Examined</th><th>Positive</th><th>Pupae</th></tr></thead><tbody id="r-l-cont-body">'],
    ['map screen', '<!-- ══ SAVED ══ -->', mapScreen],
    ['no service worker', "  navigator.serviceWorker.register('./sw.js', { scope: './' })", "  return; // preview: no service worker\n  navigator.serviceWorker.register('./sw.js', { scope: './' })"],
    ['preview script', '</body>\n</html>', '<script src="ui/app-preview.js"></script>\n</body>\n</html>'],
  ]);
  writeFileSync(join(here, 'app.html'), stamp(out));
  console.log('preview/app.html built:', (out.length/1024).toFixed(0), 'KB');
}

/* ═══════════════════════ SIGN-IN (Operations Console) ═══════════════════════ */
function buildSignin(){
  const src = readFileSync(join(ROOT, 'signin.html'), 'utf8');
  const out = transform('signin', src, [
    ['title', '<title>EST Console — Sign in</title>', '<title>EST Console — Sign in (v3 preview)</title>'],
    ['head: kit', '</head>', `<link rel="stylesheet" href="ui/est.css">
<style>
  /* preview-only: map the console's tokens onto the shared kit (light + dark) */
  :root,:root[data-theme="dark"]{--bg:var(--e-bg);--bg2:var(--e-bg);--surface:var(--e-sf);--surface2:var(--e-sf2);--border:var(--e-bdr);--border-hi:var(--e-bdr2);--accent:var(--e-acc);--accent-dim:var(--e-acc-dk);--accent-glow:var(--e-acc-soft);--txt:var(--e-head);--txt2:var(--e-txt);--txt3:var(--e-mut);--err:var(--e-err);--err-bg:var(--e-err-soft);--warn:var(--e-warn);--warn-bg:var(--e-warn-soft);--ok-bg:var(--e-ok-soft);--mono:var(--e-font);--sans:var(--e-font);}
  body{background:var(--e-bg)!important;color:var(--e-txt);} .blob{display:none!important;}
  .card{border-radius:var(--e-r)!important;box-shadow:var(--e-shadow)!important;border:1px solid var(--e-bdr)!important;}
  .btn-primary{color:#fff!important;border-radius:var(--e-r-sm)!important;box-shadow:none!important;} .btn-ghost{border-radius:var(--e-r-sm)!important;}
  .logo-tile{background:var(--e-acc)!important;border-color:transparent!important;box-shadow:none!important;}
  .logo-tile svg [fill]:not([fill="none"]){fill:#fff!important;} .logo-tile svg [stroke]{stroke:#fff!important;}
  .btn-primary{background:var(--e-acc)!important;} .btn-primary:hover{background:var(--e-acc-dk)!important;filter:none!important;}
  input,select{border-radius:var(--e-r-sm)!important;}
  .eyebrow,.brand-mobile .t2{letter-spacing:.08em;}
  .est-theme-btn{position:fixed;top:14px;right:14px;z-index:5;}
</style>
<script src="ui/est.js" defer></script>
<script>document.addEventListener('DOMContentLoaded',function(){try{EST.init({pages:[]});var b=document.createElement('button');b.className='eib est-theme-btn';b.setAttribute('data-theme-toggle','');b.setAttribute('data-theme-ic','');b.setAttribute('aria-label','Switch theme');b.innerHTML=EST.icon('moon');document.body.appendChild(b);EST.init({pages:[]});}catch(e){}});</script>
</head>`],
  ]);
  writeFileSync(join(here, 'signin.html'), stamp(out));
  console.log('preview/signin.html built:', (out.length/1024).toFixed(0), 'KB');
}

buildDashboard();
buildApp();
buildSignin();
