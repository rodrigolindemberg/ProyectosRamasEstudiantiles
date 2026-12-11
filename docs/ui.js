// Dibujos de la versión 2. Cada número sale de un cálculo de calc.js y lleva su marca de origen.
(() => {
  const S = (window.V2S = window.V2S || { rama: '', prio: 'con', alerta: '', soc: '', dep: '' });
  const fmt = (v) => (v == null || isNaN(v) ? '—' : Math.round(v).toLocaleString('es-PE'));
  const pct = (v) => (v == null || isNaN(v) ? '—' : Math.round(v * 100) + '%');
  const sg = (v) => (v == null || isNaN(v) ? '' : (v > 0 ? '+' : '') + Math.round(v * 100) + '%');
  const pts = (v) => (v == null || isNaN(v) ? '' : (v > 0 ? '+' : '') + Math.round(v * 100) + ' pts');
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const mark = (e, src, field, where) => { e.setAttribute('data-source', src); if (field) e.setAttribute('data-field', field); if (where) e.setAttribute('data-where', where); return e; };
  const enc = (v) => encodeURIComponent(String(v));
  const PC = { 'Alta': 'var(--color-bad)', 'Media': 'var(--color-warn)', 'Baja': 'var(--cds-chart-muted)', 'Sin alertas': 'var(--color-ok)' };
  const tDep = (d) => (d === 'LIMA' ? 'Lima y Callao' : String(d || '').toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase()));
  const per = () => { const m = V2.meses(); return m === 12 ? 'los últimos 12 meses' : 'los últimos ' + m + ' meses'; };
  const ok = (...ids) => ids.every((id) => dash.data(id).status === 'ok');
  const unsk = (e) => e.classList.remove('dash-skeleton');
  const fail = (e, ...ids) => ids.some((id) => dash.data(id).status === 'error');
  const root = document.querySelector('.v2');
  if (root) root.style.setProperty('--v2-c0', dash.colors[0]);

  // ---------- pestañas, período e impresión ----------
  const tabs = () => [...document.querySelectorAll('.v2 .tabs button[data-tab]')];
  const show = (id) => {
    tabs().forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === id)));
    document.querySelectorAll('.v2 section.pg').forEach((s) => { s.hidden = s.id !== id; });
    dash.setLink(id);
  };
  tabs().forEach((b) => b.addEventListener('click', () => show(b.dataset.tab)));
  window.V2show = show;
  const h = (location.hash || '').slice(1);
  if (h && document.getElementById(h) && tabs().some((b) => b.dataset.tab === h)) show(h);
  document.querySelectorAll('#v2-per').forEach((s) => {
    s.value = String(dash.params().meses || 12);
    s.addEventListener('change', () => dash.setParams({ meses: s.value }));
  });
  let wasHidden = [];
  window.addEventListener('beforeprint', () => { wasHidden = [...document.querySelectorAll('.v2 section.pg[hidden]')]; wasHidden.forEach((s) => { s.hidden = false; }); });
  window.addEventListener('afterprint', () => { wasHidden.forEach((s) => { s.hidden = true; }); wasHidden = []; });

  // ---------- frase de arriba ----------
  const kp = (k) => (dash.data('pulso').data || []).find((r) => r.indicador === k);
  dash.draw('t-ramas', (e) => { if (!ok('pulso')) return void (e.textContent = '—'); unsk(e); e.textContent = pct(kp('ramas').actual); });
  dash.draw('t-eventos', (e) => { if (!ok('pulso')) return void (e.textContent = '—'); unsk(e); e.textContent = fmt(kp('eventos').actual); });
  dash.draw('t-cambio', (e) => {
    if (!ok('pulso')) return void (e.textContent = '—');
    const c = kp('eventos').cambio; e.replaceChildren();
    const b = mark(el('b', c > 0.02 ? 'up' : c < -0.02 ? 'dn' : 'eq', c == null ? 'sin comparación' : sg(c)), 'pulso', 'cambio', 'indicador=eventos');
    e.append(b);
  });

  // ---------- indicadores ----------
  dash.draw('kpi', (e) => {
    const d = dash.data('pulso');
    if (d.status !== 'ok') { e.textContent = d.status === 'error' ? 'No se pudo calcular' : '—'; if (d.status !== 'loading') unsk(e); return; }
    unsk(e); const r = kp(e.dataset.k); e.textContent = r.tipo === 'pct' ? pct(r.actual) : fmt(r.actual);
  });
  dash.draw('kpic', (e) => {
    if (!ok('pulso')) return void (e.textContent = '');
    const r = kp(e.dataset.k); if (r.cambio == null) return void (e.textContent = '');
    const good = r.mejor === 'bajo' ? r.cambio < 0 : r.cambio > 0;
    e.className = 'c ' + (Math.abs(r.cambio) < 0.005 ? 'eq' : good ? 'up' : 'dn');
    const w = 'indicador=' + r.indicador;
    e.replaceChildren(mark(el('span', null, r.tipo === 'pct' ? pts(r.cambio) : sg(r.cambio)), 'pulso', 'cambio', w), document.createTextNode(' vs. período anterior ('), mark(el('span', null, r.tipo === 'pct' ? pct(r.anterior) : fmt(r.anterior)), 'pulso', 'anterior', w), document.createTextNode(')'));
  });

  // ---------- eventos por mes ----------
  dash.draw('mensual', (e) => {
    const d = dash.data('mensual2');
    if (d.status !== 'ok') { e.textContent = d.status === 'error' ? 'No se pudo dibujar el gráfico.' : ''; return; }
    e.replaceChildren();
    const rows = d.data, W = Math.max(280, e.clientWidth || 600), H = 240, m = { t: 10, r: 6, b: 24, l: 34 };
    const x = d3.scaleBand(rows.map((r) => r.mes), [m.l, W - m.r]).padding(0.25);
    const y = d3.scaleLinear([0, d3.max(rows, (r) => Math.max(r.actual, r.anterior)) || 1], [H - m.b, m.t]).nice();
    const svg = d3.select(e).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img').attr('aria-label', 'Eventos por mes en los últimos 12 meses frente al año anterior');
    svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(4).tickSize(-(W - m.l - m.r))).call((g) => { g.select('.domain').remove(); g.selectAll('line').style('stroke', 'var(--cds-chart-grid)'); });
    svg.append('g').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).tickFormat((k) => rows.find((r) => r.mes === k).etiqueta.split(' ')[0]).tickSize(0)).call((g) => g.select('.domain').style('stroke', 'var(--cds-chart-axis)'));
    const bw = x.bandwidth() / 2;
    svg.append('g').selectAll('rect').data(rows).join('rect').attr('x', (r) => x(r.mes)).attr('width', bw).attr('y', (r) => y(r.anterior)).attr('height', (r) => y(0) - y(r.anterior)).style('fill', 'var(--cds-chart-muted)');
    svg.append('g').selectAll('rect').data(rows).join('rect').attr('x', (r) => x(r.mes) + bw).attr('width', bw).attr('y', (r) => y(r.actual)).attr('height', (r) => y(0) - y(r.actual))
      .style('fill', dash.colors[0]).style('opacity', (r) => (r.en_periodo ? 1 : 0.35));
    const tip = el('div', 'tip'); tip.hidden = true; e.append(tip);
    svg.append('g').selectAll('rect').data(rows).join('rect').attr('x', (r) => x(r.mes)).attr('width', x.bandwidth()).attr('y', m.t).attr('height', H - m.b - m.t).style('fill', 'transparent')
      .on('pointermove', (ev, r) => {
        tip.hidden = false; tip.replaceChildren(el('b', null, r.etiqueta), el('br'), document.createTextNode(fmt(r.actual) + ' eventos · un año antes ' + fmt(r.anterior)));
        const [px, py] = d3.pointer(ev, e); tip.style.left = Math.min(px + 10, e.clientWidth - 200) + 'px'; tip.style.top = Math.max(0, py - 40) + 'px';
      }).on('pointerleave', () => { tip.hidden = true; });
  });

  // ---------- tres cosas que mirar ----------
  dash.draw('concl', (e) => {
    if (!ok('ramas2', 'cambios')) { e.replaceChildren(el('li', null, fail(e, 'ramas2') ? 'No se pudo calcular.' : '—')); return; }
    const R = dash.data('ramas2').data, C = dash.data('cambios').data; e.replaceChildren();
    const li = (cls, parts) => { const l = el('li', cls); parts.forEach((p) => l.append(p)); e.append(l); };
    const T = (t) => document.createTextNode(t);
    const num = (r, f, txt) => mark(el('b', null, txt), 'ramas2', f, 'sp=' + enc(r.sp));
    const top = R.slice().sort((a, b) => b.eventos - a.eventos)[0];
    if (top && top.eventos) li('', [num(top, 'sigla', top.sigla), T(' lidera con '), num(top, 'eventos', fmt(top.eventos)), T(' eventos en ' + per() + '.')]);
    const crec = R.filter((r) => r.eventos_ant >= 5).sort((a, b) => (b.eventos - b.eventos_ant) - (a.eventos - a.eventos_ant))[0];
    if (crec && crec.eventos > crec.eventos_ant) li('ok', [num(crec, 'sigla', crec.sigla), T(' es la que más creció: de '), num(crec, 'eventos_ant', fmt(crec.eventos_ant)), T(' a '), num(crec, 'eventos', fmt(crec.eventos)), T(' eventos.')]);
    const apag = C.filter((c) => c.estado === 'Se está apagando');
    if (apag.length) {
      const l = el('li', 'bad'); l.append(mark(el('b', null, apag.length + (apag.length === 1 ? ' rama se está apagando' : ' ramas se están apagando')), 'cambios'), T(': '));
      apag.slice(0, 5).forEach((c, i) => { if (i) l.append(T(', ')); l.append(mark(el('span', null, c.sigla), 'cambios', 'sigla', 'sp=' + enc(c.sp))); });
      l.append(T(apag.length > 5 ? '… Sin eventos en los últimos 3 meses.' : '. Sin eventos en los últimos 3 meses.')); e.append(l);
    } else { const sin = R.filter((r) => !r.eventos).length; li('warn', [mark(el('b', null, fmt(sin)), 'ramas2'), T(' ramas no tuvieron ningún evento en ' + per() + '.')]); }
  });

  // ---------- reuniones de ramas ----------
  dash.draw('rmr', (e) => {
    const d = dash.data('rmr2');
    if (d.status !== 'ok') { e.textContent = d.status === 'error' ? 'No se pudo cargar.' : '—'; return; }
    e.replaceChildren();
    const rows = d.data, mesesCon = new Set(rows.map((r) => r.fecha.slice(0, 7)));
    const p = el('p', 'take'); p.append(document.createTextNode('Se registraron '), mark(el('b', null, fmt(rows.length)), 'rmr2'), document.createTextNode(' reuniones de ramas en '), el('b', null, fmt(mesesCon.size) + ' de 12 meses'), document.createTextNode('.'));
    if (rows[0]) { p.append(document.createTextNode(' La última fue organizada por '), mark(el('b', null, rows[0].organiza), 'rmr2', 'organiza', 'url=' + enc(rows[0].url)), document.createTextNode(' el ' + rows[0].fecha.split('-').reverse().join('/') + '.')); }
    e.append(p);
    if (!rows.length) return;
    const t = el('table', 't'); mark(t, 'rmr2'); t.setAttribute('data-row-key', 'url');
    const hd = el('tr'); [['fecha', 'Fecha'], ['tipo', 'Tipo'], ['organiza', 'Organiza'], ['titulo', 'Reunión'], ['asistentes', 'Asistentes']].forEach(([f, l]) => { const th = el('th', f === 'asistentes' ? 'r' : '', l); th.setAttribute('data-field', f); hd.append(th); });
    const th = el('thead'); th.append(hd); t.append(th); const tb = el('tbody');
    rows.slice(0, 8).forEach((r) => {
      const tr = el('tr'); tr.setAttribute('data-key', enc(r.url));
      tr.append(el('td', null, r.fecha.split('-').reverse().join('/')), el('td', null, r.tipo), el('td', null, r.organiza));
      const td = el('td'); if (/^https:\/\//.test(r.url)) { const a = el('a', null, r.titulo); a.href = r.url; a.target = '_blank'; a.rel = 'noopener'; td.append(a); } else td.textContent = r.titulo;
      tr.append(td, el('td', 'r', fmt(r.asistentes))); tb.append(tr);
    });
    t.append(tb); const w = el('div', 'tw'); w.append(t); e.append(w);
  });

  // ---------- ramas: tabla ----------
  const abrirRama = (sp) => { S.rama = sp; dash.draw('rama-sel'); dash.draw('perfil'); dash.draw('ramas-tabla'); const c = document.getElementById('card-ramas'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  window.V2abrirRama = (sp) => { window.V2show('ramas'); setTimeout(() => abrirRama(sp), 30); };
  dash.draw('rama-sel', (sel) => {
    const d = dash.data('ramas2'); const rs = d.status === 'ok' ? d.data.slice().sort((a, b) => a.sigla.localeCompare(b.sigla)) : [];
    sel.replaceChildren(new Option('— Todas (ver tabla) —', ''), ...rs.map((r) => new Option(r.sigla + (V2.corto(r.nombre) !== r.sigla ? ' · ' + V2.corto(r.nombre) : ''), r.sp)));
    sel.value = S.rama; sel.onchange = () => abrirRama(sel.value);
  });
  dash.draw('ramas-tabla', (e) => {
    const d = dash.data('ramas2');
    if (d.status !== 'ok') { e.textContent = d.status === 'error' ? 'No se pudo calcular la tabla.' : '—'; return; }
    e.style.display = S.rama ? 'none' : ''; if (S.rama) return;
    e.replaceChildren();
    const rows = d.data.slice().sort((a, b) => b.eventos - a.eventos || a.sigla.localeCompare(b.sigla));
    const t = el('table', 't'); mark(t, 'ramas2'); t.setAttribute('data-row-key', 'sp');
    const cols = [['sigla', 'Rama', ''], ['eventos', 'Eventos', 'r'], ['cambio', 'vs. anterior', 'r'], ['asistentes', 'Asistentes', 'r'], ['pct_reporte', 'Con reporte', 'r'], ['meses_activos', 'Meses con eventos (de ' + V2.meses() + ')', 'r'], ['puntaje', 'Puntaje', 'r'], ['prioridad', 'Prioridad', '']];
    const hr = el('tr'); cols.forEach(([f, l, c]) => { const th = el('th', c, l); th.setAttribute('data-field', f); hr.append(th); });
    const th = el('thead'); th.append(hr); t.append(th); const tb = el('tbody');
    rows.forEach((r) => {
      const tr = el('tr', 'click'); tr.setAttribute('data-key', enc(r.sp)); tr.tabIndex = 0; tr.title = 'Ver el perfil de ' + r.sigla;
      tr.addEventListener('click', () => abrirRama(r.sp)); tr.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') abrirRama(r.sp); });
      const c = el('td', 'r ' + (r.cambio == null ? 'eq' : r.cambio > 0.05 ? 'up' : r.cambio < -0.05 ? 'dn' : 'eq'), r.cambio == null ? (r.eventos ? 'nueva' : '—') : sg(r.cambio));
      const p = el('td'); p.append(el('span', 'pill ' + (r.prioridad === 'Sin alertas' ? 'ok' : r.prioridad), r.prioridad));
      tr.append(el('td', null, r.sigla), el('td', 'r', fmt(r.eventos)), c, el('td', 'r', fmt(r.asistentes)), el('td', 'r', pct(r.pct_reporte)), el('td', 'r', String(r.meses_activos)), el('td', 'r', r.puntaje.toFixed(1)), p);
      tb.append(tr);
    });
    t.append(tb); e.append(t);
  });

  // ---------- ramas: perfil con diagrama de araña ----------
  const EJES = [['eventos', 'Volumen de eventos'], ['asistentes', 'Asistentes'], ['prom', 'Asistentes por evento'], ['reporte', 'Reporte de asistencia'], ['constancia', 'Constancia mensual'], ['reciente', 'Actividad reciente'], ['crecimiento', 'Crecimiento'], ['directiva', 'Directiva'], ['unidades', 'Capítulos y grupos activos']];
  const radar = (r) => {
    const NS = 'http://www.w3.org/2000/svg', W = 640, H = 520, cx = W / 2, cy = H / 2 + 4, R = 170, N = EJES.length;
    const mk = (t, a) => { const x = document.createElementNS(NS, t); Object.entries(a || {}).forEach(([k, v]) => x.setAttribute(k, v)); return x; };
    const ang = (i) => -Math.PI / 2 + (2 * Math.PI * i) / N, pt = (i, v) => [cx + Math.cos(ang(i)) * R * v / 10, cy + Math.sin(ang(i)) * R * v / 10];
    const svg = mk('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Perfil de ' + r.sigla + ' en nueve ejes, frente a su período anterior' });
    [2, 4, 6, 8, 10].forEach((l) => svg.append(mk('polygon', { points: EJES.map((_, i) => pt(i, l).join(',')).join(' '), fill: 'none', stroke: 'var(--cds-chart-grid)' })));
    EJES.forEach((_, i) => { const [x, y] = pt(i, 10); svg.append(mk('line', { x1: cx, y1: cy, x2: x, y2: y, stroke: 'var(--cds-chart-grid)' })); });
    const A = (k) => (r['p_' + k + '_ant'] == null ? r['p_' + k] : r['p_' + k + '_ant']);
    const poly = (f, a) => mk('polygon', { points: EJES.map(([k], i) => pt(i, f(k)).join(',')).join(' '), ...a });
    svg.append(poly(A, { fill: '#e5a823', 'fill-opacity': 0.12, stroke: '#e5a823', 'stroke-width': 2.5, 'stroke-dasharray': '7 5' }));
    svg.append(poly((k) => r['p_' + k], { fill: dash.colors[0], 'fill-opacity': 0.22, stroke: dash.colors[0], 'stroke-width': 3, 'stroke-linejoin': 'round' }));
    EJES.forEach(([k, lab], i) => {
      const v = r['p_' + k], a = r['p_' + k + '_ant'];
      const [x, y] = pt(i, v); svg.append(mk('circle', { cx: x, cy: y, r: 5, fill: dash.colors[0], stroke: 'var(--color-bg)', 'stroke-width': 2 }));
      const ca = Math.cos(ang(i)), [lx, ly] = pt(i, Math.abs(ca) < 0.2 ? 13.2 : 11.7);
      const t = mk('text', { x: lx, y: ly, 'text-anchor': Math.abs(ca) < 0.2 ? 'middle' : ca > 0 ? 'start' : 'end', 'font-size': 14, 'font-weight': 600, fill: 'var(--color-fg)', 'dominant-baseline': 'middle' });
      const w = lab.split(' '), lines = lab.length > 16 ? [w.slice(0, Math.ceil(w.length / 2)).join(' '), w.slice(Math.ceil(w.length / 2)).join(' ')] : [lab];
      lines.forEach((ln, j) => { const s = mk('tspan', { x: lx, dy: j ? 16 : lines.length > 1 ? -8 : 0 }); s.textContent = ln; t.append(s); });
      const s = mk('tspan', { x: lx, dy: 17, 'font-weight': 700 }); s.textContent = v.toFixed(1); t.append(s);
      const d = a == null ? null : v - a;
      const s2 = mk('tspan', { dx: 6, 'font-size': 13, 'font-weight': 700, fill: d == null || Math.abs(d) < 0.05 ? 'var(--color-fg-muted)' : d > 0 ? 'var(--color-ok)' : 'var(--color-bad)' });
      s2.textContent = d == null ? '(s/d)' : Math.abs(d) < 0.05 ? '=' : (d > 0 ? '▲ +' : '▼ ') + d.toFixed(1); t.append(s2); svg.append(t);
    });
    return svg;
  };
  const TXT = {
    eventos: (r, a) => fmt(a ? r.eventos_ant : r.eventos) + ' eventos', asistentes: (r, a) => fmt(a ? r.asistentes_ant : r.asistentes) + ' asistentes',
    prom: (r, a) => fmt(a ? r.prom_ant : r.prom) + ' por evento', reporte: (r, a) => pct(a ? r.pct_reporte_ant : r.pct_reporte) + ' con reporte',
    constancia: (r, a) => (a ? r.meses_activos_ant : r.meses_activos) + ' de ' + V2.meses() + ' meses', reciente: (r, a) => (a ? (r.dias_ant == null ? 'sin eventos' : '~' + r.dias_ant + ' días') : r.dias == null || !r.eventos ? 'sin eventos' : 'hace ' + r.dias + ' días'),
    crecimiento: (r, a) => (a ? (r.eventos_ant2 == null ? 's/d' : fmt(r.eventos_ant2) + ' → ' + fmt(r.eventos_ant)) : fmt(r.eventos_ant) + ' → ' + fmt(r.eventos)), directiva: (r) => fmt(r.oficiales) + ' oficiales',
    unidades: (r, a) => (a ? r.unidades_activas_ant : r.unidades_activas) + ' de ' + r.unidades + ' activos',
  };
  dash.draw('perfil', (e) => {
    e.style.display = S.rama ? '' : 'none'; if (!S.rama) return;
    if (!ok('ramas2')) { e.textContent = '—'; return; }
    const r = dash.data('ramas2').data.find((x) => x.sp === S.rama); if (!r) { e.textContent = 'No se encontró la rama.'; return; }
    e.replaceChildren();
    const W = (f) => 'sp=' + enc(r.sp);
    const hd = el('div', 'ctl'); hd.append(mark(el('h2', null, r.sigla), 'ramas2', 'sigla', W()), el('span', null, r.nombre + (r.ciudad ? ' · ' + r.ciudad : '')), el('span', 'pill ' + (r.prioridad === 'Sin alertas' ? 'ok' : r.prioridad), r.prioridad));
    const back = el('button', 'lnk', '✕ Volver a la tabla'); back.type = 'button'; back.onclick = () => abrirRama(''); hd.append(back); e.append(hd);
    const g = el('div', 'prof'); const left = el('div'); left.append(radar(r));
    const lg = el('div', 'lgd'); lg.append(el('span'), el('span')); lg.children[0].append(Object.assign(el('i'), { style: 'background:' + dash.colors[0] }), document.createTextNode('Período elegido'));
    lg.children[1].append(Object.assign(el('i'), { style: 'background:#e5a823' }), document.createTextNode('Mismo período anterior')); left.append(lg);
    const st = el('div', 'strip'); const v = r.ritmo.split(',').map(Number), mx = Math.max(1, ...v);
    v.forEach((x, i) => { const d = el('div'); const c = el('i', x ? '' : 'z', String(x)); if (x) c.style.background = `color-mix(in srgb, ${dash.colors[0]} ${Math.round(15 + 65 * x / mx)}%, transparent)`; d.append(c, document.createTextNode(V2.mLbl(V2.addM(V2_fin(), -11 + i)).split(' ')[0])); st.append(d); });
    const rt = el('div'); rt.append(el('h3', null, 'Eventos por mes (últimos 12 meses)'), mark(st, 'ramas2', 'ritmo', W())); left.append(rt);
    g.append(left);
    const side = el('div');
    const sc = el('div', 'sc'); const dd = r.puntaje_cmp - r.puntaje_ant;
    sc.append(el('span', 'muted', 'Puntaje (0 a 10)'), mark(el('span', 'v', r.puntaje.toFixed(1)), 'ramas2', 'puntaje', W()));
    const scc = el('span', 'muted'); scc.append(document.createTextNode('Sin contar directiva: '), mark(el('b', dd > 0.05 ? 'up' : dd < -0.05 ? 'dn' : 'eq', r.puntaje_ant.toFixed(1) + ' → ' + r.puntaje_cmp.toFixed(1)), 'ramas2', 'puntaje_cmp', W()), document.createTextNode(' frente al período anterior'));
    sc.append(scc); side.append(sc);
    const diffs = EJES.filter(([k]) => r['p_' + k + '_ant'] != null).map(([k, lab]) => ({ k, lab, d: r['p_' + k] - r['p_' + k + '_ant'] }));
    const lst = (tit, arr, cls) => { side.append(el('h3', null, tit)); const ul = el('ul', 'pl'); if (!arr.length) ul.append(el('li', 'muted', 'Ninguno.')); arr.forEach((x) => { const li = el('li'); const a = el('span'); a.append(el('b', null, x.lab + ' '), el('span', 'muted', x.k === 'crecimiento' ? 'crecía ' + (r.eventos_ant2 ? sg((r.eventos_ant - r.eventos_ant2) / r.eventos_ant2) : 's/d') + ', ahora ' + (r.eventos_ant ? sg(r.cambio) : 'nueva') : TXT[x.k](r, true) + ' → ' + TXT[x.k](r, false))); li.append(a, el('b', cls, (x.d > 0 ? '+' : '') + x.d.toFixed(1))); ul.append(li); }); side.append(ul); };
    lst('Mejoró en', diffs.filter((x) => x.d >= 0.05).sort((a, b) => b.d - a.d).slice(0, 3), 'up');
    lst('Empeoró en', diffs.filter((x) => x.d <= -0.05).sort((a, b) => a.d - b.d).slice(0, 3), 'dn');
    if (r.alertas) { side.append(el('h3', null, 'Alertas')); const al = el('div', 'chips'); r.alertas.split('|').forEach((a) => al.append(el('span', 'pill', a))); side.append(al); }
    const ac = el('p', 'ac'); ac.style.marginTop = '10px'; ac.append(el('b', null, 'Qué hacer: '), mark(el('span', null, r.accion), 'ramas2', 'accion', W())); side.append(ac);
    // evento más representativo (mayor asistencia) de la rama o de sus unidades
    const D = dash.data('destacados'), U = dash.data('unidades');
    if (D.status === 'ok' && U.status === 'ok') {
      const mem = new Set(U.data.filter((u) => u.spoid === r.sp || u.rama_spoid === r.sp).map((u) => u.spoid));
      const top = D.data.filter((x) => x.tipo === 'TOP' && mem.has(x.spoid)).sort((a, b) => V2.n(b.asistentes) - V2.n(a.asistentes))[0];
      if (top) { const p = el('p', 'muted'); p.append(el('b', null, 'Evento más concurrido del año: ')); if (/^https:\/\//.test(top.url)) { const a = el('a', null, top.titulo); a.href = top.url; a.target = '_blank'; a.rel = 'noopener'; p.append(a); } else p.append(document.createTextNode(top.titulo)); p.append(document.createTextNode(' · ' + top.fecha.split('-').reverse().join('/') + ' · '), mark(el('b', null, fmt(V2.n(top.asistentes))), 'destacados', 'asistentes', 'url=' + enc(top.url)), document.createTextNode(' asistentes')); side.append(p); }
    }
    g.append(side); e.append(g);
    const ex = el('p', 'muted'); ex.textContent = 'Cada eje va de 0 (centro) a 10 (borde); 10 es el nivel del 10% más activo de las ramas. El área azul es la rama en el período elegido y la amarilla, la misma rama en el período anterior de igual duración. Directiva no tiene histórico, por eso no se compara (s/d).'; e.append(ex);
  });
  const V2_fin = () => { const c = dash.data('corte'); return c.status === 'ok' && c.data[0] ? String(c.data[0].fecha_corte).slice(0, 7) : '2026-11'; };

  // ---------- seguimiento ----------
  const ALS = ['Sin eventos', 'Sin directiva', 'Sin actividad reciente', 'Poca actividad', 'En caída', 'Reporte bajo', 'Unidades inactivas'];
  dash.draw('prio', (e) => {
    if (!ok('ramas2')) { e.textContent = '—'; return; }
    const R = dash.data('ramas2').data; e.replaceChildren();
    const SUB = { 'Alta': 'atender primero', 'Media': 'dos alertas', 'Baja': 'una alerta', 'Sin alertas': 'todo en orden' };
    ['Alta', 'Media', 'Baja', 'Sin alertas'].forEach((p) => {
      const b = el('button'); b.type = 'button'; b.style.setProperty('--p-c', PC[p]); b.setAttribute('aria-pressed', String(S.prio === p));
      b.append(el('span', null, p === 'Sin alertas' ? 'Sin alertas' : 'Prioridad ' + p.toLowerCase()), mark(el('b', null, fmt(R.filter((r) => r.prioridad === p).length)), 'ramas2'), el('span', null, SUB[p]));
      b.onclick = () => { S.prio = S.prio === p ? 'con' : p; S.segTodo = false; dash.draw('prio'); dash.draw('seg-lista'); }; e.append(b);
    });
  });
  dash.draw('alertas', (e) => {
    if (!ok('ramas2')) { e.textContent = '—'; return; }
    const R = dash.data('ramas2').data; e.replaceChildren();
    ALS.map((a) => [a, R.filter((r) => r.alertas.split('|').includes(a)).length]).filter((x) => x[1]).sort((a, b) => b[1] - a[1]).forEach(([a, c]) => {
      const b = el('button', 'chip', a + ' · ' + c); b.type = 'button'; b.setAttribute('aria-pressed', String(S.alerta === a));
      b.onclick = () => { S.alerta = S.alerta === a ? '' : a; dash.draw('alertas'); dash.draw('seg-lista'); }; e.append(b);
    });
  });
  dash.draw('seg-lista', (e) => {
    if (!ok('ramas2')) { e.textContent = fail(e, 'ramas2') ? 'No se pudo calcular.' : '—'; return; }
    const ORD = { 'Alta': 0, 'Media': 1, 'Baja': 2, 'Sin alertas': 3 };
    const R = dash.data('ramas2').data.filter((r) => (S.prio === 'con' ? r.prioridad !== 'Sin alertas' : !S.prio || r.prioridad === S.prio) && (!S.alerta || r.alertas.split('|').includes(S.alerta)))
      .sort((a, b) => ORD[a.prioridad] - ORD[b.prioridad] || b.n_alertas - a.n_alertas || b.eventos_ant - a.eventos_ant);
    e.replaceChildren();
    if (!R.length) { e.append(el('p', 'muted', 'Ninguna rama con este filtro.')); return; }
    const LIM = 10, todo = S.segTodo;
    R.slice(0, todo ? R.length : LIM).forEach((r) => {
      const c = el('div', 'sr'); c.style.setProperty('--p-c', PC[r.prioridad]);
      const h = el('div', 'h'); h.append(mark(el('b', null, r.sigla), 'ramas2', 'sigla', 'sp=' + enc(r.sp)), el('span', 'muted', r.ciudad), el('span', 'pill ' + (r.prioridad === 'Sin alertas' ? 'ok' : r.prioridad), r.prioridad));
      const go = el('button', 'lnk go', 'Ver perfil →'); go.type = 'button'; go.onclick = () => window.V2abrirRama(r.sp); h.append(go); c.append(h);
      if (r.alertas) { const al = el('div', 'al'); r.alertas.split('|').forEach((a) => al.append(el('span', 'pill', a))); c.append(al); }
      const ac = el('p', 'ac'); ac.append(el('b', null, 'Qué hacer: '), mark(el('span', null, r.accion), 'ramas2', 'accion', 'sp=' + enc(r.sp)));
      ac.append(el('span', 'muted', ' · ' + fmt(r.eventos) + ' eventos (antes ' + fmt(r.eventos_ant) + ') · ' + fmt(r.oficiales) + ' oficiales'));
      c.append(ac); e.append(c);
    });
    if (R.length > LIM) { const m = el('button', 'lnk', todo ? 'Ver solo las ' + LIM + ' primeras' : 'Ver las ' + R.length + ' ramas'); m.type = 'button'; m.onclick = () => { S.segTodo = !todo; dash.draw('seg-lista'); }; e.append(m); }
  });
  dash.draw('cambios', (e) => {
    const d = dash.data('cambios');
    if (d.status !== 'ok') { e.textContent = d.status === 'error' ? 'No se pudo calcular.' : '—'; return; }
    e.replaceChildren();
    if (!d.data.length) { e.append(el('p', 'muted', 'Ninguna rama cambió de estado en los últimos meses.')); return; }
    const t = el('table', 't'); mark(t, 'cambios'); t.setAttribute('data-row-key', 'sp');
    const hr = el('tr'); [['sigla', 'Rama'], ['estado', 'Cambio'], ['eventos_recientes', 'Eventos que la definen']].forEach(([f, l]) => { const th = el('th', null, l); th.setAttribute('data-field', f); hr.append(th); });
    const th = el('thead'); th.append(hr); t.append(th); const tb = el('tbody');
    d.data.slice().sort((a, b) => a.estado.localeCompare(b.estado)).forEach((c) => {
      const tr = el('tr', 'click'); tr.setAttribute('data-key', enc(c.sp)); tr.onclick = () => window.V2abrirRama(c.sp);
      tr.append(el('td', null, c.sigla), el('td', c.estado === 'Se activó' ? 'up' : 'dn', c.estado === 'Se activó' ? '▲ Se activó' : '▼ Se está apagando'), el('td', null, fmt(c.eventos_recientes) + (c.estado === 'Se activó' ? ' en los últimos 2 meses' : ' hace 4 a 6 meses')));
      tb.append(tr);
    });
    t.append(tb); e.append(t);
  });

  // ---------- capítulos y grupos ----------
  dash.draw('soc-sel', (sel) => {
    const d = dash.data('sociedades2'); const rs = d.status === 'ok' ? d.data : [];
    const og = (lab, tipo) => { const g = document.createElement('optgroup'); g.label = lab; rs.filter((r) => r.tipo === tipo).forEach((r) => g.append(new Option(r.clave + (r.nombre ? ' · ' + r.nombre : ''), r.clave))); return g; };
    sel.replaceChildren(new Option('— Todas (resumen) —', ''), og('Sociedades técnicas', 'Sociedad técnica'), og('Grupos de afinidad', 'Grupo de afinidad'));
    sel.value = S.soc; sel.onchange = () => { S.soc = sel.value; dash.draw('soc-tabla'); };
  });
  dash.draw('soc-tabla', (e) => {
    if (!ok('sociedades2', 'unidades2')) { e.textContent = fail(e, 'unidades2') ? 'No se pudo calcular.' : '—'; return; }
    e.replaceChildren();
    const tabla = (src, key, cols, rows, onRow) => {
      const t = el('table', 't'); mark(t, src); t.setAttribute('data-row-key', key);
      const hr = el('tr'); cols.forEach(([f, l, c]) => { const th = el('th', c || '', l); if (f) th.setAttribute('data-field', f); hr.append(th); });
      const th = el('thead'); th.append(hr); t.append(th); const tb = el('tbody'); rows.forEach((r) => tb.append(onRow(r))); t.append(tb); e.append(t);
    };
    const chg = (a, b) => [el('td', 'r', fmt(b)), el('td', 'r ' + (!b ? (a ? 'up' : 'eq') : a > b * 1.05 ? 'up' : a < b * 0.95 ? 'dn' : 'eq'), fmt(a))];
    if (!S.soc) {
      tabla('sociedades2', 'clave', [['clave', 'Sociedad o grupo'], ['unidades', 'Unidades', 'r'], ['activas', 'Con eventos', 'r'], ['ramas', 'Ramas donde está', 'r'], ['profesional', 'Capítulo de la Sección'], ['eventos_ant', 'Eventos antes', 'r'], ['eventos', 'Eventos ahora', 'r']],
        dash.data('sociedades2').data, (r) => {
          const tr = el('tr', 'click'); tr.setAttribute('data-key', enc(r.clave)); tr.onclick = () => { S.soc = r.clave; dash.draw('soc-sel'); dash.draw('soc-tabla'); };
          const n = el('td'); n.append(el('b', null, r.clave), el('span', 'muted', r.nombre ? ' ' + r.nombre : ''));
          tr.append(n, el('td', 'r', fmt(r.unidades)), el('td', 'r', fmt(r.activas)), el('td', 'r', fmt(r.ramas)), el('td', null, r.profesional), ...chg(r.eventos, r.eventos_ant)); return tr;
        });
      return;
    }
    const us = dash.data('unidades2').data.filter((u) => u.clave === S.soc).sort((a, b) => (a.nivel === 'Profesional' ? -1 : 0) - (b.nivel === 'Profesional' ? -1 : 0) || b.eventos - a.eventos || a.rama.localeCompare(b.rama));
    const back = el('button', 'lnk', '✕ Volver al resumen'); back.type = 'button'; back.onclick = () => { S.soc = ''; dash.draw('soc-sel'); dash.draw('soc-tabla'); }; e.append(back);
    tabla('unidades2', 'spoid', [['rama', 'Dónde'], ['nivel', 'Nivel'], ['eventos_ant', 'Eventos antes', 'r'], ['eventos', 'Eventos ahora', 'r'], ['asistentes', 'Asistentes', 'r'], ['oficiales', 'Oficiales', 'r'], ['tendencia', 'Tendencia']], us, (u) => {
      const tr = el('tr', u.rama_sp ? 'click' : ''); tr.setAttribute('data-key', enc(u.spoid)); if (u.rama_sp) { tr.onclick = () => window.V2abrirRama(u.rama_sp); tr.title = 'Ver el perfil de la rama'; }
      tr.append(el('td', null, u.rama), el('td', null, u.nivel), ...chg(u.eventos, u.eventos_ant), el('td', 'r', fmt(u.asistentes)), el('td', 'r ' + (u.oficiales ? '' : 'dn'), fmt(u.oficiales)), el('td', null, u.tendencia)); return tr;
    });
  });

  // ---------- mapa ----------
  dash.draw('mapa', (e) => {
    if (!ok('regiones2', 'ramas2', 'departamentos')) { e.textContent = fail(e, 'departamentos') ? 'No se pudo cargar el mapa.' : ''; return; }
    e.replaceChildren();
    const deps = dash.data('departamentos').data, reg = new Map(dash.data('regiones2').data.map((r) => [r.dep, r])), R = dash.data('ramas2').data.filter((r) => r.lon && r.lat);
    const W = Math.max(260, e.clientWidth || 400), H = Math.round(W * 1.3);
    const fc = { type: 'FeatureCollection', features: (Array.isArray(deps) ? deps : []).map((d) => ({ type: 'Feature', properties: { name: d.departamento }, geometry: typeof d.geometry === 'string' ? JSON.parse(d.geometry) : d.geometry })).filter((f) => f.geometry) };
    if (!fc.features.length) { e.textContent = 'No se pudo cargar el mapa.'; return; }
    const pr = d3.geoMercator().fitSize([W, H], fc), path = d3.geoPath(pr);
    const key = (nm) => (nm === 'CALLAO' ? 'LIMA' : nm);
    const mx = d3.max([...reg.values()], (r) => r.eventos) || 1;
    const svg = d3.select(e).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img').attr('aria-label', 'Mapa del Perú: eventos de las ramas por departamento');
    const tip = el('div', 'tip'); tip.hidden = true; e.append(tip);
    const showTip = (ev, html) => { tip.hidden = false; tip.replaceChildren(...html); const [x, y] = d3.pointer(ev, e); tip.style.left = Math.min(x + 12, W - 180) + 'px'; tip.style.top = Math.max(0, y - 36) + 'px'; };
    svg.append('g').selectAll('path').data(fc.features).join('path').attr('d', path)
      .attr('class', (f) => (key(f.properties.name) === S.dep ? 'sel' : ''))
      .style('fill', (f) => { const r = reg.get(key(f.properties.name)); return r && r.eventos ? `color-mix(in srgb, ${dash.colors[0]} ${Math.round(15 + 75 * Math.sqrt(r.eventos / mx))}%, var(--color-panel))` : 'var(--cds-chart-grid)'; })
      .on('click', (ev, f) => { S.dep = key(f.properties.name); dash.draw('mapa'); dash.draw('region'); })
      .on('pointermove', (ev, f) => { const r = reg.get(key(f.properties.name)); showTip(ev, [el('b', null, tDep(key(f.properties.name))), el('br'), document.createTextNode(r ? fmt(r.eventos) + ' eventos · ' + r.ramas + ' ramas' : 'sin ramas')]); })
      .on('pointerleave', () => { tip.hidden = true; });
    const rr = d3.scaleSqrt([0, d3.max(R, (r) => r.eventos) || 1], [2.5, 12]);
    // ramas de la misma ciudad comparten coordenadas: se reparten alrededor de su punto para que no se tapen
    const P = R.map((r) => ({ r, x: pr([r.lon, r.lat])[0], y: pr([r.lon, r.lat])[1], rad: rr(r.eventos) }));
    const sim = d3.forceSimulation(P).force('x', d3.forceX((p) => p.x).strength(0.25)).force('y', d3.forceY((p) => p.y).strength(0.25)).force('c', d3.forceCollide((p) => p.rad + 1.5)).stop();
    P.forEach((p, i) => { p.x0 = p.x; p.y0 = p.y; p.x += Math.cos(i * 2.4) * 0.5; p.y += Math.sin(i * 2.4) * 0.5; });
    for (let i = 0; i < 160; i++) sim.tick();
    svg.append('g').selectAll('circle').data(P).join('circle').attr('cx', (p) => p.x).attr('cy', (p) => p.y).attr('r', (p) => p.rad)
      .style('fill', (p) => PC[p.r.prioridad]).style('fill-opacity', 0.85).style('stroke', 'var(--color-bg)').style('cursor', 'pointer')
      .on('pointermove', (ev, p) => showTip(ev, [el('b', null, p.r.sigla), el('br'), document.createTextNode(fmt(p.r.eventos) + ' eventos · prioridad ' + p.r.prioridad.toLowerCase())]))
      .on('pointerleave', () => { tip.hidden = true; }).on('click', (ev, p) => window.V2abrirRama(p.r.sp));
  });
  dash.draw('region', (e) => {
    if (!ok('regiones2', 'ramas2')) { e.textContent = '—'; return; }
    e.replaceChildren();
    const regs = dash.data('regiones2').data;
    if (!S.dep) {
      e.append(el('h2', null, 'Departamentos'), el('p', 'muted', 'Cómo le va a cada departamento frente al período anterior. Toca una fila, o el mapa, para ver sus ramas.'));
      const t = el('table', 't'); mark(t, 'regiones2'); t.setAttribute('data-row-key', 'dep');
      const hr = el('tr'); [['dep', 'Departamento', ''], ['activas', 'Ramas activas', 'r'], ['eventos', 'Eventos', 'r'], ['eventos_ant', 'Antes', 'r'], ['alta', 'Prior. alta', 'r']].forEach(([f, l, c]) => { const th = el('th', c, l); th.setAttribute('data-field', f); hr.append(th); });
      const th = el('thead'); th.append(hr); t.append(th); const tb = el('tbody');
      regs.forEach((r) => {
        const tr = el('tr', 'click'); tr.setAttribute('data-key', enc(r.dep)); tr.tabIndex = 0; tr.title = 'Ver las ramas de ' + tDep(r.dep);
        const go = () => { S.dep = r.dep; dash.draw('mapa'); dash.draw('region'); };
        tr.onclick = go; tr.onkeydown = (ev) => { if (ev.key === 'Enter') go(); };
        const act = el('td', 'r'); act.append(el('b', r.activas ? '' : 'dn', fmt(r.activas)), el('span', 'muted', ' de ' + fmt(r.ramas)));
        const ev = el('td', 'r ' + (!r.eventos_ant ? (r.eventos ? 'up' : 'eq') : r.eventos > r.eventos_ant * 1.05 ? 'up' : r.eventos < r.eventos_ant * 0.95 ? 'dn' : 'eq'), fmt(r.eventos));
        tr.append(el('td', null, tDep(r.dep)), act, ev, el('td', 'r muted', fmt(r.eventos_ant)), el('td', 'r ' + (r.alta ? 'dn' : ''), fmt(r.alta)));
        tb.append(tr);
      });
      t.append(tb); const w = el('div', 'tw'); w.append(t); e.append(w);
      const sin = regs.filter((r) => !r.eventos);
      if (sin.length) { const p = el('p', 'muted'); p.style.marginTop = '10px'; p.textContent = sin.length + (sin.length === 1 ? ' departamento tiene ramas pero ningún evento en ' : ' departamentos tienen ramas pero ningún evento en ') + per() + ': ' + sin.map((r) => tDep(r.dep)).join(', ') + '.'; e.append(p); }
      return;
    }
    const g = regs.find((r) => r.dep === S.dep);
    e.append(el('h2', null, tDep(S.dep)));
    if (!g) { e.append(el('p', 'muted', 'No hay ramas registradas en este departamento.')); return; }
    const W = 'dep=' + enc(g.dep), p = el('p', 'take');
    p.append(mark(el('b', null, fmt(g.activas)), 'regiones2', 'activas', W), document.createTextNode(' de '), mark(el('b', null, fmt(g.ramas)), 'regiones2', 'ramas', W), document.createTextNode(' ramas con eventos · '), mark(el('b', null, fmt(g.eventos)), 'regiones2', 'eventos', W), document.createTextNode(' eventos (antes '), mark(el('span', null, fmt(g.eventos_ant)), 'regiones2', 'eventos_ant', W), document.createTextNode(') · '), mark(el('b', g.alta ? 'dn' : '', fmt(g.alta)), 'regiones2', 'alta', W), document.createTextNode(' en prioridad alta.'));
    e.append(p);
    const rs = dash.data('ramas2').data.filter((r) => r.dep === S.dep).sort((a, b) => b.eventos - a.eventos);
    const t = el('table', 't'); mark(t, 'ramas2'); t.setAttribute('data-row-key', 'sp');
    const hr = el('tr'); [['sigla', 'Rama'], ['eventos', 'Eventos', 'r'], ['cambio', 'vs. anterior', 'r'], ['prioridad', 'Prioridad']].forEach(([f, l, c]) => { const th = el('th', c || '', l); th.setAttribute('data-field', f); hr.append(th); });
    const th = el('thead'); th.append(hr); t.append(th); const tb = el('tbody');
    rs.forEach((r) => {
      const tr = el('tr', 'click'); tr.setAttribute('data-key', enc(r.sp)); tr.onclick = () => window.V2abrirRama(r.sp);
      const pp = el('td'); pp.append(el('span', 'pill ' + (r.prioridad === 'Sin alertas' ? 'ok' : r.prioridad), r.prioridad));
      tr.append(el('td', null, r.sigla), el('td', 'r', fmt(r.eventos)), el('td', 'r ' + (r.cambio == null ? 'eq' : r.cambio > 0.05 ? 'up' : r.cambio < -0.05 ? 'dn' : 'eq'), r.cambio == null ? (r.eventos ? 'nueva' : '—') : sg(r.cambio)), pp); tb.append(tr);
    });
    t.append(tb); const w = el('div', 'tw'); w.append(t); e.append(w);
    const x = el('button', 'lnk', '✕ Quitar selección'); x.type = 'button'; x.onclick = () => { S.dep = ''; dash.draw('mapa'); dash.draw('region'); }; e.append(x);
  });
})();
