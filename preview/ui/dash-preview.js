/* EST v3 preview — dashboard additions: grouped menu, Cmd-K, Alerts, Interventions, Reports,
   Settings & thresholds. Uses the live page's data + helpers (allLarval, allManualLarval,
   allAdult, _sDist, _hEx, _hPos, _tCont, _tPos, _parseSDate, SB_URL, sbH) and never touches
   the sync code. New tables: thresholds, resurveys, interventions (supabase-schema-v6-preview.sql). */
(function(){
  const $ = s => document.querySelector(s), esc = v => (window.EST ? EST.esc(v) : String(v == null ? '' : v));
  const GROUPS = { overview:'Overview', alerts:'Overview', maps:'Overview', analytics:'Overview', larval:'Surveillance', adult:'Surveillance', manual:'Surveillance', interventions:'Surveillance', reports:'Reports', risk:'Reports', users:'Admin', activity:'Admin', settings:'Admin', data:'Admin', localities:'Admin', audit:'Admin', backup:'Admin' };
  const LABELS = { overview:'Dashboard', alerts:'Alerts', maps:'Maps', analytics:'Analytics', larval:'Larval surveys', adult:'Adult surveys', manual:'Manual entries', interventions:'Interventions', reports:'Reports', risk:'Aedes risk report', users:'Users & approvals', activity:'Field activity', settings:'Settings & thresholds', data:'Case & rainfall data', localities:'Localities', audit:'Audit log', backup:'Backup & restore' };
  const DEFAULT_T = { HI:{mod:1,high:10}, CI:{mod:1,high:10}, BI:{mod:1,high:50}, PI:{mod:1,high:5}, PMHD:{mod:1,high:5}, LD:{mod:1,high:5} };
  let thresholds = JSON.parse(JSON.stringify(DEFAULT_T)), rsRule = { high:7, mod:14 }, alertDays = 30, tablesOk = true;

  /* ── navigation: wrap the live switchSection so breadcrumbs carry the group ── */
  const _switch = window.switchSection;
  window.switchSection = function(name, btn){
    _switch(name, btn);
    const g = $('#bc-group'); if (g) g.textContent = GROUPS[name] || 'Overview';
    const m = $('#bc-main'); if (m && LABELS[name]) m.textContent = LABELS[name];
    if (window.EST) EST.side.close();
  };
  window.estGo = function(name, btn, sub){
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
    if (btn) btn.classList.add('active');
    const p = document.getElementById('panel-' + name); if (p) p.classList.add('active');
    const g = $('#bc-group'); if (g) g.textContent = GROUPS[name] || 'Overview';
    const m = $('#bc-main'); if (m) m.textContent = name === 'reports' ? 'Monthly formats' : (LABELS[name] || name);
    if (name === 'alerts') estRenderAlerts();
    if (name === 'interventions') estRenderInterventions();
    if (name === 'settings') estRenderSettings();
    if (name === 'localities') try{ estRenderLocalities(); }catch(e){}
    if (name === 'audit') try{ estRenderAudit(); }catch(e){}
    if (name === 'reports' && sub){ const el = document.getElementById(sub === 'exports' ? 'rp-exports' : 'rp-monthly'); if (el) setTimeout(() => el.scrollIntoView({ behavior:'smooth', block:'start' }), 50); }
    if (window.EST) EST.side.close();
    window.scrollTo({ top:0 });
  };
  window._goRisk = function(){ switchSection('analytics', document.getElementById('nav-analytics')); try{ switchAnalyticsTab('risk'); }catch(e){} };

  /* ── Supabase REST for the preview tables (same headers/session as the live page) ── */
  async function sb(path, opts){
    const r = await fetch(SB_URL + '/rest/v1/' + path, Object.assign({ headers: Object.assign({}, sbH(), { 'Prefer': (opts && opts.prefer) || 'return=representation' }) }, opts || {}));
    if (r.status === 404){ tablesOk = false; throw new Error('table missing'); }
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const t = await r.text(); return t ? JSON.parse(t) : null;
  }
  const notice = (id, html) => { const el = document.getElementById(id); if (el) el.innerHTML = html ? `<div class="ecard" style="padding:12px 16px;font-size:13px;color:var(--e-warn);background:var(--e-warn-soft);border-color:transparent;">${html}</div>` : ''; };
  const sqlNotice = 'Preview tables not found — run <b>supabase-schema-v6-preview.sql</b> in the Supabase SQL Editor once. Until then this screen works from this browser only.';

  /* ── thresholds ── */
  async function estLoadThresholds(){
    try{ const saved = JSON.parse(localStorage.getItem('est3_thresholds') || 'null'); if (saved) thresholds = Object.assign(JSON.parse(JSON.stringify(DEFAULT_T)), saved); const rr = JSON.parse(localStorage.getItem('est3_rsrule') || 'null'); if (rr) rsRule = rr; }catch(e){}
    try{ const rows = await sb('thresholds?select=*'); if (rows && rows.length){ rows.forEach(r => { if (r.idx === 'RESURVEY'){ rsRule = { high:r.high, mod:r.moderate }; } else if (thresholds[r.idx]) thresholds[r.idx] = { mod:+r.moderate, high:+r.high }; }); localStorage.setItem('est3_thresholds', JSON.stringify(thresholds)); localStorage.setItem('est3_rsrule', JSON.stringify(rsRule)); } }catch(e){}
    if (window.EST) EST.thresholds = thresholds;
  }
  window.estRenderSettings = function(){
    const tb = document.getElementById('st-rows'); if (!tb) return;
    tb.innerHTML = Object.keys(thresholds).map(k => `<tr><td class="strong">${({HI:'House index %',CI:'Container index %',BI:'Breteau index',PI:'Pupal index %',PMHD:'Anopheles per man-hour (PMHD)',LD:'Anopheles larvae per dip'})[k]||k} <span class="esub">${k}</span></td><td class="num"><input class="ein" style="width:110px;text-align:right" type="number" step="0.1" id="st-${k}-mod" value="${thresholds[k].mod}"></td><td class="num"><input class="ein" style="width:110px;text-align:right" type="number" step="0.1" id="st-${k}-high" value="${thresholds[k].high}"></td></tr>`).join('');
    const h = $('#st-rs-high'), m = $('#st-rs-mod'); if (h) h.value = rsRule.high; if (m) m.value = rsRule.mod;
    notice('st-notice', tablesOk ? '' : sqlNotice);
  };
  window.estSaveThresholds = async function(){
    Object.keys(thresholds).forEach(k => { thresholds[k] = { mod:+$('#st-'+k+'-mod').value || 0, high:+$('#st-'+k+'-high').value || 0 }; });
    rsRule = { high:+$('#st-rs-high').value || 7, mod:+$('#st-rs-mod').value || 14 };
    localStorage.setItem('est3_thresholds', JSON.stringify(thresholds)); localStorage.setItem('est3_rsrule', JSON.stringify(rsRule));
    if (window.EST) EST.thresholds = thresholds;
    try{
      const rows = Object.keys(thresholds).map(k => ({ idx:k, moderate:thresholds[k].mod, high:thresholds[k].high })).concat([{ idx:'RESURVEY', moderate:rsRule.mod, high:rsRule.high }]);
      await sb('thresholds?on_conflict=idx', { method:'POST', body: JSON.stringify(rows), prefer:'resolution=merge-duplicates,return=minimal' });
      notice('st-notice', ''); alert('Thresholds saved ✓');
    }catch(e){ alert('Saved on this browser. ' + (tablesOk ? 'Cloud save failed: ' + e.message : 'Run the v6 SQL to share them with all devices.')); estRenderSettings(); }
    estRenderAlerts(); try{ estRenderOverview(); }catch(e){}
  };
  window.estResetThresholds = function(){ thresholds = JSON.parse(JSON.stringify(DEFAULT_T)); rsRule = { high:7, mod:14 }; estRenderSettings(); try{ estRenderOverview(); }catch(e){} };

  /* ── locality statistics from the loaded surveys (same formulas as the risk card) ── */
  const lvl = (k, v) => v == null ? 'na' : v >= thresholds[k].high ? 'high' : v >= thresholds[k].mod ? 'moderate' : v > 0 ? 'low' : 'none';
  const rank = { high:3, moderate:2, low:1, none:0, na:-1 };
  function localityStats(days){
    const since = Date.now() - days * 864e5, out = {};
    const larv = [].concat(allLarval, allManualLarval);
    larv.forEach(s => { const d = _parseSDate(s.date); if (!d || d.getTime() < since) return;
      const k = (s.location || 'Unknown').trim() + '|' + _sDist(s); const o = out[k] = out[k] || { locality:(s.location||'Unknown').trim(), district:_sDist(s), zone:(s.zone||'').trim(), hEx:0, hPos:0, tCont:0, tPos:0, last:null, n:0, adultMH:0, adultN:0, pupae:0 };
      o.hEx += _hEx(s); o.hPos += _hPos(s); o.tCont += _tCont(s); o.tPos += _tPos(s); o.n++; if (!o.last || d > o.last) o.last = d;
      o.pupae += parseFloat(s.totalPupalContainers) || 0; });
    [].concat(allAdult, allManualAdult).forEach(s => { const d = _parseSDate(s.date); if (!d || d.getTime() < since) return;
      const k = (s.location || 'Unknown').trim() + '|' + _sDist(s); const o = out[k] = out[k] || { locality:(s.location||'Unknown').trim(), district:_sDist(s), zone:(s.zone||'').trim(), hEx:0, hPos:0, tCont:0, tPos:0, last:null, n:0, adultMH:0, adultN:0, pupae:0 };
      const mh = parseFloat(s.totalManHours) || 0, mos = parseFloat(s.totalMosq) || 0; if (mh > 0){ o.adultMH += mh; o.adultN += mos; } if (!o.last || d > o.last) o.last = d; });
    return Object.values(out).map(o => {
      o.HI = o.hEx > 0 ? o.hPos / o.hEx * 100 : null; o.CI = o.tCont > 0 ? o.tPos / o.tCont * 100 : null; o.BI = o.hEx > 0 ? o.tPos / o.hEx * 100 : null; o.PMHD = o.adultMH > 0 ? o.adultN / o.adultMH : null;
      const levels = { HI:lvl('HI', o.HI), CI:lvl('CI', o.CI), BI:lvl('BI', o.BI), PMHD:lvl('PMHD', o.PMHD) };
      o.level = Object.keys(levels).reduce((a, k) => rank[levels[k]] > rank[a] ? levels[k] : a, 'na'); o.levels = levels; return o;
    }).sort((a, b) => rank[b.level] - rank[a.level] || (b.HI || 0) - (a.HI || 0));
  }
  let windowPicked = false;
  window.estAlertWindow = function(d, btn){ alertDays = d; windowPicked = true; document.querySelectorAll('#al-window button').forEach(b => b.classList.toggle('on', b === btn)); estRenderAlerts(); };
  function autoWindow(){ if (windowPicked) return; for (const d of [30, 90, 365, 3650]){ if (localityStats(d).length){ alertDays = d; break; } } document.querySelectorAll('#al-window button').forEach(b => b.classList.toggle('on', +b.dataset.days === alertDays)); }
  const winLabel = () => alertDays >= 3650 ? 'all data' : `last ${alertDays} days`;
  const fmtD = d => d ? d.toLocaleDateString('en-IN', { day:'2-digit', month:'short' }) : '—';
  const pill = (l, t) => window.EST ? EST.pill(l, t) : l;
  window.estRenderAlerts = function(){
    const tb = document.querySelector('#al-table tbody'); if (!tb) return;
    autoWindow(); const stats = localityStats(alertDays);
    const above = stats.filter(o => o.level === 'high' || o.level === 'moderate');
    const high = above.filter(o => o.level === 'high').length;
    const badge = $('#nav-alert-count'); if (badge){ badge.textContent = above.length; badge.style.display = above.length ? '' : 'none'; badge.className = 'pl ' + (high ? 'pl-err' : 'pl-warn'); }
    const hl = $('#al-headline'); if (hl) hl.textContent = above.length ? `${high} high and ${above.length - high} moderate localities, ${winLabel()}` : `No locality above the action level, ${winLabel()}`;
    const kp = $('#al-kpis'); if (kp){ const tot = stats.length; kp.innerHTML = [['Localities surveyed', tot, winLabel()], ['High', high, 'need source reduction now'], ['Moderate', above.length - high, 'schedule a re-survey'], ['Low / nil', tot - above.length, 'routine']].map(([l, v, s], i) => `<div class="ecard ecard-p ekpi"><div class="ekpi-lab">${l}</div><div class="ekpi-val" style="color:${i===1?'var(--e-err)':i===2?'var(--e-warn)':'var(--e-head)'}">${v}</div><div class="ekpi-sub">${s}</div></div>`).join(''); }
    const cnt = $('#al-count'); if (cnt) cnt.textContent = above.length + ' of ' + stats.length;
    tb.innerHTML = above.length ? above.map(o => { const key = esc(o.locality) + '|' + esc(o.district); const f = v => v == null ? '—' : v.toFixed(1);
      const step = o.level === 'high' ? `<button class="ebtn ebtn-sm ebtn-primary" onclick="estScheduleResurvey('${key}','high')">Source reduction + re-survey in ${rsRule.high} d</button>` : `<button class="ebtn ebtn-sm" onclick="estScheduleResurvey('${key}','moderate')">Re-survey in ${rsRule.mod} d</button>`;
      return `<tr><td><div class="strong">${esc(o.locality)}</div><div class="esub" style="font-size:11.5px">${esc(o.district)}${o.zone && o.zone !== o.district ? ' · ' + esc(o.zone) : ''}</div></td><td>${fmtD(o.last)}<div class="esub" style="font-size:11.5px">${o.n} survey${o.n===1?'':'s'}</div></td><td class="num" style="color:${o.levels.HI==='high'?'var(--e-err)':''}">${f(o.HI)}</td><td class="num" style="color:${o.levels.CI==='high'?'var(--e-err)':''}">${f(o.CI)}</td><td class="num strong">${o.hEx >= 100 ? f(o.BI) : (o.BI == null ? '—' : f(o.BI) + '*')}</td><td class="num">${f(o.PMHD)}</td><td>${pill(o.level)}</td><td>${step}</td></tr>`; }).join('')
      : `<tr><td colspan="8" class="esub" style="padding:18px 12px">Nothing above the action level in this window.${stats.length ? '' : ' No surveys loaded for the period.'}</td></tr>`;
    const sub = $('#al-sub'); if (sub) sub.innerHTML = `HI / CI high ≥ ${thresholds.HI.high}, moderate ≥ ${thresholds.HI.mod} · BI high ≥ ${thresholds.BI.high} · PMHD high ≥ ${thresholds.PMHD.high}. * BI provisional under 100 houses.`;
    estLoadResurveys();
  };
  window.estScheduleResurvey = async function(key, level){
    const [locality, district] = key.split('|'); const days = level === 'high' ? rsRule.high : rsRule.mod;
    const due = new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);
    const assigned = prompt(`Schedule a re-survey of ${locality} (${district}) for ${due}.\nAssign to (team or username, optional):`, '');
    if (assigned === null) return;
    const row = { locality, district, due_date:due, reason:(level === 'high' ? 'High alert — after source reduction' : 'Moderate alert'), assigned_to:assigned, status:'planned', created_by:(window._estUser && _estUser.username) || 'admin' };
    try{ await sb('resurveys', { method:'POST', body:JSON.stringify([row]), prefer:'return=minimal' }); estLoadResurveys(); }
    catch(e){ const loc = JSON.parse(localStorage.getItem('est3_resurveys') || '[]'); loc.push(Object.assign({ id:'local-' + Date.now() }, row)); localStorage.setItem('est3_resurveys', JSON.stringify(loc)); estLoadResurveys(); if (!tablesOk) notice('al-notice', sqlNotice); }
  };
  window.estLoadResurveys = async function(){
    const tb = document.querySelector('#rs-table tbody'); if (!tb) return; let rows = [];
    try{ rows = await sb('resurveys?select=*&order=due_date.asc&limit=200') || []; notice('al-notice', ''); }catch(e){ rows = JSON.parse(localStorage.getItem('est3_resurveys') || '[]'); if (!tablesOk) notice('al-notice', sqlNotice); }
    const today = new Date().toISOString().slice(0, 10);
    tb.innerHTML = rows.length ? rows.map(r => { const late = r.status === 'planned' && r.due_date < today; return `<tr><td><div class="strong">${esc(r.locality)}</div><div class="esub" style="font-size:11.5px">${esc(r.district)}</div></td><td style="color:${late?'var(--e-err)':''}">${esc(r.due_date)}${late ? ' · overdue' : ''}</td><td>${esc(r.reason)}</td><td>${esc(r.assigned_to) || '—'}</td><td>${pill(r.status === 'done' ? 'low' : late ? 'high' : 'moderate', r.status === 'done' ? 'Done' : late ? 'Overdue' : 'Planned')}</td><td>${r.status !== 'done' ? `<button class="ebtn ebtn-sm" onclick="estResurveyDone('${esc(r.id)}')">Mark done</button>` : ''}</td></tr>`; }).join('')
      : '<tr><td colspan="6" class="esub" style="padding:18px 12px">No re-surveys scheduled. Use "Next step" in the table above.</td></tr>';
  };
  window.estResurveyDone = async function(id){
    try{ if (String(id).startsWith('local-')) throw new Error('local'); await sb('resurveys?id=eq.' + encodeURIComponent(id), { method:'PATCH', body:JSON.stringify({ status:'done', done_at:new Date().toISOString() }), prefer:'return=minimal' }); }
    catch(e){ const loc = JSON.parse(localStorage.getItem('est3_resurveys') || '[]'); loc.forEach(r => { if (String(r.id) === String(id)) r.status = 'done'; }); localStorage.setItem('est3_resurveys', JSON.stringify(loc)); }
    estLoadResurveys();
  };

  /* ── interventions ── */
  function indicesAround(locality, district, dateStr, before){
    const d0 = _parseSDate(dateStr); if (!d0) return null; const t = d0.getTime(), lo = before ? t - 30 * 864e5 : t, hi = before ? t : t + 30 * 864e5;
    let hEx = 0, hPos = 0, tCont = 0, tPos = 0, n = 0;
    [].concat(allLarval, allManualLarval).forEach(s => { const d = _parseSDate(s.date); if (!d) return; const x = d.getTime(); if (x < lo || x > hi) return; if ((s.location || '').trim().toLowerCase() !== locality.toLowerCase()) return; if (district && _sDist(s) !== district) return; hEx += _hEx(s); hPos += _hPos(s); tCont += _tCont(s); tPos += _tPos(s); n++; });
    if (!n) return null; return { HI: hEx ? hPos / hEx * 100 : null, CI: tCont ? tPos / tCont * 100 : null, BI: hEx ? tPos / hEx * 100 : null, n };
  }
  window.estToggleIvForm = function(show){ const f = $('#iv-form'); if (!f) return; f.style.display = show ? '' : 'none'; if (show){ const dsel = $('#iv-district'); if (dsel && !dsel.options.length) dsel.innerHTML = _DISTRICTS_ALL.map(d => `<option>${esc(d)}</option>`).join(''); const dl = $('#iv-loc-list'); if (dl) dl.innerHTML = [...new Set([].concat(allLarval, allManualLarval).map(s => (s.location || '').trim()).filter(Boolean))].sort().map(l => `<option value="${esc(l)}">`).join(''); if (!$('#iv-date').value) $('#iv-date').value = new Date().toISOString().slice(0, 10); } };
  window.estSaveIntervention = async function(){
    const row = { type:$('#iv-type').value, date:$('#iv-date').value, district:$('#iv-district').value, locality:$('#iv-locality').value.trim(), done_by:$('#iv-by').value.trim(), quantity:$('#iv-qty').value.trim(), details:$('#iv-notes').value.trim(), created_by:(window._estUser && _estUser.username) || 'admin' };
    if (!row.date || !row.locality){ alert('Date and locality are required.'); return; }
    const dmy = row.date.split('-').reverse().join('-'); const b = indicesAround(row.locality, row.district, dmy, true); if (b) row.before = b;
    try{ await sb('interventions', { method:'POST', body:JSON.stringify([row]), prefer:'return=minimal' }); }
    catch(e){ const loc = JSON.parse(localStorage.getItem('est3_interventions') || '[]'); loc.push(Object.assign({ id:'local-' + Date.now() }, row)); localStorage.setItem('est3_interventions', JSON.stringify(loc)); if (!tablesOk) notice('iv-notice', sqlNotice); }
    estToggleIvForm(false); ['iv-locality','iv-by','iv-qty','iv-notes'].forEach(id => { $('#' + id).value = ''; }); estRenderInterventions();
  };
  const TYPES = { source_reduction:'Source reduction', larvicide:'Larvicide', fogging:'Fogging', gambusia:'Gambusia', irs:'IRS', other:'Other' };
  window.estRenderInterventions = async function(){
    const tb = document.querySelector('#iv-table tbody'); if (!tb) return; let rows = [];
    try{ rows = await sb('interventions?select=*&order=date.desc&limit=300') || []; notice('iv-notice', ''); }catch(e){ rows = JSON.parse(localStorage.getItem('est3_interventions') || '[]').sort((a, b) => b.date.localeCompare(a.date)); if (!tablesOk) notice('iv-notice', sqlNotice); }
    const f = v => v == null ? '—' : (+v).toFixed(1);
    tb.innerHTML = rows.length ? rows.map(r => { const dmy = String(r.date).includes('-') && String(r.date).length === 10 && r.date[4] === '-' ? r.date.split('-').reverse().join('-') : r.date;
      const b = r.before || indicesAround(r.locality, r.district, dmy, true), a = indicesAround(r.locality, r.district, dmy, false);
      const delta = b && a && b.HI != null && a.HI != null ? a.HI - b.HI : null; const eff = delta == null ? pill('na', a ? 'Awaiting data' : 'No after-survey yet') : delta <= -1 ? pill('low', `HI ${delta.toFixed(1)}`) : delta >= 1 ? pill('high', `HI +${delta.toFixed(1)}`) : pill('moderate', 'No change');
      const pair = k => `${b ? f(b[k]) : '—'} → ${a ? f(a[k]) : '—'}`;
      return `<tr><td>${esc(r.date)}</td><td><div class="strong">${esc(r.locality)}</div><div class="esub" style="font-size:11.5px">${esc(r.district)}</div></td><td>${pill('acc', TYPES[r.type] || r.type)}${r.quantity ? `<div class="esub" style="font-size:11.5px">${esc(r.quantity)}</div>` : ''}</td><td>${esc(r.done_by) || '—'}</td><td class="num">${pair('HI')}</td><td class="num">${pair('CI')}</td><td class="num">${pair('BI')}</td><td>${eff}</td></tr>`; }).join('')
      : '<tr><td colspan="8" class="esub" style="padding:18px 12px">No interventions logged yet.</td></tr>';
  };

  /* ── Cmd-K providers: pages + localities + surveyors from the loaded data ── */
  function registerSearch(){
    if (!window.EST) return;
    const pages = Object.keys(LABELS).filter(k => k !== 'backup' && k !== 'analytics').map(k => ({ label:LABELS[k], group:GROUPS[k], icon:{overview:'dashboard',alerts:'bell',maps:'map',analytics:'chart',larval:'larva',adult:'mosquito',manual:'file',interventions:'check',reports:'calendar',risk:'chart',users:'users',activity:'activity',settings:'settings'}[k] || 'file',
      run(){ const btn = document.getElementById('nav-' + (k === 'reports' ? 'monthly' : k)); if (['alerts','interventions','reports','settings','risk','data','localities','audit'].includes(k)) estGo(k, btn, k === 'reports' ? 'monthly' : undefined); else switchSection(k, btn || document.getElementById('nav-overview')); } }));
    EST.init({ pages });
    EST.cmdk.register(q => { if (!q) return []; const all = [].concat(allLarval, allManualLarval, allAdult, allManualAdult);
      const locs = new Map(), users = new Map();
      all.forEach(s => { const l = (s.location || '').trim(); if (l && l.toLowerCase().includes(q)) locs.set(l + '|' + _sDist(s), { l, d:_sDist(s) }); const u = (s.savedBy || '').trim(); if (u && u.toLowerCase().includes(q)) users.set(u, (users.get(u) || 0) + 1); });
      const out = [];
      [...locs.values()].slice(0, 8).forEach(({ l, d }) => out.push({ group:'Localities', label:l, sub:d, icon:'pin', run(){ switchSection('larval', document.getElementById('nav-larval')); const f = document.getElementById('f-larval-loc'); if (f){ f.value = l; try{ filterTable('larval'); }catch(e){} } } }));
      [...users.entries()].slice(0, 6).forEach(([u, n]) => out.push({ group:'Surveyors', label:u, sub:n + ' surveys', icon:'users', run(){ switchSection('larval', document.getElementById('nav-larval')); const f = document.getElementById('f-larval-user'); if (f){ f.value = u; try{ filterTable('larval'); }catch(e){} } } }));
      return out; });
  }

  /* ── overview: summary cards + monthly charts (carried over from the Ops Console mockup) ── */
  const mKey = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  const mLabel = k => new Date(+k.slice(0, 4), +k.slice(5) - 1, 1).toLocaleDateString('en-IN', { month:'short', year:'2-digit' });
  function monthly(){
    const larv = [].concat(allLarval, allManualLarval), ad = [].concat(allAdult, allManualAdult), M = {};
    const m = k => M[k] = M[k] || { surveys:0, hEx:0, tPos:0, mos:0, mh:0, adult:0 };
    larv.forEach(s => { const d = _parseSDate(s.date); if (!d) return; const o = m(mKey(d)); o.surveys++; o.hEx += _hEx(s); o.tPos += _tPos(s); });
    ad.forEach(s => { const d = _parseSDate(s.date); if (!d) return; const o = m(mKey(d)); o.surveys++; o.adult++; const mh = parseFloat(s.totalManHours) || 0; if (mh > 0){ o.mh += mh; o.mos += parseFloat(s.totalMosq) || 0; } });
    return M;
  }
  function svgBars(vals, opts){ // vals: [{k,v,sub}], simple responsive SVG bar/line chart
    const W = 600, H = 190, L = 34, B = 28, T = 10, n = vals.length || 1, max = Math.max(opts.min || 1, ...vals.map(v => v.v || 0)) * 1.15;
    const x = i => L + (W - L - 8) * (i + 0.5) / n, y = v => T + (H - T - B) * (1 - (v || 0) / max), bw = Math.min(34, (W - L - 8) / n * 0.6);
    let g = '';
    for (let i = 0; i <= 4; i++){ const v = max / 1.15 * i / 4, yy = y(v); g += `<line x1="${L}" x2="${W - 8}" y1="${yy}" y2="${yy}" stroke="var(--e-row)"/><text x="${L - 6}" y="${yy + 4}" font-size="10" fill="var(--e-mut)" text-anchor="end">${v >= 100 ? Math.round(v) : v.toFixed(v < 10 ? 1 : 0)}</text>`; }
    if (opts.thr != null && opts.thr < max) g += `<line x1="${L}" x2="${W - 8}" y1="${y(opts.thr)}" y2="${y(opts.thr)}" stroke="var(--e-err)" stroke-dasharray="4 3"/><text x="${W - 10}" y="${y(opts.thr) - 3}" font-size="10" fill="var(--e-err)" text-anchor="end">${opts.thrLabel || ''}</text>`;
    if (opts.line){ const pts = vals.map((v, i) => v.v == null ? null : `${x(i)},${y(v.v)}`).filter(Boolean); g += `<polyline points="${pts.join(' ')}" fill="none" stroke="${opts.color}" stroke-width="2.2" stroke-linejoin="round"/>`; vals.forEach((v, i) => { if (v.v != null) g += `<circle cx="${x(i)}" cy="${y(v.v)}" r="3.5" fill="${opts.color}"><title>${esc(mLabel(v.k))}: ${v.v.toFixed(1)}${v.sub ? ' · ' + esc(v.sub) : ''}</title></circle>`; }); }
    else vals.forEach((v, i) => { if (v.v != null) g += `<rect x="${x(i) - bw / 2}" y="${y(v.v)}" width="${bw}" height="${H - B - y(v.v)}" rx="3" fill="${v.color || opts.color}"><title>${esc(mLabel(v.k))}: ${v.v.toFixed(1)}${v.sub ? ' · ' + esc(v.sub) : ''}</title></rect>`; });
    vals.forEach((v, i) => { g += `<text x="${x(i)}" y="${H - 8}" font-size="10" fill="var(--e-mut)" text-anchor="middle">${esc(mLabel(v.k))}</text>`; });
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block;font-family:var(--e-font)" role="img" aria-label="${esc(opts.label || '')}">${g}</svg>`;
  }
  const kpIso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  window.estKpPreset = function(p, btn){ const n = new Date(); let f; if (p === 'week') f = new Date(n.getFullYear(), n.getMonth(), n.getDate() - 6); else if (p === '30') f = new Date(n.getFullYear(), n.getMonth(), n.getDate() - 29); else if (p === 'year') f = new Date(n.getFullYear(), 0, 1); else f = new Date(n.getFullYear(), n.getMonth(), 1);
    document.querySelectorAll('#kp-presets button').forEach(b => b.classList.toggle('on', b === btn)); const fi = $('#kp-from'), ti = $('#kp-to'); if (fi) fi.value = kpIso(f); if (ti) ti.value = kpIso(n); estRenderOverview(); };
  window.estRenderOverview = function(){
    const kp = $('#ov-kpis'); if (!kp) return;
    const fi = $('#kp-from'), ti = $('#kp-to'), di = $('#kp-dist'); const now = new Date();
    if (fi && !fi.value){ fi.value = kpIso(new Date(now.getFullYear(), now.getMonth(), 1)); } if (ti && !ti.value) ti.value = kpIso(now);
    if (di && di.options.length < 2){ const ds = [...new Set([].concat(allLarval, allManualLarval, allAdult, allManualAdult).map(s => _sDist(s)).filter(Boolean))].sort(); di.innerHTML = '<option value="all">All districts</option>' + ds.map(d => `<option value="${esc(d)}">${esc(d)}</option>`).join(''); }
    const from = fi && fi.value ? new Date(fi.value + 'T00:00:00') : new Date(now.getFullYear(), now.getMonth(), 1), to = ti && ti.value ? new Date(ti.value + 'T23:59:59') : now, dist = di ? di.value : 'all';
    const span = to - from + 1; const pFrom = new Date(from - span), pTo = new Date(from - 1);
    const agg = (f, t) => { const o = { surveys:0, hEx:0, tPos:0, mos:0, mh:0 }; const okD = s => dist === 'all' || _sDist(s) === dist;
      [].concat(allLarval, allManualLarval).forEach(s => { const d = _parseSDate(s.date); if (!d || d < f || d > t || !okD(s)) return; o.surveys++; o.hEx += _hEx(s); o.tPos += _tPos(s); });
      [].concat(allAdult, allManualAdult).forEach(s => { const d = _parseSDate(s.date); if (!d || d < f || d > t || !okD(s)) return; o.surveys++; const mh = parseFloat(s.totalManHours) || 0; if (mh > 0){ o.mh += mh; o.mos += parseFloat(s.totalMosq) || 0; } });
      return o; };
    const c = agg(from, to), p = agg(pFrom, pTo);
    const bi = c.hEx ? c.tPos / c.hEx * 100 : null, biP = p.hEx ? p.tPos / p.hEx * 100 : null, pm = c.mh ? c.mos / c.mh : null, pmP = p.mh ? p.mos / p.mh : null;
    const days = Math.round(span / 864e5); const prevTxt = 'vs previous ' + days + ' days';
    const delta = (a, b) => a == null || b == null ? '' : `<span class="pl ${a > b ? 'pl-err' : a < b ? 'pl-ok' : 'pl-grey'}">${a > b ? '▲' : a < b ? '▼' : '■'} ${Math.abs(a - b).toFixed(Number.isInteger(a) && Number.isInteger(b) ? 0 : 1)}</span> ${prevTxt}`;
    const card = (lab, val, sub, color) => `<div class="ecard ecard-p ekpi"><div class="ekpi-lab">${lab}</div><div class="ekpi-val" style="color:${color || 'var(--e-head)'}">${val}</div><div class="ekpi-sub">${sub}</div></div>`;
    const sub = $('#kp-sub'); if (sub) sub.textContent = from.toLocaleDateString('en-IN', { day:'numeric', month:'short', year:'numeric' }) + ' – ' + to.toLocaleDateString('en-IN', { day:'numeric', month:'short', year:'numeric' }) + (dist === 'all' ? ' · all districts' : ' · ' + dist);
    kp.innerHTML = card('Surveys', c.surveys, delta(c.surveys, p.surveys) || 'in the period')
      + card('Households inspected', c.hEx.toLocaleString(), delta(c.hEx, p.hEx) || 'in the period')
      + card('Breteau index', bi == null ? '—' : bi.toFixed(1) + (c.hEx < 100 ? '*' : ''), bi == null ? 'no larval survey in the period' : (delta(bi, biP) || 'positive containers per 100 houses') + (c.hEx < 100 ? ' · * under 100 houses' : ''), bi == null ? '' : bi >= thresholds.BI.high ? 'var(--e-err)' : bi >= thresholds.BI.mod ? 'var(--e-warn)' : 'var(--e-ok)')
      + card('Mosquito density', pm == null ? '—' : pm.toFixed(1), pm == null ? 'no adult collection in the period' : (delta(pm, pmP) || 'per man-hour') + ' · PMHD', pm == null ? '' : pm >= thresholds.PMHD.high ? 'var(--e-err)' : 'var(--e-head)');
  };

  /* ── hooks: refresh alerts whenever the live page recomputes its stats ── */
  const _renderAlerts = window.renderAlerts;
  if (typeof _renderAlerts === 'function') window.renderAlerts = function(){ const r = _renderAlerts.apply(this, arguments);
    document.querySelectorAll('#alert-list .alert-item').forEach(el => { if (/GitHub/i.test(el.textContent)) el.remove(); });
    const stats = localityStats(alertDays).filter(o => o.level === 'high'); const list = document.getElementById('alert-list');
    if (list && stats.length) list.insertAdjacentHTML('afterbegin', `<div class="alert-item warn" style="cursor:pointer" onclick="estGo('alerts',document.getElementById('nav-alerts'))"><div class="alert-dot warn"></div><span>${stats.length} localit${stats.length === 1 ? 'y' : 'ies'} at HIGH level (${winLabel()}) — open Alerts to schedule re-surveys.</span></div>`);
    return r; };
  const _updateStats = window.updateStats;
  window.updateStats = function(){ _updateStats.apply(this, arguments); try{ estRenderAlerts(); }catch(e){} try{ estRenderOverview(); }catch(e){} try{ const sp = $('#est-sync-pill'); if (sp){ sp.textContent = 'Synced ' + new Date().toLocaleTimeString('en-IN', { hour:'2-digit', minute:'2-digit' }); sp.style.display = ''; } }catch(e){} };
  const _loadAll = window.loadAll;
  window.loadAll = async function(){ const r = _loadAll.apply(this, arguments);
    (async () => { try{ let u = ''; if (_sbSession && _sbSession.user){ const p = await _sbProfileFor(_sbSession.user.id); u = (p && p.username) || (_sbSession.user.user_metadata || {}).username || (_sbSession.user.email || '').split('@')[0]; } u = u || 'Administrator'; window._estUser = { username:u }; const n = $('#est-user-name'); if (n) n.textContent = u; const a = $('#est-avatar'); if (a) a.textContent = u.slice(0, 2).toUpperCase(); }catch(e){} })();
    return r; };

  document.addEventListener('DOMContentLoaded', () => { registerSearch(); estLoadThresholds().then(() => { try{ estRenderAlerts(); }catch(e){} }); });
})();
