/* EST v3 preview — case-based response (dengue / malaria / chikungunya).
   Case entry, response tasks (survey around the case within 48 h), status on the risk maps,
   overdue cases in Needs action, and the before / after indices inside each response circle.
   Tables: cases, response_tasks (supabase-schema-v12-case-response.sql). Works from this browser
   (localStorage) until the SQL has been run. Reads survey data through window._estV3 (dash-v3.js). */
(function(){
  const $ = s => document.querySelector(s), esc = v => (window.EST ? EST.esc(v) : String(v == null ? '' : v)), enc = v => encodeURIComponent(String(v == null ? '' : v)).replace(/'/g, '%27');
  const DAY = 864e5, H48 = 48 * 3600e3;
  const DISEASES = { dengue:'Dengue', chikungunya:'Chikungunya', malaria:'Malaria', filaria:'Filaria', je:'JE', other:'Other' };
  const vecOk = (c, v) => !v || !window._estVecOf || _estVecOf(c.disease) === v;
  const SOURCES = { hospital:'Hospital', idsp:'IDSP', other:'Other' };
  const ST = { pending:{ c:'#ffa21d', t:'Pending', cls:'pl-warn' }, done:{ c:'#17c666', t:'Done', cls:'pl-ok' }, overdue:{ c:'#ea4d4d', t:'Overdue', cls:'pl-err' }, cancelled:{ c:'#b8bec9', t:'Cancelled', cls:'pl-grey' } };
  const sqlNotice = 'Case tables not found — run <b>supabase-schema-v12-case-response.sql</b> in the Supabase SQL Editor once. Until then cases are kept in this browser only and the field app cannot see the tasks.';
  let cases = [], tasks = [], tablesOk = true, loadedOnce = false;
  const V3 = () => window._estV3 || {};
  const f1 = v => v == null || isNaN(v) ? '—' : (+v).toFixed(1);
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const fmtDT = t => { const d = new Date(t); return isNaN(d) ? '—' : d.toLocaleString('en-IN', { day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' }); };
  const fmtD = s => { if (!s) return '—'; const d = new Date(String(s).length === 10 ? s + 'T00:00:00' : s); return isNaN(d) ? esc(s) : d.toLocaleDateString('en-IN', { day:'numeric', month:'short', year:'numeric' }); };
  const notice = (html) => { const el = $('#cs-notice'); if (el) el.innerHTML = html ? `<div class="ecard ecard-p" style="border-color:var(--e-warn);font-size:13px">${html}</div>` : ''; };
  const dist = (la1, ln1, la2, ln2) => { const R = 6371000, p = Math.PI / 180, a = Math.sin((la2 - la1) * p / 2) ** 2 + Math.cos(la1 * p) * Math.cos(la2 * p) * Math.sin((ln2 - ln1) * p / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(a)); };

  /* ── REST (same session headers as the live page) ── */
  async function rest(path, opts){
    const r = await fetch(SB_URL + '/rest/v1/' + path, Object.assign({ headers: Object.assign({}, sbH(), { 'Prefer': (opts && opts.prefer) || 'return=representation' }) }, opts || {}));
    if (r.status === 404){ tablesOk = false; throw new Error('table missing'); }
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const t = await r.text(); return t ? JSON.parse(t) : null;
  }
  const localGet = k => { try{ return JSON.parse(localStorage.getItem(k) || '[]'); }catch(e){ return []; } };
  const localSet = (k, v) => { try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} };

  window.estLoadCases = async function(){
    try{
      cases = await rest('cases?select=*&order=case_date.desc,created_at.desc&limit=1000') || [];
      tasks = await rest('response_tasks?select=*&order=created_at.desc&limit=2000') || [];
      try{ const pts = await rest('case_patient?select=case_id,patient_name,phone&limit=2000') || []; const pm = {}; pts.forEach(p => pm[p.case_id] = p); cases.forEach(c => { const p = pm[c.id]; if (p){ c.patient_name = c.patient_name || p.patient_name; c.phone = c.phone || p.phone; c._locked = true; } }); }catch(e){}
      // cases entered while the tables were missing are pushed once they exist
      const lc = localGet('est3_cases'), lt = localGet('est3_tasks');
      if (lc.length){ for (const c of lc){ try{ const row = Object.assign({}, c); delete row.id; const ins = await rest('cases', { method:'POST', body:JSON.stringify([row]) }); const id = ins && ins[0] && ins[0].id; const t = lt.find(x => x.case_id === c.id); if (id && t){ const tr = Object.assign({}, t, { case_id:id }); delete tr.id; await rest('response_tasks', { method:'POST', body:JSON.stringify([tr]), prefer:'return=minimal' }); } }catch(e){ throw e; } } localSet('est3_cases', []); localSet('est3_tasks', []); cases = await rest('cases?select=*&order=case_date.desc&limit=1000') || []; tasks = await rest('response_tasks?select=*&limit=2000') || []; }
      notice('');
    }catch(e){ cases = localGet('est3_cases'); tasks = localGet('est3_tasks'); if (!tablesOk) notice(sqlNotice); }
    loadedOnce = true; window._estCases = cases; window._estTasks = tasks;
    try{ if ($('#panel-cases.active')) estRenderCases(); }catch(e){}
    try{ if ($('#panel-overview.active') && window.estRenderHome) estRenderHome(); }catch(e){}
    try{ if ($('#panel-maps.active') && window.estRenderMaps) estRenderMaps(); }catch(e){}
  };
  const V3H = () => window._estV3 && _estV3.hbars;
  const taskOf = c => tasks.find(t => t.case_id === c.id) || null;
  function statusOf(c){ const t = taskOf(c); if (!t) return 'pending'; if (t.status === 'done') return 'done'; if (t.status === 'cancelled') return 'cancelled'; return new Date(t.due_at) < new Date() ? 'overdue' : 'pending'; }
  const inDist = (c, d) => !d || d === 'all' || c.district === d;

  /* ── hooks used by the home page and the maps (dash-v3.js) ── */
  window._estCaseCircles = function(d, v){
    return cases.filter(c => +c.lat && +c.lng && inDist(c, d) && vecOk(c, v)).map(c => { const s = statusOf(c), t = taskOf(c); return { lat:+c.lat, lng:+c.lng, r:+c.radius_m || 400, color:ST[s].c, status:s, title:`${DISEASES[c.disease] || c.disease} case · ${c.locality} · ${ST[s].t}`, html:`<b>${esc(DISEASES[c.disease] || c.disease)} case</b> · ${esc(c.locality)}, ${esc(c.district)}<br>${fmtD(c.case_date)}${c.case_ref ? ' · ref ' + esc(c.case_ref) : ''}<br>Response: ${ST[s].t}${t ? (s === 'done' ? ' · ' + fmtDT(t.done_at) + (t.done_by ? ' by ' + esc(t.done_by) : '') : ' · due ' + fmtDT(t.due_at) + (t.assigned_to ? ' · ' + esc(t.assigned_to) : '')) : ''}<br>Radius ${c.radius_m || 400} m · point: ${c.point_source === 'house' ? 'case house (GPS)' : c.point_source === 'map' ? 'placed on the map' : 'centre of the locality'}` }; });
  };
  window._estCaseLegend = function(d, v){
    const n = { pending:0, done:0, overdue:0 }; cases.filter(c => inDist(c, d) && vecOk(c, v)).forEach(c => { const s = statusOf(c); if (n[s] != null) n[s]++; });
    const tot = n.pending + n.done + n.overdue; if (!tot) return '';
    return ['overdue','pending','done'].filter(k => n[k]).map(k => `<span class="pl pl-grey" style="gap:6px"><i style="width:9px;height:9px;border-radius:50%;background:${ST[k].c};display:inline-block;box-shadow:0 0 0 2px ${ST[k].c}44"></i>Case response ${ST[k].t.toLowerCase()}: ${n[k]}</span>`).join(' ');
  };
  window._estCaseOverdue = function(d, v){ return cases.filter(c => inDist(c, d) && vecOk(c, v) && statusOf(c) === 'overdue').map(c => ({ c, t:taskOf(c) })).sort((a, b) => new Date(a.t.due_at) - new Date(b.t.due_at)); };
  window._estCaseOverdueRows = function(d, v){
    return _estCaseOverdue(d, v).map(({ c, t }) => { const h = Math.floor((Date.now() - new Date(t.due_at)) / 3600e3); return `<tr><td><div class="strong">Case response overdue · ${esc(c.locality)}</div><div class="esub" style="font-size:11.5px">${esc(c.district)} · ${esc(DISEASES[c.disease] || c.disease)} case of ${fmtD(c.case_date)} · due ${h < 48 ? h + ' h' : Math.floor(h / 24) + ' d'} ago${t.assigned_to ? ' · ' + esc(t.assigned_to) : ''}</div></td><td><span class="pl" style="background:${ST.overdue.c}22;color:${ST.overdue.c}">Overdue</span></td><td style="text-align:right"><button class="ebtn ebtn-sm ebtn-primary" onclick="estGo('cases',document.getElementById('nav-cases'))">Open case</button></td></tr>`; }).join('');
  };

  /* ── locality helpers ── */
  function localityCentre(locality, district){
    const k = (locality || '').trim().toLowerCase().replace(/\s+/g, ' ') + '|' + district;
    const o = (V3().localities ? V3().localities() : []).find(x => x.key === k);
    if (o && o.lat && o.lng){ const n = o.larval.concat(o.adult).reduce((a, r) => a + r.houses.filter(h => +h.lat && +h.lng).length + (r.lat && r.lng ? 1 : 0), 0); return { lat:o.lat, lng:o.lng, n }; }
    return null;
  }
  function teamFor(locality, district){
    const k = (locality || '').trim().toLowerCase().replace(/\s+/g, ' ') + '|' + district;
    const recs = (V3().larvalRecs ? V3().larvalRecs() : []).concat(V3().adultRecs ? V3().adultRecs() : []).filter(r => r.key === k && !r.manual);
    const by = {}; recs.forEach(r => { const u = (r.s.savedBy || '').trim(); if (u) by[u] = (by[u] || 0) + 1; });
    return Object.keys(by).sort((a, b) => by[b] - by[a])[0] || '';
  }
  function teams(){ const by = {}; (V3().larvalRecs ? V3().larvalRecs() : []).concat(V3().adultRecs ? V3().adultRecs() : []).forEach(r => { const u = (r.s.savedBy || '').trim(); if (u && !r.manual) by[u] = 1; }); return Object.keys(by).sort(); }
  // Aedes indices from the houses (or whole surveys without house GPS) within the circle, in a date window
  function indicesInCircle(c, from, to){
    if (!(+c.lat && +c.lng)) return null; const R = +c.radius_m || 400; let hEx = 0, hPos = 0, tC = 0, tP = 0, n = 0;
    (V3().larvalRecs ? V3().larvalRecs() : []).forEach(r => { if (!r.d || r.d < from || r.d > to) return;
      const hs = r.houses.filter(h => +h.lat && +h.lng);
      if (hs.length){ const inside = hs.filter(h => dist(+c.lat, +c.lng, +h.lat, +h.lng) <= R); if (!inside.length) return; n++; inside.forEach(h => { hEx++; if (h.housePositive || (+h.positive || 0) > 0) hPos++; tC += +h.containers || 0; tP += +h.positive || 0; }); }
      else if (r.lat && r.lng && dist(+c.lat, +c.lng, r.lat, r.lng) <= R){ n++; hEx += r.hEx; hPos += r.hPos; tC += r.tCont; tP += r.tPos; } });
    if (!n) return null; return { n, hEx, HI: hEx ? hPos / hEx * 100 : null, CI: tC ? tP / tC * 100 : null, BI: hEx >= 100 ? tP / hEx * 100 : null };
  }
  function beforeAfter(c){ const d0 = new Date(c.case_date + 'T00:00:00'); if (isNaN(d0)) return { b:null, a:null }; const t = taskOf(c); const b = indicesInCircle(c, new Date(d0 - 30 * DAY), new Date(d0.getTime() + DAY - 1)); const a = t && t.status === 'done' && t.done_at ? indicesInCircle(c, new Date(new Date(t.done_at).setHours(0, 0, 0, 0)), new Date(new Date(t.done_at).getTime() + 30 * DAY)) : null; return { b, a }; }

  /* ── form ── */
  let fPos = null, fMap = null, fMapLayer = null;
  window.estCaseForm = function(show){
    const f = $('#cs-form'); if (!f) return; f.style.display = show ? '' : 'none'; if (!show) return;
    const dsel = $('#cs-district'); if (dsel && !dsel.options.length) dsel.innerHTML = (window._DISTRICTS_ALL || ['Nicobar','North and Middle Andaman','South Andaman']).map(d => `<option>${esc(d)}</option>`).join('');
    const dl = $('#cs-loc-list'); if (dl) dl.innerHTML = [...new Set((V3().localities ? V3().localities() : []).map(o => o.locality).filter(Boolean))].sort().map(l => `<option value="${esc(l)}">`).join('');
    const tl = $('#cs-team-list'); if (tl) tl.innerHTML = teams().map(u => `<option value="${esc(u)}">`).join('');
    if (!$('#cs-date').value) $('#cs-date').value = iso(new Date());
    if (!$('#cs-radius').value) $('#cs-radius').value = 400;
    estCasePlace();
  };
  // locality typed or district changed: suggest the team and move the point to the locality centre
  window.estCasePlace = function(fromMap){
    const loc = ($('#cs-locality').value || '').trim(), d = $('#cs-district').value;
    if (!fromMap){ const team = teamFor(loc, d); const tEl = $('#cs-team'); if (tEl && (!tEl.value || tEl.dataset.auto === '1')){ tEl.value = team; tEl.dataset.auto = '1'; } const ctr = localityCentre(loc, d); fPos = ctr ? { lat:ctr.lat, lng:ctr.lng, source:'locality', n:ctr.n } : null; }
    const note = $('#cs-pos-note'); if (note) note.innerHTML = fPos ? (fPos.source === 'map' ? `Placed on the map at ${fPos.lat.toFixed(5)}, ${fPos.lng.toFixed(5)}. <button class="ebtn ebtn-sm" onclick="estCasePlace()">Use locality centre</button>` : `Centre of ${fPos.n} past survey GPS points of ${esc(loc)}. Tap the map to move it; the first house of the response survey sets the exact point.`) : (loc ? `No past survey GPS points for ${esc(loc)} — tap the map to place the case, or leave it and the first house of the response survey will set the point.` : 'Type the locality to place the case.');
    drawFormMap();
  };
  window.estCaseRadius = function(){ drawFormMap(); };
  function drawFormMap(){
    const el = $('#cs-map'); if (!el) return; const R = +$('#cs-radius').value || 400;
    const loc = ($('#cs-locality').value || '').trim(), d = $('#cs-district').value; const k = loc.toLowerCase().replace(/\s+/g, ' ') + '|' + d;
    const o = (V3().localities ? V3().localities() : []).find(x => x.key === k); const pts = o ? o.larval.concat(o.adult).flatMap(r => r.houses.filter(h => +h.lat && +h.lng).map(h => [+h.lat, +h.lng]).concat(r.lat && r.lng ? [[r.lat, r.lng]] : [])) : [];
    const ctr = fPos ? [fPos.lat, fPos.lng] : (pts.length ? pts[0] : [11.67, 92.74]);
    if (typeof L !== 'undefined' && L.map){
      if (!fMap){ el.innerHTML = ''; fMap = L.map(el, { zoomControl:true, attributionControl:false }); L.tileLayer('https://mt{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}', { subdomains:['0','1','2','3'], maxZoom:21 }).addTo(fMap); fMap.on('click', e => { fPos = { lat:e.latlng.lat, lng:e.latlng.lng, source:'map' }; estCasePlace(true); }); }
      if (fMapLayer) fMapLayer.remove(); fMapLayer = L.layerGroup().addTo(fMap);
      pts.forEach(p => L.circleMarker(p, { radius:3, color:'#fff', weight:1, fillColor:'#6b7280', fillOpacity:.9 }).addTo(fMapLayer));
      if (fPos){ L.circle(ctr, { radius:R, color:ST.pending.c, weight:2, fillColor:ST.pending.c, fillOpacity:.12 }).addTo(fMapLayer); L.circleMarker(ctr, { radius:6, color:'#fff', weight:1.5, fillColor:ST.pending.c, fillOpacity:1 }).addTo(fMapLayer); }
      if (fPos) fMap.setView(ctr, 16); else if (pts.length) fMap.fitBounds(L.latLngBounds(pts).pad(.3)); else fMap.setView(ctr, 11);
      setTimeout(() => fMap.invalidateSize(), 50); return;
    }
    fMap = null; const W = el.clientWidth || 600, Hh = el.clientHeight || 300; const degLat = Math.max(R * 1.6, 300) / 111320, degLng = degLat / Math.cos(ctr[0] * Math.PI / 180);
    const minLa = ctr[0] - degLat, maxLa = ctr[0] + degLat, minLn = ctr[1] - degLng * (W / Hh), maxLn = ctr[1] + degLng * (W / Hh);
    const X = ln => (ln - minLn) / (maxLn - minLn) * W, Y = la => Hh - (la - minLa) / (maxLa - minLa) * Hh; const rpx = R / 111320 / (maxLa - minLa) * Hh;
    el.innerHTML = `<svg width="${W}" height="${Hh}" style="display:block;background:var(--e-map);cursor:crosshair">${pts.map(p => `<circle cx="${X(p[1])}" cy="${Y(p[0])}" r="3" fill="#6b7280" stroke="#fff"/>`).join('')}${fPos ? `<circle cx="${X(ctr[1])}" cy="${Y(ctr[0])}" r="${rpx}" fill="${ST.pending.c}" fill-opacity=".12" stroke="${ST.pending.c}" stroke-width="2"/><circle cx="${X(ctr[1])}" cy="${Y(ctr[0])}" r="6" fill="${ST.pending.c}" stroke="#fff" stroke-width="1.5"/>` : ''}</svg><div class="esub" style="position:absolute;left:10px;bottom:8px;font-size:11px">Offline plot · tap to place the case · ${R} m circle</div>`;
    el.querySelector('svg').onclick = e => { const b = e.currentTarget.getBoundingClientRect(); const x = e.clientX - b.left, y = e.clientY - b.top; fPos = { lat:minLa + (Hh - y) / Hh * (maxLa - minLa), lng:minLn + x / W * (maxLn - minLn), source:'map' }; estCasePlace(true); };
  }
  window.estSaveCase = async function(){
    const v = id => (($('#' + id) || {}).value || '').trim();
    const row = { case_date:v('cs-date'), disease:v('cs-disease'), district:v('cs-district'), locality:v('cs-locality'), address:v('cs-address') || null, patient_name:v('cs-name') || null, phone:v('cs-phone') || null, source:v('cs-source') || null, case_ref:v('cs-ref') || null, radius_m:Math.min(2000, Math.max(50, +v('cs-radius') || 400)), lat:fPos ? +fPos.lat.toFixed(6) : null, lng:fPos ? +fPos.lng.toFixed(6) : null, point_source:fPos ? fPos.source : 'none', created_by:(window._estUser && _estUser.username) || 'admin' };
    if (!row.case_date || !row.disease || !row.district || !row.locality){ alert('Date, disease, district and locality are required.'); return; }
    const team = v('cs-team'); const due = new Date(Date.now() + H48).toISOString();
    const task = { task:'Survey around case, within 48 h', assigned_to:team || null, district:row.district, locality:row.locality, due_at:due, status:'pending', created_by:row.created_by };
    try{
      const ins = await rest('cases', { method:'POST', body:JSON.stringify([row]) }); const id = ins && ins[0] && ins[0].id; if (!id) throw new Error('no id');
      await rest('response_tasks', { method:'POST', body:JSON.stringify([Object.assign({ case_id:id }, task)]), prefer:'return=minimal' });
    }catch(e){
      const lc = localGet('est3_cases'), lt = localGet('est3_tasks'); const id = 'local-' + Date.now();
      lc.unshift(Object.assign({ id, created_at:new Date().toISOString() }, row)); lt.unshift(Object.assign({ id:'local-t-' + Date.now(), case_id:id, created_at:new Date().toISOString() }, task)); localSet('est3_cases', lc); localSet('est3_tasks', lt);
      if (!tablesOk) notice(sqlNotice); else notice('Cloud save failed (' + esc(e.message) + ') — the case is kept in this browser and will be pushed on the next load.');
    }
    estCaseForm(false); ['cs-locality','cs-address','cs-ref','cs-team','cs-name','cs-phone'].forEach(id => { const el = $('#' + id); if (el){ el.value = ''; delete el.dataset.auto; } }); fPos = null;
    await estLoadCases(); estRenderCases();
  };
  window.estCaseTeam = function(el){ el.dataset.auto = '0'; };
  window.estTaskDone = async function(taskId){
    const t = tasks.find(x => String(x.id) === String(taskId)); if (!t) return;
    const by = prompt('Mark the response as done without a linked survey. Done by (team / name):', t.assigned_to || ''); if (by === null) return;
    const patch = { status:'done', done_by:by || ((window._estUser && _estUser.username) || 'admin'), done_at:new Date().toISOString() };
    try{ if (String(t.id).startsWith('local-')) throw new Error('local'); await rest('response_tasks?id=eq.' + encodeURIComponent(t.id), { method:'PATCH', body:JSON.stringify(patch), prefer:'return=minimal' }); }
    catch(e){ const lt = localGet('est3_tasks'); lt.forEach(x => { if (String(x.id) === String(t.id)) Object.assign(x, patch); }); localSet('est3_tasks', lt); }
    await estLoadCases(); estRenderCases();
  };
  window.estCaseDelete = async function(id){
    const c = cases.find(x => String(x.id) === String(id)); if (!c || !confirm(`Delete the ${DISEASES[c.disease] || c.disease} case at ${c.locality} (${fmtD(c.case_date)}) and its task?`)) return;
    try{ if (String(id).startsWith('local-')) throw new Error('local'); await rest('cases?id=eq.' + encodeURIComponent(id), { method:'DELETE', prefer:'return=minimal' }); }
    catch(e){ localSet('est3_cases', localGet('est3_cases').filter(x => String(x.id) !== String(id))); localSet('est3_tasks', localGet('est3_tasks').filter(x => String(x.case_id) !== String(id))); }
    await estLoadCases(); estRenderCases();
  };

  /* ── page ── */
  window.estRenderCases = function(){
    const tb = document.querySelector('#cs-table tbody'); if (!tb) return;
    if (!loadedOnce){ estLoadCases(); return; }
    const now = new Date(); const since = new Date(now - 12 * 7 * DAY);
    const recent = cases.filter(c => new Date(c.case_date + 'T00:00:00') >= since);
    const n = { pending:0, done:0, overdue:0, cancelled:0 }; cases.forEach(c => n[statusOf(c)]++);
    const closed = tasks.filter(t => t.status === 'done'); const in48 = closed.filter(t => t.done_at && new Date(t.done_at) <= new Date(t.due_at)).length;
    const due = tasks.filter(t => t.status !== 'cancelled' && (t.status === 'done' || new Date(t.due_at) < now)).length; // tasks whose 48 h have run out or that were closed
    const pct = due ? Math.round(in48 / due * 100) : null;
    const kp = $('#cs-kpis'); if (kp) kp.innerHTML = [['Cases, 12 weeks', recent.length, Object.keys(DISEASES).map(k => { const m = recent.filter(c => c.disease === k).length; return m ? m + ' ' + DISEASES[k].toLowerCase() : ''; }).filter(Boolean).join(' · ') || 'none entered', 'var(--e-head)'],
      ['Response pending', n.pending, 'within the 48 h window', ST.pending.c], ['Overdue', n.overdue, 'past 48 h, no survey yet', n.overdue ? ST.overdue.c : 'var(--e-head)'], ['Responded in 48 h', pct == null ? '—' : pct + '%', `${in48} of ${due} task${due === 1 ? '' : 's'} with the window run out`, pct == null ? 'var(--e-head)' : pct >= 80 ? ST.done.c : pct >= 50 ? ST.pending.c : ST.overdue.c]]
      .map(([l, v, s, c]) => `<div class="ecard ecard-p ekpi"><div class="ekpi-lab">${l}</div><div class="ekpi-val" style="color:${c}">${v}</div><div class="ekpi-sub">${s}</div></div>`).join('');
    // cases per week by disease (last 12 weeks, Monday weeks)
    const mon = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
    const weeks = []; for (let w = mon(new Date(now - 11 * 7 * DAY)); w <= now; w = new Date(w.getTime() + 7 * DAY)) weeks.push(iso(w));
    const labels = weeks.map(k => new Date(k + 'T00:00:00').toLocaleDateString('en-IN', { day:'numeric', month:'short' }));
    const col = { dengue:'#ea4d4d', chikungunya:'#8e44ad', malaria:'#ffa21d', filaria:'#1565c0', je:'#3dc7be', other:'#6b7280' };
    const series = Object.keys(DISEASES).map(k => ({ name:DISEASES[k], color:col[k], type:'bar', values:weeks.map(w => { const m = recent.filter(c => c.disease === k && iso(mon(new Date(c.case_date + 'T00:00:00'))) === w).length; return m || null; }) })).filter(s => s.values.some(v => v));
    const ch = $('#cs-chart'); if (ch) ch.innerHTML = series.length && V3().chart ? V3().chart({ labels, series, label:'Cases per week', height:200, minMax:3 }) : '<div class="esub">No cases in the last 12 weeks.</div>';
    const rp = $('#cs-resp'); if (rp) rp.innerHTML = V3().hbars ? V3().hbars([['done', 'Responded in 48 h', ST.done.c, in48], ['late', 'Responded late', ST.pending.c, closed.length - in48], ['overdue', 'Overdue, no survey', ST.overdue.c, n.overdue], ['pending', 'Pending, in window', '#b8bec9', n.pending]].map(([k, l, c, v]) => ({ label:l, v, text:String(v), color:c })), { labelW:150, minMax:1 }) + '<div class="esub" style="margin-top:8px">A task counts as responded when its larval survey was saved in the field app (or marked done here) before the 48 h ran out.</div>' : '';
    tb.innerHTML = cases.length ? cases.map(c => { const s = statusOf(c), t = taskOf(c), ba = beforeAfter(c); const ix = (b, a, k) => `<td class="num" style="white-space:nowrap">${b ? f1(b[k]) : '—'} → ${a ? f1(a[k]) : '—'}</td>`;
      return `<tr><td style="white-space:nowrap">${fmtD(c.case_date)}</td><td><span class="pl" style="background:${col[c.disease] || col.other}22;color:${col[c.disease] || col.other}">${esc(DISEASES[c.disease] || c.disease)}</span>${c.case_ref ? `<div class="esub" style="font-size:11px">ref ${esc(c.case_ref)}</div>` : ''}</td><td><div class="strong">${esc(c.locality)}</div><div class="esub" style="font-size:11.5px">${esc(c.district)}${c.address ? ' · ' + esc(c.address) : ''}${c.source ? ' · ' + esc(SOURCES[c.source] || c.source) : ''}</div></td><td><span class="pl ${ST[s].cls}">${ST[s].t}</span><div class="esub" style="font-size:11px">${c.point_source === 'house' ? 'point: case house' : c.point_source === 'map' ? 'point: map' : c.point_source === 'none' ? 'no point yet' : 'point: locality centre'} · ${c.radius_m || 400} m</div></td><td style="white-space:nowrap">${t ? fmtDT(t.due_at) : '—'}</td><td>${t && t.assigned_to ? esc(t.assigned_to) : '<span class="esub">unassigned</span>'}</td><td>${t && t.status === 'done' ? `<div>${fmtDT(t.done_at)}</div><div class="esub" style="font-size:11px">${t.survey_id ? 'survey ' + esc(String(t.survey_id).slice(-6)) : 'marked done'}${t.done_by ? ' · ' + esc(t.done_by) : ''}</div>` : '—'}</td><td>${(() => { const sv = t && t.survey_id ? (window._estV3 && _estV3.larvalRecs ? _estV3.larvalRecs() : []).find(r => String(r.s.id) === String(t.survey_id)) : null; if (!sv && !c.action_taken) return t && t.survey_id ? '<span class="esub">survey not loaded</span>' : '—'; const A = { source_reduction:'Source reduction', larvicide:'Larvicide', fogging:'Fogging requested', health_education:'Health education', referred:'Referred', none_needed:'No action needed' }; const acts = String(c.action_taken || (sv && sv.s.caseAction) || '').split(',').filter(Boolean).map(k => A[k] || k); return `${acts.length ? esc(acts.join(', ')) : '<span class="esub">not recorded yet</span>'}${c.action_notes ? `<div class="esub" style="font-size:11px">${esc(c.action_notes)}</div>` : ''}<div class="esub" style="font-size:11px">${sv ? sv.hEx + ' houses · ' + sv.hPos + ' positive · ' + sv.tCont + ' containers' : ''}${c.action_at ? (sv ? ' · ' : '') + fmtDT(c.action_at) : ''}</div>`; })()}</td><td>${c.patient_name || c.phone ? `<div class="strong">${esc(c.patient_name || '—')}</div><div class="esub" style="font-size:11px">${esc(c.phone || '')}</div>` : '<span class="esub">not yet</span>'}</td>${ix(ba.b, ba.a, 'HI')}${ix(ba.b, ba.a, 'CI')}${ix(ba.b, ba.a, 'BI')}<td style="white-space:nowrap">${t && t.status === 'pending' || s === 'overdue' ? `<button class="ebtn ebtn-sm" onclick="estTaskDone(EST.dec('${enc(t.id)}'))">Mark done</button> ` : ''}<button class="ebtn ebtn-sm" onclick="estCaseDelete(EST.dec('${enc(c.id)}'))">Delete</button></td></tr>`; }).join('')
      : '<tr><td colspan="13" class="esub" style="padding:18px 12px">No cases entered yet. Use "Case entry" above.</td></tr>';
    const cnt = $('#cs-count'); if (cnt) cnt.textContent = cases.length + ' case' + (cases.length === 1 ? '' : 's');
    const ac = $('#cs-actions'); if (ac){ const A = { source_reduction:'Source reduction', larvicide:'Larvicide', fogging:'Fogging requested', health_education:'Health education', referred:'Referred', none_needed:'No action needed' }; const by = {}; let withAct = 0; cases.forEach(cs => { const acts = String(cs.action_taken || '').split(',').filter(Boolean); if (acts.length) withAct++; acts.forEach(k => by[k] = (by[k] || 0) + 1); }); ac.innerHTML = `<h2 class="eh2" style="margin:0 0 4px">Actions taken</h2><div class="esub" style="margin-bottom:8px">${withAct} of ${cases.length} cases have an action recorded by the field worker</div>${Object.keys(by).length && V3H() ? V3H()([...Object.keys(A)].filter(k => by[k]).map(k => ({ label:A[k], v:by[k], text:String(by[k]), color:'var(--e-acc)' })), { labelW:160, minMax:1 }) : '<div class="esub">None recorded yet.</div>'}`; }
  };
  document.addEventListener('DOMContentLoaded', () => { estLoadCases(); });
  document.addEventListener('est:signedin', () => { setTimeout(estLoadCases, 1500); });
})();
