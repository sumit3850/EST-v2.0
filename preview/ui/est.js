/* EST v3 preview — shared shell behaviour: theme, sidebar, Cmd-K search, small helpers.
   Framework-free; pages call EST.init({...}). © 2024–2026 Dr. B. Sumit Kumar Rao. */
(function(){
  const EST = window.EST = window.EST || {};
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = v => String(v == null ? '' : v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  EST.esc = esc;
  // for values passed through inline handlers: encodeURIComponent output has no quotes or angle brackets
  EST.arg = v => encodeURIComponent(String(v == null ? '' : v)).replace(/'/g, '%27'); EST.dec = v => { try{ return decodeURIComponent(String(v)); }catch(e){ return String(v); } };

  /* ── theme (light default; persisted; follows the live pages' data-theme attribute) ── */
  EST.theme = {
    get(){ return document.documentElement.getAttribute('data-theme') || 'light'; },
    set(t){ document.documentElement.setAttribute('data-theme', t); try{ localStorage.setItem('est3_theme', t); }catch(e){} document.querySelectorAll('[data-theme-ic]').forEach(el => el.innerHTML = t === 'dark' ? EST.icon('sun') : EST.icon('moon')); },
    toggle(){ EST.theme.set(EST.theme.get() === 'dark' ? 'light' : 'dark'); },
    init(){ let t = 'light'; try{ t = localStorage.getItem('est3_theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); }catch(e){} EST.theme.set(t); }
  };

  /* ── inline icons (stroke, 24-box) ── */
  const ICONS = {
    dashboard:'<path d="M3 13h8V3H3zM13 21h8V3h-8zM3 21h8v-6H3z"/>',
    bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0"/>',
    map:'<path d="M9 3L3 6v15l6-3 6 3 6-3V3l-6 3zM9 3v15M15 6v15"/>',
    chart:'<path d="M3 3v18h18M7 14l4-4 3 3 5-6"/>',
    larva:'<path d="M12 3c3 4 5 7 5 10a5 5 0 0 1-10 0c0-3 2-6 5-10z"/>',
    mosquito:'<ellipse cx="12" cy="13" rx="2.2" ry="5"/><path d="M10 11L4 8M14 11l6-3M10 15l-6 3M14 15l6 3"/>',
    file:'<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M8 13h8M8 17h5"/>',
    check:'<path d="M9 11l3 3 8-8M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
    calendar:'<path d="M3 4h18v18H3zM3 9h18M8 2v4M16 2v4"/>',
    download:'<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
    users:'<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    activity:'<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
    settings:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1V21a2 2 0 0 1-4 0 1.6 1.6 0 0 0-2.6-1.1l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.6 1.6 0 0 0 3 13.6H3a2 2 0 0 1 0-4 1.6 1.6 0 0 0 1.5-2.6l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.6 1.6 0 0 0 10 3.1V3a2 2 0 0 1 4 0 1.6 1.6 0 0 0 2.6 1.5l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1A1.6 1.6 0 0 0 21 10h0a2 2 0 0 1 0 4z"/>',
    search:'<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    moon:'<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    refresh:'<path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5"/>',
    logout:'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
    menu:'<path d="M3 6h18M3 12h18M3 18h18"/>',
    home:'<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    plus:'<path d="M12 5v14M5 12h14"/>',
    upload:'<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
    more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
    dip:'<path d="M4 14h16M6 14c0 4 3 6 6 6s6-2 6-6M12 14V4M9 4h6"/>',
    hand:'<path d="M8 13V5a2 2 0 0 1 4 0v6M12 11V4a2 2 0 0 1 4 0v8M16 9a2 2 0 0 1 4 0v5a7 7 0 0 1-7 7h-1a7 7 0 0 1-6-3l-3-5a2 2 0 0 1 3-2l2 2"/>',
    back:'<path d="M15 18l-6-6 6-6"/>',
    camera:'<path d="M3 8a2 2 0 0 1 2-2h2l2-3h6l2 3h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="4"/>',
    pin:'<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
    alert:'<path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01"/>'
  };
  EST.icon = (name, size) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${size?` width="${size}" height="${size}"`:''}>${ICONS[name]||ICONS.file}</svg>`;

  /* ── risk level helpers (WHO/NVBDCP; thresholds overridable from Settings) ── */
  EST.thresholds = { HI:{mod:1,high:10}, CI:{mod:1,high:10}, BI:{mod:1,high:50}, PI:{mod:1,high:5}, PMHD:{mod:1,high:5} };
  EST.level = (idx, v) => { if (v == null || isNaN(v)) return 'na'; const t = EST.thresholds[idx] || EST.thresholds.HI; return v >= t.high ? 'high' : v >= t.mod ? 'moderate' : v > 0 ? 'low' : 'none'; };
  EST.pill = (level, text) => { const cls = { high:'pl-err', moderate:'pl-mod', low:'pl-ok', none:'pl-grey', na:'pl-grey' }[level] || 'pl-grey'; const lab = text || { high:'High', moderate:'Moderate', low:'Low', none:'Nil', na:'N/A' }[level]; return `<span class="pl ${cls}">${esc(lab)}</span>`; };
  EST.fmt1 = v => (v == null || isNaN(v)) ? '—' : (+v).toFixed(1);

  /* ── sidebar (mobile open/close) ── */
  EST.side = { toggle(){ const s = $('.eside'); const sc = $('.escrim'); if (!s) return; s.classList.toggle('open'); if (sc) sc.classList.toggle('on', s.classList.contains('open')); }, close(){ const s = $('.eside'); const sc = $('.escrim'); if (s) s.classList.remove('open'); if (sc) sc.classList.remove('on'); } };

  /* ── Cmd-K palette: providers return [{group,label,sub,icon,run}] ── */
  const providers = [];
  EST.cmdk = {
    register(fn){ providers.push(fn); },
    open(){ const k = ensure(); k.classList.add('on'); const inp = $('input', k); inp.value = ''; render(''); setTimeout(() => inp.focus(), 10); },
    close(){ const k = $('#est-cmdk'); if (k) k.classList.remove('on'); },
  };
  let sel = 0, items = [];
  function ensure(){
    let k = $('#est-cmdk'); if (k) return k;
    k = document.createElement('div'); k.id = 'est-cmdk'; k.className = 'ecmdk';
    k.innerHTML = `<div class="ecmdk-box" role="dialog" aria-label="Search"><div class="ecmdk-in">${EST.icon('search')}<input type="text" placeholder="Search surveys, localities, surveyors, pages…" aria-label="Search"></div><div class="ecmdk-list"></div><div class="ecmdk-foot"><span><kbd>↑</kbd><kbd>↓</kbd> move</span><span><kbd>↵</kbd> open</span><span><kbd>esc</kbd> close</span></div></div>`;
    document.body.appendChild(k);
    k.addEventListener('click', e => { if (e.target === k) EST.cmdk.close(); });
    const inp = $('input', k);
    inp.addEventListener('input', () => render(inp.value));
    inp.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown'){ e.preventDefault(); sel = Math.min(items.length - 1, sel + 1); paint(); }
      else if (e.key === 'ArrowUp'){ e.preventDefault(); sel = Math.max(0, sel - 1); paint(); }
      else if (e.key === 'Enter'){ e.preventDefault(); const it = items[sel]; if (it){ EST.cmdk.close(); it.run(); } }
      else if (e.key === 'Escape'){ EST.cmdk.close(); }
    });
    return k;
  }
  function render(q){
    q = (q || '').trim().toLowerCase();
    items = [];
    providers.forEach(p => { try { (p(q) || []).forEach(it => items.push(it)); } catch(e){} });
    if (q) items = items.filter(it => (it.label + ' ' + (it.sub || '') + ' ' + (it.group || '')).toLowerCase().includes(q));
    items = items.slice(0, 40); sel = 0; paint();
  }
  function paint(){
    const list = $('#est-cmdk .ecmdk-list'); if (!list) return;
    if (!items.length){ list.innerHTML = '<div class="ecmdk-empty">Nothing matches. Try a locality, a surveyor or a page name.</div>'; return; }
    let html = '', lastG = null;
    items.forEach((it, i) => { if (it.group !== lastG){ html += `<div class="ecmdk-g">${esc(it.group || '')}</div>`; lastG = it.group; }
      html += `<button type="button" class="ecmdk-it${i === sel ? ' sel' : ''}" data-i="${i}">${EST.icon(it.icon || 'file')}<span>${esc(it.label)}</span>${it.sub ? `<span class="sub">${esc(it.sub)}</span>` : ''}</button>`; });
    list.innerHTML = html;
    list.querySelectorAll('.ecmdk-it').forEach(b => b.addEventListener('click', () => { const it = items[+b.dataset.i]; EST.cmdk.close(); it && it.run(); }));
    const s = list.querySelector('.sel'); if (s) s.scrollIntoView({ block: 'nearest' });
  }
  document.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k'){ e.preventDefault(); EST.cmdk.open(); }
    else if (e.key === 'Escape') EST.cmdk.close();
  });

  /* ── init ── */
  EST.init = function(opts){
    EST.theme.init();
    const sc = $('.escrim'); if (sc) sc.addEventListener('click', EST.side.close);
    document.querySelectorAll('[data-cmdk]').forEach(b => b.addEventListener('click', EST.cmdk.open));
    document.querySelectorAll('[data-theme-toggle]').forEach(b => b.addEventListener('click', EST.theme.toggle));
    document.querySelectorAll('[data-side-toggle]').forEach(b => b.addEventListener('click', EST.side.toggle));
    if (opts && opts.pages) EST.cmdk.register(() => opts.pages.map(p => ({ group:'Go to', label:p.label, sub:p.group, icon:p.icon, run:p.run })));
  };
})();
