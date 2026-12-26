/* EST v3 preview · Localities page: the health institutions of the islands
   (district hospitals, CHCs, PHCs, UHCs) with their subcentres, by district.
   Source: dhs.andamannicobar.gov.in/HealthInstitute. The full locality list the
   phones read (localities_master) stays as it is, behind the "Full locality list" button. */
(function(){
  const $ = s => document.querySelector(s), esc = v => (window.EST ? EST.esc(v) : String(v == null ? '' : v));
  const U = (type, name, sc) => ({ type, name, sc: sc || [] });
  window._estHealthUnits = {
    'South Andaman': [
      U('DH', 'Garacharma', ['Teylrabad', 'Carbyn Quarry', 'Brichgunj', 'Calicut', 'Prothrapur', 'Beodnabad', 'Rangachang', 'New Bimblitan']),
      U('UHC', 'Dairy Farm'), U('UHC', 'Junglighat'), U('UHC', 'Delanipur'), U('UHC', 'Haddo'), U('UHC', 'Shadipur'),
      U('CHC', 'Bambooflat', ['Shore Point', 'Stewart Gunj', 'Hopetown', 'Tsunami Pahad']),
      U('PHC', 'Swaraj Dweep', ['Krishna Nagar', 'Kalapather', 'Strait Island']),
      U('PHC', 'Shaheed Dweep', ['Sitapur']),
      U('PHC', 'Manglutan', ['Wandoor', 'Nayasehar', 'Guptapara', 'Rut Land']),
      U('PHC', 'Chouldari', ['Gopal Nagar']),
      U('PHC', 'Tushnabad', ['Temple Meyo', 'Mithakhadi', 'Namunaghar']),
      U('PHC', 'Ferrargunj', ['Mathura', 'Miletilak', 'Jirkatang-2']),
      U('PHC', 'Wimberligunj', ['Nayapuram', 'Manarghat', 'Shoal Bay-12', 'Shoal Bay-19']),
      U('PHC', 'Hutbay', ['Netaji Nagar', 'Onge Tekri', 'Farm Tekri', 'Harminder Bay']),
      U('PHC', 'R.K.Pur', ['V.K.Pur', 'Rabinder Nagar', 'Dugong Creek'])
    ],
    'North and Middle Andaman': [
      U('DH', 'RP Mayabunder', ['Burma Dera', 'Mohanpur', 'Rampur', 'Karmatang', 'Webi']),
      U('CHC', 'Rangat', ['Nimbutala', 'Dashrathpur', 'Sabri', 'Bakultala', 'Kalsi', 'Kaushalya Nagar', 'Shyam Kund']),
      U('CHC', 'Diglipur', ['Khudirampur', 'Gandhi Nagar', 'Ganesh Nagar', 'Smith Island', 'Shibpur', 'Aerial Bay', 'Deshbandugram', 'Sitanagar-I', 'Sitanagar-II', 'Madhupur']),
      U('PHC', 'Tugapur', ['Tugapur-6', 'Bajota', 'Chainpur', 'Hanspuri']),
      U('PHC', 'Billiground', ['Panchavati', 'Betapur', 'Nimbudera', 'Dharmapur']),
      U('PHC', 'Baratang', ['Flat Bay', 'Adazig', 'Oral Katcha', 'Jarawa Creek']),
      U('PHC', 'Kadamtala', ['Kataidera', 'Uttara', 'Phooltala']),
      U('PHC', 'Long Island'),
      U('PHC', 'Radhanagar', ['Milangram', 'Laxmipur']),
      U('PHC', 'Kalighat', ['Ramnagar', 'Nabagram', 'Ramnagar-II', 'Jagannath Dera', 'Nischintapur']),
      U('PHC', 'Kishorinagar', ['Kishorinagar', 'Paschim Sagar'])
    ],
    'Nicobar': [
      U('DH', 'BJR Hospital, Car Nicobar', ['Mus', 'Teetop', 'Kimious', 'Sawai', 'Arong', 'Kakana', 'Malaca', 'Kinyuka', 'Tapoiming', 'Big Lapathy', 'Kinmai (Small Lapathy)']),
      U('CHC', 'Nancowry', ['Balu Basti', 'Bada Inaka', 'Changua', 'Pilpillow', 'Daring', 'Munak', 'Hitui', 'Champin', 'Tampong', 'Vikas Nagar', 'Kakana']),
      U('PHC', 'Katchal', ['E-Wall', 'Meenkashi Ram Nagar', 'Upper Katchal']),
      U('PHC', 'Teressa', ['Chowra', 'Alurong', 'Chanugamong', 'Enam', 'Minyuk', 'Luxi']),
      U('PHC', 'Campbell Bay', ['Rajiv Nagar', 'Chingam Basti', 'Govind Nagar', 'Kamal Basti', 'Joginder Nagar', 'Afra Bay', 'Pilopanja', 'Makachua', 'Philollow']),
      U('PHC', 'Gandhi Nagar', ['Laxmi Nagar (Rajiv Nagar-II)', 'Shastri Nagar'])
    ]
  };
  const TYPE = { DH:'District hospital', CHC:'Community health centre', PHC:'Primary health centre', UHC:'Urban health centre' };
  const TCLS = { DH:'pl-err', CHC:'pl-acc', PHC:'pl-grey', UHC:'pl-warn' };
  const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  let full = false;
  window.estLocFull = function(){ full = !full; const el = $('#loc-full'); if (el) el.style.display = full ? '' : 'none'; const b = $('#loc-full-btn'); if (b) b.textContent = full ? 'Hide full list' : 'Full locality list'; if (full){ try{ estRenderMaster(); }catch(e){} } };
  window.estRenderHealth = function(){
    const host = $('#loc-health'); if (!host) return;
    const q = norm(($('#loc-q') || {}).value || '');
    const master = (window._estMaster || []); const onList = {}; master.forEach(m => { onList[m.district + '|' + norm(m.name)] = true; });
    const name = (d, n) => { const ok = onList[d + '|' + norm(n)]; return `<span class="pl ${ok ? 'pl-grey' : ''}" style="${ok ? '' : 'background:transparent;border:1px dashed var(--e-bdr);color:var(--e-mut)'}" title="${ok ? 'On the phone list' : 'Not on the phone list yet'}">${esc(n)}</span>`; };
    host.innerHTML = Object.keys(window._estHealthUnits).map(d => {
      const units = window._estHealthUnits[d].filter(u => !q || norm(u.name).includes(q) || u.sc.some(s => norm(s).includes(q)));
      const all = window._estHealthUnits[d].flatMap(u => [u.name].concat(u.sc)); const have = all.filter(n => onList[d + '|' + norm(n)]).length;
      const rows = units.map(u => `<tr><td style="white-space:nowrap"><span class="pl ${TCLS[u.type] || 'pl-grey'}" title="${esc(TYPE[u.type] || u.type)}" style="margin-right:8px">${esc(u.type)}</span><b style="${onList[d + '|' + norm(u.name)] ? '' : 'color:var(--e-mut);border-bottom:1px dashed var(--e-bdr)'}" title="${onList[d + '|' + norm(u.name)] ? 'On the phone list' : 'Not on the phone list yet'}">${esc(u.name)}</b></td><td><div style="display:flex;flex-wrap:wrap;gap:5px">${u.sc.filter(s => !q || norm(s).includes(q) || norm(u.name).includes(q)).map(s => name(d, s)).join('') || '<span class="esub">—</span>'}</div></td></tr>`).join('');
      return `<section class="ecard"><div class="ehome-head" style="padding:14px 18px 8px"><div><h2 class="eh2" style="margin:0">${esc(d)}</h2><div class="esub">${all.length ? `${window._estHealthUnits[d].length} institutions · ${all.length} names · ${have} on the phone list` : 'Names to follow'}</div></div></div>
        ${all.length ? `<div class="etbl-wrap"><table class="etbl loc-health"><thead><tr><th>Institution</th><th>Subcentres</th></tr></thead><tbody>${rows || '<tr><td colspan="2" class="esub" style="padding:12px 18px">No match.</td></tr>'}</tbody></table></div>` : ''}</section>`;
    }).join('');
  };
  // render with the page, and again whenever the master list is (re)drawn so the marks stay right
  const _rm = window.estRenderMaster; if (typeof _rm === 'function') window.estRenderMaster = function(){ const r = _rm.apply(this, arguments); try{ estRenderHealth(); }catch(e){} return r; };
  const _rl = window.estRenderLocalities; if (typeof _rl === 'function') window.estRenderLocalities = function(){ const r = _rl.apply(this, arguments); try{ estRenderHealth(); }catch(e){} return r; };
})();
