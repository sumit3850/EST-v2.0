/* EST v3 preview — vector sections and the outbreak early-warning score.
   Vector sections: Aedes (dengue / chikungunya), Anopheles (malaria), Culex (filaria / JE), Other.
   Early warning: every house / dip-site GPS point is binned into a fixed ~200 m metric grid cell
   (points worse than 30 m are left out and counted), scored 0–100 per cell and per vector:
     positivity (last 4 weeks, shrunk toward the district rate — empirical Bayes), trend (last 4 vs
     prior 4 weeks as a rate difference with a 95% CI), reported cases of the vector's diseases
     within 21 days (distance-weighted), rainfall 1–3 weeks before (Open-Meteo; dropped and the
     weights renormalised when missing). Weights live in CFG below with their reasons.
   Reads survey data through window._estV3 (dash-v3.js) and cases through window._estCases. */
(function(){
  const $ = s => document.querySelector(s), esc = v => (window.EST ? EST.esc(v) : String(v == null ? '' : v)), enc = v => encodeURIComponent(String(v == null ? '' : v)).replace(/'/g, '%27');
  const V = () => window._estV3 || {}, DAY = 864e5, today = () => new Date();
  const f1 = v => v == null || isNaN(v) ? '—' : (+v).toFixed(1), f2 = v => v == null || isNaN(v) ? '—' : (+v).toFixed(2), pct = v => v == null ? '—' : (v * 100).toFixed(1) + '%';
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const monday = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
  const distM = (la1, ln1, la2, ln2) => { const R = 6371000, p = Math.PI / 180, a = Math.sin((la2 - la1) * p / 2) ** 2 + Math.cos(la1 * p) * Math.cos(la2 * p) * Math.sin((ln2 - ln1) * p / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(a)); };
  const locKey = (loc, dist) => String(loc || 'Unknown').trim().toLowerCase().replace(/\s+/g, ' ') + '|' + dist;

  /* ═══ configuration — one place, with the reason for each number ═══ */
  const CFG = {
    cellM: 200,          // grid cell ~200 m: about one survey stretch of houses, stable across surveys (metric grid, not locality names)
    maxAccM: 30,         // points with a GPS accuracy worse than 30 m are left out of the grid (one cell is 200 m; worse fixes land in the wrong cell)
    windowDays: 28,      // "current" = last 4 weeks; "prior" = the 4 weeks before (Aedes immature cycle is 1–2 weeks, so 4 weeks smooths single surveys)
    priorStrength: 20,   // empirical Bayes: the district rate counts as 20 pseudo-houses, so a cell with 3 of 4 positive cannot spike to 75%
    minN: 10,            // no Alert for cells under 10 points unless cases are nearby (too few houses to call an outbreak)
    weights: {           // sum to 1 for the usual case; renormalised over the parts that have data
      positivity: 0.45,  // the direct measure of vector breeding now
      trend:      0.15,  // rising positivity is an early signal but noisy, so it carries less
      cases:      0.25,  // a reported case nearby is the strongest single reason to act
      rain:       0.15   // rain 1–3 weeks earlier raises breeding; a driver, not an observation
    },
    pHigh: { aedes: 0.10, anopheles: 0.30, culex: 0.30 },  // positivity at which the positivity part saturates: Aedes = HI high threshold (10 % of houses), dipping = 30 % of sites positive
    caseDays: 21, caseRadiusM: 1000, caseSaturate: 2,       // cases of the last 21 days (two incubation periods) within 1 km, weight falling linearly with distance; two nearby cases saturate the part
    rainLagWeeks: [1, 2, 3], rainSaturateMm: 150,          // mean weekly rainfall over the 1–3 weeks before; 150 mm/week (heavy monsoon week) saturates
    alert: 70, watch: 40,                                  // score levels
    TMHD: { mod: 20, high: 100 }                           // provisional Culex density levels (Culex per 10 man-hours) until the team sets its own
  };
  window._estEwsConfig = CFG;

  /* ═══ vector sections ═══ */
  const VEC = { aedes:{ label:'Aedes', sub:'dengue · chikungunya', diseases:['dengue','chikungunya'], risk:'dengue' }, anopheles:{ label:'Anopheles', sub:'malaria', diseases:['malaria'], risk:'malaria' }, culex:{ label:'Culex', sub:'filaria · JE', diseases:['filaria','je'], risk:'culex' }, other:{ label:'Other vectors', sub:'other genera', diseases:['other'], risk:null } };
  let vec = (() => { try{ return localStorage.getItem('est3_vec') || 'aedes'; }catch(e){ return 'aedes'; } })(); if (!VEC[vec]) vec = 'aedes';
  window._estVec = () => vec; window._estVecInfo = v => VEC[v || vec]; window._estVecOf = disease => Object.keys(VEC).find(k => VEC[k].diseases.includes(disease)) || 'other';
  window._estVecSeg = (fn, id) => `<div class="eseg" data-vecseg${id ? ' id="' + id + '"' : ''}>${Object.keys(VEC).map(k => `<button class="${k === vec ? 'on' : ''}" data-vec="${k}" onclick="estVec('${k}',this)" title="${VEC[k].sub}">${VEC[k].label}</button>`).join('')}</div>`;
  window.estVec = function(v, btn){ if (!VEC[v]) return; vec = v; try{ localStorage.setItem('est3_vec', v); }catch(e){}
    document.querySelectorAll('[data-vecseg] button').forEach(b => b.classList.toggle('on', b.dataset.vec === v));
    try{ if ($('#panel-overview.active') && window.estRenderHome) estRenderHome(); }catch(e){}
    try{ if ($('#panel-analytics.active') && window.estRenderAnalytics) estRenderAnalytics(); }catch(e){}
    try{ if ($('#panel-maps.active') && window.estRenderMaps) estRenderMaps(); }catch(e){}
    try{ if ($('#panel-fieldreport.active') && window.estRenderFieldReport) estRenderFieldReport(); }catch(e){} };
  document.addEventListener('DOMContentLoaded', () => { document.querySelectorAll('[data-vecseg]').forEach(el => { el.innerHTML = _estVecSeg().replace(/^<div[^>]*>|<\/div>$/g, ''); }); });

  /* ═══ grid ═══ */
  const LAT0 = 11.7, dLat = CFG.cellM / 111320, dLng = dLat / Math.cos(LAT0 * Math.PI / 180);
  const cellOf = (lat, lng) => Math.floor(lat / dLat) + ':' + Math.floor(lng / dLng);
  const cellBounds = key => { const [iy, ix] = key.split(':').map(Number); return { s:iy * dLat, n:(iy + 1) * dLat, w:ix * dLng, e:(ix + 1) * dLng, lat:(iy + .5) * dLat, lng:(ix + .5) * dLng }; };
  window._estCellOf = cellOf;

  // every GPS point of the vector with its result: Aedes = houses; Anopheles / Culex = dip sites (genus as recorded; old dips without a genus count for both)
  function points(v){
    const out = [], bad = { n:0 }; const L = V().larvalRecs ? V().larvalRecs() : [];
    L.forEach(r => { if (!r.d) return;
      if (v === 'aedes'){ if (r.manual) return; r.houses.forEach(h => { const la = +h.lat, ln = +h.lng; if (!la || !ln) return; const acc = +h.gpsAccuracy; if (acc && acc > CFG.maxAccM){ bad.n++; return; } out.push({ lat:la, lng:ln, pos:!!(h.housePositive || (+h.positive || 0) > 0 || (+h.pupal || 0) > 0), d:r.d, district:r.district, locality:r.locality, key:cellOf(la, ln), acc }); }); }
      else if (v === 'anopheles' || v === 'culex'){ (r.dipSites || []).forEach(x => { const la = +x.lat, ln = +x.lng; if (!la || !ln) return; const g = x.genus || 'mixed'; if (g !== 'mixed' && g !== v && g !== 'none') return; const acc = +x.gpsAccuracy; if (acc && acc > CFG.maxAccM){ bad.n++; return; } out.push({ lat:la, lng:ln, pos:(+x.larvae || 0) + (+x.pupae || 0) > 0 && g !== 'none', d:r.d, district:r.district, locality:r.locality, key:cellOf(la, ln), acc }); }); } });
    return { pts:out, bad:bad.n };
  }
  // master-list locality for a cell: nearest master point, else nearest locality centroid, else the most common name among its points
  function labelFor(b, cellPts){
    const master = (window._estMaster || []).filter(m => +m.lat && +m.lng); let best = null, bd = 1e12;
    master.forEach(m => { const d = distM(b.lat, b.lng, +m.lat, +m.lng); if (d < bd){ bd = d; best = { locality:m.name, district:m.district, src:'master', d }; } });
    if (best && bd <= 1500) return best;
    const locs = V().localities ? V().localities().filter(o => o.lat && o.lng) : []; locs.forEach(o => { const d = distM(b.lat, b.lng, o.lat, o.lng); if (d < bd){ bd = d; best = { locality:o.locality, district:o.district, src:'surveys', d }; } });
    if (best && bd <= 1500) return best;
    const by = {}; cellPts.forEach(p => { const k = p.locality + '|' + p.district; by[k] = (by[k] || 0) + 1; }); const top = Object.keys(by).sort((a, c) => by[c] - by[a])[0];
    return top ? { locality:top.split('|')[0], district:top.split('|')[1], src:'points', d:0 } : (best || { locality:'?', district:'', src:'none', d:0 });
  }
  const wilson = (k, n) => { if (!n) return [null, null]; const z = 1.96, p = k / n, den = 1 + z * z / n, c = (p + z * z / (2 * n)) / den, h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / den; return [Math.max(0, c - h), Math.min(1, c + h)]; };

  /* ═══ rainfall (Open-Meteo, no key): weekly mm per district station, cached a day ═══ */
  function stations(){ const by = {}; const add = (dist, la, ln) => { if (!dist || !la || !ln) return; const o = by[dist] = by[dist] || { district:dist, lat:0, lng:0, n:0 }; o.lat += la; o.lng += ln; o.n++; };
    (window._estMaster || []).forEach(m => add(m.district, +m.lat, +m.lng)); if (!Object.keys(by).length) (V().localities ? V().localities() : []).forEach(o => add(o.district, o.lat, o.lng));
    return Object.values(by).map(o => ({ district:o.district, lat:o.lat / o.n, lng:o.lng / o.n })); }
  const rainCache = {}; let rainPending = {};
  window._estRainWeekly = function(district){ // {weeks:{'YYYY-MM-DD':mm}, at, station} or null; starts a fetch when stale
    const k = 'est3_rain_' + district; let c = rainCache[district]; if (!c){ try{ c = JSON.parse(localStorage.getItem(k) || 'null'); }catch(e){ c = null; } if (c) rainCache[district] = c; }
    const stale = !c || Date.now() - (c.at || 0) > 86400e3 || c.failed;
    if (stale && !rainPending[district] && navigator.onLine){ rainPending[district] = true; fetchRain(district).then(r => { rainPending[district] = false; if (r){ rainCache[district] = r; try{ localStorage.setItem(k, JSON.stringify(r)); }catch(e){} try{ if ($('#panel-overview.active')) estRenderHome(); if ($('#panel-analytics.active')) estRenderAnalytics(); }catch(e){} } else { rainCache[district] = Object.assign({ at:Date.now(), failed:true, weeks:{} }, c || {}); } }); }
    return c && !c.failed && c.weeks && Object.keys(c.weeks).length ? c : null;
  };
  async function fetchRain(district){
    const st = stations().find(s => s.district === district); if (!st) return null;
    const end = new Date(), start = new Date(end - 130 * DAY); const daily = {};
    try{
      const a = await fetch(`https://archive-api.open-meteo.com/v1/archive?latitude=${st.lat.toFixed(4)}&longitude=${st.lng.toFixed(4)}&start_date=${iso(start)}&end_date=${iso(end)}&daily=precipitation_sum&timezone=Asia%2FKolkata`);
      if (a.ok){ const j = await a.json(); (j.daily && j.daily.time || []).forEach((t, i) => { const v = j.daily.precipitation_sum[i]; if (v != null) daily[t] = v; }); }
      const f = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${st.lat.toFixed(4)}&longitude=${st.lng.toFixed(4)}&daily=precipitation_sum&past_days=14&forecast_days=1&timezone=Asia%2FKolkata`);
      if (f.ok){ const j = await f.json(); (j.daily && j.daily.time || []).forEach((t, i) => { const v = j.daily.precipitation_sum[i]; if (v != null && daily[t] == null) daily[t] = v; }); }
    }catch(e){}
    if (!Object.keys(daily).length) return null;
    const weeks = {}; Object.keys(daily).forEach(t => { const w = iso(monday(new Date(t + 'T00:00:00'))); weeks[w] = (weeks[w] || 0) + daily[t]; });
    return { at:Date.now(), weeks, station:st, days:Object.keys(daily).length };
  }
  // mean weekly rainfall over the lag weeks before a date, or null when the data is missing
  function rainBefore(district, asOf){ const r = _estRainWeekly(district); if (!r) return null; const w0 = monday(asOf); const vals = CFG.rainLagWeeks.map(l => r.weeks[iso(new Date(w0 - l * 7 * DAY))]).filter(v => v != null); return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null; }
  window._estRainBefore = rainBefore;

  /* ═══ the score ═══ */
  const cache = {};
  window._estCellScores = function(v, dist, asOf){
    asOf = asOf || today(); const ck = v + '|' + dist + '|' + iso(asOf) + '|' + ((V().larvalRecs ? V().larvalRecs().length : 0)) + '|' + ((window._estCases || []).length);
    if (cache[ck]) return cache[ck];
    if (!CFG.pHigh[v]) return (cache[ck] = { cells:[], bad:0, note:'no score is defined for this section' });
    const { pts, bad } = points(v); const t1 = asOf, t0 = new Date(asOf - CFG.windowDays * DAY), tp = new Date(asOf - 2 * CFG.windowDays * DAY);
    const now = pts.filter(p => p.d > t0 && p.d <= t1 && (dist === 'all' || p.district === dist)), prev = pts.filter(p => p.d > tp && p.d <= t0 && (dist === 'all' || p.district === dist));
    const byD = {}; now.forEach(p => { const o = byD[p.district] = byD[p.district] || { n:0, k:0 }; o.n++; if (p.pos) o.k++; }); const byDp = {}; prev.forEach(p => { const o = byDp[p.district] = byDp[p.district] || { n:0, k:0 }; o.n++; if (p.pos) o.k++; });
    const cells = {}; now.forEach(p => { const c = cells[p.key] = cells[p.key] || { key:p.key, n:0, k:0, n0:0, k0:0, pts:[] }; c.n++; if (p.pos) c.k++; c.pts.push(p); }); prev.forEach(p => { const c = cells[p.key] = cells[p.key] || { key:p.key, n:0, k:0, n0:0, k0:0, pts:[] }; c.n0++; if (p.pos) c.k0++; if (!c.pts.length) c.pts.push(p); });
    const cases = (window._estCases || []).filter(c => VEC[v].diseases.includes(c.disease) && +c.lat && +c.lng && (dist === 'all' || c.district === dist)).filter(c => { const d = new Date(c.case_date + 'T00:00:00'); return !isNaN(d) && d <= asOf && asOf - d <= CFG.caseDays * DAY; });
    const out = Object.values(cells).map(c => {
      const b = cellBounds(c.key); const lab = labelFor(b, c.pts); const district = c.pts[0].district;
      const p0 = byD[district] && byD[district].n ? byD[district].k / byD[district].n : 0, p0p = byDp[district] && byDp[district].n ? byDp[district].k / byDp[district].n : p0;
      const m = CFG.priorStrength; const pHat = (c.k + m * p0) / (c.n + m), pHatPrev = c.n0 ? (c.k0 + m * p0p) / (c.n0 + m) : null;
      const ci = wilson(c.k, c.n); const conf = c.n >= 30 ? 'high' : c.n >= 10 ? 'medium' : 'low';
      const parts = {}, w = {};
      if (c.n){ parts.positivity = Math.min(1, pHat / CFG.pHigh[v]); w.positivity = CFG.weights.positivity; }
      let trend = null; if (c.n >= 5 && c.n0 >= 5){ const p1 = c.k / c.n, p2 = c.k0 / c.n0, d = pHat - pHatPrev, se = Math.sqrt(p1 * (1 - p1) / c.n + p2 * (1 - p2) / c.n0); trend = { d, lo:d - 1.96 * se, hi:d + 1.96 * se, p1, p2 }; parts.trend = Math.max(0, Math.min(1, 0.5 + d / (2 * CFG.pHigh[v]))); w.trend = CFG.weights.trend; }
      let caseW = 0, caseN = 0; cases.forEach(cs => { const dd = distM(b.lat, b.lng, +cs.lat, +cs.lng); if (dd <= CFG.caseRadiusM){ caseN++; caseW += 1 - dd / CFG.caseRadiusM; } }); parts.cases = Math.min(1, caseW / CFG.caseSaturate); w.cases = CFG.weights.cases;
      const rain = rainBefore(district, asOf); if (rain != null){ parts.rain = Math.min(1, rain / CFG.rainSaturateMm); w.rain = CFG.weights.rain; }
      const wSum = Object.values(w).reduce((a, x) => a + x, 0); const score = wSum ? Math.round(100 * Object.keys(w).reduce((a, k) => a + w[k] * parts[k], 0) / wSum) : 0;
      const smallN = c.n < CFG.minN && !caseN; let level = score >= CFG.alert ? 'alert' : score >= CFG.watch ? 'watch' : 'normal'; if (smallN && level === 'alert') level = 'watch';
      return { key:c.key, lat:b.lat, lng:b.lng, bounds:b, n:c.n, k:c.k, n0:c.n0, k0:c.k0, p:c.n ? c.k / c.n : null, pHat, pHatPrev, ci, conf, trend, caseN, caseW, rain, parts, w, score, level, smallN, locality:lab.locality, district:lab.district || district, labelSrc:lab.src };
    }).sort((a, b) => b.score - a.score);
    return (cache[ck] = { cells:out, bad, cases:cases.length });
  };
  window._estEwsClear = () => { Object.keys(cache).forEach(k => delete cache[k]); };
  const LEVEL = { alert:{ c:'#ea4d4d', t:'Alert' }, watch:{ c:'#ffa21d', t:'Watch' }, normal:{ c:'#17c666', t:'Normal' } };
  window._estEwsLevel = LEVEL;
  function cellPopup(c, v){
    const P = c.parts, W = c.w; const line = (k, lab, txt) => W[k] != null ? `<div><b>${lab}</b> ${txt} <span style="opacity:.7">· part ${(P[k] * 100).toFixed(0)} × weight ${(W[k] / Object.values(W).reduce((a, x) => a + x, 0) * 100).toFixed(0)}%</span></div>` : `<div style="opacity:.6"><b>${lab}</b> no data — weight dropped</div>`;
    return `<div style="font-size:12px;line-height:1.5;max-width:300px"><b style="font-size:13px">Score ${c.score} · ${LEVEL[c.level].t}${c.smallN ? ' (small n)' : ''}</b><br>${esc(VEC[v].label)} · ${esc(c.locality)}, ${esc(c.district)} · cell ${c.key}<br>Confidence ${c.conf} · n = ${c.n} ${v === 'aedes' ? 'houses' : 'dip sites'} in 4 weeks</div>
      ${line('positivity', 'Positivity', `${pct(c.pHat)} shrunk (raw ${c.k}/${c.n} = ${pct(c.p)}, 95% CI ${pct(c.ci[0])}–${pct(c.ci[1])})`)}
      ${line('trend', 'Trend', c.trend ? `${c.trend.d >= 0 ? '+' : ''}${(c.trend.d * 100).toFixed(1)} points vs prior 4 weeks (CI ${(c.trend.lo * 100).toFixed(1)} to ${(c.trend.hi * 100).toFixed(1)})` : '')}
      ${line('cases', 'Cases', `${c.caseN} within 1 km in 21 days${c.caseN ? ' (weight ' + c.caseW.toFixed(2) + ')' : ''}`)}
      ${line('rain', 'Rainfall', c.rain != null ? `${c.rain.toFixed(0)} mm/week, 1–3 weeks before` : '')}`;
  }
  window._estEwsCells = function(dist, v){ v = v || vec; const r = _estCellScores(v, dist); return r.cells.map(c => ({ key:c.key, bounds:c.bounds, lat:c.lat, lng:c.lng, color:LEVEL[c.level].c, opacity:c.level === 'normal' ? .18 : .4, title:`Score ${c.score} · ${LEVEL[c.level].t} · ${c.locality}`, html:cellPopup(c, v) })); };
  window._estEwsLegend = function(dist, v){ v = v || vec; const r = _estCellScores(v, dist); if (!r.cells.length) return r.note ? `<span class="esub">${esc(r.note)}</span>` : ''; const n = { alert:0, watch:0, normal:0 }; r.cells.forEach(c => n[c.level]++); return ['alert','watch','normal'].map(k => `<span class="pl pl-grey" style="gap:6px"><i style="width:9px;height:9px;border-radius:2px;background:${LEVEL[k].c};display:inline-block"></i>Early-warning ${LEVEL[k].t.toLowerCase()}: ${n[k]}</span>`).join(' ') + (r.bad ? ` <span class="esub">· ${r.bad} points worse than ${CFG.maxAccM} m left out</span>` : ''); };
  window._estEwsActionCount = function(dist, v){ return _estCellScores(v || vec, dist).cells.filter(c => c.level === 'alert' || (c.level === 'watch' && c.caseN)).length; };
  window._estEwsAlertCount = function(dist, v){ return _estCellScores(v || vec, dist).cells.filter(c => c.level === 'alert').length; };
  window._estEwsActionRows = function(dist, v){ v = v || vec; const r = _estCellScores(v, dist); return r.cells.filter(c => c.level === 'alert' || (c.level === 'watch' && c.caseN)).slice(0, 6).map(c => `<tr><td><div class="strong">Early warning · ${esc(c.locality)}</div><div class="esub" style="font-size:11.5px">${esc(c.district)} · cell ${c.key} · ${esc(VEC[v].label)} score ${c.score} · ${pct(c.pHat)} positive of ${c.n}${c.trend && c.trend.d > 0 ? ' · rising' : ''}${c.caseN ? ' · ' + c.caseN + ' case' + (c.caseN === 1 ? '' : 's') + ' nearby' : ''}${c.rain != null ? ' · rain ' + c.rain.toFixed(0) + ' mm/wk' : ''} · confidence ${c.conf}</div></td><td><span class="pl" style="background:${LEVEL[c.level].c}22;color:${LEVEL[c.level].c}">${LEVEL[c.level].t}${c.smallN ? ' · small n' : ''}</span></td><td style="text-align:right"><button class="ebtn ebtn-sm ebtn-primary" onclick="estScheduleResurvey(EST.dec('${enc(c.locality + '|' + c.district)}'),'high')">Re-survey · 7 d</button></td></tr>`).join(''); };

  /* hotspots: top 10 cells now, with the move against the score a week ago */
  window._estHotspots = function(dist, v){ v = v || vec; const now = _estCellScores(v, dist).cells, ago = _estCellScores(v, dist, new Date(today() - 7 * DAY)).cells; const prev = {}; ago.forEach(c => prev[c.key] = c.score);
    return now.slice(0, 10).map((c, i) => Object.assign({ rank:i + 1, prevScore:prev[c.key] == null ? null : prev[c.key], delta:prev[c.key] == null ? null : c.score - prev[c.key] }, c)); };
  function hotspotTable(dist, v){ const rows = _estHotspots(dist, v); if (!rows.length) return '<div class="esub">No GPS points in the last 4 weeks for this section.</div>';
    const arrow = r => r.delta == null ? '<span class="esub">new</span>' : r.delta > 2 ? `<span style="color:#ea4d4d">▲ ${r.delta}</span>` : r.delta < -2 ? `<span style="color:#17c666">▼ ${Math.abs(r.delta)}</span>` : '<span class="esub">■ same</span>';
    return `<div class="etbl-wrap"><table class="etbl"><thead><tr><th>#</th><th>Place (grid cell)</th><th class="num">Score</th><th>Level</th><th>vs last week</th><th class="num">n</th><th class="num">Positive</th><th>Confidence</th></tr></thead><tbody>${rows.map(r => `<tr><td>${r.rank}</td><td><div class="strong">${esc(r.locality)}</div><div class="esub" style="font-size:11px">${esc(r.district)} · cell ${r.key}</div></td><td class="num strong" style="color:${LEVEL[r.level].c}">${r.score}</td><td><span class="pl" style="background:${LEVEL[r.level].c}22;color:${LEVEL[r.level].c}">${LEVEL[r.level].t}</span></td><td>${arrow(r)}</td><td class="num">${r.n}</td><td class="num">${pct(r.pHat)}</td><td>${r.conf}${r.smallN ? ' · small n' : ''}</td></tr>`).join('')}</tbody></table></div>`; }

  /* ═══ locality grading for Culex and Other (same shape as riskOf) ═══ */
  const lvl = (v, t) => v == null || isNaN(v) ? 'na' : v >= t.high ? 'high' : v >= t.mod ? 'moderate' : 'low'; const rank = { high:3, moderate:2, low:1, na:0 };
  window._estGradeLoc = function(o, v){ v = v || vec; const rk = V().riskOf; if (v === 'aedes') return Object.assign({ vec:'Aedes' }, rk(o, 'dengue')); if (v === 'anopheles') return Object.assign({ vec:'Anopheles' }, rk(o, 'malaria'));
    const now = today(), w1 = [new Date(now - 30 * DAY), now], w0 = [new Date(now - 60 * DAY), new Date(now - 30 * DAY)]; const T = V().T ? V().T() : { LD:{ mod:1, high:5 } };
    const win = (rs, w) => rs.filter(r => r.d && r.d >= w[0] && r.d <= w[1]);
    if (v === 'culex'){ const a = (as, ls) => { const mh = as.reduce((s, r) => s + r.mh, 0), cx = as.reduce((s, r) => s + r.cx, 0); const dips = ls.flatMap(r => (r.dipSites || []).filter(x => (x.genus || 'mixed') === 'culex' || (x.genus || 'mixed') === 'mixed')); const nd = dips.reduce((s, x) => s + (+x.dips || 0), 0), nl = dips.reduce((s, x) => s + (+x.larvae || 0), 0); return { TMHD: mh ? cx * 10 / mh : null, LD: nd ? nl / nd : null, n:as.length + (dips.length ? 1 : 0) }; };
      const idx = a(win(o.adult, w1), win(o.larval, w1)), idx0 = a(win(o.adult, w0), win(o.larval, w0)); const keys = [['TMHD', CFG.TMHD], ['LD', T.LD]];
      const level = keys.map(([k, t]) => lvl(idx[k], t)).reduce((x, y) => rank[y] > rank[x] ? y : x, 'na'); const driver = keys.filter(([k, t]) => lvl(idx[k], t) === level && level !== 'na').map(([k]) => k === 'LD' ? 'Cx. larvae/dip ' + f2(idx.LD) : 'TMHD ' + f2(idx.TMHD)).join(', ');
      const rising = keys.some(([k]) => idx[k] != null && idx0[k] != null && idx0[k] > 0 && idx[k] >= idx0[k] * 1.25 && level !== 'low');
      const last = [o.lastA, ...o.larval.filter(r => r.nd).map(r => r.d)].filter(Boolean).sort((x, y) => y - x)[0]; const days = last ? Math.floor((now - last) / DAY) : null;
      let cls, label; if (days == null){ cls = 'never'; label = 'No Culex collection or dipping'; } else if (days > 60){ cls = 'stale60'; label = `Not surveyed for ${days} days (over 60)`; } else if (days > 30){ cls = 'stale30'; label = `Not surveyed for ${days} days (31–60)`; } else if (level === 'high' && rising){ cls = 'high-rising'; label = 'High and rising'; } else if (level === 'high'){ cls = 'high'; label = 'High'; } else if (level === 'moderate'){ cls = 'moderate'; label = rising ? 'Moderate, rising' : 'Moderate'; } else if (level === 'low'){ cls = 'low'; label = 'Low'; } else { cls = 'stale30'; label = 'Surveyed, no index'; }
      return { vec:'Culex', cls, label, level, rising, days, idx, idx0, driver, n:idx.n }; }
    // other vectors: presence only
    const as = win(o.adult, w1); const n = as.reduce((s, r) => s + Object.values(r.bySp).filter(x => !/ANOPHELES|CULEX|AEDES/.test(x.genus)).reduce((a, x) => a + x.n, 0), 0);
    const days = o.lastA ? Math.floor((now - o.lastA) / DAY) : null; return { vec:'Other', cls:days == null ? 'never' : days > 30 ? 'stale30' : n ? 'moderate' : 'low', label:days == null ? 'No adult collection' : n ? n + ' other-genus mosquitoes in 30 days' : 'None of other genera in 30 days', level:n ? 'moderate' : 'low', rising:false, days, idx:{ n }, idx0:{}, driver:n ? n + ' caught' : '', n:as.length };
  };

  /* ═══ home: headline numbers and trends for the non-Aedes sections ═══ */
  const kpi = (lab, val, sub, color) => `<div class="ecard ecard-p ekpi"><div class="ekpi-lab">${lab}</div><div class="ekpi-val" style="color:${color || 'var(--e-head)'}">${val}</div><div class="ekpi-sub">${sub}</div></div>`;
  const lvlColorOf = (v, t) => ({ high:'var(--e-c-high)', moderate:'var(--e-c-mod)', low:'var(--e-c-low)', na:'var(--e-head)' })[lvl(v, t)];
  const dipsOf = (L, g) => L.flatMap(r => (r.dipSites || []).filter(x => { const gg = x.genus || 'mixed'; return gg === g || gg === 'mixed'; }));
  window._estVecKpis = function(v, L, A, Lp, Ap, span){
    const T = V().T ? V().T() : { PMHD:{ mod:1, high:5 }, LD:{ mod:1, high:5 } }; const pDays = Math.max(1, Math.round(span / DAY));
    const delta = (a, b, dp) => a == null || b == null ? '' : `<span class="pl ${a > b ? 'pl-err' : a < b ? 'pl-ok' : 'pl-grey'}">${a > b ? '▲' : a < b ? '▼' : '■'} ${Math.abs(a - b).toFixed(dp || 0)}</span> vs previous ${pDays} days`;
    const sum = (rs, k) => rs.reduce((a, r) => a + (r[k] || 0), 0);
    if (v === 'anopheles' || v === 'culex'){ const g = v; const dips = dipsOf(L, g), dipsP = dipsOf(Lp, g); const nd = dips.reduce((a, x) => a + (+x.dips || 0), 0), nl = dips.reduce((a, x) => a + (+x.larvae || 0), 0), ndP = dipsP.reduce((a, x) => a + (+x.dips || 0), 0), nlP = dipsP.reduce((a, x) => a + (+x.larvae || 0), 0);
      const posS = dips.filter(x => (+x.larvae || 0) + (+x.pupae || 0) > 0).length; const mh = sum(A, 'mh'), mhP = sum(Ap, 'mh');
      const dens = v === 'anopheles' ? (mh ? sum(A, 'nc') / mh : null) : (mh ? sum(A, 'cx') * 10 / mh : null), densP = v === 'anopheles' ? (mhP ? sum(Ap, 'nc') / mhP : null) : (mhP ? sum(Ap, 'cx') * 10 / mhP : null);
      const LD = nd ? nl / nd : null, LDp = ndP ? nlP / ndP : null;
      return kpi('Collections', A.length + L.filter(r => dips.some(x => (r.dipSites || []).includes(x))).length, `${delta(A.length, Ap.length) || 'in the period'}<div class="esub" style="font-size:11.5px;margin-top:2px">${A.length} adult · ${L.filter(r => (r.dipSites || []).length).length} dipping</div>`)
        + kpi('Dips taken', nd.toLocaleString(), `${delta(nd, ndP) || 'in dipping surveys'}<div class="esub" style="font-size:11.5px;margin-top:2px">${dips.length} sites · ${posS} positive${dips.length ? ' (' + (posS / dips.length * 100).toFixed(0) + '%)' : ''}</div>`)
        + kpi(v === 'anopheles' ? 'PMHD' : 'TMHD', f2(dens), `${delta(dens, densP, 2) || (v === 'anopheles' ? 'non-Culex per man-hour' : 'Culex per 10 man-hours')}<div class="esub" style="font-size:11.5px;margin-top:2px">${f1(mh)} man-hours</div>`, v === 'anopheles' ? lvlColorOf(dens, T.PMHD) : lvlColorOf(dens, CFG.TMHD))
        + kpi((v === 'anopheles' ? 'An.' : 'Cx.') + ' larvae per dip', f2(LD), `${delta(LD, LDp, 2) || 'from the dipping sites'}<div class="esub" style="font-size:11.5px;margin-top:2px">${nl} larvae in ${nd} dips${dips.some(x => !x.genus) ? ' · old dips without a genus count for both' : ''}</div>`, lvlColorOf(LD, T.LD)); }
    const oth = rs => rs.reduce((a, r) => a + Object.values(r.bySp).filter(x => !/ANOPHELES|CULEX|AEDES/.test(x.genus)).reduce((s, x) => s + x.n, 0), 0); const sp = new Set(); A.forEach(r => Object.values(r.bySp).forEach(x => { if (!/ANOPHELES|CULEX|AEDES/.test(x.genus)) sp.add(x.name); }));
    return kpi('Adult collections', A.length, delta(A.length, Ap.length) || 'in the period') + kpi('Other-genus mosquitoes', oth(A).toLocaleString(), `${delta(oth(A), oth(Ap)) || 'not Aedes, Anopheles or Culex'}`) + kpi('Species seen', sp.size, [...sp].slice(0, 4).map(esc).join(', ') || 'none recorded') + kpi('Localities', new Set(A.map(r => r.key)).size, 'with adult collections');
  };
  /* trends: density by month for the section plus rainfall against the section's index with a 1–3 week lag */
  window._estVecTrends = function(v, noRain){
    const A = V().mdFor('malaria'); const dist = V().anDist(); const chart = V().chart; let main = '';
    if (v === 'anopheles'){ const ml = V().malariaSeries(A); main = `<section class="ecard ecard-p" style="min-width:0"><div class="ehome-head" style="padding:0 0 8px"><div><h2 class="eh2" style="margin:0">Anopheles density by month</h2><div class="esub">${V().mcScope('malaria').slice(3)} · ${ml.Ac.length} adult collections · ${ml.Lc.length} dipping surveys</div></div><button class="ebtn ebtn-sm" onclick="switchSection('analytics',document.getElementById('nav-analytics'))">Analytics</button></div>${chart({ labels:A.labels, series:ml.series, thr:V().T().PMHD.high, thrLabel:'PMHD high ≥ ' + V().T().PMHD.high, y2:ml.y2, label:'Anopheles density by month', height:230 })}</section>`; }
    else if (v === 'culex'){ const Ac = V().adultRecs().filter(A.chartF), Lc = V().larvalRecs().filter(A.chartF); const byM = A.months.map(m => { const as = Ac.filter(r => V().mKey(r.d) === m); const mh = as.reduce((a, r) => a + r.mh, 0); const dips = dipsOf(Lc.filter(r => V().mKey(r.d) === m), 'culex'); const nd = dips.reduce((a, x) => a + (+x.dips || 0), 0); return { TMHD: mh ? as.reduce((a, r) => a + r.cx, 0) * 10 / mh : null, LD: nd ? dips.reduce((a, x) => a + (+x.larvae || 0), 0) / nd : null }; });
      main = `<section class="ecard ecard-p" style="min-width:0"><div class="ehome-head" style="padding:0 0 8px"><div><h2 class="eh2" style="margin:0">Culex density by month</h2><div class="esub">${V().mcScope('malaria').slice(3)} · ${Ac.length} adult collections · TMHD = Culex per 10 man-hours</div></div><button class="ebtn ebtn-sm" onclick="switchSection('analytics',document.getElementById('nav-analytics'))">Analytics</button></div>${chart({ labels:A.labels, series:[{ name:'TMHD (Culex per 10 man-hours)', color:'var(--e-c1)', values:byM.map(o => o.TMHD) }, { name:'Cx. larvae per dip', color:'var(--e-c3)', values:byM.map(o => o.LD) }], thr:CFG.TMHD.high, thrLabel:'TMHD high ≥ ' + CFG.TMHD.high, label:'Culex density by month', height:230 })}</section>`; }
    else { const Ac = V().adultRecs().filter(A.chartF); const byM = A.months.map(m => { const as = Ac.filter(r => V().mKey(r.d) === m); const mh = as.reduce((a, r) => a + r.mh, 0); const n = as.reduce((a, r) => a + Object.values(r.bySp).filter(x => !/ANOPHELES|CULEX|AEDES/.test(x.genus)).reduce((s, x) => s + x.n, 0), 0); return mh ? n / mh : null; });
      main = `<section class="ecard ecard-p" style="min-width:0"><div class="ehome-head" style="padding:0 0 8px"><div><h2 class="eh2" style="margin:0">Other vectors by month</h2><div class="esub">${V().mcScope('malaria').slice(3)} · mosquitoes of other genera per man-hour</div></div></div>${chart({ labels:A.labels, series:[{ name:'Other genera per man-hour', color:'var(--e-c2)', values:byM }], label:'Other vectors by month', height:230 })}</section>`; }
    return main + (noRain || v === 'other' ? '' : rainCard(v, dist));
  };
  /* rainfall against the section's weekly index, rain shifted by the chosen lag */
  let rainLag = 2; window.estRainLag = function(l, btn){ rainLag = l; document.querySelectorAll('[data-rainlag] button').forEach(b => b.classList.toggle('on', +b.dataset.lag === l)); try{ if ($('#panel-overview.active')) estRenderHome(); if ($('#panel-analytics.active')) estRenderAnalytics(); }catch(e){} };
  function weeklyIndex(v, dist){ const L = V().larvalRecs().filter(r => r.d && (dist === 'all' || r.district === dist)), A = V().adultRecs().filter(r => r.d && (dist === 'all' || r.district === dist)); const now = monday(today()); const weeks = []; for (let i = 19; i >= 0; i--) weeks.push(iso(new Date(now - i * 7 * DAY)));
    const wk = d => iso(monday(d)); const vals = weeks.map(w => { if (v === 'aedes'){ const rs = L.filter(r => !r.manual && wk(r.d) === w); const h = rs.reduce((a, r) => a + r.hEx, 0); return h ? rs.reduce((a, r) => a + r.hPos, 0) / h * 100 : null; } if (v === 'anopheles'){ const rs = A.filter(r => wk(r.d) === w); const mh = rs.reduce((a, r) => a + r.mh, 0); return mh ? rs.reduce((a, r) => a + r.nc, 0) / mh : null; } if (v === 'culex'){ const rs = A.filter(r => wk(r.d) === w); const mh = rs.reduce((a, r) => a + r.mh, 0); return mh ? rs.reduce((a, r) => a + r.cx, 0) * 10 / mh : null; } return null; });
    return { weeks, vals, name:v === 'aedes' ? 'House index % (weekly)' : v === 'anopheles' ? 'PMHD (weekly)' : 'TMHD (weekly)' }; }
  function rainCard(v, dist){
    const districts = dist === 'all' ? stations().map(s => s.district) : [dist]; const wi = weeklyIndex(v, dist); let rain = null;
    const have = districts.filter(d => _estRainWeekly(d)); if (have.length){ rain = wi.weeks.map(w => { const vals = have.map(d => { const r = _estRainWeekly(d); const key = iso(new Date(new Date(w + 'T00:00:00') - rainLag * 7 * DAY)); return r.weeks[key]; }).filter(x => x != null); return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null; }); }
    const series = [{ name:wi.name, color:'var(--e-c1)', type:'bar', values:wi.vals }]; if (rain) series.push({ name:`Rainfall mm/week, ${rainLag} week${rainLag === 1 ? '' : 's'} earlier`, color:'#7aa7e9', values:rain, y2:true });
    const seg = `<div class="eseg" data-rainlag>${[1, 2, 3].map(l => `<button class="${l === rainLag ? 'on' : ''}" data-lag="${l}" onclick="estRainLag(${l},this)">Lag ${l} wk</button>`).join('')}</div>`;
    return `<section class="ecard ecard-p" style="min-width:0"><div class="ehome-head" style="padding:0 0 8px"><div><h2 class="eh2" style="margin:0">Rainfall and ${esc(VEC[v].label)} index</h2><div class="esub">${rain ? 'Open-Meteo weekly rainfall at the district station (centre of its survey points), shifted ' + rainLag + ' week' + (rainLag === 1 ? '' : 's') + ' so it lines up with the breeding it drives' : 'Rainfall not available (Open-Meteo unreachable or no station point yet) — the score runs without it'}</div></div>${seg}</div>${V().chart({ labels:wi.weeks.map(w => new Date(w + 'T00:00:00').toLocaleDateString('en-IN', { day:'numeric', month:'short' })), series, y2:!!rain, label:'Rainfall and index', height:230 })}</section>`;
  }
  window._estRainCard = rainCard;

  /* ═══ analytics extras per section ═══ */
  function repeatPositive(v, dist){ const L = V().larvalRecs().filter(r => r.d && (dist === 'all' || r.district === dist)); const by = {}; L.forEach(r => { let pos; if (v === 'aedes') pos = r.hPos > 0 || r.tPos > 0; else { const dips = dipsOf([r], v); if (!dips.length) return; pos = dips.some(x => (+x.larvae || 0) + (+x.pupae || 0) > 0); } (by[r.key] = by[r.key] || { locality:r.locality, district:r.district, s:[] }).s.push({ d:r.d, pos }); });
    return Object.values(by).map(o => { const last4 = o.s.sort((a, b) => b.d - a.d).slice(0, 4); const nPos = last4.filter(x => x.pos).length; return Object.assign(o, { last4, nPos, lastDate:last4[0] && last4[0].d }); }).filter(o => o.last4.length >= 3 && o.nPos >= 3).sort((a, b) => b.nPos - a.nPos || b.lastDate - a.lastDate); }
  window.estSourceReduction = function(key){ const [loc, d] = key.split('|'); try{ estGo('interventions', document.getElementById('nav-interventions')); estToggleIvForm(true); setTimeout(() => { const t = $('#iv-type'), dd = $('#iv-district'), l = $('#iv-locality'); if (t) t.value = 'source_reduction'; if (dd) dd.value = d; if (l) l.value = loc; }, 80); }catch(e){} };
  function containerPie(dist){ const L = V().larvalRecs().filter(r => V().inRange(r, V().anFrom(), V().anTo()) && (dist === 'all' || r.district === dist)); const by = {}; L.forEach(r => r.cont.forEach(c => { const o = by[c.name] = by[c.name] || { name:c.name, positive:0, examined:0 }; o.positive += c.positive; o.examined += c.examined; })); const rows = Object.values(by).filter(c => c.positive > 0).sort((a, b) => b.positive - a.positive); const tot = rows.reduce((a, c) => a + c.positive, 0); if (!tot) return '<div class="esub">No positive containers in this period.</div>';
    const cols = ['#3454d1','#ea4d4d','#ffa21d','#3dc7be','#8e44ad','#1565c0','#17c666','#6b7280','#c2185b','#00897b']; let a0 = -Math.PI / 2; const R = 70, cx = 80, cy = 80; const top = rows.slice(0, 9); const rest = rows.slice(9).reduce((a, c) => a + c.positive, 0); if (rest) top.push({ name:'Other types', positive:rest });
    const paths = top.map((c, i) => { const a1 = a0 + c.positive / tot * 2 * Math.PI; const big = a1 - a0 > Math.PI ? 1 : 0; const d = `M${cx},${cy} L${cx + R * Math.cos(a0)},${cy + R * Math.sin(a0)} A${R},${R} 0 ${big} 1 ${cx + R * Math.cos(a1)},${cy + R * Math.sin(a1)} Z`; a0 = a1; return `<path d="${d}" fill="${cols[i % cols.length]}" stroke="var(--e-sf)" stroke-width="1.5"><title>${esc(c.name)}: ${c.positive} (${(c.positive / tot * 100).toFixed(0)}%)</title></path>`; }).join('');
    return `<div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap"><svg viewBox="0 0 160 160" width="160" height="160" role="img" aria-label="Positive containers by type">${paths}</svg><div style="display:flex;flex-direction:column;gap:5px;font-size:12px">${top.map((c, i) => `<span style="display:flex;align-items:center;gap:7px"><i style="width:10px;height:10px;border-radius:2px;background:${cols[i % cols.length]};display:inline-block"></i>${esc(c.name)} <b style="color:var(--e-head)">${c.positive}</b> <span class="esub">${(c.positive / tot * 100).toFixed(0)}%</span></span>`).join('')}</div></div>`; }
  function coverage(dist){ const master = (window._estMaster || []).filter(m => dist === 'all' || m.district === dist); if (!master.length) return '<div class="esub">The master locality list is empty — add localities with their household counts on the Localities page (Admin).</div>';
    const n = today(); const m0 = new Date(n.getFullYear(), n.getMonth(), 1); const L = V().larvalRecs().filter(r => r.d && r.d >= m0); const norm = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const rows = master.map(m => { const hEx = L.filter(r => r.district === m.district && norm(r.locality) === norm(m.name)).reduce((a, r) => a + r.hEx, 0); const c = m.households ? Math.min(100, hEx / m.households * 100) : null; return { name:m.name, district:m.district, hEx, hh:m.households, c }; }).sort((a, b) => (b.c == null ? -1 : b.c) - (a.c == null ? -1 : a.c) || b.hEx - a.hEx);
    const withHH = rows.filter(r => r.hh); const overall = withHH.length ? withHH.reduce((a, r) => a + r.hEx, 0) / withHH.reduce((a, r) => a + r.hh, 0) * 100 : null;
    return `<div class="esub" style="margin-bottom:8px">${n.toLocaleDateString('en-IN', { month:'long', year:'numeric' })} · houses checked this month against the household count of each locality · overall ${overall == null ? '—' : Math.min(100, overall).toFixed(0) + '%'} of ${withHH.reduce((a, r) => a + r.hh, 0).toLocaleString()} households${rows.length - withHH.length ? ' · ' + (rows.length - withHH.length) + ' localities need a household count — type it on the Localities page (Admin)' : ''}</div>${V().hbars(rows.slice(0, 25).map(r => ({ label:r.name + ' · ' + r.district.split(' ')[0], v:r.c == null ? 0 : r.c, text:r.c == null ? 'count needed · ' + r.hEx + ' houses' : r.c.toFixed(0) + '% (' + r.hEx + '/' + r.hh + ')', color:r.c == null ? 'var(--e-bdr2)' : r.c >= 80 ? '#17c666' : r.c >= 40 ? '#ffa21d' : '#ea4d4d' })), { labelW:180, minMax:100 })}${rows.length > 25 ? `<div class="esub" style="margin-top:6px">${rows.length - 25} more localities</div>` : ''}`; }
  function ewsCard(v, dist){ const r = _estCellScores(v, dist); const W = CFG.weights; const rainOk = stations().some(s => _estRainWeekly(s.district));
    return `<section class="ecard ecard-p" style="min-width:0"><div class="ehome-head" style="padding:0 0 8px"><div><h2 class="eh2" style="margin:0">Early-warning score · ${esc(VEC[v].label)}</h2><div class="esub">${r.cells.length} grid cells (~${CFG.cellM} m) with ${v === 'aedes' ? 'house' : 'dip-site'} GPS points in the last ${CFG.windowDays} days${r.bad ? ' · ' + r.bad + ' points worse than ' + CFG.maxAccM + ' m left out' : ''}${r.cases ? ' · ' + r.cases + ' case' + (r.cases === 1 ? '' : 's') + ' of the last ' + CFG.caseDays + ' days' : ''}${rainOk ? '' : ' · rainfall missing, weights renormalised'}</div></div><button class="ebtn ebtn-sm" onclick="switchSection('maps',document.getElementById('nav-maps'))">Grid on the map</button></div>
      ${hotspotTable(dist, v)}
      <div class="esub" style="margin-top:10px">Score = positivity ${(W.positivity * 100).toFixed(0)}% (last 4 weeks, shrunk toward the district rate with ${CFG.priorStrength} pseudo-points so small cells cannot spike) + trend ${(W.trend * 100).toFixed(0)}% (last 4 vs prior 4 weeks, rate difference with a 95% CI) + cases ${(W.cases * 100).toFixed(0)}% (${VEC[v].sub} cases within ${CFG.caseRadiusM / 1000} km in ${CFG.caseDays} days, nearer counts more) + rainfall ${(W.rain * 100).toFixed(0)}% (mean of the 1–3 weeks before, Open-Meteo; dropped when missing). Alert ≥ ${CFG.alert}, Watch ${CFG.watch}–${CFG.alert - 1}. Cells under ${CFG.minN} points cannot reach Alert unless a case is nearby. Positivity saturates at ${(CFG.pHigh[v] * 100).toFixed(0)}% for this section.</div></section>`; }
  window._estVecAnalytics = function(v){ const dist = V().anDist(); let h = '';
    if (VEC[v].risk && CFG.pHigh[v]) h += ewsCard(v, dist);
    h += `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:14px;margin-top:14px">`;
    if (v !== 'other') h += rainCard(v, dist);
    if (v === 'aedes') h += `<section class="ecard ecard-p" style="min-width:0"><h2 class="eh2" style="margin:0 0 4px">Positive containers by type</h2><div class="esub" style="margin-bottom:10px">${V().fmtR(V().anFrom(), V().anTo())} · share of all positive containers; the biggest slices are the source-reduction priority</div>${containerPie(dist)}</section>`;
    if (v !== 'other'){ const rp = repeatPositive(v, dist); h += `<section class="ecard ecard-p" style="min-width:0"><h2 class="eh2" style="margin:0 0 4px">Repeat-positive places</h2><div class="esub" style="margin-bottom:10px">Positive in at least 3 of the last 4 surveys — flagged for source reduction</div>${rp.length ? `<div class="etbl-wrap"><table class="etbl"><tbody>${rp.slice(0, 15).map(o => `<tr><td><div class="strong">${esc(o.locality)}</div><div class="esub" style="font-size:11px">${esc(o.district)} · last ${o.lastDate ? iso(o.lastDate) : '—'}</div></td><td class="num" style="white-space:nowrap;color:#ea4d4d">${o.nPos} of ${o.last4.length}</td><td style="text-align:right"><button class="ebtn ebtn-sm" onclick="estSourceReduction(EST.dec('${enc(o.locality + '|' + o.district)}'))">Source reduction</button></td></tr>`).join('')}</tbody></table></div>` : '<div class="esub">No place is positive in 3 of its last 4 surveys.</div>'}</section>`; }
    if (v === 'aedes') h += `<section class="ecard ecard-p" style="min-width:0"><h2 class="eh2" style="margin:0 0 4px">Coverage this month</h2>${coverage(dist)}</section>`;
    h += '</div>'; return h; };

  /* publish alert / watch cells so the phones can show a badge for the worker's area (at most every 30 min) */
  window._estEwsPublish = async function(force){
    if (!navigator.onLine || !window.sbH) return; let last = 0; try{ last = +localStorage.getItem('est3_ews_pub') || 0; }catch(e){}
    if (!force && Date.now() - last < 1800e3) return;
    if (!(V().larvalRecs && V().larvalRecs().length)) return; // nothing loaded yet: try again on the next load, do not stamp
    try{ localStorage.setItem('est3_ews_pub', String(Date.now())); }catch(e){}
    const by = (window._estUser && _estUser.username) || 'admin';
    for (const v of ['aedes','anopheles','culex']){
      const cells = _estCellScores(v, 'all').cells.filter(c => c.level !== 'normal');
      const rows = cells.map(c => ({ cell:c.key, vector:v, district:c.district, locality:c.locality, score:c.score, level:c.level, n:c.n, positivity:+c.pHat.toFixed(4), cases:c.caseN, lat:+c.lat.toFixed(5), lng:+c.lng.toFixed(5), computed_at:new Date().toISOString(), computed_by:by }));
      try{
        const h = Object.assign({}, sbH(), { 'Prefer':'resolution=merge-duplicates,return=minimal' });
        if (rows.length){ const r = await fetch(SB_URL + '/rest/v1/ews_alerts?on_conflict=cell,vector', { method:'POST', headers:h, body:JSON.stringify(rows) }); if (!r.ok) continue; }
        const keep = rows.map(r => '"' + r.cell + '"').join(','); await fetch(SB_URL + '/rest/v1/ews_alerts?vector=eq.' + v + (keep ? '&cell=not.in.(' + encodeURIComponent(keep) + ')' : ''), { method:'DELETE', headers:h });
      }catch(e){}
    }
  };
  window._estEwsHotspotTable = hotspotTable; window._estCoverage = coverage; window._estRepeatPositive = repeatPositive;
})();
/* ═══ home: the risk score made plain — top cells with the reasons, and how the score works ═══ */
(function(){
  const $ = s => document.querySelector(s), esc = v => (window.EST ? EST.esc(v) : String(v == null ? '' : v)), enc = v => encodeURIComponent(String(v == null ? '' : v)).replace(/'/g, '%27');
  const pct = v => v == null ? '—' : (v * 100).toFixed(1) + '%';
  window._estScorePanel = function(dist, v){ v = v || (window._estVec ? _estVec() : 'aedes'); const CFG = window._estEwsConfig, LEVEL = window._estEwsLevel, info = window._estVecInfo ? _estVecInfo(v) : { label:v, sub:'' };
    if (!CFG.pHigh[v]) return `<section class="ecard ecard-p"><div class="ehome-head" style="padding:0"><div><h2 class="eh2" style="margin:0">Risk score · ${esc(info.label)}</h2><div class="esub">No score is defined for other vectors: there is no positivity measure to score. Counts and species are shown in the section instead.</div></div></div></section>`;
    const r = _estCellScores(v, dist); const cells = r.cells; const n = { alert:0, watch:0, normal:0 }; cells.forEach(c => n[c.level]++);
    const reasons = c => { const p = []; p.push(`${pct(c.pHat)} positive of ${c.n} (raw ${c.k}/${c.n}${c.conf === 'low' ? ', few points so pulled toward the district rate' : ''})`); if (c.trend) p.push(c.trend.d > 0.02 ? `rising +${(c.trend.d * 100).toFixed(0)} points vs prior 4 weeks` : c.trend.d < -0.02 ? `falling ${(c.trend.d * 100).toFixed(0)} points` : 'no change vs prior 4 weeks'); else p.push('no prior 4 weeks to compare'); p.push(c.caseN ? `${c.caseN} ${info.sub.split(' ·')[0]} case${c.caseN === 1 ? '' : 's'} within 1 km in 21 days` : 'no case nearby'); p.push(c.rain != null ? `rain ${c.rain.toFixed(0)} mm/week before` : 'rain: no data, left out'); return p.join(' · '); };
    const rows = cells.slice(0, 8).map(c => `<tr><td><div class="strong">${esc(c.locality)}</div><div class="esub" style="font-size:11px">${esc(c.district)} · cell ${c.key}</div></td><td class="num strong" style="color:${LEVEL[c.level].c};font-size:16px">${c.score}</td><td><span class="pl" style="background:${LEVEL[c.level].c}22;color:${LEVEL[c.level].c}">${LEVEL[c.level].t}${c.smallN ? ' · small n' : ''}</span></td><td class="esub" style="font-size:11.5px;white-space:normal;min-width:260px">${reasons(c)}</td><td style="text-align:right"><button class="ebtn ebtn-sm${c.level === 'alert' ? ' ebtn-primary' : ''}" onclick="estScheduleResurvey(EST.dec('${enc(c.locality + '|' + c.district)}'),'${c.level === 'alert' ? 'high' : 'moderate'}')">Re-survey</button></td></tr>`).join('');
    const W = CFG.weights;
    return `<section class="ecard"><div class="ehome-head"><div><h2 class="eh2" style="margin:0;display:flex;align-items:center;gap:8px">Risk score · ${esc(info.label)}${n.alert ? `<span class="pl pl-err">${n.alert} alert</span>` : ''}${n.watch ? `<span class="pl pl-warn">${n.watch} watch</span>` : ''}${!n.alert && !n.watch && cells.length ? '<span class="pl pl-ok">all normal</span>' : ''}</h2><div class="esub">Outbreak early warning for every ~${CFG.cellM} m cell with ${v === 'aedes' ? 'house' : 'dip-site'} GPS points in the last ${CFG.windowDays} days${dist === 'all' ? '' : ' in ' + esc(dist)} · ${cells.length} cell${cells.length === 1 ? '' : 's'}${r.bad ? ' · ' + r.bad + ' points with GPS worse than ' + CFG.maxAccM + ' m left out' : ''}</div></div><div class="ehome-head-acts"><button class="ebtn ebtn-sm" onclick="switchSection('maps',document.getElementById('nav-maps'))">Grid on the map</button><button class="ebtn ebtn-sm" onclick="switchSection('analytics',document.getElementById('nav-analytics'))">All cells</button></div></div>
      <div class="etbl-wrap"><table class="etbl ehome-list"><thead><tr><th>Place (cell)</th><th class="num">Score</th><th>Level</th><th>Why</th><th></th></tr></thead><tbody>${rows || `<tr><td colspan="5" class="esub" style="padding:14px 18px">No ${esc(info.label)} GPS points in the last ${CFG.windowDays} days${dist === 'all' ? '' : ' in ' + esc(dist)}.</td></tr>`}</tbody></table></div>
      <div class="esub" style="padding:10px 18px 14px;line-height:1.55"><b style="color:var(--e-head)">How the score works.</b> 0–100 per cell = ${(W.positivity * 100).toFixed(0)}% positivity now (last 4 weeks, pulled toward the district rate so a cell with 3 of 4 positive cannot spike) + ${(W.trend * 100).toFixed(0)}% trend (last 4 vs prior 4 weeks) + ${(W.cases * 100).toFixed(0)}% ${esc(info.sub)} cases within 1 km in 21 days + ${(W.rain * 100).toFixed(0)}% rainfall 1–3 weeks before. Parts without data are left out and the rest re-weighted. <b style="color:${LEVEL.alert.c}">Alert ≥ ${CFG.alert}</b>, <b style="color:${LEVEL.watch.c}">Watch ${CFG.watch}–${CFG.alert - 1}</b>, Normal below. A cell under ${CFG.minN} points cannot reach Alert unless a case is nearby. Tap a cell on the map for the full breakdown.</div></section>`; };
})();
