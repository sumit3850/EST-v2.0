/* EST v3 preview — per-worker weekly field report, split by vector section.
   For each field worker and week: surveys and houses visited, positive houses, containers checked
   and positive, breeding sites visited, case-response tasks done on time vs late (48 h), follow-ups
   done vs due, mean GPS accuracy and irregular-entry warnings. Week picker, station filter, bar
   chart, Excel and print. Reads survey data through window._estV3 and the section tables through
   window._estCases / _estTasks / _estFollowups. */
(function(){
  const $ = s => document.querySelector(s), esc = v => (window.EST ? EST.esc(v) : String(v == null ? '' : v));
  const V = () => window._estV3 || {}, DAY = 864e5, today = () => new Date();
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const monday = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
  const f1 = v => v == null || isNaN(v) ? '—' : (+v).toFixed(1);
  let ws = null, station = 'all';
  // which section a survey belongs to
  window._estSurveyVector = function(r){ if (r.mod === 'larval'){ const t = r.s.larvalType || ''; if (t === 'aedes') return 'aedes'; if (t === 'ancx' || (r.dipSites || []).length){ const g = (r.dipSites || []).map(d => d.genus || 'mixed'); return g.length && g.every(x => x === 'culex') ? 'culex' : 'anopheles'; } return r.hEx > 0 ? 'aedes' : 'anopheles'; }
    const an = r.an || 0, cx = r.cx || 0; const oth = Object.values(r.bySp || {}).filter(x => !/ANOPHELES|CULEX|AEDES/.test(x.genus)).reduce((a, x) => a + x.n, 0); if (an > 0) return 'anopheles'; if (cx > 0 && oth === 0) return 'culex'; if (oth > 0 && an === 0 && cx === 0) return 'other'; return cx >= oth ? 'culex' : 'other'; };
  function weekRows(v, w0){
    const w1 = new Date(w0.getTime() + 7 * DAY - 1); const inW = d => d && d >= w0 && d <= w1;
    const L = V().larvalRecs().filter(r => inW(r.d)), A = V().adultRecs().filter(r => inW(r.d)); const recs = L.concat(A).filter(r => !v || v === 'all' || _estSurveyVector(r) === v);
    const by = {}; const get = k => by[k] = by[k] || { name:k, surveys:0, houses:0, posH:0, cont:0, posC:0, sites:0, acc:[], irr:0, caseOn:0, caseLate:0, fuDone:0, fuDue:0, larval:0, adult:0, manual:0 };
    recs.forEach(r => { const k = (r.s.savedBy || 'Unknown').trim() || 'Unknown'; const o = get(k); o.surveys++; o[r.manual ? 'manual' : r.mod]++; o.houses += r.hEx || 0; o.posH += r.hPos || 0; o.cont += r.tCont || 0; o.posC += r.tPos || 0; o.sites += (r.dipSites || []).length; (r.houses || []).concat(r.dipSites || []).forEach(h => { const a = +h.gpsAccuracy; if (a) o.acc.push(a); }); o.irr += (r.s.irregular || []).length; });
    const cases = window._estCases || [], tasks = window._estTasks || [];
    tasks.forEach(t => { if (t.status !== 'done' || !t.done_at) return; const d = new Date(t.done_at); if (!inW(d)) return; const c = cases.find(x => x.id === t.case_id); const cv = c && window._estVecOf ? _estVecOf(c.disease) : 'other'; if (v && v !== 'all' && cv !== v) return; const o = get((t.done_by || t.assigned_to || 'Unknown').trim() || 'Unknown'); if (d <= new Date(t.due_at)) o.caseOn++; else o.caseLate++; });
    (window._estFollowups || []).forEach(f => { if (v && v !== 'all' && f.vector !== v) return; const k = (f.assigned_to || 'Unknown').trim() || 'Unknown'; if (f.due_at && inW(new Date(f.due_at))){ get(k).fuDue++; } if (f.status === 'done' && f.done_at && inW(new Date(f.done_at))){ get(k).fuDone++; } });
    return Object.values(by).map(o => Object.assign(o, { accMean: o.acc.length ? o.acc.reduce((a, b) => a + b, 0) / o.acc.length : null })).sort((a, b) => b.surveys - a.surveys || a.name.localeCompare(b.name));
  }
  window.estFrWeek = function(n){ ws = new Date((ws || monday(today())).getTime() + n * 7 * DAY); estRenderFieldReport(); };
  window.estFrThisWeek = function(){ ws = monday(today()); estRenderFieldReport(); };
  window.estFrPick = function(v){ if (!v) return; ws = monday(new Date(v + 'T00:00:00')); estRenderFieldReport(); };
  window.estFrStation = function(v){ station = v || 'all'; estRenderFieldReport(); };
  function allWorkers(){ const s = new Set(); V().larvalRecs().concat(V().adultRecs()).forEach(r => { const k = (r.s.savedBy || '').trim(); if (k && !r.manual) s.add(k); }); return [...s].sort(); }
  window.estRenderFieldReport = function(){
    const host = $('#fr-body'); if (!host) return; if (!ws) ws = monday(today()); const v = window._estVec ? _estVec() : 'aedes'; const info = window._estVecInfo ? _estVecInfo(v) : { label:v, sub:'' };
    const w1 = new Date(ws.getTime() + 7 * DAY - 1); const lab = `${ws.toLocaleDateString('en-IN', { day:'numeric', month:'short' })} – ${w1.toLocaleDateString('en-IN', { day:'numeric', month:'short', year:'numeric' })}`;
    const t = $('#fr-title'); if (t) t.textContent = 'Field report · week ' + lab; const pk = $('#fr-date'); if (pk) pk.value = iso(ws);
    const sel = $('#fr-station'); if (sel){ const cur = station; sel.innerHTML = '<option value="all">All stations / workers</option>' + allWorkers().map(w => `<option value="${esc(w)}"${w === cur ? ' selected' : ''}>${esc(w)}</option>`).join(''); }
    let rows = weekRows(v, ws); if (station !== 'all') rows = rows.filter(o => o.name === station); window._frRows = rows; window._frMeta = { v, lab, label:info.label };
    const tot = rows.reduce((a, o) => { Object.keys(o).forEach(k => { if (typeof o[k] === 'number') a[k] = (a[k] || 0) + o[k]; }); return a; }, {});
    const col = v === 'aedes' ? 'var(--e-c1)' : v === 'anopheles' ? 'var(--e-teal)' : 'var(--e-c2)';
    host.innerHTML = `<section class="ecard ecard-p"><div class="ehome-head" style="padding:0 0 8px"><div><h2 class="eh2" style="margin:0">${esc(info.label)} <span class="esub" style="font-weight:500">· ${esc(info.sub)}</span></h2><div class="esub">${rows.length} worker${rows.length === 1 ? '' : 's'} · ${tot.surveys || 0} surveys · ${tot.houses || 0} houses · ${tot.sites || 0} breeding sites${station !== 'all' ? ' · ' + esc(station) : ''}</div></div></div>
      <div style="display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:14px;align-items:start" class="fr-grid">
        <div class="etbl-wrap"><table class="etbl" id="fr-table"><thead><tr><th>Worker</th><th class="num">Surveys</th><th class="num">Houses</th><th class="num">Positive houses</th><th class="num">Containers</th><th class="num">Positive cont.</th><th class="num">Sites</th><th class="num">Case tasks on time / late</th><th class="num">Follow-ups done / due</th><th class="num">GPS ± m</th><th class="num">Irregular</th></tr></thead><tbody>${rows.length ? rows.map(o => `<tr><td class="strong">${esc(o.name)}<div class="esub" style="font-size:11px;font-weight:500">${o.larval} larval · ${o.adult} adult${o.manual ? ' · ' + o.manual + ' manual' : ''}</div></td><td class="num">${o.surveys}</td><td class="num">${o.houses}</td><td class="num" style="color:${o.posH ? 'var(--e-err)' : ''}">${o.posH}</td><td class="num">${o.cont}</td><td class="num" style="color:${o.posC ? 'var(--e-err)' : ''}">${o.posC}</td><td class="num">${o.sites}</td><td class="num">${o.caseOn} / <span style="color:${o.caseLate ? 'var(--e-err)' : ''}">${o.caseLate}</span></td><td class="num">${o.fuDone} / ${o.fuDue}</td><td class="num" style="color:${o.accMean > 30 ? 'var(--e-err)' : o.accMean > 10 ? 'var(--e-warn)' : ''}">${f1(o.accMean)}</td><td class="num" style="color:${o.irr ? 'var(--e-warn)' : ''}">${o.irr}</td></tr>`).join('') + `<tr class="strong"><td>Total</td><td class="num">${tot.surveys || 0}</td><td class="num">${tot.houses || 0}</td><td class="num">${tot.posH || 0}</td><td class="num">${tot.cont || 0}</td><td class="num">${tot.posC || 0}</td><td class="num">${tot.sites || 0}</td><td class="num">${tot.caseOn || 0} / ${tot.caseLate || 0}</td><td class="num">${tot.fuDone || 0} / ${tot.fuDue || 0}</td><td class="num"></td><td class="num">${tot.irr || 0}</td></tr>` : `<tr><td colspan="11" class="esub" style="padding:14px">No ${esc(info.label)} surveys in this week.</td></tr>`}</tbody></table></div>
        <div><div class="ekicker" style="margin-bottom:6px">Surveys per worker</div>${rows.length ? V().hbars(rows.slice(0, 12).map(o => ({ label:o.name, v:o.surveys, text:String(o.surveys), color:col })), { labelW:110, minMax:1 }) : '<div class="esub">—</div>'}
          <div class="ekicker" style="margin:12px 0 6px">Positive houses</div>${rows.length ? V().hbars(rows.slice(0, 12).map(o => ({ label:o.name, v:o.posH, text:String(o.posH), color:'var(--e-c-high)' })), { labelW:110, minMax:1 }) : '<div class="esub">—</div>'}</div>
      </div>
      <div class="esub" style="margin-top:10px">Case tasks: a response counts on time when its survey was saved within 48 h of the case entry. Follow-ups: revisits closed in the week against revisits that fell due in the week. GPS ± m = mean accuracy of the house and site fixes. Irregular = warnings the worker chose to save past (0 containers, times, counts, poor GPS).</div></section>`;
  };
  window.estFrExcel = function(){ const rows = window._frRows || [], m = window._frMeta || {}; const head = ['Worker','Surveys','Larval','Adult','Manual','Houses','Positive houses','Containers','Positive containers','Breeding sites','Case tasks on time','Case tasks late','Follow-ups done','Follow-ups due','GPS accuracy (m)','Irregular warnings'];
    const data = rows.map(o => [o.name, o.surveys, o.larval, o.adult, o.manual, o.houses, o.posH, o.cont, o.posC, o.sites, o.caseOn, o.caseLate, o.fuDone, o.fuDue, o.accMean == null ? '' : +o.accMean.toFixed(1), o.irr]);
    const name = 'EST_FieldReport_' + (m.label || '') + '_' + iso(ws || monday(today()));
    if (typeof buildXLSX === 'function' && typeof dlXLSX === 'function'){ const H = v => ({ v, s:{ font:{ bold:true }, fill:{ fgColor:{ rgb:'E8F5F0' } } } }); dlXLSX(buildXLSX([{ name:'Field report', rows:[[{ v:'Per-worker field report · ' + (m.label || '') + ' · week ' + (m.lab || '') }], head.map(H), ...data], cols:head.map(() => 14), headerRows:[0, 1] }]), name + '.xlsx'); return; }
    const csv = [head].concat(data).map(r => r.map(x => '"' + String(x == null ? '' : x).replace(/"/g, '""') + '"').join(',')).join('\n'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type:'text/csv' })); a.download = name + '.csv'; a.click(); };
  window.estFrPrint = function(){ window.print(); };
})();
