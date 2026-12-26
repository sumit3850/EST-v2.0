/* EST v3 preview — Analytics (dengue / malaria), Risk & coverage maps, survey tracks,
   monthly report framework and the cases & rainfall data panel.
   Reads the live page's data (allLarval, allManualLarval, allAdult, allManualAdult) and the
   thresholds kept by dash-preview.js (EST.thresholds). No dependency on Chart.js; charts are
   inline SVG. Maps use Leaflet + ESRI tiles when Leaflet loaded, else an offline SVG plot. */
(function(){
  const $ = s => document.querySelector(s), esc = v => (window.EST ? EST.esc(v) : String(v == null ? '' : v)), enc = v => encodeURIComponent(String(v == null ? '' : v)).replace(/'/g, '%27'), dec = v => { try{ return decodeURIComponent(String(v)); }catch(e){ return String(v); } }, num = v => { const n = parseFloat(v); return isNaN(n) ? 0 : n; };
  const T = () => Object.assign({ HI:{mod:1,high:10}, CI:{mod:1,high:10}, BI:{mod:1,high:50}, PI:{mod:1,high:5}, PMHD:{mod:1,high:5}, LD:{mod:1,high:5} }, (window.EST && EST.thresholds) || {});
  const DAY = 864e5, today = () => new Date();
  const lvlOf = (k, v) => v == null || isNaN(v) ? 'na' : v >= T()[k].high ? 'high' : v >= T()[k].mod ? 'moderate' : 'low';
  const rank = { high:3, moderate:2, low:1, na:0 };
  const C = { high:'var(--e-c-high)', moderate:'var(--e-c-mod)', low:'var(--e-c-low)', na:'var(--e-mut3)', c1:'var(--e-c1)', c2:'var(--e-c2)', c3:'var(--e-c3)' };
  const f1 = v => v == null || isNaN(v) ? '—' : (+v).toFixed(1);
  const f2 = v => v == null || isNaN(v) ? '—' : (+v).toFixed(2);
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); // local (Indian) date, never UTC
  const mKey = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  const mLabel = k => new Date(+k.slice(0, 4), +k.slice(5) - 1, 1).toLocaleDateString('en-IN', { month:'short', year:'2-digit' });
  const pill = (l, t) => window.EST ? EST.pill(l, t) : (t || l);

  /* ── Supabase REST (same session headers as the live page) ── */
  let dataTableOk = true;
  async function sb(path, opts){
    const r = await fetch(SB_URL + '/rest/v1/' + path, Object.assign({ headers: Object.assign({}, sbH(), { 'Prefer': (opts && opts.prefer) || 'return=representation' }) }, opts || {}));
    if (r.status === 404){ dataTableOk = false; throw new Error('table missing'); }
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const t = await r.text(); return t ? JSON.parse(t) : null;
  }

  /* ── normalised survey records ───────────────────────────────── */
  const dOf = s => { const d = _parseSDate(s.date); return d && !isNaN(d) ? d : null; };
  const locKey = s => ((s.location || 'Unknown').trim().toLowerCase().replace(/\s+/g, ' ')) + '|' + _sDist(s); // same place in different letter case is one place
  function larvalRecs(){
    return [].concat(allLarval, allManualLarval).filter(s => !s._dupOfField).map(s => {
      const d = dOf(s); const houses = s.houses || [];
      const cont = {}; (s.contDetails || []).forEach(c => { const o = cont[c.name] = cont[c.name] || { name:c.name, examined:0, positive:0, pupae:0 }; o.examined += +c.examined || 0; o.positive += +c.positive || 0; o.pupae += +c.pupae || 0; });
      houses.forEach(h => (h.contDetails || []).forEach(c => { const o = cont[c.name] = cont[c.name] || { name:c.name, examined:0, positive:0, pupae:0 }; o.examined += +c.examined || 0; o.positive += +c.positive || 0; o.pupae += +c.pupae || 0; }));
      const dips = (s.dipSites && s.dipSites.length) ? s.dipSites : houses.filter(h => (h.dips || 0) > 0);
      const nd = dips.reduce((a, x) => a + (+x.dips || 0), 0), nl = dips.reduce((a, x) => a + (+x.larvae || 0), 0), np = dips.reduce((a, x) => a + (+x.pupae || 0), 0);
      const pupH = houses.length ? houses.filter(h => (h.pupal || 0) > 0 || (h.contDetails || []).some(c => c.pupae > 0)).length : ((parseFloat(s.totalPupalContainers) || 0) > 0 ? 1 : 0);
      return { s, d, key:locKey(s), locality:(s.location || 'Unknown').trim(), district:_sDist(s), hEx:_hEx(s), hPos:_hPos(s), tCont:_tCont(s), tPos:_tPos(s), pupH, cont:Object.values(cont), nd, nl, np, sites:dips.length, posSites:dips.filter(x => (+x.larvae || 0) + (+x.pupae || 0) > 0).length, dipSites:dips, lat:+s.lat || null, lng:+s.lng || null, houses, mod:'larval', manual:allManualLarval.includes(s) };
    });
  }
  function adultRecs(){
    return [].concat(allAdult, allManualAdult).filter(s => !s._dupOfField).map(s => {
      const d = dOf(s); const mh = parseFloat(s.totalManHours) || 0; const sp = s.speciesBreakdown || [];
      const an = sp.filter(x => (x.genus || '').toUpperCase() === 'ANOPHELES').reduce((a, x) => a + (+x.indoor || 0) + (+x.outdoor || 0), 0);
      // PMHD counts dengue/malaria vectors: Culex (reported as TMHD) and sandflies are left out; manual entries give non-Culex totals
      const nc = sp.length ? sp.filter(x => !x.isCulex && !/CULEX|OTHER/.test((x.genus || '').toUpperCase())).reduce((a, x) => a + (+x.indoor || 0) + (+x.outdoor || 0), 0) : (s.totNonCulex != null ? +s.totNonCulex || 0 : Math.max(0, (+s.totalMosq || 0) - (+s.totCulex || 0)));
      const bySp = {}; sp.forEach(x => { const n = (+x.indoor || 0) + (+x.outdoor || 0); if (n) bySp[x.name] = { name:x.name, genus:(x.genus || '').toUpperCase(), n }; });
      return { s, d, key:locKey(s), locality:(s.location || 'Unknown').trim(), district:_sDist(s), mh, an, nc, cx:+s.totCulex || 0, tot:+s.totalMosq || 0, bySp, method:s.collType === 'resting' ? 'Resting (indoor)' : s.collType === 'hlc' ? 'HLC' : (s.collType || 'Resting'), lat:+s.lat || null, lng:+s.lng || null, houses:s.houses || [], mod:'adult', manual:allManualAdult.includes(s) };
    });
  }
  const inRange = (r, from, to) => r.d && r.d >= from && r.d <= to;
  const csvSafe = v => { const s = String(v == null ? '' : v); return /^[=+@\t\r]/.test(s) || (/^-/.test(s) && !/^-?\d/.test(s)) ? "'" + s : s; };
  function monthlyData(){ return window._estMonthly || []; }

  /* ── SVG chart helper: lines / bars, left axis + optional right axis ───── */
  function chart(o){
    const W = 640, H = o.height || 220, L = 40, R = o.y2 ? 44 : 10, B = 30, Tp = 12, n = o.labels.length || 1;
    const left = o.series.filter(s => !s.y2), right = o.series.filter(s => s.y2);
    const allL = left.flatMap(s => s.values.filter(v => v != null)).sort((a, b) => a - b);
    const trueMax = Math.max(o.minMax || 1, ...allL, o.thr || 0, o.thr2 || 0);
    // clip extreme outliers so the rest of the series stays readable; clipped points are marked
    const p90 = allL.length > 4 ? allL[Math.floor(allL.length * 0.9)] : trueMax; const clipAt = Math.max((o.thr || 0) * 3, p90 * 1.5, o.minMax || 1);
    const maxL = (trueMax > clipAt * 1.2 ? clipAt : trueMax) * 1.12;
    const maxR = Math.max(1, ...right.flatMap(s => s.values.filter(v => v != null))) * 1.12;
    const x = i => L + (W - L - R) * (i + 0.5) / n, yL = v => Tp + (H - Tp - B) * (1 - v / maxL), yR = v => Tp + (H - Tp - B) * (1 - v / maxR);
    let g = '';
    for (let i = 0; i <= 4; i++){ const v = maxL / 1.12 * i / 4, yy = yL(v); g += `<line x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}" stroke="var(--e-row)"/><text x="${L - 6}" y="${yy + 4}" font-size="10" fill="var(--e-mut)" text-anchor="end">${v >= 100 ? Math.round(v) : v.toFixed(v < 10 ? 1 : 0)}</text>`; if (o.y2){ const v2 = maxR / 1.12 * i / 4; g += `<text x="${W - R + 6}" y="${yy + 4}" font-size="10" fill="var(--e-mut)">${v2 >= 100 ? Math.round(v2) : v2.toFixed(v2 < 10 ? 1 : 0)}</text>`; } }
    if (o.thr != null && o.thr < maxL) g += `<line x1="${L}" x2="${W - R}" y1="${yL(o.thr)}" y2="${yL(o.thr)}" stroke="var(--e-err)" stroke-dasharray="4 3"/><text x="${W - R - 2}" y="${yL(o.thr) - 3}" font-size="10" fill="var(--e-err)" text-anchor="end">${esc(o.thrLabel || '')}</text>`;
    if (o.thr2 != null && o.thr2 < maxL) g += `<line x1="${L}" x2="${W - R}" y1="${yL(o.thr2)}" y2="${yL(o.thr2)}" stroke="#b71c1c" stroke-width="1.6"/><text x="${L + 4}" y="${yL(o.thr2) - 3}" font-size="10" font-weight="700" fill="#b71c1c">${esc(o.thr2Label || '')}</text>`;
    const bars = o.series.filter(s => s.type === 'bar'); const bw = Math.min(26, (W - L - R) / n * 0.7 / Math.max(1, bars.length));
    bars.forEach((s, bi) => s.values.forEach((v, i) => { if (v == null) return; const clipped = !s.y2 && v > maxL / 1.12; const yy = s.y2 ? yR(v) : yL(Math.min(v, maxL / 1.12)); const xx = x(i) - bw * bars.length / 2 + bi * bw; g += `<rect x="${xx}" y="${yy}" width="${bw - 1}" height="${H - B - yy}" rx="2" fill="${s.color}" opacity="${s.opacity || 1}"><title>${esc(o.labels[i])} · ${esc(s.name)}: ${(+v).toFixed(1)}</title></rect>`; if (clipped) g += `<text x="${xx + bw / 2}" y="${Tp - 2}" font-size="10" font-weight="700" fill="${s.color}" text-anchor="middle">▲${(+v).toFixed(0)}</text>`; }));
    const yc = (v, y2) => y2 ? yR(v) : yL(Math.min(v, maxL / 1.12));
    o.series.filter(s => s.type !== 'bar').forEach(s => { let path = '', pen = false; s.values.forEach((v, i) => { if (v == null){ pen = false; return; } path += (pen ? 'L' : 'M') + x(i) + ',' + yc(v, s.y2) + ' '; pen = true; }); g += `<path d="${path}" fill="none" stroke="${s.color}" stroke-width="2.2" stroke-linejoin="round" stroke-dasharray="${s.dash || ''}"/>`; s.values.forEach((v, i) => { if (v == null) return; const clipped = !s.y2 && v > maxL / 1.12; g += `<circle cx="${x(i)}" cy="${yc(v, s.y2)}" r="3.2" fill="${s.color}"><title>${esc(o.labels[i])} · ${esc(s.name)}: ${(+v).toFixed(1)}</title></circle>`; if (clipped) g += `<text x="${x(i)}" y="${Tp - 2}" font-size="10" font-weight="700" fill="${s.color}" text-anchor="middle">▲ ${(+v).toFixed(0)}</text>`; }); });
    o.labels.forEach((l, i) => { if (n <= 14 || i % Math.ceil(n / 14) === 0) g += `<text x="${x(i)}" y="${H - 9}" font-size="10" fill="var(--e-mut)" text-anchor="middle">${esc(l)}</text>`; });
    const legend = o.series.map(s => `<span style="display:inline-flex;align-items:center;gap:5px;font-size:11px;color:var(--e-mut)"><i style="width:10px;height:${s.type === 'bar' ? 10 : 3}px;border-radius:2px;background:${s.color};display:inline-block"></i>${esc(s.name)}${s.y2 ? ' (right axis)' : ''}</span>`).join('');
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block;font-family:var(--e-font)" role="img" aria-label="${esc(o.label || '')}">${g}</svg><div style="display:flex;flex-wrap:wrap;gap:12px;margin-top:6px">${legend}</div>`;
  }
  function hbars(rows, o){ // horizontal bars: rows [{label, v, color, sub}]
    const max = Math.max(o && o.minMax || 1, ...rows.map(r => r.v || 0));
    return `<div style="display:flex;flex-direction:column;gap:7px">${rows.map(r => `<div style="display:grid;grid-template-columns:${o && o.labelW || 150}px 1fr 64px;align-items:center;gap:10px;font-size:12px"><span style="color:var(--e-head);overflow:hidden;white-space:nowrap;text-overflow:ellipsis" title="${esc(r.label)}">${esc(r.label)}</span><span class="eprog" style="height:12px"><i style="height:12px;width:${Math.max(1, (r.v || 0) / max * 100)}%;background:${r.color || C.c1}"></i></span><b class="num" style="text-align:right;color:var(--e-head)">${r.text != null ? r.text : f1(r.v)}</b></div>`).join('')}</div>`;
  }

  /* ════════════════════════ ANALYTICS ═══════════════════════════ */
  let anVector = 'dengue', anDist = 'all', anDistSort = 'name', anDistLevel = 'all';
  let anFrom = new Date(today().getFullYear(), 0, 1), anTo = today();
  const fmtR = (a, b) => a.toLocaleDateString('en-IN', { day:'numeric', month:'short', year: a.getFullYear() === b.getFullYear() ? undefined : 'numeric' }) + ' – ' + b.toLocaleDateString('en-IN', { day:'numeric', month:'short', year:'numeric' });
  const anLabel = () => fmtR(anFrom, anTo);
  window.estAnDist = function(k, v){ if (k === 'sort') anDistSort = v; else anDistLevel = v; estRenderAnalytics(); };
  // each monthly chart has its own filter: month range, district, indices (Aedes) or species (Anopheles)
  const mkMc = () => ({ from: today().getFullYear() + '-01', to: mKey(today()), dist:'all', idx:{ HI:true, CI:true, BI:true, PI:false }, species:'all' });
  const mcs = { dengue: mkMc(), malaria: mkMc() };
  // one shared selection of Aedes indices for every view (analytics, summary cards, risk, alerts): at least one stays on
  // (read through getters: a reset replaces the idx object, so never keep a direct reference)
  Object.defineProperty(window, '_estIdx', { get: () => mcs.dengue.idx, configurable:true }); if (window.EST) Object.defineProperty(EST, 'idxSel', { get: () => mcs.dengue.idx, configurable:true });
  const idxOn = k => !!mcs.dengue.idx[k]; const idxKeys = () => ['HI','CI','BI','PI'].filter(idxOn);
  window.estIdxBar = () => `<div class="eseg" title="Show only these indices">${['HI','CI','BI','PI'].map(k => `<button class="${idxOn(k) ? 'on' : ''}" onclick="estMcSet('dengue','idx','${k}')">${k}</button>`).join('')}</div>`;
  window.estMcSet = function(vec, k, v){ const mc = mcs[vec]; if (k === 'idx'){ mc.idx[v] = !mc.idx[v]; if (!Object.values(mc.idx).some(Boolean)) mc.idx[v] = true; } else if (k === 'reset'){ Object.assign(mc, mkMc()); } else mc[k] = v; if (mc.from > mc.to){ const t = mc.from; mc.from = mc.to; mc.to = t; } estRenderAnalytics(); try{ if ($('#panel-overview.active')) estRenderHome(); }catch(e){} if (k === 'idx'){ try{ if ($('#panel-reports.active, #panel-risk.active')) estRenderRisk(); }catch(e){} } };
  const mcMonths = mc => { const out = []; let [y, m] = mc.from.split('-').map(Number); const [y2, m2] = mc.to.split('-').map(Number); while ((y < y2 || (y === y2 && m <= m2)) && out.length < 36){ out.push(y + '-' + String(m).padStart(2, '0')); m++; if (m > 12){ m = 1; y++; } } return out; };
  const mcBar = (vec, extra) => `<div class="efilters" style="margin:0 0 10px;grid-template-columns:repeat(auto-fit,minmax(170px,max-content))">${extra || ''}</div>`;
  const mdFor = vec => { const mc = mcs[vec]; const months = mcMonths(mc), labels = months.map(mLabel); const md = monthlyData().filter(m => months.includes(m.month) && (mc.dist === 'all' || m.district === mc.dist)); const mdBy = k => months.map(m => { const rows = md.filter(x => x.month === m); return rows.length ? rows.reduce((a, x) => a + (+x[k] || 0), 0) : null; }); const rain = months.map(m => { const rows = md.filter(x => x.month === m && x.rainfall_mm != null); return rows.length ? rows.reduce((a, x) => a + (+x.rainfall_mm || 0), 0) / rows.length : null; }); return { months, labels, mdBy, rain, hasRain: rain.some(v => v != null), chartF: r => r.d && months.includes(mKey(r.d)) && (mc.dist === 'all' || r.district === mc.dist) }; };
  window.estAnReset = function(){ anDist = 'all'; estMcSet('dengue', 'reset'); estMcSet('malaria', 'reset'); estAnSet('preset', 'year'); };
  const mcScope = vec => { const mc = mcs[vec]; const ml = k => { const d = new Date(+k.slice(0, 4), +k.slice(5) - 1, 1); return d.toLocaleDateString('en-IN', { month:'short', year:'numeric' }); }; return ` — ${mc.dist === 'all' ? 'all districts' : esc(mc.dist)} · ${ml(mc.from)} to ${ml(mc.to)}`; };
  window.estAnSet = function(k, v, btn){
    if (k === 'from' && v) anFrom = new Date(v + 'T00:00:00'); if (k === 'to' && v) anTo = new Date(v + 'T23:59:59'); if (k === 'dist') anDist = v;
    if (k === 'preset'){ const n = today(); if (v === 'month'){ anFrom = new Date(n.getFullYear(), n.getMonth(), 1); anTo = n; } else if (v === '90'){ anFrom = new Date(n.getFullYear(), n.getMonth(), n.getDate() - 89); anTo = n; } else if (v === 'year'){ anFrom = new Date(n.getFullYear(), 0, 1); anTo = n; } else { anFrom = new Date(2000, 0, 1); anTo = n; } }
    if (anFrom > anTo){ const t = anFrom; anFrom = anTo; anTo = t; }
    document.querySelectorAll('#an-presets button').forEach(b => b.classList.toggle('on', !!btn && b === btn));
    const hf = $('#ex-from'), ht = $('#ex-to'), hd = $('#ex-dist'); if (hf) hf.value = iso(anFrom); if (ht) ht.value = iso(anTo); if (hd && [...hd.options].some(o => o.value === anDist)) hd.value = anDist;
    document.querySelectorAll('#ex-presets button').forEach(b => b.classList.toggle('on', (b.getAttribute('onclick') || '').includes("'custom'")));
    const hs = $('#ex-sub'); if (hs) hs.textContent = homeSubText();
    estRenderAnalytics(); };
  window.estRenderAnalytics = function(){
    const root = $('#an-v3'); if (!root) return;
    const f = $('#an-from'), t = $('#an-to'); if (f) f.value = iso(anFrom); if (t) t.value = iso(anTo);
    const dsel = $('#an-dist'); if (dsel){ const ds = [...new Set(larvalRecs().concat(adultRecs()).map(r => r.district).filter(Boolean))].sort(); dsel.innerHTML = '<option value="all">All districts</option>' + ds.map(d => `<option value="${esc(d)}"${d === anDist ? ' selected' : ''}>${esc(d)}</option>`).join(''); }
    // the graphs cover the same months and district as the page filter
    ['dengue','malaria'].forEach(v => { mcs[v].from = mKey(anFrom); mcs[v].to = mKey(anTo); mcs[v].dist = anDist; });
    const distF = r => anDist === 'all' || r.district === anDist;
    const A = mdFor('dengue'), M = mdFor('malaria');
    const vv = window._estVec ? _estVec() : 'aedes'; let html = '';
    if (vv === 'aedes') html = `<div class="ekicker" style="margin:4px 0 8px">Aedes · dengue / chikungunya</div>` + renderDengue(A.months, A.labels, A.mdBy, A.rain, A.hasRain, distF, A.chartF) + `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:14px;margin-top:14px">` + (window._estFollowupPanel ? _estFollowupPanel('aedes', anDist) : '') + `<section class="ecard ecard-p" style="min-width:0"><h2 class="eh2" style="margin:0 0 4px">Traps</h2><div class="esub">Ovitrap index and UV light-trap catches are kept apart from the larval densities — see the <a href="#" onclick="estGo('traps',document.getElementById('nav-traps'));return false">Traps page</a>.</div></section>` + '</div>';
    else if (vv === 'anopheles') html = `<div class="ekicker" style="margin:4px 0 2px">Anopheles · malaria</div><div class="esub" style="margin:0 0 8px">Cards and graph follow the period and district chosen above; the graph can be narrowed to one species. Data: adult resting / landing collections (PMHD from the species breakdown) and dip-site counts (larvae per dip) from the field app and manual entries.</div>` + renderMalaria(M.months, M.labels, M.mdBy, M.rain, M.hasRain, distF, M.chartF) + `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:14px;margin-top:14px">` + (window._estSitesPanel ? _estSitesPanel('anopheles', anDist) : '') + (window._estFollowupPanel ? _estFollowupPanel('anopheles', anDist) : '') + '</div>';
    else { const Lx = larvalRecs().filter(r => inRange(r, anFrom, anTo) && distF(r)), Ax = adultRecs().filter(r => inRange(r, anFrom, anTo) && distF(r)); const span = anTo - anFrom + 1, pF = new Date(anFrom - span), pT = new Date(anFrom - 1); const Lp = larvalRecs().filter(r => inRange(r, pF, pT) && distF(r)), Ap = adultRecs().filter(r => inRange(r, pF, pT) && distF(r));
      html = `<div class="ekicker" style="margin:4px 0 8px">${vv === 'culex' ? 'Culex · filaria / JE' : 'Other vectors'}</div><div class="ov-kpis" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-bottom:14px">${window._estVecKpis ? _estVecKpis(vv, Lx, Ax, Lp, Ap, span) : ''}</div><div class="ehome-2col">${window._estVecTrends ? _estVecTrends(vv, true) : ''}</div>` + (vv === 'culex' ? `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:14px;margin-top:14px">` + (window._estSitesPanel ? _estSitesPanel('culex', anDist) : '') + (window._estFollowupPanel ? _estFollowupPanel('culex', anDist) : '') + '</div>' : ''); }
    root.innerHTML = html + (window._estVecAnalytics ? _estVecAnalytics(vv) : '');
  };
  function kpi(lab, val, sub, color){ return `<div class="ecard ecard-p ekpi"><div class="ekpi-lab">${lab}</div><div class="ekpi-val" style="color:${color || 'var(--e-head)'}">${val}</div><div class="ekpi-sub">${sub}</div></div>`; }
  const lvlColor = (k, v) => ({ high:C.high, moderate:C.moderate, low:C.low, na:'var(--e-head)' })[lvlOf(k, v)];
  const aggAedes = rs => { const o = { n:rs.length, hEx:0, hPos:0, tCont:0, tPos:0, pupH:0, pupae:0 }; rs.forEach(r => { o.hEx += r.hEx; o.hPos += r.hPos; o.tCont += r.tCont; o.tPos += r.tPos; o.pupH += r.pupH; o.pupae += r.cont.reduce((a, c) => a + c.pupae, 0); }); o.HI = o.hEx ? o.hPos / o.hEx * 100 : null; o.CI = o.tCont ? o.tPos / o.tCont * 100 : null; o.BI = o.hEx >= 100 ? o.tPos / o.hEx * 100 : null; o.PI = o.hEx ? o.pupH / o.hEx * 100 : null; return o; };
  const aggAn = rs => { const o = { n:rs.length, mh:0, an:0, nc:0, cx:0, tot:0, sp:{} }; rs.forEach(r => { o.mh += r.mh; o.an += r.an; o.nc += r.nc; o.cx += r.cx; o.tot += r.tot; Object.values(r.bySp).forEach(x => { const s = o.sp[x.name] = o.sp[x.name] || { name:x.name, genus:x.genus, n:0 }; s.n += x.n; }); }); o.PMHD = o.mh ? o.nc / o.mh : null; o.TMHD = o.mh ? o.cx * 10 / o.mh : null; return o; };
  const aggDip = rs => { const o = { n:rs.length, nd:0, nl:0, np:0, sites:0, posSites:0 }; rs.forEach(r => { o.nd += r.nd; o.nl += r.nl; o.np += r.np; o.sites += r.sites; o.posSites += r.posSites; }); o.LD = o.nd ? o.nl / o.nd : null; o.PD = o.nd ? o.np / o.nd : null; return o; };
  // monthly series for the Aedes graph (analytics page and home trends share them)
  function dengueSeries(M){
    const Lc = larvalRecs().filter(M.chartF); const byM = M.months.map(m => aggAedes(Lc.filter(r => mKey(r.d) === m)));
    const cases = M.mdBy('dengue_cases'); const hasCases = cases.some(v => v != null);
    const series = []; if (mcs.dengue.idx.HI) series.push({ name:'HI %', color:C.c1, type:'bar', values:byM.map(o => o.HI) }); if (mcs.dengue.idx.CI) series.push({ name:'CI %', color:C.c3, type:'bar', values:byM.map(o => o.CI) }); if (mcs.dengue.idx.BI) series.push({ name:'BI', color:C.c2, type:'bar', values:byM.map(o => o.BI) }); if (mcs.dengue.idx.PI) series.push({ name:'PI %', color:'#8e44ad', type:'bar', values:byM.map(o => o.PI) });
    if (hasCases) series.push({ name:'Dengue cases', color:'rgba(234,77,77,.35)', type:'bar', values:cases, y2:true });
    if (M.hasRain) series.push({ name:'Rainfall (mm)', color:'#7aa7e9', dash:'5 4', values:M.rain, y2:true });
    return { series, cases, hasCases, y2:hasCases || M.hasRain, Lc };
  }
  // monthly series for the Anopheles graph
  function malariaSeries(M){
    const Ac = adultRecs().filter(M.chartF), Lc = larvalRecs().filter(r => M.chartF(r) && r.nd > 0);
    const byMA = M.months.map(m => aggAn(Ac.filter(r => mKey(r.d) === m))), byML = M.months.map(m => aggDip(Lc.filter(r => mKey(r.d) === m)));
    const spMonthly = mcs.malaria.species !== 'all' ? M.months.map(m => { const rs = Ac.filter(r => mKey(r.d) === m); const mh = rs.reduce((a, r) => a + r.mh, 0); return mh ? rs.reduce((a, r) => a + spFind(r.bySp, mcs.malaria.species), 0) / mh : null; }) : null;
    const allSp = [...new Set(adultRecs().flatMap(r => Object.values(r.bySp).filter(x => x.genus === 'ANOPHELES').map(x => x.name)))].sort();
    const pv = M.mdBy('malaria_pv'), pf = M.mdBy('malaria_pf'); const hasCases = pv.some(v => v != null) || pf.some(v => v != null);
    const series = spMonthly ? [{ name:mcs.malaria.species + ' per man-hour', color:C.c1, values:spMonthly }] : [{ name:'PMHD (non-Culex per man-hour)', color:C.c1, values:byMA.map(o => o.PMHD) }, { name:'Anopheles larvae per dip', color:C.c3, values:byML.map(o => o.LD) }];
    if (hasCases){ series.push({ name:'Malaria Pv', color:'rgba(255,162,29,.45)', type:'bar', values:pv, y2:true }); series.push({ name:'Malaria Pf', color:'rgba(234,77,77,.45)', type:'bar', values:pf, y2:true }); }
    if (M.hasRain) series.push({ name:'Rainfall (mm)', color:'#7aa7e9', dash:'5 4', values:M.rain, y2:true });
    return { series, pv, pf, hasCases, allSp, y2:hasCases || M.hasRain, Ac, Lc };
  }
  function renderDengue(months, labels, mdBy, rain, hasRain, distF, chartF){
    const L = larvalRecs().filter(r => inRange(r, anFrom, anTo) && distF(r));
    const Y = aggAedes(L); const { series, cases, hasCases, Lc } = dengueSeries({ months, labels, mdBy, rain, hasRain, chartF });
    const dists = {}; L.forEach(r => { (dists[r.district] = dists[r.district] || []).push(r); });
    let distRows = Object.keys(dists).sort().map(d => { const o = aggAedes(dists[d]); o.level = idxKeys().map(k => lvlOf(k, o[k])).reduce((a, b) => rank[b] > rank[a] ? b : a, 'na'); return { d, o }; });
    if (anDistLevel !== 'all') distRows = distRows.filter(x => x.o.level === anDistLevel);
    if (anDistSort !== 'name') distRows.sort((a, b) => (b.o[anDistSort] || 0) - (a.o[anDistSort] || 0));
    const cont = {}; L.forEach(r => r.cont.forEach(c => { const o = cont[c.name] = cont[c.name] || { name:c.name, examined:0, positive:0, pupae:0 }; o.examined += c.examined; o.positive += c.positive; o.pupae += c.pupae; }));
    const cRows = Object.values(cont).filter(c => c.examined).sort((a, b) => b.positive - a.positive); const totPos = cRows.reduce((a, c) => a + c.positive, 0) || 1, totPup = cRows.reduce((a, c) => a + c.pupae, 0);
    const caseTot = hasCases ? cases.reduce((a, v) => a + (v || 0), 0) : null;
    return `
      <div class="ov-kpis" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-bottom:14px">
        ${idxOn('HI') ? kpi('House index', f1(Y.HI) + (Y.HI == null ? '' : '%'), `${Y.hPos} of ${Y.hEx.toLocaleString()} houses`, lvlColor('HI', Y.HI)) : ''}
        ${idxOn('CI') ? kpi('Container index', f1(Y.CI) + (Y.CI == null ? '' : '%'), `${Y.tPos} of ${Y.tCont.toLocaleString()} containers`, lvlColor('CI', Y.CI)) : ''}
        ${idxOn('BI') ? kpi('Breteau index', Y.hEx < 100 ? '—' : f1(Y.BI), Y.hEx < 100 ? 'needs 100 houses · ' + Y.hEx + ' checked' : 'positive containers / 100 houses', lvlColor('BI', Y.BI)) : ''}
        ${idxOn('PI') ? kpi('Pupal index', f1(Y.PI) + (Y.PI == null ? '' : '%'), `${Y.pupH} houses with pupae · ${Y.pupae} pupae counted`, lvlColor('PI', Y.PI)) : ''}
        ${kpi('Larval surveys', Y.n, anLabel() + (anDist === 'all' ? ' · all districts' : ' · ' + esc(anDist)))}
        ${kpi('Dengue cases', caseTot == null ? '—' : caseTot, caseTot == null ? 'no case data entered · Admin → Case & rainfall data' : 'reported, ' + anLabel(), caseTot ? C.high : '')}
      </div>
      <section class="ecard ecard-p" style="margin-bottom:14px"><div class="eh2" style="margin:0 0 8px">Aedes indices by month${hasCases || hasRain ? ' — with ' + [hasCases ? 'dengue cases' : '', hasRain ? 'rainfall' : ''].filter(Boolean).join(' and ') : ''}</div><div class="esub" style="margin:-4px 0 8px">${mcScope('dengue').slice(3)} · source: ${Lc.length} larval surveys (field app + manual entries)</div>
        ${mcBar('dengue', `<div><label class="elab">Indices</label><div class="eseg">${['HI','CI','BI','PI'].map(k => `<button class="${mcs.dengue.idx[k] ? 'on' : ''}" onclick="estMcSet('dengue','idx','${k}')">${k}</button>`).join('')}</div></div>`)}
        ${chart({ labels, series, thr:T().HI.high, thr2:20, thr2Label:'BI danger ≥ 20', thrLabel:'HI / CI high ≥ ' + T().HI.high, y2:hasCases || hasRain, label:'Aedes indices by month' })}
        <div class="esub" style="margin-top:8px">HI = % houses with Aedes larvae/pupae · CI = % wet containers positive · BI = positive containers per 100 houses (reliable from 100 houses) · PI = % houses with pupae. Thresholds from Settings (WHO / NVBDCP defaults).</div></section>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:14px;margin-bottom:14px">
        <section class="ecard ecard-p"><div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:10px"><div class="eh2" style="margin:0">District comparison, ${anLabel()}</div><div style="display:flex;gap:6px;flex-wrap:wrap"><select class="ein" style="height:32px;padding:0 8px;font-size:12px" onchange="estAnDist('sort',this.value)">${[['name','Sort: district'],['HI','Sort: HI'],['CI','Sort: CI'],['BI','Sort: BI'],['hEx','Sort: houses'],['n','Sort: surveys']].map(([v, l]) => `<option value="${v}"${anDistSort === v ? ' selected' : ''}>${l}</option>`).join('')}</select><select class="ein" style="height:32px;padding:0 8px;font-size:12px" onchange="estAnDist('level',this.value)">${[['all','All levels'],['high','High only'],['moderate','Moderate only'],['low','Low only']].map(([v, l]) => `<option value="${v}"${anDistLevel === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div></div>
          <div class="etbl-wrap"><table class="etbl"><thead><tr><th>District</th><th class="num">Surveys</th><th class="num">Houses</th>${idxKeys().map(k => `<th class="num">${k}</th>`).join('')}<th>Level</th></tr></thead><tbody>
          ${distRows.length ? distRows.map(({ d, o }) => { const lv = o.level; return `<tr><td class="strong">${esc(d)}</td><td class="num">${o.n}</td><td class="num">${o.hEx}</td>${idxKeys().map(k => `<td class="num" style="color:${lvlColor(k, o[k])}">${f1(o[k])}</td>`).join('')}<td>${pill(lv === 'na' ? 'grey' : lv, lv === 'na' ? 'No data' : lv[0].toUpperCase() + lv.slice(1))}</td></tr>`; }).join('') : '<tr><td colspan="8" class="esub" style="padding:16px">No larval surveys in this period.</td></tr>'}</tbody></table></div></section>
        <section class="ecard ecard-p"><div class="eh2" style="margin:0 0 4px">Container productivity, ${anLabel()}</div><div class="esub" style="margin-bottom:10px">Share of all positive containers (bar) · % positive of examined · pupae found. The most productive types are the source-reduction priority.</div>
          ${cRows.length ? hbars(cRows.slice(0, 10).map(c => ({ label:c.name, v:c.positive / totPos * 100, text:(c.positive / totPos * 100).toFixed(0) + '%', color:c.pupae ? C.high : C.c1 })), { labelW:140 }) : '<div class="esub">No container-type data in this period.</div>'}
          ${cRows.length ? `<div class="etbl-wrap" style="margin-top:12px"><table class="etbl"><thead><tr><th>Container type</th><th class="num">Examined</th><th class="num">Positive</th><th class="num">% positive</th><th class="num">Pupae</th></tr></thead><tbody>${cRows.map(c => `<tr><td>${esc(c.name)}</td><td class="num">${c.examined}</td><td class="num">${c.positive}</td><td class="num">${(c.positive / c.examined * 100).toFixed(1)}</td><td class="num" style="color:${c.pupae ? C.high : ''}">${c.pupae || '—'}</td></tr>`).join('')}<tr class="strong"><td>Total</td><td class="num">${cRows.reduce((a, c) => a + c.examined, 0)}</td><td class="num">${totPos}</td><td class="num">${(totPos / (cRows.reduce((a, c) => a + c.examined, 0) || 1) * 100).toFixed(1)}</td><td class="num">${totPup || '—'}</td></tr></tbody></table></div>` : ''}</section>
      </div>`;
  }
  function renderMalaria(months, labels, mdBy, rain, hasRain, distF, chartF){
    const A = adultRecs().filter(r => inRange(r, anFrom, anTo) && distF(r)); const L = larvalRecs().filter(r => inRange(r, anFrom, anTo) && distF(r) && r.nd > 0);
    const YA = aggAn(A), YL = aggDip(L); const { series, hasCases, pv, pf, allSp, Ac, Lc } = malariaSeries({ months, labels, mdBy, rain, hasRain, chartF });
    const sp = Object.values(YA.sp).filter(x => x.genus === 'ANOPHELES').sort((a, b) => b.n - a.n); const anTot = sp.reduce((a, x) => a + x.n, 0) || 1;
    const dists = {}; A.forEach(r => { (dists[r.district] = dists[r.district] || { A:[], L:[] }).A.push(r); }); L.forEach(r => { (dists[r.district] = dists[r.district] || { A:[], L:[] }).L.push(r); });
    const sites = L.flatMap(r => r.dipSites.filter(x => (+x.larvae || 0) + (+x.pupae || 0) > 0).map(x => ({ r, x }))).sort((a, b) => b.r.d - a.r.d).slice(0, 40);
    const caseTot = hasCases ? [pv, pf].map(a => a.reduce((s, v) => s + (v || 0), 0)) : null;
    return `
      <div class="ov-kpis" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-bottom:14px">
        ${kpi('PMHD', f2(YA.PMHD), `non-Culex mosquitoes per man-hour · ${YA.an} anophelines · ${f1(YA.mh)} man-hours`, lvlColor('PMHD', YA.PMHD))}
        ${kpi('All mosquitoes (TMHD)', f2(YA.TMHD), `${YA.tot.toLocaleString()} caught · ${YA.cx} Culex`)}
        ${kpi('Larvae per dip', f2(YL.LD), `${YL.nl} larvae in ${YL.nd} dips`, lvlColor('LD', YL.LD))}
        ${kpi('Pupae per dip', f2(YL.PD), `${YL.np} pupae`)}
        ${kpi('Breeding sites positive', YL.sites ? (YL.posSites / YL.sites * 100).toFixed(0) + '%' : '—', `${YL.posSites} of ${YL.sites} dip sites`, YL.sites && YL.posSites / YL.sites >= 0.5 ? C.high : '')}
        ${kpi('Malaria cases', caseTot ? caseTot[0] + caseTot[1] : '—', caseTot ? `Pv ${caseTot[0]} · Pf ${caseTot[1]} · ${anLabel()}` : 'no case data entered · Admin → Case & rainfall data', caseTot && caseTot[1] ? C.high : '')}
      </div>
      <section class="ecard ecard-p" style="margin-bottom:14px"><div class="eh2" style="margin:0 0 8px">Anopheles density by month${hasCases || hasRain ? ' — with ' + [hasCases ? 'malaria cases' : '', hasRain ? 'rainfall' : ''].filter(Boolean).join(' and ') : ''}</div><div class="esub" style="margin:-4px 0 8px">${mcScope('malaria').slice(3)} · source: ${Ac.length} adult collections (resting / landing, field app + manual) and ${Lc.length} dipping surveys</div>
        ${mcBar('malaria', `<div><label class="elab">Species</label><select class="ein" onchange="estMcSet('malaria','species',this.value)"><option value="all">All Anopheles</option>${allSp.map(n => `<option value="${esc(n)}"${mcs.malaria.species === n ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></div>`)}
        ${chart({ labels, series, thr:T().PMHD.high, thrLabel:'PMHD high ≥ ' + T().PMHD.high, y2:hasCases || hasRain, label:'Anopheles density by month' })}
        <div class="esub" style="margin-top:8px">PMHD = non-Culex mosquitoes (dengue/malaria vectors) per man-hour; Culex is reported as TMHD (per 10 man-hours) · larvae per dip from dipping sites (An./Cx.). Thresholds from Settings.</div></section>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:14px;margin-bottom:14px">
        <section class="ecard ecard-p"><div class="eh2" style="margin:0 0 4px">Anopheles species, ${anLabel()}</div><div class="esub" style="margin-bottom:10px">Share of all anophelines collected. Known vectors in A&amp;N: An. sundaicus, An. culicifacies, An. stephensi, An. fluviatilis, An. minimus, An. dirus.</div>
          ${sp.length ? hbars(sp.slice(0, 12).map(x => ({ label:x.name, v:x.n / anTot * 100, text:x.n + ' (' + (x.n / anTot * 100).toFixed(0) + '%)', color:/sundaicus|culicifacies|stephensi|fluviatilis|minimus|dirus/i.test(x.name) ? C.high : C.c1 })), { labelW:150 }) : '<div class="esub">No adult collections with species counts in this period.</div>'}</section>
        <section class="ecard ecard-p"><div class="eh2" style="margin:0 0 10px">District comparison, ${anLabel()}</div>
          <div class="etbl-wrap"><table class="etbl"><thead><tr><th>District</th><th class="num">Collections</th><th class="num">Man-hours</th><th class="num">PMHD (An.)</th><th class="num">Dips</th><th class="num">Larvae/dip</th><th>Level</th></tr></thead><tbody>
          ${Object.keys(dists).length ? Object.keys(dists).sort().map(d => { const a = aggAn(dists[d].A), l = aggDip(dists[d].L); const lv = [lvlOf('PMHD', a.PMHD), lvlOf('LD', l.LD)].reduce((x, y) => rank[y] > rank[x] ? y : x, 'na'); return `<tr><td class="strong">${esc(d)}</td><td class="num">${a.n}</td><td class="num">${f1(a.mh)}</td><td class="num" style="color:${lvlColor('PMHD', a.PMHD)}">${f2(a.PMHD)}</td><td class="num">${l.nd}</td><td class="num" style="color:${lvlColor('LD', l.LD)}">${f2(l.LD)}</td><td>${pill(lv === 'na' ? 'grey' : lv, lv === 'na' ? 'No data' : lv[0].toUpperCase() + lv.slice(1))}</td></tr>`; }).join('') : '<tr><td colspan="7" class="esub" style="padding:16px">No adult collections or dipping in this period.</td></tr>'}</tbody></table></div></section>
      </div>
      <section class="ecard ecard-p"><div class="eh2" style="margin:0 0 4px">Positive breeding sites (dipping), ${anLabel()}</div><div class="esub" style="margin-bottom:10px">Latest 40 dip sites where larvae or pupae were found, with the field remark (habitat).</div>
        <div class="etbl-wrap"><table class="etbl"><thead><tr><th>Date</th><th>Locality</th><th>Site</th><th class="num">Dips</th><th class="num">Larvae</th><th class="num">Pupae</th><th>Habitat / remark</th><th></th></tr></thead><tbody>
        ${sites.length ? sites.map(({ r, x }) => `<tr><td>${esc(r.s.date)}</td><td><div class="strong">${esc(r.locality)}</div><div class="esub" style="font-size:11.5px">${esc(r.district)}</div></td><td>${esc(x.siteNo || x.houseNo || '')}</td><td class="num">${num(x.dips)}</td><td class="num" style="color:${C.high}">${num(x.larvae)}</td><td class="num">${num(x.pupae)}</td><td>${esc(x.remark || x.remarks || '—')}</td><td>${+x.lat && +x.lng ? `<a class="ebtn ebtn-sm" target="_blank" rel="noopener" href="https://maps.google.com/?q=${+x.lat},${+x.lng}">Map</a>` : ''}</td></tr>`).join('') : '<tr><td colspan="8" class="esub" style="padding:16px">No positive dip sites in this period.</td></tr>'}</tbody></table></div></section>`;
  }

  /* ════════════════════════ MAPS ════════════════════════════════ */
  let mapTab = 'risk', mapVector = 'dengue', mapObj = null, mapLayer = null, trackSel = '';
  function localities(){
    const out = {};
    const add = (r, mod) => { const o = out[r.key] = out[r.key] || { key:r.key, locality:r.locality, district:r.district, lat:[], lng:[], larval:[], adult:[], last:null, lastL:null, lastA:null };
      if (r.lat && r.lng) { o.lat.push(r.lat); o.lng.push(r.lng); } r.houses.forEach(h => { const la = +h.lat, ln = +h.lng; if (la && ln){ o.lat.push(la); o.lng.push(ln); } });
      o[mod].push(r); if (r.d){ if (!o.last || r.d > o.last) o.last = r.d; const k = mod === 'larval' ? 'lastL' : 'lastA'; if (!o[k] || r.d > o[k]) o[k] = r.d; } };
    larvalRecs().forEach(r => add(r, 'larval')); adultRecs().forEach(r => add(r, 'adult'));
    return Object.values(out).map(o => { o.lat = o.lat.length ? o.lat.reduce((a, b) => a + b, 0) / o.lat.length : null; o.lng = o.lng.length ? o.lng.reduce((a, b) => a + b, 0) / o.lng.length : null; o.days = o.last ? Math.max(0, Math.floor((today() - o.last) / DAY)) : null; return o; });
  }
  function riskOf(o, vector){
    const now = today(), w1 = [new Date(now - 30 * DAY), now], w0 = [new Date(now - 60 * DAY), new Date(now - 30 * DAY)];
    const win = (rs, w) => rs.filter(r => inRange(r, w[0], w[1]));
    let idx = {}, idx0 = {}, lastSurvey;
    if (vector === 'dengue'){
      const a = rs => { const hEx = rs.reduce((s, r) => s + r.hEx, 0), hPos = rs.reduce((s, r) => s + r.hPos, 0), tC = rs.reduce((s, r) => s + r.tCont, 0), tP = rs.reduce((s, r) => s + r.tPos, 0), pH = rs.reduce((s, r) => s + r.pupH, 0); return { HI: hEx ? hPos / hEx * 100 : null, CI: tC ? tP / tC * 100 : null, BI: hEx >= 100 ? tP / hEx * 100 : null, PI: hEx ? pH / hEx * 100 : null, n:rs.length, hEx }; };
      idx = a(win(o.larval, w1)); idx0 = a(win(o.larval, w0)); lastSurvey = o.lastL;
    } else {
      const a = (as, ls) => { const mh = as.reduce((s, r) => s + r.mh, 0), nc = as.reduce((s, r) => s + r.nc, 0), nd = ls.reduce((s, r) => s + r.nd, 0), nl = ls.reduce((s, r) => s + r.nl, 0); return { PMHD: mh ? nc / mh : null, LD: nd ? nl / nd : null, n:as.length + ls.filter(r => r.nd).length }; };
      idx = a(win(o.adult, w1), win(o.larval, w1)); idx0 = a(win(o.adult, w0), win(o.larval, w0)); lastSurvey = [o.lastA, ...o.larval.filter(r => r.nd).map(r => r.d)].filter(Boolean).sort((x, y) => y - x)[0];
    }
    const keys = vector === 'dengue' ? ['HI','CI','BI'] : ['PMHD','LD'];
    const level = keys.map(k => lvlOf(k, idx[k])).reduce((x, y) => rank[y] > rank[x] ? y : x, 'na');
    const driver = keys.filter(k => lvlOf(k, idx[k]) === level).map(k => `${k} ${f1(idx[k])}`).join(', ');
    const rising = keys.some(k => idx[k] != null && idx0[k] != null && idx0[k] > 0 && idx[k] >= idx0[k] * 1.25 && lvlOf(k, idx[k]) !== 'low') || keys.some(k => idx[k] != null && idx0[k] === 0 && idx[k] > 0 && lvlOf(k, idx[k]) !== 'low');
    const days = lastSurvey ? Math.floor((now - lastSurvey) / DAY) : null;
    let cls, label;
    if (days == null){ cls = 'never'; label = 'Never surveyed for this vector'; }
    else if (days > 60){ cls = 'stale60'; label = `Not surveyed for ${days} days (over 60)`; }
    else if (days > 30){ cls = 'stale30'; label = `Not surveyed for ${days} days (31–60)`; }
    else if (level === 'high' && rising){ cls = 'high-rising'; label = 'High and rising'; }
    else if (level === 'high'){ cls = 'high'; label = 'High'; }
    else if (level === 'moderate'){ cls = 'moderate'; label = rising ? 'Moderate, rising' : 'Moderate'; }
    else if (level === 'low'){ cls = 'low'; label = 'Low'; }
    else { cls = 'stale30'; label = 'Surveyed, no index could be computed'; }
    return { cls, label, level, rising, days, idx, idx0, driver, n:idx.n };
  }
  const RISK_STYLE = { 'high-rising':{ c:'#9b1c1c', t:'High & rising' }, high:{ c:'#ea4d4d', t:'High' }, moderate:{ c:'#1565c0', t:'Moderate' }, low:{ c:'#17c666', t:'Low' }, stale30:{ c:'#b8bec9', t:'Not surveyed 31–60 d' }, stale60:{ c:'#6b7280', t:'Not surveyed > 60 d' }, never:{ c:'#e5e7eb', t:'Never surveyed' } };
  const COV_STYLE = { ok:{ c:'#17c666', t:'Surveyed in last 30 days' }, warn:{ c:'#ffa21d', t:'31–60 days ago' }, late:{ c:'#ea4d4d', t:'Over 60 days ago' } };
  function legendHtml(vector){
    const t = T(); const cx = (window._estEwsConfig || {}).TMHD || { mod:20, high:100 }; const idxTxt = vector === 'dengue' ? `HI or CI ≥ ${t.HI.high}%, or BI ≥ ${t.BI.high}` : vector === 'culex' ? `TMHD ≥ ${cx.high}, or Cx. larvae per dip ≥ ${t.LD.high}` : `PMHD ≥ ${t.PMHD.high}, or larvae per dip ≥ ${t.LD.high}`;
    const modTxt = vector === 'dengue' ? `HI or CI ≥ ${t.HI.mod}%, or BI ≥ ${t.BI.mod}` : vector === 'culex' ? `TMHD ≥ ${cx.mod} or Cx. larvae per dip ≥ ${t.LD.mod}` : `PMHD ≥ ${t.PMHD.mod} or larvae per dip ≥ ${t.LD.mod}`;
    const rows = [['high-rising', `${idxTxt} in the last 30 days, and at least 25% above the previous 30 days`], ['high', `${idxTxt} in the last 30 days`], ['moderate', `${modTxt} (below high) in the last 30 days`], ['low', `All indices below ${vector === 'dengue' ? t.HI.mod + '%' : 'the moderate level'} in the last 30 days`], ['stale30', 'Last survey 31–60 days ago — indices are out of date'], ['stale60', 'Last survey more than 60 days ago — needs a survey'], ['never', 'Locality seen only in the other module']];
    return `<div class="ecard ecard-p" style="font-size:12px"><div class="ekicker" style="margin:0 0 8px">What drives each colour (${vector === 'dengue' ? 'dengue · Aedes' : vector === 'culex' ? 'filaria / JE · Culex' : 'malaria · Anopheles'})</div>${rows.map(([k, txt]) => `<div style="display:flex;gap:9px;align-items:flex-start;margin-bottom:6px"><i style="flex:none;width:12px;height:12px;border-radius:50%;background:${RISK_STYLE[k].c};margin-top:3px;border:1px solid rgba(0,0,0,.15)"></i><div><b style="color:var(--e-head)">${RISK_STYLE[k].t}.</b> ${txt}</div></div>`).join('')}</div>`;
  }
  let baseKind = 'google', baseLayer = null, heatMode = false, heatLayer = null;
  // Google hybrid tiles (satellite + labels) need no key and are what the live hotspot map already uses; Esri is the fallback base
  const BASES = { google:{ url:'https://mt{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}', opt:{ subdomains:['0','1','2','3'], maxZoom:21, attribution:'Imagery © Google' } }, esri:{ url:'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', opt:{ maxZoom:19, attribution:'Imagery © Esri' } }, topo:{ url:'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}', opt:{ maxZoom:19, attribution:'© Esri' } } };
  window.estMapBase = function(k, btn){ baseKind = k; document.querySelectorAll('#map-base button').forEach(b => b.classList.toggle('on', b === btn)); if (mapObj && baseLayer){ baseLayer.remove(); baseLayer = L.tileLayer(BASES[k].url, BASES[k].opt).addTo(mapObj); baseLayer.bringToBack(); } else estRenderMaps(); };
  window.estMapHeat = function(on, btn){ heatMode = on; document.querySelectorAll('#map-heat button').forEach(b => b.classList.toggle('on', b === btn)); estRenderMaps(); };
  function drawMap(el, pts, o){ // pts: [{lat,lng,r,color,title,html,stroke,label}] — title, label and html are put into the map as HTML: pass typed text through esc()
    if (!el) return;
    if (typeof L !== 'undefined' && L.map){
      if (mapObj && mapObj._container !== el){ try{ mapObj.remove(); }catch(e){} mapObj = null; mapLayer = null; heatLayer = null; baseLayer = null; }
      if (!mapObj){ el.innerHTML = ''; mapObj = L.map(el, { zoomControl:true, attributionControl:true }); baseLayer = L.tileLayer(BASES[baseKind].url, BASES[baseKind].opt).addTo(mapObj); }
      if (mapLayer) mapLayer.remove(); mapLayer = L.layerGroup().addTo(mapObj); if (heatLayer){ heatLayer.remove(); heatLayer = null; }
      if (o && o.heat && o.heat.length){ if (L.heatLayer) heatLayer = L.heatLayer(o.heat.map(h => [h.lat, h.lng, h.w]), { radius:45, blur:30, maxZoom:15, max:1, gradient:{ 0.2:'#17c666', 0.5:'#1565c0', 0.8:'#ea4d4d', 1:'#9b1c1c' } }).addTo(mapObj); else o.heat.forEach(h => L.circle([h.lat, h.lng], { radius:150 + 350 * h.w, stroke:false, fillColor:h.w > .66 ? '#ea4d4d' : h.w > .33 ? '#1565c0' : '#17c666', fillOpacity:.28 }).addTo(mapLayer)); }
      if (o && o.lines) o.lines.forEach(ln => L.polyline(ln.pts, { color:ln.color || '#ffd600', weight:3, opacity:.9, dashArray:ln.dash || null }).addTo(mapLayer));
      if (o && o.cells) o.cells.forEach(c => { const rc = L.rectangle([[c.bounds.s, c.bounds.w], [c.bounds.n, c.bounds.e]], { color:c.color, weight:1, fillColor:c.color, fillOpacity:c.opacity || .3 }).addTo(mapLayer); if (c.html) rc.bindPopup(c.html); if (c.title) rc.bindTooltip(c.title); });
      if (o && o.circles) o.circles.forEach(c => { L.circle([c.lat, c.lng], { radius:c.r, color:c.color, weight:2, fillColor:c.color, fillOpacity:.14 }).addTo(mapLayer); const m = L.circleMarker([c.lat, c.lng], { radius:5, color:'#fff', weight:1.5, fillColor:c.color, fillOpacity:1 }).addTo(mapLayer); if (c.html) m.bindPopup(c.html); if (c.title) m.bindTooltip(c.title); });
      pts.forEach(p => { const m = L.circleMarker([p.lat, p.lng], { radius:p.r || 7, color:p.stroke || '#fff', weight:1.5, fillColor:p.color, fillOpacity:.95 }); if (p.html) m.bindPopup(p.html); if (p.title) m.bindTooltip(p.title); if (p.onClick) m.on('click', () => p.onClick(p)); m.addTo(mapLayer); if (p.label) m.bindTooltip(p.label, { permanent:true, direction:'right', className:'est-lbl' }); });
      const bp = pts.map(p => [p.lat, p.lng]).concat(((o && o.circles) || []).map(c => [c.lat, c.lng]), ((o && o.cells) || []).map(c => [c.lat, c.lng]));
      if (bp.length){ const b = L.latLngBounds(bp); mapObj.fitBounds(b.pad(0.3), { maxZoom:(o && o.maxZoom) || 14 }); } else mapObj.setView([11.7, 92.7], 8);
      setTimeout(() => mapObj.invalidateSize(), 50);
      return;
    }
    mapObj = null; // offline fallback: plain SVG plot
    const W = el.clientWidth || 640, H = el.clientHeight || 420;
    const circles = (o && o.circles) || [], cells = (o && o.cells) || [], allPts = pts.concat(circles, cells);
    if (!allPts.length){ el.innerHTML = `<div class="esub" style="height:${H}px;display:grid;place-items:center">No GPS points for this view.</div>`; return; }
    let minLa = Math.min(...allPts.map(p => p.lat)), maxLa = Math.max(...allPts.map(p => p.lat)), minLn = Math.min(...allPts.map(p => p.lng)), maxLn = Math.max(...allPts.map(p => p.lng));
    const padLa = (maxLa - minLa || 0.02) * 0.2, padLn = (maxLn - minLn || 0.02) * 0.2; minLa -= padLa; maxLa += padLa; minLn -= padLn; maxLn += padLn;
    const X = ln => 20 + (ln - minLn) / (maxLn - minLn) * (W - 40), Y = la => H - 20 - (la - minLa) / (maxLa - minLa) * (H - 40);
    let g = '';
    for (let i = 1; i < 8; i++) g += `<line x1="0" x2="${W}" y1="${H / 8 * i}" y2="${H / 8 * i}" stroke="rgba(0,0,0,.05)"/><line y1="0" y2="${H}" x1="${W / 8 * i}" x2="${W / 8 * i}" stroke="rgba(0,0,0,.05)"/>`;
    if (o && o.heat) o.heat.forEach(h => { g += `<circle cx="${X(h.lng)}" cy="${Y(h.lat)}" r="${18 + 30 * h.w}" fill="${h.w > .66 ? '#ea4d4d' : h.w > .33 ? '#1565c0' : '#17c666'}" opacity=".28"/>`; });
    if (o && o.lines) o.lines.forEach(ln => { g += `<polyline points="${ln.pts.map(p => X(p[1]) + ',' + Y(p[0])).join(' ')}" fill="none" stroke="${ln.color || '#ffd600'}" stroke-width="2.5" stroke-dasharray="${ln.dash || ''}"/>`; });
    cells.forEach(c => { g += `<rect x="${X(c.bounds.w)}" y="${Y(c.bounds.n)}" width="${Math.max(1, X(c.bounds.e) - X(c.bounds.w))}" height="${Math.max(1, Y(c.bounds.s) - Y(c.bounds.n))}" fill="${c.color}" fill-opacity="${c.opacity || .3}" stroke="${c.color}" stroke-width="1"><title>${esc(c.title || '')}</title></rect>`; });
    circles.forEach(c => { const rpx = c.r / 111320 / (maxLa - minLa) * (H - 40); g += `<circle cx="${X(c.lng)}" cy="${Y(c.lat)}" r="${rpx}" fill="${c.color}" fill-opacity=".14" stroke="${c.color}" stroke-width="2"/><circle cx="${X(c.lng)}" cy="${Y(c.lat)}" r="5" fill="${c.color}" stroke="#fff" stroke-width="1.5"><title>${esc(c.title || '')}</title></circle>`; });
    pts.forEach((p, i) => { g += `<circle cx="${X(p.lng)}" cy="${Y(p.lat)}" r="${p.r || 7}" fill="${p.color}" stroke="${p.stroke || '#fff'}" stroke-width="1.5"${p.onClick ? ` data-pi="${i}" style="cursor:pointer"` : ''}><title>${esc(p.title || '')}</title></circle>`; if (p.label) g += `<text x="${X(p.lng) + (p.r || 7) + 3}" y="${Y(p.lat) + 4}" font-size="10" font-weight="700" fill="#1c1b1f" stroke="#fff" stroke-width="3" paint-order="stroke">${esc(p.label)}</text>`; });
    el.innerHTML = `<svg width="${W}" height="${H}" style="display:block;background:var(--e-map);border-radius:6px">${g}</svg><div class="esub" style="position:absolute;left:10px;bottom:8px;font-size:11px">Offline plot (satellite tiles unavailable here) · ${pts.length} points</div>`;
    el.querySelectorAll('circle[data-pi]').forEach(c => { c.onclick = () => { const p = pts[+c.dataset.pi]; if (p && p.onClick) p.onClick(p); }; });
  }
  const TRK = { pos:'#e53935', neg:'#1565c0', path:'#ffd600', ends:'#43a047' };
  let trackQ = '', trackFrom = '', trackTo = '';
  let trackType = 'all', trackZone = 'all';
  window.estTrackFilter = function(){ trackQ = (($('#map-track-q') || {}).value || '').trim().toLowerCase(); trackFrom = ($('#map-track-from') || {}).value || ''; trackTo = ($('#map-track-to') || {}).value || ''; trackType = ($('#map-track-type') || {}).value || 'all'; trackZone = ($('#map-track-zone') || {}).value || 'all'; estRenderMaps(); };
  function trackSurveys(){
    const f = trackFrom ? new Date(trackFrom + 'T00:00:00') : null, t = trackTo ? new Date(trackTo + 'T23:59:59') : null;
    return larvalRecs().concat(adultRecs()).filter(r => r.houses.some(h => +h.lat && +h.lng) || (r.lat && r.lng) || (r.dipSites || []).some(x => +x.lat && +x.lng))
      .filter(r => (!f || (r.d && r.d >= f)) && (!t || (r.d && r.d <= t)))
      .filter(r => !trackQ || [r.locality, r.district, r.s.zone, r.s.savedBy, r.s.date, r.mod].join(' ').toLowerCase().includes(trackQ))
      .filter(r => trackType === 'all' || r.mod === trackType)
      .filter(r => trackZone === 'all' || (r.s.zone || '').trim() === trackZone)
      .sort((a, b) => (b.d || 0) - (a.d || 0));
  }
  function fillTrackZones(){ const sel = $('#map-track-zone'); if (!sel) return; const cur = sel.value || 'all'; const zs = [...new Set(larvalRecs().concat(adultRecs()).map(r => (r.s.zone || '').trim()).filter(Boolean))].sort(); sel.innerHTML = '<option value="all">All zones</option>' + zs.map(z => `<option value="${esc(z)}"${z === cur ? ' selected' : ''}>${esc(z)}</option>`).join(''); }
  const trkKey = r => r.mod + ':' + r.s.id;
  window.estOpenTrack = function(mod, id){ trackSel = mod + ':' + id; trackQ = ''; trackFrom = ''; trackTo = ''; const q = $('#map-track-q'); if (q) q.value = ''; mapTab = 'tracks'; switchSection('maps', document.getElementById('nav-maps')); document.querySelectorAll('#map-tabs button').forEach((b, i) => b.classList.toggle('on', i === 2)); setTimeout(estRenderMaps, 60); };
  window.estMapTab = function(t, btn){ mapTab = t; document.querySelectorAll('#map-tabs button').forEach(b => b.classList.toggle('on', b === btn)); estRenderMaps(); };
  window.estMapVector = function(v, btn){ mapVector = v; document.querySelectorAll('#map-vec button').forEach(b => b.classList.toggle('on', b === btn)); estRenderMaps(); };
  window.estRenderMaps = function(){
    const el = $('#est-map'), side = $('#map-side'), head = $('#map-head'); if (!el) return;
    const vecBar = $('#map-vec'); if (vecBar) vecBar.style.display = (mapTab === 'risk' || mapTab === 'sites' || mapTab === 'spatial') ? '' : 'none';
    const heatBar = $('#map-heat'); if (heatBar) heatBar.style.display = mapTab === 'risk' ? '' : 'none';
    const trackBar = $('#map-track-bar'); if (trackBar) trackBar.style.display = mapTab === 'tracks' ? '' : 'none';
    const lg0 = $('#map-legend'); if (lg0 && mapTab !== 'tracks') lg0.innerHTML = '';
    if (mapTab !== 'tracks'){ const tbl = $('#map-track-list'); const bar = $('#map-track-bar'); if (tbl && bar && tbl.parentElement !== bar) bar.appendChild(tbl); const full = $('#map-track-full'); if (full) full.style.display = 'none'; }
    if (mapTab === 'spatial'){ if (window._estSpatialMap) _estSpatialMap(el, side, head); else { drawMap(el, []); if (head) head.innerHTML = '<span class="esub">Spatial module not loaded.</span>'; } return; }
    if (mapTab === 'sites'){ if (window._estSitesMap) _estSitesMap(el, side, head, window._estVec ? _estVec() : null); else { drawMap(el, []); if (head) head.innerHTML = '<span class="esub">Breeding-site register not loaded.</span>'; } return; }
    const vecNow = window._estVec ? _estVec() : (mapVector === 'dengue' ? 'aedes' : 'anopheles'); mapVector = vecNow === 'aedes' ? 'dengue' : vecNow === 'culex' ? 'culex' : 'malaria';
    const locs = localities().filter(o => o.lat && o.lng);
    if (mapTab === 'risk'){
      const rows = locs.map(o => Object.assign({ o }, window._estGradeLoc ? _estGradeLoc(o, vecNow) : riskOf(o, mapVector)));
      const pts = rows.map(r => ({ lat:r.o.lat, lng:r.o.lng, r:heatMode ? 4 : Math.min(16, 6 + (r.n || 0) * 1.5), color:RISK_STYLE[r.cls].c, stroke:r.cls === 'high-rising' ? '#9b1c1c' : '#fff', title:esc(`${r.o.locality} — ${r.label}`), html:`<b>${esc(r.o.locality)}</b><br>${esc(r.o.district)}<br>${esc(r.label)}${r.driver ? '<br>Driven by: ' + esc(r.driver) : ''}<br>Last survey: ${r.days == null ? 'never' : r.days + ' days ago'}` }));
      const t = T(); const heat = heatMode ? rows.filter(r => ['high-rising','high','moderate','low'].includes(r.cls)).map(r => { const v = r.idx.HI != null || r.idx.BI != null ? Math.max(r.idx.HI || 0, (r.idx.BI || 0) / (t.BI.high / t.HI.high)) / t.HI.high : r.idx.TMHD != null ? Math.max((r.idx.TMHD || 0) / (((window._estEwsConfig || {}).TMHD || { high:100 }).high), (r.idx.LD || 0) / t.LD.high) : Math.max((r.idx.PMHD || 0) / t.PMHD.high, (r.idx.LD || 0) / t.LD.high); return { lat:r.o.lat, lng:r.o.lng, w:Math.max(.15, Math.min(1, v)) }; }) : null;
      drawMap(el, pts, { heat, circles: window._estCaseCircles ? _estCaseCircles('all', vecNow) : [], cells: window._estEwsCells ? _estEwsCells('all', vecNow) : [] });
      const counts = {}; rows.forEach(r => counts[r.cls] = (counts[r.cls] || 0) + 1);
      const noGps = localities().length - locs.length;
      if (head) head.innerHTML = Object.keys(RISK_STYLE).filter(k => counts[k]).map(k => `<span class="pl pl-grey" style="gap:6px"><i style="width:9px;height:9px;border-radius:50%;background:${RISK_STYLE[k].c};display:inline-block"></i>${RISK_STYLE[k].t}: ${counts[k]}</span>`).join(' ') + (window._estEwsLegend ? ' ' + _estEwsLegend('all', vecNow) : '') + (window._estCaseLegend ? ' ' + _estCaseLegend('all', vecNow) : '') + (noGps ? ` <span class="esub">· ${noGps} localities have no GPS point (manual entries) and are graded on the Alerts page instead</span>` : '');
      const top = rows.filter(r => ['high-rising','high','moderate'].includes(r.cls)).sort((a, b) => (a.cls === 'high-rising' ? 0 : a.cls === 'high' ? 1 : 2) - (b.cls === 'high-rising' ? 0 : b.cls === 'high' ? 1 : 2));
      if (side) side.innerHTML = legendHtml(mapVector) + `<div class="ecard" style="margin-top:12px"><div class="ecard-head" style="padding:12px 16px 6px"><div class="eh2" style="margin:0;font-size:13px">Localities needing action (${top.length})</div></div><div class="etbl-wrap"><table class="etbl"><tbody>${top.length ? top.slice(0, 25).map(r => `<tr><td><div class="strong">${esc(r.o.locality)}</div><div class="esub" style="font-size:11px">${esc(r.o.district)} · ${esc(r.driver || '')}${r.rising ? ' · rising' : ''}</div></td><td style="text-align:right"><span class="pl" style="background:${RISK_STYLE[r.cls].c}22;color:${RISK_STYLE[r.cls].c}">${RISK_STYLE[r.cls].t}</span></td></tr>`).join('') : '<tr><td class="esub" style="padding:12px 16px">Nothing above the action level in the last 30 days.</td></tr>'}</tbody></table></div></div>`;
    } else if (mapTab === 'coverage'){
      const cls = o => o.days == null ? 'late' : o.days <= 30 ? 'ok' : o.days <= 60 ? 'warn' : 'late';
      const pts = locs.map(o => ({ lat:o.lat, lng:o.lng, r:7, color:COV_STYLE[cls(o)].c, title:esc(`${o.locality} — last survey ${o.days == null ? 'unknown' : o.days + ' days ago'}`), html:`<b>${esc(o.locality)}</b><br>${esc(o.district)}<br>Last survey: ${o.last ? iso(o.last) : '—'} (${num(o.days)} days ago)<br>${o.larval.length} larval · ${o.adult.length} adult surveys` }));
      drawMap(el, pts);
      const all = localities(); const n30 = all.filter(o => o.days != null && o.days <= 30).length, n60 = all.filter(o => o.days > 30 && o.days <= 60).length, nL = all.filter(o => o.days == null || o.days > 60).length;
      if (head) head.innerHTML = `<span class="pl pl-ok">≤ 30 days: ${n30}</span> <span class="pl pl-warn">31–60 days: ${n60}</span> <span class="pl pl-err">Over 60 days: ${nL}</span> <span class="esub">of ${all.length} localities ever surveyed · ${all.length - locs.length} without GPS are listed only</span>`;
      const late = all.filter(o => o.days == null || o.days > 30).sort((a, b) => (b.days || 9999) - (a.days || 9999));
      if (side) side.innerHTML = `<div class="ecard ecard-p" style="font-size:12px"><div class="ekicker" style="margin:0 0 8px">Coverage colours</div>${Object.keys(COV_STYLE).map(k => `<div style="display:flex;gap:9px;align-items:center;margin-bottom:6px"><i style="width:12px;height:12px;border-radius:50%;background:${COV_STYLE[k].c};border:1px solid rgba(0,0,0,.15)"></i>${COV_STYLE[k].t}</div>`).join('')}<div class="esub" style="margin-top:6px">Days since the latest larval or adult survey of the locality.</div></div>
        <div class="ecard" style="margin-top:12px"><div class="ecard-head" style="padding:12px 16px 6px"><div class="eh2" style="margin:0;font-size:13px">Not surveyed in 30 days (${late.length})</div></div><div class="etbl-wrap"><table class="etbl"><tbody>${late.slice(0, 200).map(o => `<tr><td><div class="strong">${esc(o.locality)}</div><div class="esub" style="font-size:11px">${esc(o.district)} · last ${o.last ? iso(o.last) : '—'}</div></td><td class="num" style="white-space:nowrap;color:${o.days > 60 || o.days == null ? C.high : C.moderate}">${o.days == null ? '—' : o.days + ' d'}</td><td><button class="ebtn ebtn-sm" onclick="estScheduleResurvey(EST.dec('${enc(o.locality + '|' + o.district)}'),'moderate')">Plan</button></td></tr>`).join('') || '<tr><td class="esub" style="padding:12px 16px">Every locality was surveyed in the last 30 days.</td></tr>'}</tbody></table></div></div>`;
    } else {
      fillTrackZones(); const surveys = trackSurveys();
      let r = surveys.find(x => trkKey(x) === trackSel); if (!r){ r = surveys[0]; trackSel = r ? trkKey(r) : ''; }
      const times = x => { const st = x.houses.map(h => h.start).filter(v => v && v !== '-').sort(), en = x.houses.map(h => h.end).filter(v => v && v !== '-').sort(); const tr = x.s.track || {}; const fmt = isoT => isoT ? new Date(isoT).toLocaleTimeString('en-IN', { hour:'2-digit', minute:'2-digit', hour12:false, timeZone:'Asia/Kolkata' }) : ''; const start = fmt(tr.startTime) || st[0], end = fmt(tr.endTime) || en[en.length - 1]; let mins = null; if (tr.durationSec) mins = Math.round(tr.durationSec / 60); else if (start && end){ const [a, b] = [start, end].map(v => v.split(':').map(Number)); mins = (b[0] * 60 + b[1]) - (a[0] * 60 + a[1]); if (mins < 0) mins += 1440; } return { start:start || '—', end:end || '—', total: mins == null ? '—' : (mins >= 60 ? Math.floor(mins / 60) + ' h ' : '') + (mins % 60) + ' min' }; };
      const lst = $('#map-track-list'); if (lst) lst.innerHTML = surveys.length ? `<div class="etbl-wrap" style="max-height:620px;overflow-y:auto;overflow-x:visible"><table class="etbl trk-tbl" style="width:100%;table-layout:auto"><thead><tr><th>Date</th><th>Locality</th><th>Type</th><th>By</th><th>Start</th><th>End</th><th>Total</th></tr></thead><tbody>${surveys.slice(0, 150).map(x => { const tt = times(x); return `<tr class="${trkKey(x) === trackSel ? 'on' : ''}" onclick="estTrackPick(EST.dec('${enc(trkKey(x))}'))" style="cursor:pointer"><td style="white-space:nowrap">${esc(x.s.date || '?')}</td><td><div class="strong">${esc(x.locality)}</div></td><td>${x.mod === 'larval' ? 'Larval' : 'Adult'}${x.manual ? ' (m)' : ''}</td><td>${esc(x.s.savedBy || '')}</td><td>${tt.start}</td><td>${tt.end}</td><td style="white-space:nowrap">${tt.total}</td></tr>`; }).join('')}</tbody></table></div>${surveys.length > 150 ? `<div class="esub" style="padding:6px">${surveys.length - 150} more — narrow the search or dates</div>` : ''}` : '<div class="esub" style="padding:8px">No surveys with GPS match.</div>';
      const cnt = $('#map-track-count'); if (cnt) cnt.textContent = surveys.length + ' survey' + (surveys.length === 1 ? '' : 's') + ' with GPS';
      if (!r){ drawMap(el, []); if (head) head.innerHTML = '<span class="esub">No surveys with GPS points.</span>'; if (side) side.innerHTML = ''; return; }
      const hp = r.houses.filter(h => +h.lat && +h.lng).map((h, i) => ({ lat:+h.lat, lng:+h.lng, r:6, color:h.housePositive ? TRK.pos : TRK.neg, title:esc(`${h.houseNo || 'House ' + (i + 1)}${h.housePositive ? ' · positive' : ''}`), html:`<b>${esc(h.houseNo || 'House')}</b><br>${h.housePositive ? '<span style="color:#e53935">Positive house</span><br>' : ''}Containers ${num(h.containers)} · positive ${num(h.positive)}${h.pupal ? ' · pupae' : ''}` }));
      const dp = (r.dipSites || []).filter(x => +x.lat && +x.lng).map(x => ({ lat:+x.lat, lng:+x.lng, r:6, color:(+x.larvae || 0) + (+x.pupae || 0) > 0 ? TRK.pos : TRK.neg, stroke:'#ffd600', title:esc(`Dip site ${x.siteNo || ''}`), html:`<b>Dip site ${esc(x.siteNo || '')}</b><br>${num(x.dips)} dips · ${num(x.larvae)} larvae · ${num(x.pupae)} pupae<br>${esc(x.remark || '')}` }));
      const wp = (r.s.track && r.s.track.waypoints || []).filter(w => +w.lat && +w.lng).map(w => [+w.lat, +w.lng]);
      const pts = hp.concat(dp); if (!pts.length && r.lat && r.lng) pts.push({ lat:r.lat, lng:r.lng, r:8, color:TRK.neg, title:esc(r.locality) });
      const path = wp.length > 1 ? wp : [];
      const lines = []; if (path.length > 1) lines.push({ pts:path, color:TRK.path });
      if (hp.length > 1) lines.push({ pts:hp.map(p => [p.lat, p.lng]), color:TRK.path, dash:'4 8' });
      const ends = path.length > 1 ? path : hp.length > 1 ? hp.map(p => [p.lat, p.lng]) : [];
      if (ends.length > 1){ pts.push({ lat:ends[0][0], lng:ends[0][1], r:5, color:TRK.ends, title:'Start' }); pts.push({ lat:ends[ends.length - 1][0], lng:ends[ends.length - 1][1], r:5, color:TRK.ends, title:'End' }); }
      const wpts = (r.s.track && r.s.track.waypoints || []).filter(w => w.ts); const trackEnd = wpts.length ? new Date(Math.max(...wpts.map(w => +w.ts))) : null; const lastHouseEnd = r.houses.map(h => h.end).filter(x => x && x !== '-').sort().slice(-1)[0];
      const spread = (() => { if (hp.length < 2) return null; const la = hp.map(p => p.lat), ln = hp.map(p => p.lng); return Math.round(Math.max(Math.max(...la) - Math.min(...la), Math.max(...ln) - Math.min(...ln)) * 111320); })();
      let note = ''; if (wp.length > 1 && trackEnd && lastHouseEnd){ const te = trackEnd.toLocaleTimeString('en-IN', { hour:'2-digit', minute:'2-digit', hour12:false, timeZone:'Asia/Kolkata' }); if (te < lastHouseEnd) note += ` · recorded path stopped at ${te}, houses continued to ${lastHouseEnd} (dotted line joins the houses in order)`; }
      if (spread != null && spread < 30 && hp.length > 3) note += ` · all ${hp.length} house points lie within ${spread} m — the phone gave the same position for each house`;
      drawMap(el, pts, { lines, maxZoom:19 });
      if (head) head.innerHTML = `<span class="pl pl-acc">${r.mod === 'larval' ? 'Larval' : 'Adult'} survey</span> <b>${esc(r.locality)}</b> · ${esc(r.district)} · ${esc(r.s.date || '')} · ${hp.length} houses${dp.length ? ' · ' + dp.length + ' dip sites' : ''}${wp.length > 1 ? ' · walked path recorded' : ' · no walked path recorded'}${note}${r.mod === 'larval' ? ` · HI ${f1(r.hEx ? r.hPos / r.hEx * 100 : null)} · BI ${f1(r.hEx ? r.tPos / r.hEx * 100 : null)}` : ` · ${r.method} · ${f1(r.mh)} man-hours`}`;
      const legend = `<div class="ecard ecard-p" style="font-size:12px;margin-top:10px"><div class="ekicker" style="margin:0 0 8px">Map colours</div><div style="display:flex;flex-wrap:wrap;gap:8px 18px">${[[TRK.pos,'Positive house or dip site (larvae / pupae found)'],[TRK.neg,'Negative house, collection house or dip site'],[TRK.ends,'Start and end of the survey'],[TRK.path,'Path walked (yellow line); dotted = houses joined in logged order']].map(([c, t]) => `<div style="display:flex;gap:8px;align-items:center"><i style="width:12px;height:12px;border-radius:50%;background:${c};border:1px solid rgba(0,0,0,.2)"></i>${t}</div>`).join('')}</div><div class="esub" style="margin-top:6px">Surveyor: ${esc(r.s.savedBy || '—')}. Dip sites have a yellow ring.</div></div>`;
      const lg = $('#map-legend'); if (lg) lg.innerHTML = legend;
      if (side) side.innerHTML = ''; const full = $('#map-track-full'); const tbl = $('#map-track-list'); if (full && tbl){ full.innerHTML = ''; full.appendChild(tbl); full.style.display = ''; }
    }
  };
  window.estTrackPick = function(v){ trackSel = String(v); estRenderMaps(); };

  /* ════════════════════════ MONTHLY REPORTS ═════════════════════ */
  let rpTab = 'larval';
  const rpRange = () => { const f = $('#rp-from'), t = $('#rp-to'); const from = f && f.value ? new Date(f.value + 'T00:00:00') : new Date(today().getFullYear(), today().getMonth(), 1); const to = t && t.value ? new Date(t.value + 'T23:59:59') : today(); return [from, to]; };
  window.estRpPreset = function(p){ const n = today(); let f, t; if (p === 'month'){ f = new Date(n.getFullYear(), n.getMonth(), 1); t = n; } else if (p === 'last'){ f = new Date(n.getFullYear(), n.getMonth() - 1, 1); t = new Date(n.getFullYear(), n.getMonth(), 0); } else if (p === 'quarter'){ f = new Date(n.getFullYear(), n.getMonth() - 2, 1); t = n; } else { f = new Date(n.getFullYear(), 0, 1); t = n; } $('#rp-from').value = iso(f); $('#rp-to').value = iso(t); estRpRender(); };
  // the Annexure Excel buttons (live exporters) take the dates picked on this page
  window._estRpRange = function(){ try{ const [from, to] = rpRange(); const t2 = new Date(to); t2.setHours(23, 59, 59, 999); return { from, to:t2, label:'Reports: ' + iso(from) + ' – ' + iso(to) }; }catch(e){ return null; } };
  window.estRpTab = function(t, btn){ rpTab = t; document.querySelectorAll('#rp-tabs button').forEach(b => b.classList.toggle('on', b === btn)); estRpRender(); };
  const ANN_AN = ['An. culicifacies','An. stephensi','An. fluviatilis','An. philippinensis','An. sundaicus','An. dirus','An. minimus','An. varuna','An. annularis'];
  const ANN_JE = ['Cx. vishnui','Cx. pseudovishnui','Cx. tritaeniorhynchus'];
  const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const dmy = d => d ? String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear() : '';
  const spFind = (bySp, name) => { const k = Object.keys(bySp).find(n => n.toLowerCase().replace(/\s+/g, ' ') === name.toLowerCase()); return k ? bySp[k].n : 0; };
  function annexure2(from, to, dist){
    const L = larvalRecs().filter(r => inRange(r, from, to) && (dist === 'all' || r.district === dist));
    const by = {}; L.forEach(r => { const z = (r.s.zone && String(r.s.zone).trim()) || r.locality || 'Unknown'; const k = r.district + '||' + z.toLowerCase(); const o = by[k] = by[k] || { district:r.district, zone:z, locs:new Set(), hEx:0, hPos:0, tCont:0, tPos:0, min:r.d, max:r.d, n:0 }; if (r.locality) o.locs.add(r.locality); o.n++; o.hEx += r.hEx; o.hPos += r.hPos; o.tCont += r.tCont; o.tPos += r.tPos; if (r.d && (!o.min || r.d < o.min)) o.min = r.d; if (r.d && (!o.max || r.d > o.max)) o.max = r.d; });
    const rows = Object.values(by).sort((a, b) => a.district.localeCompare(b.district) || a.zone.localeCompare(b.zone));
    const month = from.getMonth() === to.getMonth() && from.getFullYear() === to.getFullYear() ? MONTHS[from.getMonth()] + ', ' + from.getFullYear() : MONTHS[from.getMonth()] + ' – ' + MONTHS[to.getMonth()] + ', ' + to.getFullYear();
    const cols = ['Sr. No.','Name of State','Name of Zone','Month','District / Corporation','Zone/Ward/Area/PHC','Locality','Date of survey','Name of Aedes species','No. of House Checked','No. of House positive','HI','No. of Containers Checked','No. of Containers positive','CI','BI'];
    const data = rows.map((o, i) => { const hi = o.hEx ? o.hPos / o.hEx * 100 : null, ci = o.tCont ? o.tPos / o.tCont * 100 : null, bi = o.hEx >= 100 ? o.tPos / o.hEx * 100 : null; return [i + 1, 'Andaman and Nicobar Islands', '-', month, o.district, o.zone, o.locs.size ? [...o.locs].sort().join(', ') : o.zone, dmy(o.min) + (o.max && o.max > o.min ? ' - ' + dmy(o.max) : ''), 'Aedes sp.', o.hEx, o.hPos, hi == null ? '—' : hi.toFixed(2), o.tCont, o.tPos, ci == null ? '—' : ci.toFixed(2), bi == null ? 'N/A' : bi.toFixed(2)]; });
    const num = new Set([0, 9, 10, 11, 12, 13, 14, 15]);
    return { title:'Annexure 2 — Aedes larval density report', sub:'Month: ' + month + (dist === 'all' ? '' : ' · ' + dist), head:`<tr>${cols.map((c, i) => `<th${num.has(i) ? ' class="num"' : ''}>${esc(c)}</th>`).join('')}</tr>`, body:data.length ? data.map(r => `<tr>${r.map((v, i) => `<td${num.has(i) ? ' class="num"' : ''}${i === 6 ? ' style="white-space:normal;min-width:220px;max-width:360px"' : ''}>${esc(v)}</td>`).join('')}</tr>`).join('') : '', csv:[cols, ...data], note:'One row per Zone / Ward / Area / PHC with all its localities pooled (locality column lists them; date column is the span of survey dates). HI = houses positive / houses checked × 100 · CI = containers positive / containers checked × 100 · BI = containers positive / houses checked × 100 (N/A where fewer than 100 houses were checked). Values rounded to 2 decimals.' };
  }
  function annexure1(from, to, dist){
    const A = adultRecs().filter(r => inRange(r, from, to) && (dist === 'all' || r.district === dist)).sort((a, b) => a.district.localeCompare(b.district) || (a.d - b.d));
    const month = MONTHS[from.getMonth()] + (from.getMonth() === to.getMonth() ? '' : ' – ' + MONTHS[to.getMonth()]) + ', ' + to.getFullYear();
    const g1 = ['S. No.','Zone','District (Name with code)','PHC','Locality','Date of Collection','Time of collection'];
    const head1 = `<tr>${g1.map(c => `<th rowspan="3">${esc(c)}</th>`).join('')}<th colspan="2">Time spent in hours</th><th colspan="${ANN_AN.length * 3}">Malaria vectors</th><th colspan="3">Filaria vector</th><th colspan="3">Dengue vectors</th><th colspan="${ANN_JE.length * 3}">Japanese Encephalitis &amp; Kala-azar vectors</th></tr>`;
    const head2 = `<tr><th rowspan="2">Indoor</th><th rowspan="2">Outdoor</th>${ANN_AN.map((n, i) => `<th colspan="3">${String(i + 1).padStart(2, '0')} - ${esc(n)}</th>`).join('')}<th colspan="3">Cx. quinquefasciatus</th><th colspan="3">Other vector sp. (Aedes niveus)</th>${ANN_JE.map((n, i) => `<th colspan="3">${String(i + 1).padStart(2, '0')} - ${esc(n)}</th>`).join('')}</tr>`;
    const head3 = `<tr>${ANN_AN.map(() => '<th>Male</th><th>Female</th><th>PMHD</th>').join('')}<th>Male</th><th>Female</th><th>TMHD</th><th>Male</th><th>Female</th><th>TMHD</th>${ANN_JE.map(() => '<th>Male</th><th>Female</th><th>PMHD</th>').join('')}</tr>`;
    const csvCols = [...g1, 'Time spent indoor (h)', 'Time spent outdoor (h)', ...ANN_AN.flatMap(n => [n + ' Male', n + ' Female', n + ' PMHD']), 'Cx. quinquefasciatus Male', 'Cx. quinquefasciatus Female', 'Cx. quinquefasciatus TMHD', 'Aedes niveus Male', 'Aedes niveus Female', 'Aedes niveus TMHD', ...ANN_JE.flatMap(n => [n + ' Male', n + ' Female', n + ' PMHD'])];
    const data = A.map((r, i) => { const indoor = r.method.startsWith('Resting') ? r.mh : 0, outdoor = r.method.startsWith('Resting') ? 0 : r.mh; const per = n => r.mh ? (n / r.mh).toFixed(2) : '—';
      const isT = t => t && t !== '-' && /\d/.test(t); const times = r.houses.map(h => h.start).filter(isT).sort(); const ends = r.houses.map(h => h.end).filter(isT).sort(); const timeStr = times.length ? times[0] + (ends.length ? ' – ' + ends[ends.length - 1] : '') : '';
      const sp = n => { const c = spFind(r.bySp, n); return ['—', c, per(c)]; }; const per10 = n => r.mh ? (n * 10 / r.mh).toFixed(2) : '—'; const spT = n => { const c = spFind(r.bySp, n); return ['—', c, per10(c)]; };
      return [i + 1, r.s.zone || '', r.district, r.s.zone || r.locality, r.locality, r.s.date || '', timeStr, indoor ? indoor.toFixed(2) : '', outdoor ? outdoor.toFixed(2) : '', ...ANN_AN.flatMap(sp), ...spT('Cx. quinquefasciatus'), ...(function(){ const c = Object.keys(r.bySp).filter(n => /niveus/i.test(n)).reduce((a, n) => a + r.bySp[n].n, 0); return ['—', c, per10(c)]; })(), ...ANN_JE.flatMap(sp)]; });
    return { title:'Annexure 1 — Adult Vector Density Report for the Month ' + month, sub:'Name of the State: Andaman and Nicobar Islands' + (dist === 'all' ? '' : ' · ' + dist), head:head1 + head2 + head3, body:data.length ? data.map(r => `<tr>${r.map((v, i) => `<td${i >= 7 || i === 0 ? ' class="num"' : ''}>${esc(v)}</td>`).join('')}</tr>`).join('') : '', csv:[csvCols, ...data], note:'One row per collection. PMHD / TMHD = specimens of that species per man-hour of the collection. The field app records counts per species (indoor / outdoor), not by sex, so counts are shown under Female and Male is left blank until the field form gains a male / female split. Time spent is placed under Indoor for resting collections and Outdoor for landing / HLC collections.' };
  }
  let rpCache = null;
  window.estRpRender = function(){
    const wrap = $('#rp-table'); if (!wrap) return;
    if (!$('#rp-from').value) estRpPreset('month');
    const dsel = $('#rp-dist'); if (dsel && dsel.options.length < 2){ const ds = [...new Set(larvalRecs().concat(adultRecs()).map(r => r.district).filter(Boolean))].sort(); dsel.innerHTML = '<option value="all">All districts</option>' + ds.map(d => `<option value="${esc(d)}">${esc(d)}</option>`).join(''); }
    const [from, to] = rpRange(); const dist = ($('#rp-dist') || {}).value || 'all';
    const t = rpTab === 'larval' ? annexure2(from, to, dist) : annexure1(from, to, dist); rpCache = t;
    const ttl = $('#rp-title'); if (ttl) ttl.textContent = t.title;
    const sub = $('#rp-sub'); if (sub) sub.textContent = t.sub + ' · ' + from.toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' }) + ' to ' + to.toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' });
    wrap.innerHTML = t.body ? `<table class="etbl rp-tbl ann"><thead>${t.head}</thead><tbody>${t.body}</tbody></table><div class="esub" style="padding:8px 2px">${t.note}</div>` : '<div class="esub" style="padding:18px">No surveys in this period.</div>';
    const cnt = $('#rp-count'); if (cnt) cnt.textContent = t.csv.length > 1 ? (t.csv.length - 1) + ' rows' : '';
  };
  window.estRpPrint = function(){ const w = window.open('', '_blank'); if (!w) return; const tbl = $('#rp-table').innerHTML; w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc($('#rp-title').textContent)}</title><style>body{font-family:Arial,sans-serif;font-size:10px;color:#111;padding:14px}h1{font-size:14px;margin:0 0 2px}p{margin:0 0 8px;color:#444}table{border-collapse:collapse;width:100%}th,td{border:1px solid #777;padding:3px 5px;text-align:left;vertical-align:middle}th{background:#eee;font-size:9px;text-align:center}.num{text-align:right}.esub{font-size:9px;color:#555;margin-top:6px}@page{size:A3 landscape;margin:10mm}</style></head><body><h1>${esc($('#rp-title').textContent)}</h1><p>${esc(($('#rp-sub') || {}).textContent || '')} · Entomological Surveillance Tool, NVBDCP-SHS, A &amp; N Islands · generated ${new Date().toLocaleString('en-IN')}</p>${tbl}<script>setTimeout(function(){window.print()},300)<\/script></body></html>`); w.document.close(); };
  window.estRpCsv = function(){ if (!rpCache) return; const rows = rpCache.csv.map(r => r.map(v => '"' + csvSafe(v).replace(/"/g, '""') + '"').join(',')); const blob = new Blob([rows.join('\n')], { type:'text/csv' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = rpCache.title.replace(/[^\w]+/g, '_') + '.csv'; a.click(); };

  /* ════════════════════════ AEDES RISK (simple view) ═══════════ */
  window.estRiskPeriod = function(p, btn){ document.querySelectorAll('#rk-period button').forEach(b => b.classList.toggle('on', b === btn)); const cr = $('#rk-custom'); if (cr) cr.style.display = p === 'custom' ? 'flex' : 'none'; if (p === 'custom'){ const f = $('#rk-from'), t = $('#rk-to'); if (f && t && f.value && t.value){ $('#risk-from').value = f.value; $('#risk-to').value = t.value; try{ switchRiskPeriod('custom'); updateRiskCard('custom'); }catch(e){} } } else { try{ switchRiskPeriod(p); }catch(e){} } estRenderRisk(); };
  let rkVector = 'dengue';
  window.estRiskVector = function(v, btn){ rkVector = v; document.querySelectorAll('#rk-vec button').forEach(b => b.classList.toggle('on', b === btn)); estRenderRisk(); };
  window.estRenderRisk = function(){
    const el = $('#rk-list'); if (!el) return;
    let range; try{ range = _riskDateRange(_riskPeriod); }catch(e){ range = {}; }
    const inR = s => { if (!(range && (range.from || range.to))) return true; try{ return _inPeriod(s, range); }catch(e){ return true; } };
    const lbl = $('#rk-period-label'); if (lbl) lbl.textContent = (range && range.label) || '';
    document.querySelectorAll('#rk-period button').forEach(b => b.classList.toggle('on', (b.getAttribute('onclick') || '').includes("'" + _riskPeriod + "'")));
    const t = T(); const leg = $('#rk-legend'), sumEl = $('#rk-summary'), hd = $('#rk-head'), ttl = $('#rk-title'), exp = $('#rk-exports');
    if (rkVector === 'dengue'){
      let src; try{ src = _riskModuleData(); }catch(e){ src = [].concat(allLarval, allManualLarval); }
      src = src.filter(inR);
      const by = {}; src.forEach(s => { const k = locKey(s); const o = by[k] = by[k] || { locality:(s.location || 'Unknown').trim(), district:_sDist(s), zone:(s.zone || '').trim(), n:0, hEx:0, hPos:0, tCont:0, tPos:0 }; o.n++; o.hEx += _hEx(s); o.hPos += _hPos(s); o.tCont += _tCont(s); o.tPos += _tPos(s); o.pupH = (o.pupH || 0) + ((s.houses || []).length ? (s.houses || []).filter(h => (+h.pupal || 0) > 0).length : 0); });
      const rows = Object.values(by).map(o => { o.HI = o.hEx ? o.hPos / o.hEx * 100 : null; o.CI = o.tCont ? o.tPos / o.tCont * 100 : null; o.BI = o.hEx >= 100 ? o.tPos / o.hEx * 100 : null; o.PI = o.hEx ? o.pupH / o.hEx * 100 : null; const ks = ['HI','CI','BI']; o.level = ks.map(k => lvlOf(k, o[k])).reduce((x, y) => rank[y] > rank[x] ? y : x, 'na'); o.driver = ks.filter(k => lvlOf(k, o[k]) === o.level && o.level !== 'na').join(', '); return o; }).sort((a, b) => rank[b.level] - rank[a.level] || (b.HI || 0) - (a.HI || 0));
      const cnt = { high:0, moderate:0, low:0, na:0 }; rows.forEach(r => cnt[r.level]++);
      if (ttl) ttl.textContent = 'Aedes breeding risk by locality (dengue)';
      if (hd) hd.innerHTML = '<tr><th>Level</th><th>Locality</th><th class="num">HI %</th><th class="num">CI %</th><th class="num">BI</th><th class="num">Houses</th><th class="num">Surveys</th><th>Driven by</th></tr>';
      if (sumEl) sumEl.innerHTML = `<span class="pl pl-err">High: ${cnt.high}</span> <span class="pl pl-mod">Moderate: ${cnt.moderate}</span> <span class="pl pl-ok">Low: ${cnt.low}</span> <span class="esub">${rows.length} localities · ${src.length} larval surveys</span>`;
      if (leg) leg.innerHTML = `<span class="pl pl-err">High</span> HI or CI ≥ ${t.HI.high}%, or BI ≥ ${t.BI.high} &nbsp; <span class="pl pl-mod">Moderate</span> HI or CI ≥ ${t.HI.mod}%, or BI ≥ ${t.BI.mod} &nbsp; <span class="pl pl-ok">Low</span> below that &nbsp; <span class="esub">· BI marked * where under 100 houses · thresholds from Settings</span>`;
      if (exp) exp.style.display = '';
      // the same structure as the PDF: overall indices, district table + Fig 1, region table + Fig 2, locations by district, breeding containers by district
      const byD = {}, byZ = {}, byDC = {}; src.forEach(sv => { const dk = _sDist(sv), zk = (sv.zone && String(sv.zone).trim()) || (sv.location || 'Unknown').trim(); const a = byD[dk] = byD[dk] || { name:dk, hEx:0, hPos:0, tC:0, tP:0, n:0 }; const z = byZ[dk + '||' + zk] = byZ[dk + '||' + zk] || { name:zk, district:dk, hEx:0, hPos:0, tC:0, tP:0, n:0 }; [a, z].forEach(o => { o.hEx += _hEx(sv); o.hPos += _hPos(sv); o.tC += _tCont(sv); o.tP += _tPos(sv); o.n++; });
        const cc = byDC[dk] = byDC[dk] || {}; const addC = c => { if (!c || !c.name) return; cc[c.name] = (cc[c.name] || 0) + (+c.positive || 0); }; const hc = (sv.houses || []).filter(h => (h.contDetails || []).length); if (hc.length) hc.forEach(h => h.contDetails.forEach(addC)); else (sv.contDetails || sv.containerSummary || []).forEach(addC); });
      const fin = o => { o.hi = o.hEx ? o.hPos / o.hEx * 100 : 0; o.ci = o.tC ? o.tP / o.tC * 100 : 0; o.bi = o.hEx >= 100 ? o.tP / o.hEx * 100 : null; o.lv = [lvlOf('HI', o.hi), lvlOf('CI', o.ci)].concat([o.bi == null ? 'na' : lvlOf('BI', o.bi)]).reduce((x, y) => rank[y] > rank[x] ? y : x, 'na'); return o; };
      const dEnt = Object.values(byD).map(fin).sort((a, b) => a.name.localeCompare(b.name)), zEnt = Object.values(byZ).map(fin).filter(z => z.n > 0).sort((a, b) => a.district.localeCompare(b.district) || b.hi - a.hi);
      const totH = src.reduce((a, sv) => a + _hEx(sv), 0), totHP = src.reduce((a, sv) => a + _hPos(sv), 0), totC = src.reduce((a, sv) => a + _tCont(sv), 0), totP = src.reduce((a, sv) => a + _tPos(sv), 0);
      const ov = { hi: totH ? totHP / totH * 100 : null, ci: totC ? totP / totC * 100 : null, bi: totH >= 100 ? totP / totH * 100 : null };
      const lvTxt = l => l === 'na' ? 'No data' : l === 'high' ? 'High risk' : l === 'moderate' ? 'Moderate' : 'Low risk';
      const kpiBox = (lab, v, k, sub) => { const l = v == null ? 'na' : lvlOf(k, v); return `<div class="ecard ecard-p ekpi" style="text-align:center"><div class="ekpi-lab">${lab}</div><div class="ekpi-val" style="color:${lvlColor(k, v)}">${f1(v)}</div><div class="ekpi-sub">${pill(l === 'na' ? 'grey' : l, lvTxt(l))} · ${sub}</div></div>`; };
      const facet = (title, key, thr) => `<section class="ecard ecard-p" style="min-width:0"><div class="esub" style="font-weight:700;color:var(--e-head);margin-bottom:4px">${title}</div>${dEnt.length ? chart({ labels:dEnt.map(d => d.name.replace('North and Middle Andaman', 'N&M Andaman')), series:[{ name:title, type:'bar', color:C.c1, values:dEnt.map(d => d[key]) }], thr, thrLabel:'high ≥ ' + thr, height:170, minMax:thr * 1.2 }).replace(/<div style="display:flex;flex-wrap:wrap;gap:12px;margin-top:6px">[\s\S]*$/, '') : '<div class="esub">No data.</div>'}</section>`;
      const cell = (k, v) => k === 'BI' ? `<td class="num" style="color:${lvlColor('BI', v)}">${v == null ? 'N/A' : f1(v)}</td><td>${v == null ? '<span class="esub">under 100 houses</span>' : pill(lvlOf('BI', v), lvTxt(lvlOf('BI', v)))}</td>` : `<td class="num" style="color:${lvlColor(k, v)}">${f1(v)}</td><td>${pill(lvlOf(k, v) === 'na' ? 'grey' : lvlOf(k, v), lvTxt(lvlOf(k, v)))}</td>`;
      const rk = ['HI','CI','BI'];
      const tblRow = (o, nameCell) => `<tr>${nameCell}${rk.map(k => cell(k, o[k.toLowerCase()])).join('')}<td class="num">${o.hEx}</td><td class="num">${o.n}</td></tr>`;
      const head = first => `<thead><tr><th>${first}</th>${rk.map(k => `<th class="num">${k}${k === 'BI' ? ' †' : ''}</th><th>${k} risk</th>`).join('')}<th class="num">Houses</th><th class="num">Surveys</th></tr></thead>`;
      const contHtml = Object.keys(byDC).sort().map(d => { const rowsC = Object.entries(byDC[d]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 8); if (!rowsC.length) return ''; const tot = rowsC.reduce((a, x) => a + x[1], 0) || 1; return `<div><div class="esub" style="font-weight:700;color:var(--e-head);margin-bottom:6px">${esc(d)}</div>${hbars(rowsC.map(([n, v]) => ({ label:n, v:v / tot * 100, text:v + ' (' + (v / tot * 100).toFixed(0) + '%)', color:C.c1 })), { labelW:140 })}</div>`; }).join('');
      // monthly trend over the period, level distribution and top localities
      const mset = [...new Set(src.map(sv => { const d = _parseSDate(sv.date); return d ? mKey(d) : null; }).filter(Boolean))].sort(); const mLast = mset.slice(-12);
      const mAgg = mLast.map(m => { const rs = src.filter(sv => { const d = _parseSDate(sv.date); return d && mKey(d) === m; }); const h = rs.reduce((a, sv) => a + _hEx(sv), 0), hp = rs.reduce((a, sv) => a + _hPos(sv), 0), c = rs.reduce((a, sv) => a + _tCont(sv), 0), cp = rs.reduce((a, sv) => a + _tPos(sv), 0); return { HI: h ? hp / h * 100 : null, CI: c ? cp / c * 100 : null, BI: h >= 100 ? cp / h * 100 : null, n: rs.length }; });
      const lvCount = { high:0, moderate:0, low:0, na:0 }; rows.forEach(r => lvCount[r.level]++);
      const top = rows.filter(r => r.HI != null).slice(0, 15);
      const extraCharts = `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px;margin-bottom:14px">
        <section class="ecard ecard-p" style="min-width:0"><div class="eh2" style="margin:0 0 6px">Indices by month in this period</div>${mLast.length ? chart({ labels:mLast.map(mLabel), series:[{ name:'HI %', color:C.c1, type:'bar', values:mAgg.map(o => o.HI) }, { name:'CI %', color:C.c3, type:'bar', values:mAgg.map(o => o.CI) }, { name:'BI', color:C.c2, type:'bar', values:mAgg.map(o => o.BI) }], thr:t.HI.high, thr2:20, thr2Label:'BI danger ≥ 20', thrLabel:'HI / CI high ≥ ' + t.HI.high, height:190 }) : '<div class="esub">No dated surveys.</div>'}</section>
        <section class="ecard ecard-p" style="min-width:0"><div class="eh2" style="margin:0 0 6px">Localities by risk level</div>${hbars([['high','High risk',C.high],['moderate','Moderate',C.moderate],['low','Low risk',C.low],['na','No data',C.na]].map(([k, l, c]) => ({ label:l, v:lvCount[k], text:lvCount[k] + ' (' + (rows.length ? (lvCount[k] / rows.length * 100).toFixed(0) : 0) + '%)', color:c })), { labelW:110, minMax:1 })}<div class="esub" style="margin-top:8px">${rows.length} localities surveyed in the period; level = worst of HI, CI, BI against the thresholds.</div></section>
        <section class="ecard ecard-p" style="min-width:0"><div class="eh2" style="margin:0 0 6px">Highest House Index — top ${top.length} localities</div>${top.length ? hbars(top.map(r => ({ label:r.locality + ' · ' + r.district.split(' ')[0], v:r.HI, text:f1(r.HI) + '%', color:lvlColor('HI', r.HI) })), { labelW:170, minMax:t.HI.high }) : '<div class="esub">No data.</div>'}</section>
      </div>`;
      const ch = $('#rk-charts'); if (ch) ch.innerHTML = `
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;margin-bottom:14px">${kpiBox('House Index (HI)', ov.hi, 'HI', totHP + ' of ' + totH.toLocaleString() + ' houses')}${kpiBox('Container Index (CI)', ov.ci, 'CI', totP + ' of ' + totC.toLocaleString() + ' containers')}${kpiBox('Breteau Index (BI)', ov.bi, 'BI', totH >= 100 ? 'positive containers per 100 houses' : 'needs 100 houses')}</div>
        ${extraCharts}
        <section class="ecard" style="margin-bottom:12px"><div class="ecard-head" style="padding:12px 16px 6px"><div class="eh2">District-level indices</div></div><div class="etbl-wrap"><table class="etbl">${head('District')}<tbody>${dEnt.map(d => tblRow(d, `<td class="strong">${esc(d.name)}</td>`)).join('') || '<tr><td colspan="9" class="esub" style="padding:14px">No larval surveys in this period.</td></tr>'}</tbody></table></div></section>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px;margin-bottom:6px">${idxOn('HI') ? facet('House Index (HI %)', 'hi', t.HI.high) : ''}${idxOn('CI') ? facet('Container Index (CI %)', 'ci', t.CI.high) : ''}${idxOn('BI') ? facet('Breteau Index (BI)', 'bi', t.BI.high) : ''}</div>
        <div class="esub" style="margin:0 0 14px"><b>Fig 1. District-level comparison.</b> HI, CI and BI by district on a common scale; dashed line = high threshold. BI blank where fewer than 100 houses.</div>
        ${zEnt.length ? `<section class="ecard" style="margin-bottom:12px"><div class="ecard-head" style="padding:12px 16px 6px"><div class="eh2">Region-wise indices</div></div><div class="etbl-wrap"><table class="etbl">${head('District · Region')}<tbody>${zEnt.map(z => tblRow(z, `<td><div class="strong">${esc(z.name)}</div><div class="esub">${esc(z.district)}</div></td>`)).join('')}</tbody></table></div></section>
        <section class="ecard ecard-p" style="margin-bottom:6px"><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px">${[['hi','House Index (HI %)',t.HI.high],['ci','Container Index (CI %)',t.CI.high],['bi','Breteau Index (BI)',t.BI.high]].filter(x => idxOn(x[0].toUpperCase())).map(([k, ttl, thr]) => `<div><div class="esub" style="margin-bottom:6px">${ttl} · high ≥ ${thr}</div>${hbars(zEnt.slice(0, 30).map(z => ({ label:z.name + ' · ' + z.district.split(' ')[0], v:z[k] == null ? 0 : z[k], text:z[k] == null ? 'n/a' : f1(z[k]), color:z[k] == null ? 'var(--e-bdr2)' : z[k] >= thr ? C.high : z[k] >= 1 ? C.moderate : C.low })), { labelW:150, minMax:thr })}</div>`).join('')}</div></section>
        <div class="esub" style="margin:0 0 14px"><b>Fig 2. Region-level comparison</b>, grouped by district on a common scale; dashed line = high threshold.${zEnt.length > 30 ? ' Showing the 30 regions with the highest HI; the PDF lists all ' + zEnt.length + '.' : ''}</div>` : ''}
        ${contHtml ? `<section class="ecard ecard-p" style="margin-bottom:12px"><div class="eh2" style="margin-bottom:4px">Breeding-preferred containers by district</div><div class="esub" style="margin-bottom:10px">Positive containers by type (share of the district's positives).</div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px">${contHtml}</div></section>` : ''}
        <div class="ecard-head" style="padding:4px 0 6px"><div class="eh2">Location breakdown by district</div><div class="esub">Every locality in the period, worst first.</div></div>`;
      const grouped = {}; rows.forEach(r => (grouped[r.district] = grouped[r.district] || []).push(r));
      el.innerHTML = rows.length ? Object.keys(grouped).sort().map(d => `<tr><td colspan="8" style="background:var(--e-sf2);font-weight:700;color:var(--e-head)">${esc(d)} · ${grouped[d].length} localities</td></tr>` + grouped[d].map(r => `<tr><td>${pill(r.level === 'na' ? 'grey' : r.level, r.level === 'na' ? 'No data' : r.level[0].toUpperCase() + r.level.slice(1))}</td><td><div class="strong">${esc(r.locality)}</div><div class="esub" style="font-size:11.5px">${r.zone && r.zone !== r.district ? esc(r.zone) : ''}</div></td>${['HI','CI','BI'].map(k => `<td class="num" style="color:${lvlColor(k, r[k])}">${f1(r[k])}</td>`).join('')}<td class="num">${r.hEx}</td><td class="num">${r.n}</td><td class="esub">${esc(r.driver)}</td></tr>`).join('')).join('') : '<tr><td colspan="8" class="esub" style="padding:16px">No larval surveys in this period.</td></tr>';
    } else {
      const A = adultRecs().filter(r => inR(r.s)), Ld = larvalRecs().filter(r => r.nd > 0 && inR(r.s));
      const by = {}; A.forEach(r => { const o = by[r.key] = by[r.key] || { locality:r.locality, district:r.district, zone:(r.s.zone || '').trim(), nA:0, nL:0, mh:0, an:0, nc:0, tot:0, nd:0, nl:0, sites:0, posSites:0 }; o.nA++; o.mh += r.mh; o.an += r.an; o.nc += r.nc; o.tot += r.tot; });
      Ld.forEach(r => { const o = by[r.key] = by[r.key] || { locality:r.locality, district:r.district, zone:(r.s.zone || '').trim(), nA:0, nL:0, mh:0, an:0, tot:0, nd:0, nl:0, sites:0, posSites:0 }; o.nL++; o.nd += r.nd; o.nl += r.nl; o.sites += r.sites; o.posSites += r.posSites; });
      const rows = Object.values(by).map(o => { o.PMHD = o.mh ? o.nc / o.mh : null; o.LD = o.nd ? o.nl / o.nd : null; o.level = [lvlOf('PMHD', o.PMHD), lvlOf('LD', o.LD)].reduce((x, y) => rank[y] > rank[x] ? y : x, 'na'); o.driver = [['PMHD', o.PMHD], ['LD', o.LD]].filter(([k, v]) => lvlOf(k, v) === o.level && o.level !== 'na').map(([k]) => k === 'LD' ? 'larvae / dip' : 'PMHD').join(', '); return o; }).sort((a, b) => rank[b.level] - rank[a.level] || (b.PMHD || 0) - (a.PMHD || 0));
      const cnt = { high:0, moderate:0, low:0, na:0 }; rows.forEach(r => cnt[r.level]++);
      if (ttl) ttl.textContent = 'Anopheles density by locality (malaria)';
      if (hd) hd.innerHTML = '<tr><th>Level</th><th>Locality</th><th class="num">An. / man-hour</th><th class="num">Man-hours</th><th class="num">Larvae / dip</th><th class="num">Dips</th><th class="num">Sites +ve</th><th class="num">Collections</th><th>Driven by</th></tr>';
      if (sumEl) sumEl.innerHTML = `<span class="pl pl-err">High: ${cnt.high}</span> <span class="pl pl-mod">Moderate: ${cnt.moderate}</span> <span class="pl pl-ok">Low: ${cnt.low}</span> <span class="esub">${rows.length} localities · ${A.length} adult collections · ${Ld.length} dipping surveys</span>`;
      if (leg) leg.innerHTML = `<span class="pl pl-err">High</span> PMHD ≥ ${t.PMHD.high}, or larvae per dip ≥ ${t.LD.high} &nbsp; <span class="pl pl-mod">Moderate</span> PMHD ≥ ${t.PMHD.mod} or larvae per dip ≥ ${t.LD.mod} &nbsp; <span class="pl pl-ok">Low</span> below that &nbsp; <span class="esub">· anophelines from the species breakdown of resting / landing collections · dipping is Anopheles + Culex combined until the field form records them separately</span>`;
      if (exp) exp.style.display = 'none'; const ch2 = $('#rk-charts'); if (ch2) ch2.innerHTML = '';
      el.innerHTML = rows.length ? rows.map(r => `<tr><td>${pill(r.level === 'na' ? 'grey' : r.level, r.level === 'na' ? 'No data' : r.level[0].toUpperCase() + r.level.slice(1))}</td><td><div class="strong">${esc(r.locality)}</div><div class="esub" style="font-size:11.5px">${esc(r.district)}${r.zone && r.zone !== r.district ? ' · ' + esc(r.zone) : ''}</div></td><td class="num" style="color:${lvlColor('PMHD', r.PMHD)}">${f2(r.PMHD)}</td><td class="num">${f1(r.mh)}</td><td class="num" style="color:${lvlColor('LD', r.LD)}">${f2(r.LD)}</td><td class="num">${num(r.nd)}</td><td class="num">${r.sites ? num(r.posSites) + ' / ' + num(r.sites) : '—'}</td><td class="num">${num(r.nA)}</td><td class="esub">${esc(r.driver)}</td></tr>`).join('') : '<tr><td colspan="9" class="esub" style="padding:16px">No adult collections or dipping in this period.</td></tr>';
    }
  };

  /* ════════════════════════ HOME ════════════════════════════════
     One filter bar (period + district) drives the headline numbers, the needs-action lists,
     the risk map, the two monthly trend graphs and the field-team table. The detailed
     analytics tables live on the Analytics page; the survey table on the Survey list page. */
  function exOpts(){
    const all = larvalRecs().concat(adultRecs());
    const el = $('#ex-dist'); if (!el) return; const cur = el.value || 'all';
    const ds = [...new Set(all.map(r => r.district).filter(Boolean))].sort();
    el.innerHTML = '<option value="all">All districts</option>' + ds.map(v => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(v)}</option>`).join('');
  }
  const homeDistF = r => anDist === 'all' || r.district === anDist;
  function homeSubText(){ return fmtR(anFrom, anTo) + (anDist === 'all' ? ' · all districts' : ' · ' + anDist); }
  window.estExRender = function(){
    const f = $('#ex-from'), t = $('#ex-to'); if (!f || !t) return; exOpts();
    if (!f.value || !t.value) estExPreset('month', null, true);
    let from = new Date(f.value + 'T00:00:00'), to = new Date(t.value + 'T23:59:59');
    if (isNaN(from) || isNaN(to)){ estExPreset('month', null, true); from = new Date(f.value + 'T00:00:00'); to = new Date(t.value + 'T23:59:59'); }
    if (from > to){ const x = from; from = new Date(to.getFullYear(), to.getMonth(), to.getDate()); to = new Date(x.getFullYear(), x.getMonth(), x.getDate(), 23, 59, 59); f.value = iso(from); t.value = iso(to); }
    anFrom = from; anTo = to; anDist = ($('#ex-dist') || {}).value || 'all'; window._estAnSync = true;
    const sub = $('#ex-sub'); if (sub) sub.textContent = homeSubText();
    estRenderHome();
  };
  window.estExPreset = function(p, btn, quiet){ const n = today(); let f, t = n; if (p === 'week') f = new Date(n.getFullYear(), n.getMonth(), n.getDate() - 6); else if (p === '30') f = new Date(n.getFullYear(), n.getMonth(), n.getDate() - 29); else if (p === 'month') f = new Date(n.getFullYear(), n.getMonth(), 1); else if (p === 'year') f = new Date(n.getFullYear(), 0, 1); else f = null;
    document.querySelectorAll('#ex-presets button').forEach(b => b.classList.toggle('on', b === btn || (!btn && (b.getAttribute('onclick') || '').includes("'" + p + "'"))));
    if (f){ $('#ex-from').value = iso(f); $('#ex-to').value = iso(t); } if (!quiet) estExRender(); };
  window.estExReset = function(){ const d = $('#ex-dist'); if (d) d.value = 'all'; estExPreset('month', null, true); estExRender(); };

  window.estRenderHome = function(){
    if (!$('#ehome')) return;
    const from = anFrom, to = anTo;
    const L = larvalRecs().filter(r => inRange(r, from, to) && homeDistF(r)), A = adultRecs().filter(r => inRange(r, from, to) && homeDistF(r));
    const span = to - from + 1, pFrom = new Date(from - span), pTo = new Date(from - 1);
    const Lp = larvalRecs().filter(r => inRange(r, pFrom, pTo) && homeDistF(r)), Ap = adultRecs().filter(r => inRange(r, pFrom, pTo) && homeDistF(r));
    try{ const vc = $('#ov-vectors'); if (vc) vc.innerHTML = homeVectors(L, A); }catch(e){ console.warn('home vectors', e); }
    const kp = $('#ov-kpis'); if (kp) kp.innerHTML = homeKpis(L, A, Lp, Ap, span) + homeMoreKpis(L, A, from, to);
    try{ if (window._estTeamSnapshot) _estTeamSnapshot(); }catch(e){}
    try{ const sc = $('#ov-score'); if (sc && window._estScorePanel) sc.innerHTML = _estScorePanel(anDist); }catch(e){ console.warn('score panel', e); }
    try{ homeAction(); }catch(e){ console.warn('home action', e); }
    try{ if (window._estWeeklyNote) _estWeeklyNote(); }catch(e){}
    try{ renderHomeMap(); }catch(e){ console.warn('home map', e); }
    try{ homeTrends(); }catch(e){ console.warn('home trends', e); }
    try{ homeTeam(); }catch(e){ console.warn('home team', e); }
  };
  // 2. headline numbers: surveys, houses, Aedes indices with their risk colour, PMHD — each against the previous period of equal length
  function homeKpis(L, A, Lp, Ap, span){
    const vv = window._estVec ? _estVec() : 'aedes'; if (vv !== 'aedes' && window._estVecKpis) return _estVecKpis(vv, L, A, Lp, Ap, span);
    const sum = (rs, k) => rs.reduce((a, r) => a + (r[k] || 0), 0);
    const hEx = sum(L, 'hEx'), hPos = sum(L, 'hPos'), tC = sum(L, 'tCont'), tP = sum(L, 'tPos'), mh = sum(A, 'mh'), nc = sum(A, 'nc');
    const hExP = sum(Lp, 'hEx'), mhP = sum(Ap, 'mh'), ncP = sum(Ap, 'nc');
    const ix = { HI: hEx ? hPos / hEx * 100 : null, CI: tC ? tP / tC * 100 : null, BI: hEx >= 100 ? tP / hEx * 100 : null };
    const PMHD = mh ? nc / mh : null, PMHDp = mhP ? ncP / mhP : null;
    const pDays = Math.max(1, Math.round(span / DAY));
    const delta = (a, b, dp) => a == null || b == null ? '' : `<span class="pl ${a > b ? 'pl-err' : a < b ? 'pl-ok' : 'pl-grey'}">${a > b ? '▲' : a < b ? '▼' : '■'} ${Math.abs(a - b).toFixed(dp || 0)}</span> vs previous ${pDays} days`;
    const level = ['HI','CI','BI'].map(k => lvlOf(k, ix[k])).reduce((x, y) => rank[y] > rank[x] ? y : x, 'na');
    const lvPill = level === 'na' ? '<span class="pl pl-grey">No index yet</span>' : pill(level, level === 'high' ? 'High risk' : level === 'moderate' ? 'Moderate' : 'Low risk');
    return kpi('Surveys done', L.length + A.length, `${delta(L.length + A.length, Lp.length + Ap.length) || 'in the period'}<div class="esub" style="font-size:11.5px;margin-top:2px">${L.length} larval · ${A.length} adult</div>`)
      + kpi('Houses checked', hEx.toLocaleString(), `${delta(hEx, hExP) || 'in larval surveys'}<div class="esub" style="font-size:11.5px;margin-top:2px">${hPos} positive for Aedes</div>`)
      + `<div class="ecard ecard-p ekpi"><div class="ekpi-lab">Aedes indices</div><div class="ehome-idx">${[['HI', '%'], ['CI', '%'], ['BI', '']].map(([k, u]) => `<div><span>${k}</span><b style="color:${lvlColor(k, ix[k])}">${k === 'BI' && hEx < 100 ? '—' : f1(ix[k]) + (ix[k] == null ? '' : u)}</b></div>`).join('')}</div><div class="ekpi-sub">${lvPill}${hEx && hEx < 100 ? ' <span class="esub" style="font-size:11.5px">· BI needs 100 houses</span>' : ''}</div></div>`
      + (() => { const o = window._estOviKpi ? _estOviKpi() : { n:0 }; return o.n ? kpi('Ovitrap index', (o.oi * 100).toFixed(0) + '%', `${o.traps} trap${o.traps === 1 ? '' : 's'} · ${o.n} readings<div class="esub" style="font-size:11.5px;margin-top:2px">${f1(o.mean)} eggs per trap</div>`, o.oi >= .2 ? C.high : o.oi >= .1 ? C.moderate : C.low) : kpi('Ovitrap index', '—', 'no trap readings in the period<div class="esub" style="font-size:11.5px;margin-top:2px">logged inside the Aedes larval survey</div>'); })();
  }
  // 2b. the four vector sections as big cards, and more headline cards
  window.estVecCard = v => { if (window.estVec) estVec(v, document.querySelector('[data-vecseg] button[data-vec="' + v + '"]')); };
  function homeVectors(L, A){
    const sum = (rs, k) => rs.reduce((a, r) => a + (+r[k] || 0), 0); const vv = window._estVec ? _estVec() : 'aedes';
    const hEx = sum(L, 'hEx'), hPos = sum(L, 'hPos'), tC = sum(L, 'tCont'), tP = sum(L, 'tPos'), mh = sum(A, 'mh');
    const dips = L.flatMap(r => (r.dipSites || []).map(d => Object.assign({ g:(d.genus || 'mixed').toLowerCase() }, d)));
    const dipStat = g => { const ds = dips.filter(d => g === 'anopheles' ? d.g !== 'culex' : d.g === 'culex'); const n = ds.length, pos = ds.filter(d => (+d.larvae || 0) + (+d.pupae || 0) > 0).length, dd = ds.reduce((a, d) => a + (+d.dips || 0), 0), la = ds.reduce((a, d) => a + (+d.larvae || 0), 0); return { n, pos, ld:dd ? la / dd : null }; };
    const an = sum(A, 'an'), cx = sum(A, 'cx'), tot = sum(A, 'tot'); const other = Math.max(0, tot - an - cx - A.reduce((a, r) => a + Object.values(r.bySp || {}).filter(x => x.genus === 'AEDES').reduce((p, x) => p + x.n, 0), 0));
    const lights = (window._estLights || []).filter(l => { const d = new Date((l.trap_date || '') + 'T00:00:00'); return d >= anFrom && d <= anTo; });
    const ovi = window._estOviKpi ? _estOviKpi() : { n:0 };
    const big = (k, l) => `<div><span class="esub">${k}</span><b>${l}</b></div>`;
    const card = (v, title, sub, nums, col, on) => `<button class="ecard evec${on ? ' on' : ''}" style="--vc:${col}" onclick="estVecCard('${v}')"><div class="evec-h"><span class="evec-dot"></span><b>${title}</b><span class="esub">${sub}</span></div><div class="evec-n">${nums}</div></button>`;
    const aS = dipStat('anopheles'), cS = dipStat('culex');
    return card('aedes', 'Aedes', 'dengue · chikungunya', big('HI', f1(hEx ? hPos / hEx * 100 : null) + '%') + big('CI', f1(tC ? tP / tC * 100 : null) + '%') + big('BI', hEx >= 100 ? f1(tP / hEx * 100) : '—') + big('Houses', hEx.toLocaleString()) + big('Positive', hPos) + big('Ovitrap', ovi.n ? (ovi.oi * 100).toFixed(0) + '%' : '—'), 'var(--e-c1)', vv === 'aedes')
      + card('anopheles', 'Anopheles', 'malaria', big('PMHD', f1(mh ? an / mh : null)) + big('Sessions', A.length) + big('Hours', f1(mh)) + big('Dip sites', aS.n) + big('Positive', aS.pos) + big('Larvae / dip', f1(aS.ld)), 'var(--e-teal)', vv === 'anopheles')
      + card('culex', 'Culex', 'filaria · JE', big('TMHD', f1(mh ? cx / mh : null)) + big('Caught', cx) + big('Dip sites', cS.n) + big('Positive', cS.pos) + big('Larvae / dip', f1(cS.ld)) + big('Trap nights', lights.length), 'var(--e-c2)', vv === 'culex')
      + card('other', 'Other vectors', 'other genera', big('Caught', other) + big('Per hour', f1(mh ? other / mh : null)) + big('Trap nights', lights.length) + big('In traps', lights.reduce((a, l) => a + (+l.other || 0), 0)), '#8e44ad', vv === 'other');
  }
  function homeMoreKpis(L, A, from, to){
    const sum = (rs, k) => rs.reduce((a, r) => a + (+r[k] || 0), 0); const mh = sum(A, 'mh'), tot = sum(A, 'tot'), dis = A.reduce((a, r) => a + (+r.s.dissected || 0), 0);
    const inP = t => { const d = new Date(t || 0); return d >= from && d <= new Date(to.getTime() + DAY - 1); };
    const cyc = window._estOviReadings || []; const set = cyc.filter(c => c.set_at && inP(c.set_at)).length, coll = cyc.filter(c => c.collected_at && inP(c.collected_at)).length, lab = cyc.filter(c => c.lab_at && inP(c.lab_at)).length;
    const tasks = (window._estTasks || []).filter(t => t.due_at && inP(t.due_at)); const onT = tasks.filter(t => t.status === 'done' && t.done_at && new Date(t.done_at) <= new Date(t.due_at)).length, od = tasks.filter(t => t.status !== 'done' && new Date(t.due_at) < new Date()).length;
    return kpi('Adult collections', A.length, `${f1(mh)} man-hours · ${tot} mosquitoes<div class="esub" style="font-size:11.5px;margin-top:2px">${dis ? dis + ' dissected' : 'no dissections'}</div>`)
      + kpi('Trap work', set + coll + lab, `${set} set · ${coll} collected · ${lab} counted<div class="esub" style="font-size:11.5px;margin-top:2px">ovitrap cycles in the period</div>`)
      + kpi('Case responses', tasks.length, `${onT} on time${od ? ` · <span style="color:var(--e-err)">${od} overdue</span>` : ''}<div class="esub" style="font-size:11.5px;margin-top:2px">tasks due in the period</div>`, od ? C.high : undefined)
      + `<section class="ecard" id="ov-teamsnap" style="grid-column:1 / -1;min-width:0"></section>`;
  }
  // 3. needs action: high / moderate localities (last 30 days, either vector) with the next step, and localities not surveyed in 30 days
  function homeAction(){
    const el = $('#ov-action'); if (!el) return;
    const locs = localities().filter(o => anDist === 'all' || o.district === anDist);
    const vv = window._estVec ? _estVec() : 'aedes'; const graded = locs.map(o => Object.assign({ o }, window._estGradeLoc ? _estGradeLoc(o, vv) : Object.assign({ vec:'Aedes' }, riskOf(o, 'dengue'))));
    const order = { 'high-rising':0, high:1, moderate:2 };
    const hot = graded.filter(r => r.cls in order).sort((a, b) => order[a.cls] - order[b.cls] || (b.n || 0) - (a.n || 0));
    const late = locs.filter(o => o.days == null || o.days > 30).sort((a, b) => (b.days == null ? 9999 : b.days) - (a.days == null ? 9999 : a.days));
    const rs = window._estRsRule || { high:7, mod:14 };
    const key = o => enc(o.locality + '|' + o.district);
    const row = r => { const high = r.cls !== 'moderate'; return `<tr><td><div class="strong">${esc(r.o.locality)}</div><div class="esub" style="font-size:11.5px">${esc(r.o.district)} · ${r.vec} ${esc(r.driver || '')}${r.rising ? ' · rising' : ''}${high ? ' · source reduction first' : ''}</div></td><td><span class="pl" style="background:${RISK_STYLE[r.cls].c}22;color:${RISK_STYLE[r.cls].c}">${RISK_STYLE[r.cls].t}</span></td><td style="text-align:right"><button class="ebtn ebtn-sm${high ? ' ebtn-primary' : ''}" title="${high ? 'Source reduction, then a re-survey in ' + rs.high + ' days' : 'Re-survey in ' + rs.mod + ' days'}" onclick="estScheduleResurvey(EST.dec('${key(r.o)}'),'${high ? 'high' : 'moderate'}')">Re-survey · ${high ? rs.high : rs.mod} d</button></td></tr>`; };
    const lateRow = o => `<tr><td><div class="strong">${esc(o.locality)}</div><div class="esub" style="font-size:11.5px">${esc(o.district)} · last survey ${o.last ? iso(o.last) : 'unknown'} · ${o.larval.length} larval, ${o.adult.length} adult</div></td><td class="num" style="white-space:nowrap;color:${o.days == null || o.days > 60 ? C.high : C.moderate}">${o.days == null ? 'never' : o.days + ' d'}</td><td style="text-align:right"><button class="ebtn ebtn-sm" onclick="estScheduleResurvey(EST.dec('${key(o)}'),'moderate')">Plan survey</button></td></tr>`;
    const card = (title, sub, cnt, cls, body, more, go) => `<section class="ecard" style="min-width:0"><div class="ehome-head" style="padding:14px 18px 6px"><div><h2 class="eh2" style="margin:0;display:flex;align-items:center;gap:8px">${title}<span class="pl ${cls}">${cnt}</span></h2><div class="esub">${sub}</div></div><button class="ebtn ebtn-sm" onclick="${go}">${more}</button></div><div class="etbl-wrap"><table class="etbl ehome-list"><tbody>${body}</tbody></table></div></section>`;
    const od = (window._estCaseOverdueRows ? _estCaseOverdueRows(anDist, vv) : '') + (window._estEwsActionRows ? _estEwsActionRows(anDist, vv) : '') + (window._estFollowupOverdueRows ? _estFollowupOverdueRows(anDist, vv) : ''), odN = (window._estCaseOverdue ? _estCaseOverdue(anDist, vv).length : 0) + (window._estEwsActionCount ? _estEwsActionCount(anDist, vv) : 0) + (window._estFollowupOverdueCount ? _estFollowupOverdueCount(anDist, vv) : 0);
    el.innerHTML = card('Needs action', (window._estVecInfo ? _estVecInfo().label : 'Aedes') + ' · last 30 days', hot.length + odN, odN || hot.some(r => r.cls !== 'moderate') ? 'pl-err' : hot.length ? 'pl-mod' : 'pl-ok',
        hot.length || odN ? od + hot.slice(0, 8).map(row).join('') + (hot.length > 8 ? `<tr><td colspan="3" class="esub" style="padding:8px 18px">${hot.length - 8} more on the Alerts page</td></tr>` : '') : '<tr><td class="esub" style="padding:14px 18px">Nothing above the action level in the last 30 days.</td></tr>', 'All alerts', "estGo('alerts',document.getElementById('nav-alerts'))")
      + card('Not surveyed in 30 days', 'longest first', late.length, late.length ? 'pl-warn' : 'pl-ok',
        late.length ? late.slice(0, 8).map(lateRow).join('') + (late.length > 8 ? `<tr><td colspan="3" class="esub" style="padding:8px 18px">${late.length - 8} more on the coverage map</td></tr>` : '') : '<tr><td class="esub" style="padding:14px 18px">Every locality was surveyed in the last 30 days.</td></tr>', 'Coverage map', 'estHomeCoverage()');
  }
  window.estHomeCoverage = function(){ mapTab = 'coverage'; switchSection('maps', document.getElementById('nav-maps')); document.querySelectorAll('#map-tabs button').forEach((b, i) => b.classList.toggle('on', i === 1)); setTimeout(estRenderMaps, 60); };
  // 4. risk map: the same grading as the Risk map page, for the chosen district
  let homeVector = 'dengue';
  window.estHomeVector = function(v, btn){ homeVector = v; document.querySelectorAll('#ov-map-vec button').forEach(b => b.classList.toggle('on', b === btn)); renderHomeMap(); };
  function renderHomeMap(){
    const el = $('#ov-map'); if (!el) return;
    const all = localities().filter(o => anDist === 'all' || o.district === anDist), locs = all.filter(o => o.lat && o.lng);
    const vv = window._estVec ? _estVec() : 'aedes'; const rows = locs.map(o => Object.assign({ o }, window._estGradeLoc ? _estGradeLoc(o, vv) : riskOf(o, homeVector)));
    const pts = rows.map(r => ({ lat:r.o.lat, lng:r.o.lng, r:Math.min(16, 6 + (r.n || 0) * 1.5), color:RISK_STYLE[r.cls].c, stroke:r.cls === 'high-rising' ? '#9b1c1c' : '#fff', title:esc(`${r.o.locality} — ${r.label}`), html:`<b>${esc(r.o.locality)}</b><br>${esc(r.o.district)}<br>${esc(r.label)}${r.driver ? '<br>Driven by: ' + esc(r.driver) : ''}<br>Last survey: ${r.days == null ? 'never' : r.days + ' days ago'}` }));
    drawMap(el, pts, { maxZoom:13, circles: window._estCaseCircles ? _estCaseCircles(anDist, vv) : [], cells: window._estEwsCells ? _estEwsCells(anDist, vv) : [] });
    const counts = {}; rows.forEach(r => counts[r.cls] = (counts[r.cls] || 0) + 1);
    const head = $('#ov-map-head'); if (head) head.innerHTML = Object.keys(RISK_STYLE).filter(k => counts[k]).map(k => `<span class="pl pl-grey" style="gap:6px"><i style="width:9px;height:9px;border-radius:50%;background:${RISK_STYLE[k].c};display:inline-block"></i>${RISK_STYLE[k].t}: ${counts[k]}</span>`).join(' ') + (window._estEwsLegend ? ' ' + _estEwsLegend(anDist, vv) : '') + (window._estCaseLegend ? ' ' + _estCaseLegend(anDist, vv) : '') + (all.length - locs.length ? ` <span class="esub">· ${all.length - locs.length} localities without a GPS point (manual entries) are listed above and on the Alerts page</span>` : '') + (rows.length ? '' : '<span class="esub">No surveyed locality with a GPS point' + (anDist === 'all' ? '' : ' in ' + esc(anDist)) + '.</span>');
    const sub = $('#ov-map-sub'); if (sub) sub.textContent = ({ aedes:'Aedes indices', anopheles:'Anopheles density', culex:'Culex density', other:'Other-genus mosquitoes' })[vv] + ' · last 30 days' + (anDist === 'all' ? '' : ' · ' + anDist);
  }
  // 5. trends: Aedes and Anopheles monthly graphs side by side, same months and district as the filter bar
  function homeTrends(){
    const el = $('#ov-trends'); if (!el) return;
    const vv = window._estVec ? _estVec() : 'aedes'; if (vv !== 'aedes' && window._estVecTrends){ el.innerHTML = _estVecTrends(vv); return; }
    ['dengue','malaria'].forEach(v => { mcs[v].from = mKey(anFrom); mcs[v].to = mKey(anTo); mcs[v].dist = anDist; });
    const A = mdFor('dengue'), M = mdFor('malaria'); const dg = dengueSeries(A), ml = malariaSeries(M);
    const scope = mcScope('dengue').slice(3);
    const go = "switchSection('analytics',document.getElementById('nav-analytics'))";
    el.innerHTML = `<section class="ecard ecard-p" style="min-width:0"><div class="ehome-head" style="padding:0 0 8px"><div><h2 class="eh2" style="margin:0">Aedes indices by month</h2><div class="esub">${scope} · ${dg.Lc.length} larval surveys${dg.hasCases ? ' · dengue cases' : ''}${A.hasRain ? ' · rainfall' : ''}</div></div>${estIdxBar()}</div>${chart({ labels:A.labels, series:dg.series, thr:T().HI.high, thr2:20, thr2Label:'BI danger ≥ 20', thrLabel:'HI / CI high ≥ ' + T().HI.high, y2:dg.y2, label:'Aedes indices by month', height:230 })}</section>
      ` + (window._estRainCard ? _estRainCard('aedes', anDist) : '');
  }
  // 6. field team: surveys per worker in the last 7 days, with the time each last saved a survey; header shows when the dashboard data was refreshed
  function homeTeam(){
    const el = $('#ov-team'); if (!el) return;
    const n = today(); const from = new Date(n.getFullYear(), n.getMonth(), n.getDate() - 6);
    const recs = larvalRecs().concat(adultRecs()).filter(r => inRange(r, from, n) && homeDistF(r));
    const by = {}; recs.forEach(r => { const k = (r.s.savedBy || 'Unknown').trim() || 'Unknown'; const o = by[k] = by[k] || { name:k, larval:0, adult:0, manual:0, locs:new Set(), last:null }; o[r.manual ? 'manual' : r.mod]++; o.locs.add(r.key); const t = r.s.syncedAt || r.s.savedAt; if (t && (!o.last || t > o.last)) o.last = t; });
    const rows = Object.values(by).sort((a, b) => (b.larval + b.adult + b.manual) - (a.larval + a.adult + a.manual));
    const max = Math.max(1, ...rows.map(o => o.larval + o.adult + o.manual));
    const fmtT = t => { const d = new Date(t); return isNaN(d) ? '—' : d.toLocaleString('en-IN', { day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' }); };
    const sync = (($('#st-sync') || {}).textContent || '').trim();
    el.innerHTML = `<div class="ehome-head"><div><h2 class="eh2" style="margin:0">Field team, last 7 days</h2><div class="esub">${recs.length} surveys by ${rows.length} worker${rows.length === 1 ? '' : 's'}${anDist === 'all' ? '' : ' in ' + esc(anDist)} · dashboard data refreshed ${esc(sync && sync !== '—' ? sync : 'not yet')}</div></div><button class="ebtn ebtn-sm" onclick="switchSection('activity',document.getElementById('nav-activity'))">Field activity</button></div>
      <div class="etbl-wrap"><table class="etbl"><thead><tr><th>Worker</th><th>Surveys this week</th><th class="num">Larval</th><th class="num">Adult</th><th class="num">Manual</th><th class="num">Localities</th><th>Last saved</th></tr></thead><tbody>${rows.length ? rows.map(o => { const t = o.larval + o.adult + o.manual; return `<tr><td class="strong">${esc(o.name)}</td><td style="min-width:180px"><div style="display:flex;align-items:center;gap:8px"><span class="eprog" style="flex:1;height:10px"><i style="height:10px;width:${(t / max * 100).toFixed(0)}%"></i></span><b style="min-width:24px;text-align:right;color:var(--e-head)">${t}</b></div></td><td class="num">${o.larval}</td><td class="num">${o.adult}</td><td class="num">${o.manual}</td><td class="num">${o.locs.size}</td><td style="white-space:nowrap">${o.last ? fmtT(o.last) : '—'}</td></tr>`; }).join('') : '<tr><td colspan="7" class="esub" style="padding:14px 18px">No surveys saved in the last 7 days.</td></tr>'}</tbody></table></div>`;
  }

  /* ════════════════════════ SURVEY LIST ═════════════════════════ */
  function slOpts(){
    const L = larvalRecs(), A = adultRecs(); const all = L.concat(A);
    const set = (id, vals, first) => { const el = $('#' + id); if (!el) return; const cur = el.value; el.innerHTML = `<option value="all">${first}</option>` + vals.map(v => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(v)}</option>`).join(''); };
    set('sl-dist', [...new Set(all.map(r => r.district).filter(Boolean))].sort(), 'All districts');
    set('sl-zone', [...new Set(all.map(r => (r.s.zone || '').trim()).filter(Boolean))].sort(), 'All PHC / zones');
    set('sl-species', [...new Set(A.flatMap(r => Object.keys(r.bySp)))].sort().concat(['Larval surveys with positive containers', 'Anopheles / Culex larvae (dipping)']), 'All species');
    set('sl-worker', [...new Set(all.map(r => (r.s.savedBy || '').trim()).filter(Boolean))].sort(), 'All stations / workers');
    const dl = $('#sl-loc-list'); if (dl) dl.innerHTML = [...new Set(all.map(r => r.locality).filter(Boolean))].sort().map(l => `<option value="${esc(l)}">`).join('');
  }
  window.estSlPreset = function(p, btn, quiet){ const n = today(); let f, t = n; if (p === 'last'){ f = new Date(n.getFullYear(), n.getMonth() - 1, 1); t = new Date(n.getFullYear(), n.getMonth(), 0); } else if (p === 'week') f = new Date(n.getFullYear(), n.getMonth(), n.getDate() - 6); else if (p === '30') f = new Date(n.getFullYear(), n.getMonth(), n.getDate() - 29); else if (p === 'month') f = new Date(n.getFullYear(), n.getMonth(), 1); else if (p === 'year') f = new Date(n.getFullYear(), 0, 1); else f = new Date(2000, 0, 1);
    document.querySelectorAll('#sl-presets button').forEach(b => b.classList.toggle('on', b === btn || (!btn && (b.getAttribute('onclick') || '').includes("'" + p + "'"))));
    $('#sl-from').value = iso(f); $('#sl-to').value = iso(t); if (!quiet) estSlRender(); };
  window.estSlReset = function(){ ['sl-dist','sl-zone','sl-species','sl-mod'].forEach(id => { const el = $('#' + id); if (el) el.value = 'all'; }); $('#sl-loc').value = ''; estSlPreset('month', null, true); estSlRender(); };
  window.estSlRender = function(){
    const out = $('#ex-out'); if (!out || !$('#sl-from')) return; slOpts();
    if (!$('#sl-from').value){ $('#sl-from').value = iso(anFrom); $('#sl-to').value = iso(anTo); if ([...$('#sl-dist').options].some(o => o.value === anDist)) $('#sl-dist').value = anDist; } // starts from the Dashboard period and district
    const from = new Date($('#sl-from').value + 'T00:00:00'), to = new Date($('#sl-to').value + 'T23:59:59'), dist = $('#sl-dist').value, zone = $('#sl-zone').value, loc = ($('#sl-loc').value || '').trim().toLowerCase(), sp = $('#sl-species').value, mod = $('#sl-mod').value, who = ($('#sl-worker') || {}).value || 'all', vsel = ($('#sl-vec') || {}).value || 'all';
    const sub = $('#sl-sub'); if (sub) sub.textContent = fmtR(from, to) + (dist === 'all' ? ' · all districts' : ' · ' + dist) + (zone === 'all' ? '' : ' · ' + zone) + (loc ? ' · “' + loc + '”' : '') + (sp === 'all' ? '' : ' · ' + sp) + (mod === 'all' ? '' : ' · ' + $('#sl-mod').selectedOptions[0].textContent) + ' · newest first';
    const ok = r => inRange(r, from, to) && (dist === 'all' || r.district === dist) && (zone === 'all' || (r.s.zone || '').trim() === zone) && (!loc || r.locality.toLowerCase().includes(loc)) && (mod === 'all' || (mod === 'manual' ? r.manual : (r.mod === mod && !r.manual))) && (who === 'all' || (r.s.savedBy || '').trim() === who) && (vsel === 'all' || (window._estSurveyVector ? _estSurveyVector(r) === vsel : true));
    let L = larvalRecs().filter(ok), A = adultRecs().filter(ok);
    if (sp !== 'all'){ if (sp === 'Larval surveys with positive containers'){ L = L.filter(r => r.tPos > 0); A = []; } else if (sp.startsWith('Anopheles / Culex')){ L = L.filter(r => r.nl + r.np > 0); A = []; } else { A = A.filter(r => spFind(r.bySp, sp) > 0); L = []; } }
    const recs = L.map(r => ({ r, kind:'Larval' + (r.manual ? ' (manual)' : ''), hEx:r.hEx, HI:r.hEx ? r.hPos / r.hEx * 100 : null, CI:r.tCont ? r.tPos / r.tCont * 100 : null, BI:r.hEx >= 100 ? r.tPos / r.hEx * 100 : null, PI:r.hEx ? r.pupH / r.hEx * 100 : null })).concat(A.map(r => ({ r, kind:'Adult' + (r.manual ? ' (manual)' : ''), mh:r.mh, PMHD:r.mh ? r.nc / r.mh : null, tot:r.tot }))).sort((a, b) => (b.r.d || 0) - (a.r.d || 0));
    window._exRecs = recs;
    try{ const lp = $('#sl-loopholes'); if (lp && window._estLoopholePanel) lp.innerHTML = _estLoopholePanel(L.concat(A), from, to, dist); }catch(e){ console.warn('loopholes', e); }
    out.innerHTML = `
      <section class="ecard"><div class="ecard-head" style="padding:12px 16px 6px;display:flex;align-items:center;justify-content:space-between"><div class="eh2" style="margin:0;font-size:13px">Matching surveys (${recs.length})</div><button class="ebtn ebtn-sm" onclick="estExCsv()">Download CSV</button></div>
        <div class="etbl-wrap"><table class="etbl"><thead><tr><th>Date</th><th>Type</th><th>District</th><th>PHC / zone</th><th>Locality</th><th class="num">Houses</th><th class="num">HI</th><th class="num">CI</th><th class="num">BI</th><th class="num">Man-hours</th><th class="num">PMHD</th><th>Surveyor</th></tr></thead><tbody>
        ${recs.slice(0, window._exShowAll ? 5000 : 25).map(x => `<tr><td>${esc(x.r.s.date || '')}</td><td>${esc(x.kind)}</td><td>${esc(x.r.district)}</td><td>${esc(x.r.s.zone || '')}</td><td>${esc(x.r.locality)}</td><td class="num">${x.hEx ?? ''}</td><td class="num">${x.HI == null ? '' : f1(x.HI)}</td><td class="num">${x.CI == null ? '' : f1(x.CI)}</td><td class="num">${x.BI == null ? '' : f1(x.BI)}</td><td class="num">${x.mh == null ? '' : f1(x.mh)}</td><td class="num">${x.PMHD == null ? '' : f2(x.PMHD)}</td><td>${esc(x.r.s.savedBy || '')}</td></tr>`).join('') || '<tr><td colspan="12" class="esub" style="padding:16px">Nothing matches these filters.</td></tr>'}</tbody></table></div>${recs.length > 25 ? `<div style="padding:8px 16px"><button class="ebtn ebtn-sm" onclick="window._exShowAll=!window._exShowAll;estSlRender()">${window._exShowAll ? 'Show first 25' : 'Show all ' + recs.length + ' rows'}</button></div>` : ''}</section>`;
    try{ if (window.estRenderChecks) estRenderChecks(); }catch(e){}
  };
  window.estExCsv = function(){ const recs = window._exRecs || []; const rows = [['Date','Type','District','PHC/zone','Locality','Houses','HI','CI','BI','Man-hours','Anopheles per man-hour','Surveyor'], ...recs.map(x => [x.r.s.date || '', x.kind, x.r.district, x.r.s.zone || '', x.r.locality, x.hEx ?? '', x.HI == null ? '' : x.HI.toFixed(2), x.CI == null ? '' : x.CI.toFixed(2), x.BI == null ? '' : x.BI.toFixed(2), x.mh == null ? '' : x.mh.toFixed(2), x.PMHD == null ? '' : x.PMHD.toFixed(2), x.r.s.savedBy || ''])]; const blob = new Blob([rows.map(r => r.map(v => '"' + csvSafe(v).replace(/"/g, '""') + '"').join(',')).join('\n')], { type:'text/csv' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'EST_selection.csv'; a.click(); };

  /* ════════════════════════ CASES & RAINFALL DATA ═══════════════ */
  window._estMonthly = [];
  async function loadMonthly(){
    try{ window._estMonthly = JSON.parse(localStorage.getItem('est3_monthly') || '[]'); }catch(e){}
    try{ const rows = await sb('monthly_data?select=*&order=month.desc&limit=1000'); if (rows){ window._estMonthly = rows; localStorage.setItem('est3_monthly', JSON.stringify(rows)); } }catch(e){}
  }
  window.estRenderData = function(){
    const tb = $('#md-table tbody'); if (!tb) return;
    const dsel = $('#md-district'); if (dsel && dsel.options.length < 2){ const ds = [...new Set(larvalRecs().concat(adultRecs()).map(r => r.district).filter(Boolean))].sort(); dsel.innerHTML = ds.map(d => `<option value="${esc(d)}">${esc(d)}</option>`).join('') + '<option value="All districts">All districts (UT total)</option>'; }
    if (!$('#md-month').value) $('#md-month').value = mKey(today());
    const rows = (window._estMonthly || []).slice().sort((a, b) => b.month.localeCompare(a.month) || a.district.localeCompare(b.district));
    tb.innerHTML = rows.length ? rows.map(r => `<tr><td class="strong">${esc(mLabel(r.month))}</td><td>${esc(r.district)}</td><td class="num">${esc(r.dengue_cases ?? '—')}</td><td class="num">${esc(r.malaria_pv ?? '—')}</td><td class="num">${esc(r.malaria_pf ?? '—')}</td><td class="num">${esc(r.rainfall_mm ?? '—')}</td><td><button class="ebtn ebtn-sm" onclick="estMdEdit(EST.dec('${enc(r.month)}'),EST.dec('${enc(r.district)}'))">Edit</button> <button class="ebtn ebtn-sm" onclick="estMdDelete(EST.dec('${enc(r.id)}'),EST.dec('${enc(r.month)}'),EST.dec('${enc(r.district)}'))">Delete</button></td></tr>`).join('') : '<tr><td colspan="7" class="esub" style="padding:16px">No monthly data yet. Enter cases and rainfall above, or paste a CSV.</td></tr>';
    const n = $('#md-notice'); if (n) n.innerHTML = dataTableOk ? '' : '<div class="ecard" style="padding:12px 16px;font-size:13px;color:var(--e-warn);background:var(--e-warn-soft);border-color:transparent">Table <b>monthly_data</b> not found — run <b>supabase-schema-v7-preview.sql</b> once in the Supabase SQL Editor. Until then entries stay on this browser only.</div>';
  };
  window.estMdEdit = function(m, d){ const r = (window._estMonthly || []).find(x => x.month === m && x.district === d); if (!r) return; $('#md-month').value = r.month; $('#md-district').value = r.district; $('#md-dengue').value = r.dengue_cases ?? ''; $('#md-pv').value = r.malaria_pv ?? ''; $('#md-pf').value = r.malaria_pf ?? ''; $('#md-rain').value = r.rainfall_mm ?? ''; window.scrollTo({ top:0, behavior:'smooth' }); };
  async function upsertMonthly(rows){
    rows.forEach(r => { const i = (window._estMonthly || []).findIndex(x => x.month === r.month && x.district === r.district); if (i >= 0) window._estMonthly[i] = Object.assign({}, window._estMonthly[i], r); else window._estMonthly.push(Object.assign({ id:'local-' + Date.now() + Math.random().toString(36).slice(2, 6) }, r)); });
    localStorage.setItem('est3_monthly', JSON.stringify(window._estMonthly));
    try{ await sb('monthly_data?on_conflict=month,district', { method:'POST', body:JSON.stringify(rows), prefer:'resolution=merge-duplicates,return=minimal' }); await loadMonthly(); }catch(e){}
    estRenderData(); try{ estRenderAnalytics(); }catch(e){}
  }
  window.estMdSave = function(){
    const m = $('#md-month').value, d = $('#md-district').value; if (!m || !d){ alert('Month and district are required.'); return; }
    const num = id => { const v = $('#' + id).value.trim(); return v === '' ? null : +v; };
    upsertMonthly([{ month:m, district:d, dengue_cases:num('md-dengue'), malaria_pv:num('md-pv'), malaria_pf:num('md-pf'), rainfall_mm:num('md-rain'), source:'console' }]);
    ['md-dengue','md-pv','md-pf','md-rain'].forEach(id => $('#' + id).value = '');
  };
  window.estMdImport = function(){
    const txt = $('#md-csv').value.trim(); if (!txt) return; const rows = [];
    txt.split(/\r?\n/).forEach(line => { const c = line.split(/[,\t;]/).map(x => x.trim().replace(/^"|"$/g, '')); if (c.length < 2 || !/^\d{4}-\d{2}$/.test(c[0])) return; const n = v => v === '' || v == null ? null : +v; rows.push({ month:c[0], district:c[1], dengue_cases:n(c[2]), malaria_pv:n(c[3]), malaria_pf:n(c[4]), rainfall_mm:n(c[5]), source:'csv' }); });
    if (!rows.length){ alert('No rows recognised. Expected: month (YYYY-MM), district, dengue cases, malaria Pv, malaria Pf, rainfall mm.'); return; }
    upsertMonthly(rows); $('#md-csv').value = ''; alert(rows.length + ' row(s) saved.');
  };
  window.estMdDelete = async function(id, m, d){ if (!confirm(`Delete ${mLabel(m)} · ${d}?`)) return; window._estMonthly = (window._estMonthly || []).filter(x => !(x.month === m && x.district === d)); localStorage.setItem('est3_monthly', JSON.stringify(window._estMonthly)); try{ if (!String(id).startsWith('local-')) await sb('monthly_data?id=eq.' + encodeURIComponent(id), { method:'DELETE', prefer:'return=minimal' }); }catch(e){} estRenderData(); try{ estRenderAnalytics(); }catch(e){} };

  /* ── wiring ─────────────────────────────────────────────────── */
  // the live Survey Maps panel was removed from the preview: make its entry points harmless
  ['switchMapTab','buildMapCarousel','renderCarouselThumbs','setMapView','mapCarouselNav','downloadCurrentMap','hsRefreshMap','hsSetModule','hsSetMetric','hsSetLayer'].forEach(n => { window[n] = function(){}; });
  function moveRiskCard(){ const rh = $('#risk-host'), ar = document.getElementById('an-risk'); if (rh && ar && ar.parentElement !== rh){ rh.appendChild(ar); ar.style.display = 'block'; } }
  const _switch = window.switchSection;
  window.switchSection = function(name, btn){
    if (name === 'analytics'){ estGo('analytics', document.getElementById('nav-analytics')); return; }
    _switch(name, btn);
    if (name === 'overview') estExRender();
    if (name === 'maps') setTimeout(estRenderMaps, 30);
  };
  const _go = window.estGo;
  window.estGo = function(name, btn, sub){ _go(name, btn, sub); if (name === 'reports') estRpRender(); if (name === 'data') estRenderData(); if (name === 'risk'){ moveRiskCard(); estRenderRisk(); } if (name === 'analytics') estRenderAnalytics(); if (name === 'explore') estSlRender(); if (name === 'cases' && window.estRenderCases) estRenderCases(); if (name === 'weekly' && window.estRenderWeekly) estRenderWeekly(); if (name === 'fieldreport' && window.estRenderFieldReport) estRenderFieldReport(); if (name === 'traps' && window.estRenderTraps) estRenderTraps(); };
  document.addEventListener('DOMContentLoaded', moveRiskCard);
  // adult / larval tables: show a map button whenever the survey has any GPS point (the live page needs a walked path of 2+ waypoints, which single-station HLC collections rarely have)
  ['renderAdult', 'renderLarval'].forEach(fn => { const orig = window[fn]; if (typeof orig !== 'function') return; window[fn] = function(){ const r = orig.apply(this, arguments); try{
    const mod = fn === 'renderAdult' ? 'adult' : 'larval', list = mod === 'adult' ? adultF : larvalF, tb = document.getElementById(mod + '-tbody') || document.querySelector('#panel-' + mod + ' tbody'); if (!tb) return r;
    [...tb.querySelectorAll('tr')].forEach((tr, i) => { const sv = list[i]; if (!sv) return; const has = (sv.houses || []).some(h => +h.lat && +h.lng) || (sv.lat && sv.lng) || (sv.dipSites || []).some(x => +x.lat && +x.lng); if (!has) return;
      const cell = [...tr.children].find(td => td.children.length === 1 && td.firstElementChild.tagName === 'SPAN' && td.textContent.trim() === '—'); if (cell) cell.innerHTML = `<button class="ebtn ebtn-sm" onclick="estOpenTrack('${mod}',EST.dec('${enc(sv.id)}'))" title="Open on the satellite map">Map</button>`;
      const btn = [...tr.querySelectorAll('button')].find(b => (b.getAttribute('onclick') || '').startsWith('showTrackMap(')); if (btn){ btn.className = 'ebtn ebtn-sm'; btn.textContent = 'Map'; btn.setAttribute('onclick', `estOpenTrack('${mod}',EST.dec('${enc(sv.id)}'))`); } });
  }catch(e){} return r; }; });
  // manual entries: location is a search box (contains, case-insensitive) instead of the long drop-down
  const _fm = window.filterManual;
  if (typeof _fm === 'function') window.filterManual = function(mod){ const inp = document.getElementById('f-man' + mod + '-loc'); const q = inp ? inp.value.trim().toLowerCase() : ''; if (!q) return _fm.apply(this, arguments);
    const saved = inp.value; inp.value = ''; const r = _fm.apply(this, arguments); inp.value = saved;
    const list = mod === 'adult' ? manualAdultF : manualLarvalF; const tb = document.querySelector('#manual-' + mod + '-tbody') || document.querySelector('#panel-manual table[data-mod="' + mod + '"] tbody');
    try{ const keep = list.filter(s => (s.location || '').toLowerCase().includes(q)); if (mod === 'adult') manualAdultF = keep; else manualLarvalF = keep; (mod === 'adult' ? renderManualAdult : renderManualLarval)(); }catch(e){} return r; };
  const _pf = window.populateFilters;
  if (typeof _pf === 'function') window.populateFilters = function(){ const r = _pf.apply(this, arguments); try{ ['adult','larval'].forEach(mod => { const dl = document.getElementById('f-man' + mod + '-loc-list'); if (!dl) return; const src = mod === 'adult' ? allManualAdult : allManualLarval; dl.innerHTML = [...new Set(src.map(s => (s.location || '').trim()).filter(Boolean))].sort().map(l => `<option value="${esc(l)}">`).join(''); }); }catch(e){} return r; };
  const _sat = window.switchAnalyticsTab;
  window.switchAnalyticsTab = function(tab){ _sat.apply(this, arguments); const ar = $('#an-risk'); if (ar) ar.style.display = 'block'; const v3 = $('#an-v3'); if (v3) v3.style.display = ''; };
  const _urc = window.updateRiskCard;
  window.updateRiskCard = function(){ const r = _urc.apply(this, arguments); try{ if ($('#panel-risk.active')) estRenderRisk(); }catch(e){} return r; };
  const _us = window.updateStats;
  window.updateStats = function(){ _us.apply(this, arguments); try{ if ($('#panel-maps.active')) estRenderMaps(); if ($('#panel-reports.active')) estRpRender(); if ($('#panel-analytics.active')) estRenderAnalytics(); if ($('#panel-explore.active')) estSlRender(); }catch(e){} };
  document.addEventListener('est:signedin', () => { loadMonthly().then(() => { try{ if ($('#panel-overview.active')){ estRenderAnalytics(); estExRender(); } }catch(e){} }); });
  document.addEventListener('DOMContentLoaded', () => { moveRiskCard(); loadMonthly().then(() => { try{ if ($('#panel-overview.active')) estExRender(); }catch(e){} }); if (window.EST) EST.cmdk.register(q => ['risk map','coverage','survey tracks','dengue','malaria','cases','rainfall','monthly report'].some(k => k.includes(q)) ? [{ group:'Go to', label:'Risk map', sub:'Maps', icon:'map', run(){ switchSection('maps', document.getElementById('nav-maps')); } }, { group:'Go to', label:'Analytics (on the dashboard)', sub:'Overview', icon:'chart', run(){ switchSection('overview', document.getElementById('nav-overview')); setTimeout(() => { const h = document.getElementById('an-head'); if (h) h.scrollIntoView({ behavior:'smooth' }); }, 100); } }, { group:'Go to', label:'Case & rainfall data', sub:'Admin', icon:'file', run(){ estGo('data', document.getElementById('nav-data')); } }] : []); });
  window._estV3 = { localities, larvalRecs, adultRecs, chart, hbars, lvlOf, T, C, RISK_STYLE, riskOf, kpi, lvlColor, f1, f2, fmtR, inRange, mKey, mLabel, pill, iso, mdFor, dengueSeries, malariaSeries, mcs, mcScope, drawMap, anFrom:() => anFrom, anTo:() => anTo, anDist:() => anDist };
})();
