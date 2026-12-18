/* ── SPATIAL LAYERS (preview): one map with switchable layers — ovitraps, positive traps, cases,
   breeding sites, survey houses and the 200 m risk grid — a "nearby" panel for any clicked point
   (everything within 200 m, plus the grid square and its score), and GeoJSON / KML export of the
   layers that are on. Works from the data the console has already loaded; no extra database call. */
(function(){
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  const V = () => window._estV3 || {};
  const KEY = 'est3_spatial_layers', RADIUS = 200, CELL = 200;
  const LAYERS = [
    { k:'traps',  t:'Ovitraps',        c:'#1565c0' },
    { k:'postraps', t:'Positive traps', c:'#ea4d4d' },
    { k:'cases',  t:'Cases',           c:'#7b1fa2' },
    { k:'sites',  t:'Breeding sites',  c:'#00897b' },
    { k:'houses', t:'Survey houses',   c:'#546e7a', off:true },
    { k:'grid',   t:'Risk grid',       c:'#ffa21d' },
  ];
  let on = null, picked = null;
  function state(){ if (on) return on; try{ on = JSON.parse(localStorage.getItem(KEY) || 'null'); }catch(e){ on = null; } if (!on){ on = {}; LAYERS.forEach(l => on[l.k] = !l.off); } return on; }
  function save(){ try{ localStorage.setItem(KEY, JSON.stringify(on)); }catch(e){} }
  const gridCell = (lat, lng, m) => { m = m || CELL; lat = +lat; lng = +lng; if (!lat || !lng) return null; return Math.floor(lat * 111320 / m) + ':' + Math.floor(lng * 111320 * Math.cos(lat * Math.PI / 180) / m); };
  const distM = (a, b, c, d) => { const R = 6371000, p = Math.PI / 180, dl = (c - a) * p, dn = (d - b) * p, x = Math.sin(dl / 2) ** 2 + Math.cos(a * p) * Math.cos(c * p) * Math.sin(dn / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
  const fmtD = s => { if (!s) return '—'; const d = new Date(String(s).length === 10 ? s + 'T00:00:00' : s); return isNaN(d) ? String(s) : d.toLocaleDateString('en-IN', { day:'numeric', month:'short', year:'numeric' }); };
  const gm = (la, ln) => `https://maps.google.com/?q=${(+la).toFixed(6)},${(+ln).toFixed(6)}`;
  const latestCycle = t => { const rs = (window._estOviReadings || []).filter(r => r.trap_code === t.trap_code && (!t.deployed_on || !r.set_date || r.set_date === t.deployed_on)); return rs.sort((a, b) => (b.set_at || b.read_date || '').localeCompare(a.set_at || a.read_date || ''))[0]; };
  /* every point the console knows, as one flat list: {kind, lat, lng, label, sub, pos, when, color, raw} */
  function items(){
    const out = [];
    (window._estTraps || []).filter(t => +t.lat && +t.lng).forEach(t => { const c = latestCycle(t); const isRead = c && (c.status === 'read' || (!c.status && c.read_date)); const pos = !!(isRead && c.positive); out.push({ kind:'trap', lat:+t.lat, lng:+t.lng, label:(t.kind === 'light' ? 'Light trap ' : 'Ovitrap ') + t.trap_code, sub:[t.locality, t.district, t.deployed_on ? 'set ' + fmtD(t.deployed_on) : '', c ? (c.status === 'set' ? 'awaiting collection' : isRead ? c.eggs + ' eggs · ' + (c.positive ? 'positive' : 'negative') + (c.read_date ? ' · ' + fmtD(c.read_date) : '') : c.status) : 'no cycle'].filter(Boolean).join(' · '), pos, when:t.deployed_on || t.created_at, color:pos ? '#ea4d4d' : c && c.status === 'set' ? '#ffa21d' : '#1565c0', raw:t, cycle:c }); });
    (window._estCases || []).filter(c => +c.lat && +c.lng).forEach(c => out.push({ kind:'case', lat:+c.lat, lng:+c.lng, label:(c.disease || 'case').replace(/^./, x => x.toUpperCase()) + ' case', sub:[c.locality, c.district, fmtD(c.case_date), c.point_source === 'house' ? 'house point' : 'locality point'].filter(Boolean).join(' · '), pos:true, when:c.case_date, color:'#7b1fa2', raw:c }));
    const obsBy = {}; (window._estSiteObs || []).forEach(o => { const k = o.site_id || o.site_code; if (!obsBy[k] || (o.obs_date || '') > (obsBy[k].obs_date || '')) obsBy[k] = o; });
    (window._estSites || []).filter(s => +s.lat && +s.lng).forEach(s => { const o = obsBy[s.id] || obsBy[s.site_code]; const pos = !!(o && o.positive); out.push({ kind:'site', lat:+s.lat, lng:+s.lng, label:'Breeding site ' + (s.site_code || ''), sub:[s.site_type, s.locality, s.district, o ? 'last check ' + fmtD(o.obs_date) + (pos ? ' · positive' : ' · negative') : 'not checked yet'].filter(Boolean).join(' · '), pos, when:o && o.obs_date, color:pos ? '#ea4d4d' : '#00897b', raw:s, obs:o }); });
    const recs = (V().larvalRecs ? V().larvalRecs() : []).concat(V().adultRecs ? V().adultRecs() : []);
    recs.forEach(r => (r.houses || []).forEach((h, i) => { if (!(+h.lat && +h.lng)) return; out.push({ kind:'house', lat:+h.lat, lng:+h.lng, label:(h.houseNo || 'House ' + (i + 1)) + (r.mod === 'adult' ? ' (adult survey)' : ''), sub:[r.locality, r.s.date, h.housePositive ? 'positive house' : 'negative', h.gpsAccuracy ? '±' + Math.round(h.gpsAccuracy) + ' m' : ''].filter(Boolean).join(' · '), pos:!!h.housePositive, when:r.d, color:h.housePositive ? '#e53935' : '#546e7a', raw:h, rec:r }); }));
    return out;
  }
  function cells(){ try{ return window._estEwsCells ? _estEwsCells('all', window._estVec ? _estVec() : undefined) : []; }catch(e){ return []; } }
  function visible(all){ const s = state(); return all.filter(p => (p.kind === 'trap' && (s.traps || (s.postraps && p.pos))) || (p.kind === 'case' && s.cases) || (p.kind === 'site' && s.sites) || (p.kind === 'house' && s.houses)); }
  window.estSpatialToggle = function(k){ const s = state(); s[k] = !s[k]; save(); if (window.estRenderMaps) estRenderMaps(); };
  window._estSpatialMap = function(el, side, head){
    const all = items(); const s = state(); const pts = visible(all); const cs = s.grid ? cells() : [];
    const draw = V().drawMap; if (!draw){ el.innerHTML = '<div class="esub" style="padding:20px">Map module not loaded.</div>'; return; }
    const mapPts = pts.map(p => ({ lat:p.lat, lng:p.lng, r:p.kind === 'house' ? 5 : p.kind === 'case' ? 8 : 7, color:p.color, stroke:p.kind === 'trap' && s.postraps && p.pos ? '#9b1c1c' : '#fff', title:esc(p.label), html:`<b>${esc(p.label)}</b><br>${esc(p.sub)}<br>${p.lat.toFixed(5)}N, ${p.lng.toFixed(5)}E · grid ${gridCell(p.lat, p.lng)} · <a href="${gm(p.lat, p.lng)}" target="_blank" rel="noopener">Google Maps</a>`, onClick:() => { picked = p; renderSide(side, all, p); } }));
    draw(el, mapPts, { cells:cs, maxZoom:17 });
    const counts = { traps:all.filter(p => p.kind === 'trap').length, postraps:all.filter(p => p.kind === 'trap' && p.pos).length, cases:all.filter(p => p.kind === 'case').length, sites:all.filter(p => p.kind === 'site').length, houses:all.filter(p => p.kind === 'house').length, grid:cells().length };
    if (head) head.innerHTML = `<div id="sp-layers" style="display:flex;flex-wrap:wrap;gap:6px;align-items:center">${LAYERS.map(l => `<button class="pl ${s[l.k] ? '' : 'pl-grey'}" data-k="${l.k}" onclick="estSpatialToggle('${l.k}')" style="cursor:pointer;gap:6px;border:1px solid ${s[l.k] ? l.c : 'transparent'};${s[l.k] ? `background:${l.c}22;color:${l.c}` : 'opacity:.7'}"><i style="width:9px;height:9px;border-radius:50%;background:${l.c};display:inline-block"></i>${l.t} <b>${counts[l.k]}</b></button>`).join('')}<span class="esub" style="margin-left:4px">${pts.length} points shown · click any point for what lies within ${RADIUS} m · the GeoJSON / KML buttons above export the layers that are on</span></div>`;
    if (side) renderSide(side, all, picked && all.find(p => p.kind === picked.kind && p.lat === picked.lat && p.lng === picked.lng) || null);
  };
  function renderSide(side, all, p){
    if (!side) return;
    const legend = `<div class="ecard ecard-p" style="font-size:12px"><div class="ekicker" style="margin:0 0 8px">Layers</div>${LAYERS.map(l => `<div style="display:flex;gap:9px;align-items:center;margin-bottom:5px"><i style="width:12px;height:12px;border-radius:50%;background:${l.c};border:1px solid rgba(0,0,0,.15)"></i>${l.t}</div>`).join('')}<div class="esub" style="margin-top:6px">Red ring on an ovitrap = last egg count positive · amber = set, awaiting collection. Risk grid squares are ${CELL} m, coloured by the early-warning score (${window._estVecInfo ? esc(_estVecInfo().label) : 'current'} section). Points come from the phones' GPS; each carries its accuracy and its grid square.</div></div>`;
    if (!p){ side.innerHTML = `<div class="ecard ecard-p" style="margin-bottom:12px"><div class="eh2" style="margin:0 0 4px;font-size:13px">Nearby</div><div class="esub">Click any point on the map to list every trap, case, breeding site and surveyed house within ${RADIUS} m of it, with its grid square and risk score.</div></div>` + legend; return; }
    const near = all.filter(q => q !== p).map(q => Object.assign({ d:distM(p.lat, p.lng, q.lat, q.lng) }, q)).filter(q => q.d <= RADIUS).sort((a, b) => a.d - b.d);
    const cellKey = gridCell(p.lat, p.lng); const cell = cells().find(c => c.key === cellKey || (c.bounds && p.lat >= c.bounds.s && p.lat <= c.bounds.n && p.lng >= c.bounds.w && p.lng <= c.bounds.e));
    const by = k => near.filter(q => q.kind === k);
    const row = q => `<tr><td><div class="strong">${esc(q.label)}</div><div class="esub" style="font-size:11px">${esc(q.sub)}</div></td><td class="num" style="white-space:nowrap">${Math.round(q.d)} m</td></tr>`;
    side.innerHTML = `<div class="ecard" style="margin-bottom:12px"><div class="ecard-head" style="padding:12px 16px 6px"><div class="eh2" style="margin:0;font-size:13px">Nearby · within ${RADIUS} m</div><div class="esub" style="margin-top:3px"><b>${esc(p.label)}</b> · ${esc(p.sub)}<br>${p.lat.toFixed(5)}N, ${p.lng.toFixed(5)}E · grid square <b>${cellKey}</b>${cell ? ` · ${esc(cell.title || '')}` : ' · no early-warning score for this square'} · <a href="${gm(p.lat, p.lng)}" target="_blank" rel="noopener">Google Maps</a></div></div>
      <div class="etbl-wrap"><table class="etbl"><tbody>
        <tr><td colspan="2" class="esub" style="padding:6px 16px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;font-size:10px">Cases (${by('case').length}) · traps (${by('trap').length}, ${by('trap').filter(q => q.pos).length} positive) · breeding sites (${by('site').length}) · houses (${by('house').length}, ${by('house').filter(q => q.pos).length} positive)</td></tr>
        ${near.length ? near.slice(0, 60).map(row).join('') : '<tr><td class="esub" style="padding:12px 16px">Nothing else within ' + RADIUS + ' m.</td></tr>'}
        ${near.length > 60 ? `<tr><td colspan="2" class="esub" style="padding:8px 16px">${near.length - 60} more within range</td></tr>` : ''}
      </tbody></table></div></div>` + legend;
  }
  /* export: GeoJSON (any GIS, QGIS, Google My Maps) and KML (Google Earth) of the layers that are on */
  function features(){
    const all = items(); const s = state(); const pts = visible(all);
    const f = pts.map(p => ({ type:'Feature', geometry:{ type:'Point', coordinates:[+p.lng.toFixed(6), +p.lat.toFixed(6)] }, properties:Object.assign({ kind:p.kind, name:p.label, detail:p.sub, positive:p.pos, date:p.when || null, grid_cell:gridCell(p.lat, p.lng), gps_accuracy_m:p.raw && (p.raw.gps_accuracy || p.raw.gpsAccuracy) || null }, p.kind === 'trap' ? { trap_code:p.raw.trap_code, station:p.raw.created_by || null, deployed_on:p.raw.deployed_on || null, locality:p.raw.locality || null, district:p.raw.district || null } : p.kind === 'case' ? { disease:p.raw.disease, case_date:p.raw.case_date, locality:p.raw.locality || null, district:p.raw.district || null } : p.kind === 'site' ? { site_code:p.raw.site_code, site_type:p.raw.site_type, locality:p.raw.locality || null, district:p.raw.district || null } : { house_no:p.raw.houseNo || null, locality:p.rec && p.rec.locality || null, survey_date:p.rec && p.rec.s.date || null }) }));
    if (s.grid) cells().forEach(c => { const b = c.bounds; if (!b) return; f.push({ type:'Feature', geometry:{ type:'Polygon', coordinates:[[[b.w, b.s], [b.e, b.s], [b.e, b.n], [b.w, b.n], [b.w, b.s]]] }, properties:{ kind:'risk_cell', name:c.title || c.key, grid_cell:c.key, color:c.color } }); });
    return f;
  }
  function download(name, text, type){ const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
  const kmlColor = hex => { const h = (hex || '#1565c0').replace('#', ''); return 'ff' + h.slice(4, 6) + h.slice(2, 4) + h.slice(0, 2); };
  window.estSpatialExport = function(fmt){
    const fs = features(); const stamp = new Date().toISOString().slice(0, 10);
    if (fmt === 'geojson'){ download('EST-spatial-' + stamp + '.geojson', JSON.stringify({ type:'FeatureCollection', generated:new Date().toISOString(), source:'EST v2.0 console', features:fs }, null, 1), 'application/geo+json'); return fs.length; }
    const pm = fs.map(f => { const pr = f.properties; const desc = Object.entries(pr).filter(([k, v]) => v != null && k !== 'name' && k !== 'color').map(([k, v]) => `${esc(k)}: ${esc(v)}`).join('<br/>'); const col = pr.kind === 'risk_cell' ? pr.color : (LAYERS.find(l => (l.k === 'traps' && pr.kind === 'trap') || (l.k === 'cases' && pr.kind === 'case') || (l.k === 'sites' && pr.kind === 'site') || (l.k === 'houses' && pr.kind === 'house')) || {}).c; const geom = f.geometry.type === 'Point' ? `<Point><coordinates>${f.geometry.coordinates[0]},${f.geometry.coordinates[1]},0</coordinates></Point>` : `<Polygon><outerBoundaryIs><LinearRing><coordinates>${f.geometry.coordinates[0].map(c => c[0] + ',' + c[1] + ',0').join(' ')}</coordinates></LinearRing></outerBoundaryIs></Polygon>`; return `<Placemark><name>${esc(pr.name)}</name><description><![CDATA[${desc}]]></description><Style>${f.geometry.type === 'Point' ? `<IconStyle><color>${kmlColor(pr.positive ? '#ea4d4d' : col)}</color><scale>0.9</scale></IconStyle>` : `<PolyStyle><color>66${kmlColor(col).slice(2)}</color></PolyStyle><LineStyle><color>${kmlColor(col)}</color><width>1</width></LineStyle>`}</Style>${geom}</Placemark>`; });
    download('EST-spatial-' + stamp + '.kml', `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>EST spatial layers ${stamp}</name>${pm.join('\n')}</Document></kml>`, 'application/vnd.google-earth.kml+xml');
    return fs.length;
  };
  window._estSpatialFeatures = features; window._estGridCell = gridCell;
  /* the console's own GeoJSON / KML buttons (all GPS points) export the chosen layers while the Spatial tab is open */
  const onSpatial = () => { const b = document.querySelector('#map-tabs button.on'); return !!(b && /Spatial/.test(b.textContent)) && !!document.querySelector('#panel-maps.active'); };
  const _gj = window.exportGeoJSON, _kml = window.exportKML;
  window.exportGeoJSON = function(){ if (onSpatial()) return estSpatialExport('geojson'); return typeof _gj === 'function' ? _gj.apply(this, arguments) : undefined; };
  window.exportKML = function(){ if (onSpatial()) return estSpatialExport('kml'); return typeof _kml === 'function' ? _kml.apply(this, arguments) : undefined; };
})();
