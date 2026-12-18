/* EST v3 preview — review fixes on the dashboard side (no field-app changes):
   paged loading, indices recomputed from raw counts on load (pooled, 100-house BI rule,
   PI = houses with pupae, larvae per dip in one unit, Anopheles per man-hour), one threshold
   table for every output, locality aliases, data checks, edit validation and an audit trail
   for dashboard edits / deletes (tables in supabase-schema-v8-preview.sql). */
(function(){
  const $ = s => document.querySelector(s), esc = v => (window.EST ? EST.esc(v) : String(v == null ? '' : v));
  const DEF_T = { HI:{mod:1,high:10}, CI:{mod:1,high:10}, BI:{mod:1,high:50}, PI:{mod:1,high:5}, PMHD:{mod:1,high:5}, LD:{mod:1,high:5} };
  // one threshold table for everything, including the live risk card / PDF / Excel code (patched by build.mjs to read _estT)
  Object.defineProperty(window, '_estT', { get(){ return Object.assign({}, DEF_T, (window.EST && EST.thresholds) || {}); } });

  /* ── paged loading: never drop rows past the API cap ── */
  window._estRowCounts = {};
  window._estPagedFetch = async function(table, query){
    const PAGE = 1000, rows = []; let from = 0, total = null, status = 200, partial = false;
    // a stable page order needs a unique tiebreak: created_at alone can repeat
    const q = /order=created_at\.desc(?=&|$)/.test(query) ? query.replace(/order=created_at\.desc(?=&|$)/, 'order=created_at.desc,id.desc') : query;
    while (true){
      const r = await fetch(SB_URL + '/rest/v1/' + table + '?' + q, { headers: Object.assign({}, sbH(), { 'Range-Unit':'items', 'Range': from + '-' + (from + PAGE - 1), 'Prefer':'count=exact' }) });
      status = r.status;
      if (!r.ok && r.status !== 206){ if (!rows.length){ const txt = await r.text().catch(() => ''); return { ok:false, status:r.status, json:async () => [], text:async () => txt }; } partial = true; break; }
      const page = await r.json(); rows.push(...page);
      const cr = r.headers.get('content-range'); const m = cr && /\/(\d+|\*)$/.exec(cr); if (m && m[1] !== '*') total = +m[1];
      if (page.length < PAGE || (total != null && rows.length >= total)) break;
      from += PAGE; if (from > 200000) break;
    }
    if (total != null && rows.length < total) partial = true;
    window._estRowCounts[table] = { loaded:rows.length, total:total == null ? rows.length : total, partial };
    return { ok:true, status, json:async () => rows, text:async () => '' };
  };

  /* ── indices recomputed from raw counts when records are loaded ── */
  const num = v => { const n = parseFloat(v); return isNaN(n) ? 0 : n; };
  window._estFixRecord = function(s){
    try{
      if (s.appType === 'adult' || s.totalManHours != null || s.speciesBreakdown){
        const mh = num(s.totalManHours), tot = num(s.totalMosq), cx = num(s.totCulex);
        const an = (s.speciesBreakdown || []).filter(x => (x.genus || '').toUpperCase() === 'ANOPHELES').reduce((a, x) => a + num(x.indoor) + num(x.outdoor), 0);
        const nc = s.totNonCulex != null ? num(s.totNonCulex) : Math.max(0, tot - cx); if (mh > 0){ s.MHD = (nc / mh).toFixed(2); s.PMHD_AN = (an / mh).toFixed(2); s.TMHD = (cx / mh * 10).toFixed(2); } else { s.MHD = '—'; s.PMHD_AN = '—'; } // PMHD (MHD) = non-Culex per man-hour; TMHD = Culex per 10 man-hours
        s._anoph = an; s._idxFixed = true; return s;
      }
      const houses = s.houses || [];
      const hEx = num(s.housesExamined) || houses.length, hPos = houses.length ? houses.filter(h => h.housePositive || num(h.positive) > 0).length : num(s.housePositive);
      const tC = num(s.totalContainers) || houses.reduce((a, h) => a + num(h.containers), 0), tP = num(s.totalPositive) || houses.reduce((a, h) => a + num(h.positive), 0);
      s.HI = hEx ? (hPos / hEx * 100).toFixed(1) + '%' : '—';
      s.CI = tC ? (tP / tC * 100).toFixed(1) + '%' : '—';
      s.BI = hEx >= 100 ? (tP / hEx * 100).toFixed(1) : '—'; // BI needs 100 houses
      if (houses.length){ const pupH = houses.filter(h => num(h.pupal) > 0 || (h.contDetails || []).some(c => num(c.pupae) > 0)).length; s.PI = hEx ? (pupH / hEx * 100).toFixed(1) + '%' : '—'; s._pupalHouses = pupH; s._piDef = 'houses with pupae'; }
      else { const pc = num(s.totalPupalContainers); s.PI = hEx ? (pc / hEx * 100).toFixed(1) + '%' : '—'; s._piDef = 'pupal-positive containers per 100 houses (manual entry)'; }
      const dips = (s.dipSites && s.dipSites.length) ? s.dipSites : houses.filter(h => num(h.dips) > 0);
      const nd = dips.length ? dips.reduce((a, x) => a + num(x.dips), 0) : num(s.totalDips), nl = dips.length ? dips.reduce((a, x) => a + num(x.larvae), 0) : num(s.totalLarvae), np = dips.length ? dips.reduce((a, x) => a + num(x.pupae), 0) : num(s.totalPupae);
      s.LD = nd ? (nl / nd).toFixed(2) : '—'; s.PD = nd ? (np / nd).toFixed(2) : '—'; s.IMD = nd ? ((nl + np) / nd).toFixed(2) : '—'; s._ldUnit = 'per dip';
      s._hEx = hEx; s._hPos = hPos; s._tC = tC; s._tP = tP; s._idxFixed = true;
    }catch(e){}
    return s;
  };

  /* ── locality aliases (Admin → Localities): applied to every record as it loads ── */
  let aliases = {}; // key district|alias(lower) -> canonical
  const lkey = (d, l) => (d || '').trim().toLowerCase() + '|' + (l || '').trim().toLowerCase().replace(/\s+/g, ' ');
  window._estNormLoc = function(loc, district){ const k = lkey(district, loc); return aliases[k] || loc; };
  async function loadAliases(){
    try{ aliases = JSON.parse(localStorage.getItem('est3_loc_aliases') || '{}'); }catch(e){}
    try{ const r = await fetch(SB_URL + '/rest/v1/locality_aliases?select=district,alias,canonical', { headers:sbH() }); if (r.ok){ const rows = await r.json(); aliases = {}; rows.forEach(x => aliases[lkey(x.district, x.alias)] = x.canonical); localStorage.setItem('est3_loc_aliases', JSON.stringify(aliases)); } }catch(e){}
  }
  window.estRenderLocalities = function(){
    const tb = $('#loc-table tbody'); if (!tb) return;
    const all = [].concat(allLarval, allManualLarval, allAdult, allManualAdult);
    const groups = {}; all.forEach(s => { const d = _sDist(s), raw = (s._locRaw || s.location || '').trim(); if (!raw) return; const g = groups[lkey(d, raw)] = groups[lkey(d, raw)] || { district:d, names:{}, n:0 }; g.n++; g.names[raw] = (g.names[raw] || 0) + 1; });
    const q = (($('#loc-q') || {}).value || '').trim().toLowerCase();
    const rows = Object.values(groups).filter(g => !q || Object.keys(g.names).some(n => n.toLowerCase().includes(q))).sort((a, b) => a.district.localeCompare(b.district) || Object.keys(a.names)[0].localeCompare(Object.keys(b.names)[0]));
    const multi = rows.filter(g => Object.keys(g.names).length > 1);
    const sum = $('#loc-summary'); if (sum) sum.innerHTML = `${rows.length} localities · <span class="pl ${multi.length ? 'pl-warn' : 'pl-ok'}">${multi.length} spelt more than one way</span> · ${Object.keys(aliases).length} merges saved`;
    tb.innerHTML = rows.slice(0, 400).map(g => { const names = Object.entries(g.names).sort((a, b) => b[1] - a[1]); const canon = aliases[lkey(g.district, names[0][0])] || names[0][0]; return `<tr><td>${esc(g.district)}</td><td><div class="strong">${esc(canon)}</div>${names.length > 1 ? `<div class="esub" style="font-size:11.5px">also: ${names.slice(1).map(([n, c]) => esc(n) + ' (' + c + ')').join(', ')}</div>` : ''}</td><td class="num">${g.n}</td><td><input class="ein" style="height:30px;font-size:12px;width:220px" list="loc-canon-list" placeholder="merge into…" data-d="${esc(g.district)}" data-names="${esc(names.map(x => x[0]).join('\u0001'))}" onchange="estLocMerge(this)"></td></tr>`; }).join('') || '<tr><td colspan="4" class="esub" style="padding:16px">No localities loaded.</td></tr>';
    const dl = $('#loc-canon-list'); if (dl) dl.innerHTML = [...new Set(Object.values(groups).map(g => aliases[lkey(g.district, Object.keys(g.names)[0])] || Object.keys(g.names)[0]))].sort().map(n => `<option value="${esc(n)}">`).join('');
  };
  window.estLocMerge = async function(inp){
    const canonical = inp.value.trim(); if (!canonical) return; const d = inp.dataset.d, names = inp.dataset.names.split('\u0001');
    const rows = names.filter(n => n !== canonical).map(alias => ({ district:d, alias, canonical, created_by:(window._estUser && _estUser.username) || 'admin' }));
    rows.forEach(r => aliases[lkey(r.district, r.alias)] = r.canonical); localStorage.setItem('est3_loc_aliases', JSON.stringify(aliases));
    try{ await fetch(SB_URL + '/rest/v1/locality_aliases?on_conflict=district,alias', { method:'POST', headers:Object.assign({}, sbH(), { 'Prefer':'resolution=merge-duplicates,return=minimal' }), body:JSON.stringify(rows) }); }catch(e){}
    [].concat(allLarval, allManualLarval, allAdult, allManualAdult).forEach(s => { if (!s._locRaw) s._locRaw = s.location; const c = aliases[lkey(_sDist(s), s._locRaw)]; if (c) s.location = c; });
    try{ populateFilters(); updateStats(); }catch(e){} estRenderLocalities();
  };

  /* ── data checks on the overview ── */
  window.estRenderChecks = function(){
    const el = $('#ov-checks'); if (!el) return;
    const L = [].concat(allLarval, allManualLarval), A = [].concat(allAdult, allManualAdult), all = L.concat(A);
    const undated = all.filter(s => !_parseSDate(s.date));
    const badCont = L.filter(s => (s._tP || 0) > (s._tC || 0) || (s._hPos || 0) > (s._hEx || 0));
    const seen = {}, dup = []; L.forEach(s => { const k = _sDist(s) + '|' + (s.location || '').trim().toLowerCase() + '|' + (_parseSDate(s.date) ? _parseSDate(s.date).toDateString() : s.date); const manual = allManualLarval.includes(s); if (!seen[k]) seen[k] = { field:0, manual:0, s }; seen[k][manual ? 'manual' : 'field']++; }); Object.values(seen).forEach(v => { if (v.field && v.manual) dup.push(v); });
    const noGps = L.concat(A).filter(s => !(+s.lat && +s.lng) && !(s.houses || []).some(h => +h.lat && +h.lng));
    const prov = L.filter(s => (s._hEx || 0) > 0 && (s._hEx || 0) < 100);
    const empty = L.filter(s => !(s._hEx || 0)).concat(A.filter(s => !num(s.totalManHours)));
    const rc = window._estRowCounts || {}; const tables = Object.keys(rc); const loaded = tables.reduce((a, t) => a + rc[t].loaded, 0), total = tables.reduce((a, t) => a + rc[t].total, 0);
    const item = (n, lab, cls, detail) => `<div class="ecard" style="padding:10px 14px;display:flex;align-items:center;gap:10px"><span class="pl ${n ? cls : 'pl-ok'}" style="min-width:34px;justify-content:center">${n}</span><div style="min-width:0"><div style="font-size:13px;color:var(--e-head)">${lab}</div>${detail ? `<div class="esub" style="font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${detail}</div>` : ''}</div></div>`;
    const list = arr => arr.slice(0, 4).map(s => esc((s.location || '?') + ' ' + (s.date || ''))).join(' · ') + (arr.length > 4 ? ' · …' : '');
    el.innerHTML = `<div class="ekicker" style="margin:0 0 8px">Data checks</div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px">
      ${item(total ? loaded.toLocaleString() : '—', 'Rows loaded from the database', 'pl-ok', total ? (loaded === total ? 'all ' + total.toLocaleString() + ' rows, loaded in pages' : 'of ' + total.toLocaleString()) : 'count not reported')}
      ${item(undated.length, 'Surveys with an unreadable date', 'pl-err', undated.length ? 'left out of every period until fixed · ' + list(undated) : '')}
      ${item(dup.length, 'Probable duplicates (field survey and manual entry, same place and day)', 'pl-warn', dup.length ? list(dup.map(v => v.s)) : '')}
      ${item(badCont.length, 'Positive counts above examined counts', 'pl-err', badCont.length ? list(badCont) : '')}
      ${item(empty.length, 'Surveys with no houses or no man-hours', 'pl-warn', empty.length ? list(empty) : '')}
      ${item(prov.length, 'Larval surveys under 100 houses (no BI)', 'pl-grey', '')}
      ${item(noGps.length, 'Surveys without any GPS point', 'pl-grey', noGps.length ? 'mostly manual entries' : '')}
    </div>`;
  };

  /* ── dashboard edits: validation + consistent indices; audit trail for edits and deletes ── */
  const _mb = window._meBuildUpdated;
  if (typeof _mb === 'function') window._meBuildUpdated = function(s, mod){
    const u = _mb.apply(this, arguments);
    const problems = [];
    if (mod === 'adult'){ if (!(u.totalManHours > 0)) problems.push('man-hours must be above 0'); if (u.housePositive > u.housesExamined) problems.push('positive houses exceed houses examined'); const mh = num(u.totalManHours); u.MHD = mh ? (num(u.totalMosq) / mh).toFixed(2) : '—'; u.TMHD = mh ? (num(u.totCulex) / mh * 10).toFixed(2) : '—'; }
    else { if (u.housePositive > u.housesExamined) problems.push('positive houses exceed houses examined'); if (u.housePositive > 0 && !(u.housesExamined > 0)) problems.push('positive houses given but houses examined is 0'); if (u.totalPositive > u.totalContainers) problems.push('positive containers exceed containers examined'); if (u.totalPupalContainers > u.totalPositive) problems.push('pupal-positive containers exceed positive containers'); if (u.totalPupae + u.totalLarvae > 0 && !(u.totalDips > 0)) problems.push('larvae or pupae entered with zero dips');
      const hEx = num(u.housesExamined), tC = num(u.totalContainers); u.HI = hEx ? (num(u.housePositive) / hEx * 100).toFixed(1) : '0'; u.CI = tC ? (num(u.totalPositive) / tC * 100).toFixed(1) : '0'; u.BI = hEx >= 100 ? (num(u.totalPositive) / hEx * 100).toFixed(1) : '—'; u.PI = hEx ? (num(u.totalPupalContainers) / hEx * 100).toFixed(1) : '0'; u.LD = u.totalDips ? (num(u.totalLarvae) / u.totalDips).toFixed(2) : '0'; u.PD = u.totalDips ? (num(u.totalPupae) / u.totalDips).toFixed(2) : '0'; }
    const d = _parseSDate(u.date); if (!d) problems.push('date is not readable (use DD-MM-YYYY)'); else if (d > new Date()) problems.push('date is in the future'); else if (d < new Date(2000, 0, 1)) problems.push('date is before 2000 — check the year');
    if (problems.length){ alert('Not saved:\n• ' + problems.join('\n• ')); throw new Error('validation: ' + problems.join('; ')); }
    u._editedBy = (window._estUser && _estUser.username) || 'admin'; u._editedAt = new Date().toISOString();
    return u;
  };
  async function audit(action, table, localId, before, after){
    const row = { action, table_name:table, local_id:String(localId), before:before || null, after:after || null, actor:(window._estUser && _estUser.username) || 'admin', at:new Date().toISOString() };
    try{ const r = await fetch(SB_URL + '/rest/v1/audit_log', { method:'POST', headers:Object.assign({}, sbH(), { 'Prefer':'return=minimal' }), body:JSON.stringify([row]) }); if (r.status === 401 || r.status === 403 || r.status === 404) return; /* schema v10: the database writes the audit row itself */ if (!r.ok) throw new Error(r.status); }
    catch(e){ try{ const q = JSON.parse(localStorage.getItem('est3_audit_queue') || '[]'); q.push(row); localStorage.setItem('est3_audit_queue', JSON.stringify(q.slice(-200))); }catch(e2){} }
  }
  async function fetchRow(table, localId){ try{ const r = await fetch(SB_URL + '/rest/v1/' + table + '?local_id=eq.' + encodeURIComponent(String(localId)) + '&select=username,data,survey_date,location,zone,district', { headers:sbH() }); if (r.ok){ const a = await r.json(); return a[0] || null; } }catch(e){} return null; }
  const _up = window.sbUpsertRow, _del = window.sbDeleteRow;
  if (typeof _up === 'function') window.sbUpsertRow = async function(mod, manual, row){ let before = null; try{ before = await fetchRow(_sbTableFor(mod, manual), row.id); }catch(e){} const ok = await _up.apply(this, arguments); if (ok) audit(before ? 'edit' : 'insert', _sbTableFor(mod, manual), row.id, before && before.data, row); return ok; };
  if (typeof _del === 'function') window.sbDeleteRow = async function(mod, manual, localId){ let before = null; try{ before = await fetchRow(_sbTableFor(mod, manual), localId); }catch(e){} const ok = await _del.apply(this, arguments); if (ok) audit('delete', _sbTableFor(mod, manual), localId, before && before.data, null); return ok; };
  window.estRenderAudit = async function(){
    const tb = $('#audit-table tbody'); if (!tb) return; let rows = [];
    try{ const r = await fetch(SB_URL + '/rest/v1/audit_log?select=*&order=at.desc&limit=200', { headers:sbH() }); if (r.ok) rows = await r.json(); else throw new Error(r.status); const n = $('#audit-notice'); if (n) n.innerHTML = ''; }
    catch(e){ rows = JSON.parse(localStorage.getItem('est3_audit_queue') || '[]').reverse(); const n = $('#audit-notice'); if (n) n.innerHTML = '<div class="ecard" style="padding:12px 16px;font-size:13px;color:var(--e-warn);background:var(--e-warn-soft);border-color:transparent">Table <b>audit_log</b> not found — run <b>supabase-schema-v8-preview.sql</b> once. Until then entries are kept on this browser only.</div>'; }
    tb.innerHTML = rows.length ? rows.map(r => { const b = r.before || {}, a = r.after || {}; const what = r.action === 'delete' ? `deleted ${esc(b.location || '')} ${esc(b.date || '')}` : r.action === 'insert' ? `added ${esc(a.location || '')} ${esc(a.date || '')}` : `edited ${esc(a.location || b.location || '')} ${esc(a.date || b.date || '')}`; const diff = r.action === 'edit' ? ['date','location','district','zone','housesExamined','housePositive','totalContainers','totalPositive','totalPupalContainers','totalManHours','totCulex','totNonCulex','collectors'].filter(k => String(b[k] ?? '') !== String(a[k] ?? '')).map(k => `${k}: ${esc(b[k] ?? '—')} → ${esc(a[k] ?? '—')}`).join(' · ') : ''; return `<tr><td style="white-space:nowrap;vertical-align:top">${esc(new Date(r.at).toLocaleString('en-IN'))}</td><td style="white-space:nowrap;vertical-align:top" class="strong">${esc(r.actor)}</td><td style="vertical-align:top">${pillFor(r.action)}</td><td style="vertical-align:top">${esc(r.table_name)} · ${what}</td><td class="esub" style="font-size:11.5px;vertical-align:top;white-space:normal">${diff}</td></tr>`; }).join('') : '<tr><td colspan="5" class="esub" style="padding:16px">No edits or deletions recorded yet.</td></tr>';
  };
  const pillFor = a => window.EST ? EST.pill(a === 'delete' ? 'high' : a === 'edit' ? 'moderate' : 'low', a) : a;

  /* ── a manual summary entered for the same place and day as a field survey is a duplicate: the field survey is the record of truth ── */
  window._estMarkDups = function(){
    const key = s => _sDist(s) + '|' + (s.location || '').trim().toLowerCase().replace(/\s+/g, ' ') + '|' + (_parseSDate(s.date) ? _parseSDate(s.date).toDateString() : String(s.date || ''));
    const fieldL = new Set(allLarval.map(key)), fieldA = new Set(allAdult.map(key));
    let n = 0; allManualLarval.forEach(s => { s._dupOfField = fieldL.has(key(s)); if (s._dupOfField) n++; }); allManualAdult.forEach(s => { s._dupOfField = fieldA.has(key(s)); if (s._dupOfField) n++; });
    window._estDupCount = n; return n;
  };
  /* ── wiring ── */
  const _us = window.updateStats;
  if (typeof _us === 'function') window.updateStats = function(){ try{ _estMarkDups(); }catch(e){} const r = _us.apply(this, arguments); try{ estRenderChecks(); }catch(e){} return r; };
  document.addEventListener('DOMContentLoaded', () => { loadAliases(); });
  document.addEventListener('est:signedin', () => { loadAliases(); });
})();
