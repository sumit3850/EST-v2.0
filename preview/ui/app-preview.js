/* EST v3 preview — field app additions: home with today's plan, bottom nav with a "to sync"
   count, 3-step survey header, live HI/CI/BI/PI strip, pupae per container type, weak-GPS
   warning, offline map of saved points. The sync code (ghAutoSync / sbPush / sbPullMine) is
   NOT touched: this file only wraps UI functions. */
(function(){
  const $ = s => document.querySelector(s), esc = v => (window.EST ? EST.esc(v) : String(v == null ? '' : v));
  const KEYS = ['est_adult_saved', 'est_larval_saved', 'est_manual_adult', 'est_manual_larval'];
  const readKey = k => { try{ return JSON.parse(localStorage.getItem(k) || '[]'); }catch(e){ return []; } };
  const unsynced = () => KEYS.reduce((n, k) => n + readKey(k).filter(s => !(s && (s.sbSynced || s.synced))).length, 0);
  const savedCount = () => KEYS.reduce((n, k) => n + readKey(k).length, 0);

  /* ── to-sync count on the bottom nav and the home card ── */
  window.estSyncCount = function(){
    const n = unsynced(); const b = $('#nav-sync-count'); if (b){ b.textContent = n; b.style.display = n ? '' : 'none'; }
    const h = $('#home-sync-line'); if (h) h.innerHTML = n ? `<span class="pl pl-warn">${n} to sync</span> <span class="esub">${navigator.onLine ? 'Tap Sync to upload now' : 'Will upload when online'}</span>` : `<span class="pl pl-ok">All synced</span> <span class="esub">${savedCount()} survey${savedCount() === 1 ? '' : 's'} on this device</span>`;
    return n;
  };
  setInterval(() => { try{ estSyncCount(); }catch(e){} }, 4000);
  window.addEventListener('online', () => estSyncCount()); window.addEventListener('offline', () => estSyncCount());

  /* ── navigation: keep the new 5-button nav in step with the live showScreen ── */
  const NAV = id => id === 'dash' ? 'home' : id === 'saved' ? 'saved' : id === 'map' ? 'map' : id === 'about' ? 'more' : 'survey';
  const _show = window.showScreen;
  window.showScreen = function(id){
    _show.apply(this, arguments);
    ['home','survey','saved','map','more'].forEach(k => { const b = document.getElementById('nav-' + k); if (b) b.classList.toggle('on', NAV(id) === k); });
    const nav = document.getElementById('app-nav'); if (nav && window._estLoggedIn) nav.style.display = 'flex';
    const hdr = document.getElementById('app-header'); if (hdr) hdr.style.display = (id === 'dash' || (id === 'about' && !window._estLoggedIn)) ? 'none' : 'flex';
    if (id === 'dash') estRenderHome();
    if (id === 'map') estRenderMap();
    try{ estSyncCount(); }catch(e){}
    try{ document.documentElement.classList.toggle('est-field', !!window._estLoggedIn && id !== 'about'); }catch(e){}
  };

  /* ── home: greeting, today's plan (re-surveys due) and drafts ── */
  let plan = null;
  async function loadPlan(){
    try{ plan = JSON.parse(localStorage.getItem('est3_plan') || 'null'); }catch(e){}
    if (!navigator.onLine || typeof SB_URL === 'undefined') return;
    try{
      const h = typeof _sbH === 'function' ? _sbH() : { apikey: SB_KEY };
      const r = await fetch(SB_URL + '/rest/v1/resurveys?select=id,locality,district,due_date,reason,assigned_to,status&status=eq.planned&order=due_date.asc&limit=50', { headers: h });
      if (r.ok){ plan = await r.json(); localStorage.setItem('est3_plan', JSON.stringify(plan)); }
    }catch(e){}
  }
  window.estRenderHome = function(){
    const u = (window._estUser && _estUser.username) || 'Field officer';
    const hi = new Date().getHours(); const greet = hi < 12 ? 'Good morning' : hi < 17 ? 'Good afternoon' : 'Good evening';
    const g = $('#home-greet'); if (g) g.textContent = greet + ', ' + u;
    const d = $('#home-date'); if (d) d.textContent = new Date().toLocaleDateString('en-IN', { weekday:'long', day:'numeric', month:'long' });
    const av = $('#home-avatar'); if (av) av.textContent = u.slice(0, 2).toUpperCase();
    const list = $('#home-plan'); if (!list) return;
    const today = new Date().toISOString().slice(0, 10); const items = [];
    const ad = document.getElementById('adult-cont-btn'), ld = document.getElementById('larval-cont-btn');
    if (ld && ld.style.display !== 'none') items.push(`<button class="eplan" onclick="startModule('larval','draft')"><span class="pl pl-acc">Draft</span><b>Continue larval survey</b><span class="esub" id="home-ldraft">${esc((document.getElementById('larval-draft-txt') || {}).textContent || 'Draft saved on this device')}</span></button>`);
    if (ad && ad.style.display !== 'none') items.push(`<button class="eplan" onclick="startModule('adult','draft')"><span class="pl pl-teal">Draft</span><b>Continue adult survey</b><span class="esub">${esc((document.getElementById('adult-draft-txt') || {}).textContent || 'Draft saved on this device')}</span></button>`);
    const mine = (plan || []).filter(p => !p.assigned_to || !window._estUser || p.assigned_to.toLowerCase().includes(String(_estUser.username || '').toLowerCase()));
    mine.slice(0, 6).forEach(p => { const late = p.due_date < today; items.push(`<button class="eplan" onclick="estStartResurvey(${JSON.stringify(p.locality)},${JSON.stringify(p.district || '')})"><span class="pl ${late ? 'pl-err' : p.due_date === today ? 'pl-warn' : 'pl-grey'}">${late ? 'Overdue' : p.due_date === today ? 'Today' : esc(p.due_date)}</span><b>Re-survey ${esc(p.locality)}</b><span class="esub">${esc(p.district || '')}${p.reason ? ' · ' + esc(p.reason) : ''}</span></button>`); });
    list.innerHTML = items.length ? items.join('') : `<div class="esub" style="padding:6px 2px">No re-surveys assigned${navigator.onLine ? '' : ' (offline — showing the last plan)'}. Start a survey from the tiles below.</div>`;
    const c = $('#home-plan-count'); if (c) c.textContent = items.length ? items.length + ' item' + (items.length === 1 ? '' : 's') : '';
  };
  window.estStartResurvey = function(locality, district){
    startModule('larval', 'new');
    setTimeout(() => { try{ const l = document.getElementById('l-location'); if (l && !l.value) l.value = locality; const ds = document.getElementById('l-district'); if (ds && district){ [...ds.options].forEach(o => { if (o.value === district) ds.value = district; }); } }catch(e){} }, 300);
  };

  /* ── 3-step header: "Details — Houses — Review" ── */
  window.estStep = function(n){ document.querySelectorAll('.estep').forEach(el => { el.querySelectorAll('[data-step]').forEach(s => { const k = +s.dataset.step; s.className = k < n ? 'done' : k === n ? 'cur' : 'todo'; if (k < n) s.querySelector('i').textContent = '✓'; }); el.querySelectorAll('.ln').forEach((ln, i) => ln.classList.toggle('done', i + 1 < n)); }); };

  /* ── live indices strip: add PI and colour by threshold ── */
  const T = () => (window.EST && EST.thresholds) || { HI:{mod:1,high:10}, CI:{mod:1,high:10}, BI:{mod:1,high:50}, PI:{mod:1,high:5} };
  const cls = (k, v) => v == null || isNaN(v) ? '' : v >= T()[k].high ? 'hi' : v >= T()[k].mod ? 'md' : 'lo';
  const _ucs = window.updateContSummary;
  window.updateContSummary = function(){
    _ucs.apply(this, arguments);
    try{
      const houses = lS.houses.length + 1; const curPup = (lS.curCounts || []).reduce((s, r) => s + r[1], 0) + lContainers.reduce((s, c) => s + (c.pupae || 0), 0);
      const pupH = lS.houses.filter(h => (h.pupal || 0) > 0 || (h.contDetails || []).some(c => c.pupae > 0)).length + (curPup > 0 ? 1 : 0);
      const pi = houses ? pupH / houses * 100 : null; const el = $('#live-pi'); if (el){ el.textContent = pi == null ? '-' : pi.toFixed(1) + '%'; el.className = cls('PI', pi); }
      [['live-hi','HI'],['live-ci','CI'],['live-bi','BI']].forEach(([id, k]) => { const e = document.getElementById(id); if (!e) return; const v = parseFloat(e.textContent); e.className = cls(k, isNaN(v) ? null : v); });
      const tp = $('#live-pupae'); if (tp) tp.textContent = lContainers.reduce((s, c) => s + (c.pupae || 0), 0);
    }catch(e){}
  };

  /* ── pupae per container type (third column with a −/+ stepper) ── */
  const _bcm = window.buildContainerMatrix;
  window.buildContainerMatrix = function(){
    _bcm.apply(this, arguments);
    try{
      lContainers.forEach(c => { if (c.pupae == null) c.pupae = 0; });
      const rows = [...document.querySelectorAll('#l-cont-body tr')].filter(r => !r.classList.contains('grp-hdr'));
      rows.forEach((tr, i) => { const td = document.createElement('td'); td.innerHTML = `<div class="counter"><button class="mb lrv2c" onclick="estChgPupae(${i},-1)">-</button><div class="mv" id="cpu-${i}">${lContainers[i].pupae}</div><button class="mb lrv2c" onclick="estChgPupae(${i},1)">+</button></div>`; tr.appendChild(td); });
      document.querySelectorAll('#l-cont-body tr.grp-hdr td').forEach(td => td.setAttribute('colspan', '4'));
    }catch(e){}
  };
  window.estChgPupae = function(i, d){ const c = lContainers[i]; c.pupae = Math.max(0, (c.pupae || 0) + d); if (c.pupae > 0 && c.examined === 0) c.examined = 1; if (c.pupae > 0 && c.positive === 0){ c.positive = 1; } const e = document.getElementById('ce-' + i); if (e) e.textContent = c.examined; const p = document.getElementById('cp-' + i); if (p){ p.textContent = c.positive; p.style.color = c.positive > 0 ? 'var(--larval)' : ''; } const u = document.getElementById('cpu-' + i); if (u){ u.textContent = c.pupae; u.style.color = c.pupae > 0 ? 'var(--e-err)' : ''; } updateContSummary(); };
  const _llh = window.logLarvalHouse;
  window.logLarvalHouse = function(){
    const before = lS.houses.length; const r = _llh.apply(this, arguments);
    try{ if (lS.houses.length > before){ const h = lS.houses[lS.houses.length - 1]; const pc = (h.contDetails || []).filter(c => (c.pupae || 0) > 0).length; if (pc > 0 && !(h.pupal > 0)){ h.pupal = pc; h.housePositive = true; } } }catch(e){}
    return r; };
  const _plr = window.populateLarvalReview;
  window.populateLarvalReview = function(){
    _plr.apply(this, arguments);
    try{
      const cb = document.getElementById('r-l-cont-body'); if (!cb) return;
      const agg = {}; lS.houses.forEach(h => (h.contDetails || []).forEach((c, i) => { agg[i] = agg[i] || { name:c.name, examined:0, positive:0, pupae:0 }; agg[i].examined += c.examined || 0; agg[i].positive += c.positive || 0; agg[i].pupae += c.pupae || 0; }));
      const rows = Object.values(agg).filter(c => c.examined || c.positive || c.pupae);
      if (rows.length) cb.innerHTML = rows.map(c => `<tr><td style="font-style:normal;">${esc(c.name)}</td><td>${c.examined}</td><td style="color:var(--larval);font-weight:600;">${c.positive}</td><td style="color:${c.pupae ? 'var(--e-err)' : 'inherit'};font-weight:${c.pupae ? 700 : 400};">${c.pupae}</td></tr>`).join('') + `<tr class="tot-tr"><td style="font-style:normal;">TOTAL</td><td>${rows.reduce((s, c) => s + c.examined, 0)}</td><td>${rows.reduce((s, c) => s + c.positive, 0)}</td><td>${rows.reduce((s, c) => s + c.pupae, 0)}</td></tr>`;
      else cb.querySelectorAll('td[colspan="3"]').forEach(td => td.setAttribute('colspan', '4'));
    }catch(e){}
  };

  /* ── weak-GPS warning (accuracy worse than 50 m) ── */
  const _gpsOK = window.gpsOK;
  window.gpsOK = function(pfx, lat, lng, acc){
    const r = _gpsOK.apply(this, arguments);
    try{
      const m = /(\d+)\s*m/.exec(String(acc || '')); const meters = m ? +m[1] : null;
      let w = document.getElementById(pfx + '-gps-weak');
      if (!w){ const card = document.querySelector('#' + pfx + '-gps-pill'); if (card){ w = document.createElement('div'); w.id = pfx + '-gps-weak'; w.className = 'alert warn'; w.style.marginTop = '8px'; card.insertAdjacentElement('afterend', w); } }
      if (w){ if (meters != null && meters > 50){ w.style.display = 'flex'; w.innerHTML = `<b>Weak GPS (±${meters} m).</b>&nbsp;Move to open sky and tap Auto-Detect again, or type the coordinates. The survey can still be saved.`; } else w.style.display = 'none'; }
    }catch(e){}
    return r;
  };

  /* ── offline map of saved points (no tiles needed) ── */
  window.estRenderMap = function(){
    const el = document.getElementById('est-map-canvas'), lst = document.getElementById('est-map-list'); if (!el) return;
    const pts = [];
    ['est_larval_saved', 'est_adult_saved'].forEach(k => readKey(k).forEach(s => { (s.houses || []).forEach(h => { const la = parseFloat(h.lat), ln = parseFloat(h.lng); if (!isNaN(la) && !isNaN(ln) && la && ln) pts.push({ la, ln, pos: !!h.housePositive, loc: s.location, d: s.date, mod: k.includes('larval') ? 'larval' : 'adult' }); }); if (s.lat && s.lng && !(s.houses || []).length){ const la = parseFloat(s.lat), ln = parseFloat(s.lng); if (!isNaN(la) && !isNaN(ln)) pts.push({ la, ln, pos:false, loc:s.location, d:s.date, mod:k.includes('larval') ? 'larval' : 'adult' }); } }));
    const W = el.clientWidth || 340, H = 260; el.width = W * 2; el.height = H * 2; const ctx = el.getContext('2d'); ctx.scale(2, 2);
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--e-map') || '#eef4fb'; ctx.fillRect(0, 0, W, H);
    const sum = $('#est-map-sum');
    if (!pts.length){ ctx.fillStyle = '#6b7280'; ctx.font = '13px Inter, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('No GPS points saved on this device yet', W / 2, H / 2); if (sum) sum.textContent = ''; if (lst) lst.innerHTML = ''; return; }
    let minLa = Math.min(...pts.map(p => p.la)), maxLa = Math.max(...pts.map(p => p.la)), minLn = Math.min(...pts.map(p => p.ln)), maxLn = Math.max(...pts.map(p => p.ln));
    const padLa = (maxLa - minLa || 0.01) * 0.15, padLn = (maxLn - minLn || 0.01) * 0.15; minLa -= padLa; maxLa += padLa; minLn -= padLn; maxLn += padLn;
    const X = ln => 16 + (ln - minLn) / (maxLn - minLn) * (W - 32), Y = la => H - 16 - (la - minLa) / (maxLa - minLa) * (H - 32);
    ctx.strokeStyle = 'rgba(0,0,0,.06)'; for (let i = 1; i < 6; i++){ ctx.beginPath(); ctx.moveTo(0, H / 6 * i); ctx.lineTo(W, H / 6 * i); ctx.stroke(); ctx.beginPath(); ctx.moveTo(W / 6 * i, 0); ctx.lineTo(W / 6 * i, H); ctx.stroke(); }
    pts.forEach(p => { ctx.beginPath(); ctx.arc(X(p.ln), Y(p.la), p.pos ? 6 : 4.5, 0, Math.PI * 2); ctx.fillStyle = p.pos ? '#ea4d4d' : p.mod === 'larval' ? '#3454d1' : '#1c7f79'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke(); });
    if (sum) sum.textContent = `${pts.length} points · ${pts.filter(p => p.pos).length} positive houses · drawn offline from this device`;
    if (lst){ const bySurvey = {}; pts.forEach(p => { const k = (p.loc || 'Unknown') + '|' + (p.d || ''); bySurvey[k] = bySurvey[k] || { loc:p.loc, d:p.d, n:0, pos:0, la:p.la, ln:p.ln }; bySurvey[k].n++; if (p.pos) bySurvey[k].pos++; });
      lst.innerHTML = Object.values(bySurvey).slice(0, 30).map(s => `<div class="ecard" style="padding:10px 12px;display:flex;align-items:center;gap:10px;margin-bottom:8px"><div style="flex:1;min-width:0"><b style="font-size:13px;color:var(--e-head)">${esc(s.loc || 'Unknown')}</b><div class="esub">${esc(s.d || '')} · ${s.n} point${s.n === 1 ? '' : 's'}${s.pos ? ' · <span style="color:var(--e-err)">' + s.pos + ' positive</span>' : ''}</div></div><a class="ebtn ebtn-sm" target="_blank" rel="noopener" href="https://maps.google.com/?q=${s.la},${s.ln}">Open</a></div>`).join(''); }
  };

  ['saveLarvalSurvey','saveAdultSurvey','saveManualAdult','saveManualLarval'].forEach(n => { const f = window[n]; if (typeof f === 'function') window[n] = function(){ const r = f.apply(this, arguments); setTimeout(() => { try{ estSyncCount(); }catch(e){} }, 300); return r; }; });
  document.addEventListener('DOMContentLoaded', () => { try{ if (window.EST) EST.init({ pages: [] }); }catch(e){} loadPlan().then(() => { try{ if (document.getElementById('screen-dash').classList.contains('active')) estRenderHome(); }catch(e){} }); try{ estSyncCount(); }catch(e){} });
})();
