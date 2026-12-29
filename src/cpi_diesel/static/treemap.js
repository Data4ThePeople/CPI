/* CPI diesel treemap. Vanilla SVG, no libraries and no outside requests.
   Two nested squarified treemaps: the eight major CPI groups fill the chart,
   then each group's categories fill its rectangle. Area is share of the index. */
(function () {
  'use strict';
  const P = window.PAYLOAD, S = P.summary, $ = id => document.getElementById(id);
  // In an article frame the page fills the frame. #embed=0 or #embed=1 in the address overrides.
  const embed = (() => {
    const flag = new URLSearchParams(location.hash.slice(1)).get('embed');
    if (flag === '0' || flag === '1') return flag === '1';
    if (window.CPI_STANDALONE) return false;
    try { return window.self !== window.top; } catch (e) { return true; }
  })();
  if (embed) document.documentElement.classList.add('embed');

  const INK = '#15181c';
  // Blue, light to dark, for the six ways diesel reaches a category
  const FILL = {
    light_freight: '#dbe8f5', freight_dependent_service: '#b3d0ec', heavy_freight: '#84b1de',
    cold_chain: '#3576b9', diesel_service: '#0b4d90', direct_diesel: '#06264a',
    gasoline_direct: '#8c2314', other_fuel: '#dcb548', none: '#e1e4e8'
  };
  const LIGHT_TEXT = new Set(['cold_chain', 'diesel_service', 'direct_diesel', 'gasoline_direct']);
  const RAMP = ['light_freight', 'freight_dependent_service', 'heavy_freight', 'cold_chain', 'diesel_service', 'direct_diesel'];
  const DIM = '#f5f6f7';
  const MODES = {
    all: { label: 'Everything', short: 'Everything', lit: () => true,
      note: `All ${S.categories} categories in the index, sized by share. Together they are the whole basket.` },
    gasoline: { label: 'What gasoline touches', short: 'Gasoline', lit: r => r.tier === 'gasoline_direct',
      note: `<b>Gasoline is ${S.gasoline_direct.toFixed(1)}% of the index</b>, in one box. Households buy it directly, and that purchase is nearly its whole role in the index.` },
    diesel: { label: 'What diesel touches', short: 'Diesel', lit: r => r.diesel_exposed,
      note: `<b>Diesel reaches ${S.exposed_share}% of the index</b>, across ${S.exposed_count} of ${S.categories} categories. Households buy little of it directly: ${S.diesel_direct}% of the index.` }
  };
  const wrap = $('wrap'), box = $('chartbox'), svg = $('chart'), tip = $('tip');
  const el = (n, a, parent) => { const e = document.createElementNS('http://www.w3.org/2000/svg', n); for (const k in a) e.setAttribute(k, a[k]); parent.appendChild(e); return e; };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const asked = new URLSearchParams(location.search).get('show');
  let mode = MODES[asked] ? asked : 'all', tiles = [], picked = null, ring = null;

  /* ---- data: pool the categories too small to draw into one box per group ---- */
  const groups = P.major_order.map(name => {
    const mine = P.records.filter(r => r.major_group === name);
    const items = mine.filter(r => r.weight >= P.sliver_threshold), small = mine.filter(r => r.weight < P.sliver_threshold);
    if (small.length) items.push({
      display_name: 'Other small items', major_group: name, tier: small[0].tier, tier_label: small[0].tier_label,
      weight: small.reduce((a, r) => a + r.weight, 0), diesel_exposed: small.every(r => r.diesel_exposed),
      narrative: `${small.length} categories too small to draw on their own: ${small.map(r => r.display_name).join(', ')}.`
    });
    return { name, items, weight: mine.reduce((a, r) => a + r.weight, 0) };
  });

  /* ---- squarified treemap (Bruls, Huizing, van Wijk) ---- */
  function worst(row, side, scale) {
    const a = row.map(n => n.weight * scale), s = a.reduce((p, q) => p + q, 0);
    return Math.max(side * side * Math.max(...a) / (s * s), s * s / (side * side * Math.min(...a)));
  }
  function squarify(nodes, x, y, w, h) {
    const out = [], items = nodes.slice().sort((a, b) => b.weight - a.weight), total = items.reduce((a, n) => a + n.weight, 0);
    if (total <= 0 || w <= 0 || h <= 0) return out;
    const scale = w * h / total;
    for (let i = 0; i < items.length;) {
      const side = Math.min(w, h), row = [items[i++]];
      while (i < items.length && worst(row.concat(items[i]), side, scale) <= worst(row, side, scale)) row.push(items[i++]);
      const thick = row.reduce((a, n) => a + n.weight * scale, 0) / side; let off = 0;
      for (const n of row) {
        const len = n.weight * scale / thick;
        out.push(w >= h ? { node: n, x, y: y + off, w: thick, h: len } : { node: n, x: x + off, y, w: len, h: thick }); off += len;
      }
      if (w >= h) { x += thick; w -= thick; } else { y += thick; h -= thick; }
    }
    return out;
  }

  /* ---- text fitting ---- */
  const pen = document.createElement('canvas').getContext('2d'), family = getComputedStyle(wrap).fontFamily;
  const wide = (t, px, weight) => { pen.font = `${weight || 400} ${px}px ${family}`; return pen.measureText(t).width * 1.02; };
  function lines(text, px, max, most) {
    const out = []; let cur = '';
    for (const word of text.split(' ')) {
      const trial = cur ? cur + ' ' + word : word;
      if (!cur || wide(trial, px) <= max) cur = trial; else { out.push(cur); cur = word; }
    }
    out.push(cur);
    return out.length <= most && out.every(l => wide(l, px) <= max) ? out : null;
  }

  function draw() {
    const W = box.clientWidth, H = embed ? Math.max(200, box.clientHeight) : Math.round(Math.min(700, Math.max(460, W * .6)));
    const HEAD = 20, GAP = 3;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('width', W); svg.setAttribute('height', H); svg.replaceChildren(); tiles = [];
    for (const g of squarify(groups, -GAP, -GAP, W + 2 * GAP, H + 2 * GAP)) {
      const x = g.x + GAP, y = g.y + GAP, w = Math.max(0, g.w - 2 * GAP), h = Math.max(0, g.h - 2 * GAP), pct = g.node.weight.toFixed(1) + '%';
      const px = wide(g.node.name, 14, 700) <= w - 2 ? 14 : 13; let name = g.node.name;
      while (name.length > 1 && wide(name + (name === g.node.name ? '' : '…'), px, 700) > w - 2) name = name.slice(0, -1).trimEnd();
      if (name !== g.node.name) name += '…';
      el('text', { x, y: y + 14, 'font-size': px, 'font-weight': 700, fill: INK }, svg).textContent = name;
      if (wide(name, px, 700) + wide(pct, 13) + 10 <= w) el('text', { x: x + w, y: y + 14, 'font-size': 13, 'text-anchor': 'end', style: 'fill:var(--d4-text-muted)' }, svg).textContent = pct;
      for (const t of squarify(g.node.items, x, y + HEAD, w, h - HEAD)) tiles.push(t);
    }
    for (const t of tiles) {
      const n = t.node, on = MODES[mode].lit(n), w = Math.max(0, t.w - 1.5), h = Math.max(0, t.h - 1.5);
      el('rect', { x: t.x, y: t.y, width: w, height: h, fill: on ? FILL[n.tier] : DIM, ...(on ? {} : { stroke: '#dde1e5', 'stroke-width': .75 }) }, svg);
      if (!on) continue;
      let fit = null, px = 0, pad = 5;
      for ([px, pad] of [[14, 5], [13, 5], [12, 5], [12, 2]]) { const room = Math.floor((h - 2 * pad + 3) / (px + 3)); fit = room > 0 && lines(n.display_name, px, w - 2 * pad, Math.min(4, room)); if (fit) break; }
      if (!fit) continue;
      const share = n.weight.toFixed(2) + '%', fill = LIGHT_TEXT.has(n.tier) ? '#fff' : INK;
      fit.forEach((l, i) => { el('text', { x: t.x + pad, y: t.y + pad + px * .85 + i * (px + 3), 'font-size': px, fill }, svg).textContent = l; });
      if ((fit.length + 1) * (px + 3) + 2 * pad - 3 <= h && wide(share, 12) <= w - 2 * pad)
        el('text', { x: t.x + pad, y: t.y + pad + px * .85 + fit.length * (px + 3), 'font-size': 12, fill }, svg).textContent = share;
    }
    ring = el('rect', { fill: 'none', stroke: INK, 'stroke-width': 2, style: 'display:none', 'pointer-events': 'none' }, svg);
    if (picked) show(tiles.find(t => t.node === picked));
  }

  /* ---- readout ---- */
  function show(t, px, py) {
    if (!t) { hide(); return; }
    const n = t.node; picked = n;
    if (px === undefined) { px = t.x + Math.min(t.w / 2, 60); py = t.y + Math.min(t.h / 2, 30); }
    tip.innerHTML = `<b>${esc(n.display_name)}</b><div class="row"><span class="val">${n.weight.toFixed(n.weight < .1 ? 3 : 2)}%</span><span class="who">of the index</span></div>` +
      `<div class="d4-note">${esc(n.tier_label)}</div><p>${esc(n.narrative).replace(/ -- /g, ' – ')}</p>`;
    for (const [k, v] of Object.entries({ x: t.x + 1, y: t.y + 1, width: Math.max(1, t.w - 3.5), height: Math.max(1, t.h - 3.5) })) ring.setAttribute(k, v);
    ring.style.display = ''; tip.style.left = tip.style.top = '0'; tip.classList.add('on');
    const W = box.clientWidth, H = box.clientHeight, w = tip.offsetWidth, h = tip.offsetHeight;
    let x = px + 16, y = py + 16; if (x + w > W - 2) x = px - w - 16; if (y + h > H - 2) y = py - h - 16;
    tip.style.left = Math.max(2, Math.min(x, W - w - 2)) + 'px'; tip.style.top = Math.max(2, Math.min(y, H - h - 2)) + 'px';
  }
  function hide() { picked = null; tip.classList.remove('on'); if (ring) ring.style.display = 'none'; }
  function point(e) {
    const b = svg.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
    const t = tiles.find(q => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h); t ? show(t, x, y) : hide();
  }
  svg.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') point(e); });
  svg.addEventListener('pointerdown', point);
  svg.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') hide(); });
  document.addEventListener('pointerdown', e => { if (!svg.contains(e.target)) hide(); });
  svg.addEventListener('blur', hide);
  svg.addEventListener('keydown', e => {
    const o = tiles.filter(t => MODES[mode].lit(t.node)).sort((a, b) => b.node.weight - a.node.weight); let i = o.findIndex(t => t.node === picked);
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') i = Math.min(o.length - 1, i + 1);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') i = Math.max(0, i - 1);
    else if (e.key === 'Home') i = 0;
    else if (e.key === 'End') i = o.length - 1;
    else { if (e.key === 'Escape') hide(); return; }
    e.preventDefault(); show(o[i]);
  });

  /* ---- controls, key, notes, table ---- */
  const labels = {};
  for (const k of Object.keys(MODES)) {
    const l = document.createElement('label'), i = document.createElement('input'), t = document.createElement('span');
    i.type = 'radio'; i.name = 'mode'; i.value = k; i.checked = k === mode; i.setAttribute('aria-label', MODES[k].label);
    i.addEventListener('change', () => { mode = k; hide(); note(); draw(); });
    l.append(i, t); $('modes').appendChild(l); labels[k] = t;
  }
  function note() { $('readout').innerHTML = MODES[mode].note; }
  function names() { const small = wrap.clientWidth < 600; for (const k in labels) labels[k].textContent = small ? MODES[k].short : MODES[k].label; }
  const tier = Object.fromEntries(P.tiers.map(t => [t.key, t])), share = k => S.by_tier[k].weight.toFixed(1) + '%';
  const sw = k => `<i style="background:${FILL[k]}"></i>`, rest = ['gasoline_direct', 'other_fuel', 'none'];
  $('key').innerHTML = [...RAMP].reverse().concat(rest).map(k => `<span>${sw(k)}${esc(tier[k].label)} <small>${share(k)}</small></span>`).join('');
  $('key-small').innerHTML = `<span><span class="ramp">${RAMP.map(sw).join('')}</span>Touched by diesel <small>${S.exposed_share}%</small></span>` +
    [['gasoline_direct', 'Gasoline'], ['other_fuel', 'Other fuel'], ['none', 'No diesel']].map(([k, l]) => `<span>${sw(k)}${l} <small>${share(k)}</small></span>`).join('');
  $('blurbs').textContent = [...RAMP].reverse().concat(rest).map(k => `${tier[k].label}: ${tier[k].blurb}`).join(' ');
  if (!embed) $('table').innerHTML = '<thead><tr><th>Category</th><th>Group</th><th>Share of the index</th><th>How diesel reaches it</th></tr></thead><tbody>' +
    P.records.slice().sort((a, b) => b.weight - a.weight).map(r => `<tr><td>${esc(r.display_name)}</td><td>${esc(r.major_group)}</td><td>${r.weight.toFixed(3)}%</td><td>${esc(r.tier_label)}</td></tr>`).join('') + '</tbody>';

  const btn = $('notes-btn'), notes = $('notes');
  function setNotes(open) {
    btn.setAttribute('aria-expanded', String(open)); notes.hidden = !open;
    if (open && embed) { notes.style.setProperty('--d4-notes-bottom', Math.ceil(wrap.getBoundingClientRect().bottom - $('footer').getBoundingClientRect().top + 4) + 'px'); notes.scrollTop = 0; }
  }
  btn.addEventListener('click', () => { hide(); setNotes(notes.hidden); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !notes.hidden) { setNotes(false); btn.focus(); } });

  note(); names(); draw(); let raf = 0;
  new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { names(); draw(); }); }).observe(embed ? box : wrap);
})();
