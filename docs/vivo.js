// Carga en vivo desde vTools: cada vez que se abre la página consulta el feed público de eventos de la Sección
// y el árbol de unidades, y arma con ellos las mismas tablas que usaba el corte (unidades, histórico mensual,
// eventos destacados y fecha de corte). Los oficiales y los meses más antiguos salen del último corte guardado,
// porque vTools pidió consultar los oficiales una unidad a la vez y como máximo una vez al mes.
// Si vTools no responde (red, CORS o mantenimiento), la página usa el último corte guardado y lo avisa.
window.V2Vivo = (() => {
  const CFG = Object.assign({
    seccion: 'R90721',
    feed: 'https://events.vtools.ieee.org/feeds/v8/c/{seccion}_desc.json?span=now-24.months~now&limit=500&page={page}',
    ous: 'https://vtools.vtools.ieee.org/api/public/v2/ous/list?spoid={seccion}&include=descendants',
    utcOffsetHoras: -5, // hora de Lima
    cacheHoras: 6, // cada navegador consulta a vTools como máximo una vez cada 6 horas, para no cargarlo
    timeoutSeg: 45,
    maxPaginas: 20,
  }, window.V2_CONFIG || {});
  const CLAVE = 'v2-vivo-' + CFG.seccion;

  const TIPO = { STBR: 'Rama estudiantil', BRCH: 'Capítulo técnico de rama', AFFN: 'Grupo de afinidad', CHPT: 'Capítulo técnico de sección', JCHP: 'Capítulo técnico de sección', SECT: 'Sección' };
  const TIPOS = new Set(Object.keys(TIPO));
  const SOC = { AES: ['AESS', 'Aerospace & Electronic Systems'], AP: ['APS', 'Antennas & Propagation'], C: ['CS', 'Computer Society'], CAS: ['CASS', 'Circuits & Systems'], CIS: ['CIS', 'Computational Intelligence'], COM: ['ComSoc', 'Communications'], CS: ['CSS', 'Control Systems'], CT: ['CTSoc', 'Consumer Technology'], E: ['EdSoc', 'Education'], ED: ['EDS', 'Electron Devices'], EMB: ['EMBS', 'Engineering in Medicine & Biology'], GRS: ['GRSS', 'Geoscience & Remote Sensing'], IA: ['IAS', 'Industry Applications'], MTT: ['MTT-S', 'Microwave Theory & Technology'], NANO: ['NTC', 'Nanotechnology Council'], NPS: ['NPSS', 'Nuclear & Plasma Sciences'], OE: ['OES', 'Oceanic Engineering'], PE: ['PES', 'Power & Energy'], PHO: ['IPS', 'Photonics'], RA: ['RAS', 'Robotics & Automation'], SP: ['SPS', 'Signal Processing'], SSC: ['SSCS', 'Solid-State Circuits'], TEM: ['TEMS', 'Technology & Engineering Management'], TM: ['TEMS', 'Technology & Engineering Management'], UFFC: ['UFFC', 'Ultrasonics, Ferroelectrics & Frequency Control'], VT: ['VTS', 'Vehicular Technology'] };
  const GRUPO = { WIE: 'Women in Engineering (WIE)', SIGHT: 'SIGHT', YP: 'Young Professionals (YP)', LM: 'Life Members (LM)' };
  const CATN = { Technical: 'Technical', Professional: 'Professional', Nontechnical: 'Nontechnical', Administrative: 'Administrative', 'Pre-U STEM Program': 'Pre-U STEM Program', Humanitarian: 'Humanitarian' };

  const num = (x) => (typeof x === 'number' && isFinite(x) ? x : 0);
  const url = (t, extra) => t.replace('{seccion}', CFG.seccion).replace('{page}', extra || 1);
  const fechaLocal = (iso) => new Date(Date.parse(iso) + CFG.utcOffsetHoras * 3600e3).toISOString().slice(0, 10);
  const menosAnios = (d, n) => { let [y, m, dd] = d.split('-').map(Number); if (m === 2 && dd === 29) dd = 28; return `${y - n}-${String(m).padStart(2, '0')}-${String(dd).padStart(2, '0')}`; };
  const sociedad = (nombre) => {
    const parte = nombre.includes(',') ? nombre.split(',').pop() : nombre;
    if (parte.includes('/') && nombre.includes('NANO')) return ['Varias', 'Varias sociedades'];
    const sig = [...parte.matchAll(/\b([A-Z]{1,5})0*\d{1,3}\b/g)].map((m) => SOC[m[1]]).filter(Boolean);
    return sig.length ? [sig.map((s) => s[0]).join(' / '), sig.map((s) => s[1]).join(' / ')] : ['', ''];
  };
  const grupo = (nombre) => { for (const k of ['SIGHT', 'WIE', 'YP', 'LM']) if (new RegExp('\\b' + k + '\\b').test(nombre)) return GRUPO[k]; return ''; };

  async function getJSON(u) {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), CFG.timeoutSeg * 1000);
    try {
      const r = await fetch(u, { signal: ctl.signal, headers: { Accept: 'application/json' } });
      if (!r.ok) throw new Error('vTools respondió ' + r.status);
      return await r.json();
    } finally { clearTimeout(t); }
  }

  async function descargar() {
    const data = [], inc = {};
    let page = 1, total = 1;
    while (page <= total && page <= CFG.maxPaginas) {
      const j = await getJSON(url(CFG.feed, page));
      total = +(((j.meta || {}).paging || {}).total_pages || 1);
      (j.data || []).forEach((e) => data.push(e));
      (j.included || []).forEach((i) => { inc[i.type + ':' + i.id] = i; });
      page++;
    }
    const arbol = await getJSON(url(CFG.ous));
    return { data, inc, arbol, generado: new Date().toISOString() };
  }

  // ---------- de la respuesta de vTools a las tablas del dashboard ----------
  function transformar(raw, corte) {
    const ahora = fechaLocal(raw.generado), desde = menosAnios(ahora, 1), desdeAnt = menosAnios(ahora, 2);
    const viejaU = new Map((corte.unidades || []).map((u) => [u.spoid, u]));
    // árbol de unidades, con la rama a la que pertenece cada una
    const ous = new Map();
    const walk = (n, rama) => {
      const a = (n && n.attributes) || {};
      const br = a['type-code'] === 'STBR' ? a.spoid : rama;
      if (TIPOS.has(a['type-code']) && !ous.has(a.spoid)) ous.set(a.spoid, { name: a.name || '', t: a['type-code'], st: a['status-code'], br: br || '' });
      (a.descendants || []).forEach((c) => walk(c, br));
    };
    walk(((raw.arbol || {}).data || [])[0], null);
    if (!ous.size) throw new Error('el árbol de unidades llegó vacío');

    const U = new Map(), A = new Map(), MU = new Map(), TOP = new Map(), RMR = [];
    let validos = 0;
    for (const e of raw.data) {
      const a = e.attributes || {};
      if (a.cancelled || !a['start-time']) continue;
      const hosts = [a['primary-host'], ...(a.cohosts || [])];
      const h = hosts.find((x) => x && String(x.section_spoids || '').split(',').map((s) => s.trim()).includes(CFG.seccion)) || a['primary-host'] || {};
      const d = fechaLocal(a['start-time']);
      if (d < desdeAnt || d > ahora) continue;
      validos++;
      const sp = h.spoid || '', ie = a['ieee-attending'], gu = a['guests-attending'];
      const rep = h.report_submitted ? 1 : 0, asis = num(ie) + num(gu);
      if (!ous.has(sp) && sp) ous.set(sp, { name: h.name || sp, t: h.type_code || '', st: 'AC', br: '' });
      const rel = ((e.relationships || {}).category || {}).data;
      const cat = rel ? (((raw.inc['categories:' + rel.id] || {}).attributes || {}).name || '') : '';
      const tit = String(a.title || '').replace(/[|\r\n]/g, ' ').normalize('NFKC').trim();
      const ev = { spoid: sp, fecha: d, titulo: tit, asistentes: asis, asist_ieee: num(ie), asist_invitados: num(gu), reportado: rep, virtual: a.virtual ? 1 : 0, categoria: CATN[cat] || '', url: 'https://events.vtools.ieee.org/m/' + e.id };
      const tipo = /reuni[oó]n nacional de ramas/i.test(tit) ? 'RNR' : /\bRMR\b|reuni[oó]n mensual de ramas/i.test(tit) ? 'RMR' : /reuni[oó]n (colaborativa|casual) de ramas/i.test(tit) ? 'OTRA' : '';
      if (tipo) RMR.push({ tipo, rol: /coordinaci[oó]n|junta directiva|organizaci[oó]n de la/i.test(tit) ? 'preparación' : /particip/i.test(tit) ? 'participación' : 'organiza', ...ev });
      const hasA = typeof ie === 'number' || typeof gu === 'number';
      if (d >= desde) {
        const cur = TOP.get(sp); if (!cur || asis > cur.asistentes || (asis === cur.asistentes && d > cur.fecha)) TOP.set(sp, ev);
        const u = U.get(sp) || { n: 0, r: 0, ca: 0, ie: 0, gu: 0, v: 0, last: '' }; U.set(sp, u);
        u.n++; u.r += rep; u.ca += hasA ? 1 : 0; u.ie += num(ie); u.gu += num(gu); u.v += a.virtual ? 1 : 0; if (d > u.last) u.last = d;
      } else {
        const x = A.get(sp) || { n: 0, r: 0, ie: 0, gu: 0, last: '' }; A.set(sp, x);
        x.n++; x.r += rep; x.ie += num(ie); x.gu += num(gu); if (d > x.last) x.last = d;
      }
      const k = sp + '|' + d.slice(0, 7), mu = MU.get(k) || { spoid: sp, mes: d.slice(0, 7), eventos: 0, reportados: 0, asistentes: 0 }; MU.set(k, mu);
      mu.eventos++; mu.reportados += rep; mu.asistentes += asis;
    }
    // ramas de unidades fuera del árbol: por el número de la rama en el código (SBC03221A -> STB03221)
    for (const [sp, o] of ous) if (!o.br && (o.t === 'BRCH' || o.t === 'AFFN')) {
      const m = /^SB[CA](\d+)/.exec(sp);
      if (m) { const c = [...ous.keys()].filter((k) => k.startsWith('STB') && m[1].startsWith(k.slice(3))).sort((x, y) => y.length - x.length)[0]; if (c) o.br = c; }
    }
    const mesesAct = new Map(); for (const r of MU.values()) if (r.mes >= desde.slice(0, 7)) mesesAct.set(r.spoid, (mesesAct.get(r.spoid) || 0) + 1);
    const unidades = [];
    for (const [sp, o] of ous) {
      const e = U.get(sp), x = A.get(sp), v = viejaU.get(sp) || {};
      if (o.st !== 'AC' && !e && !x) continue;
      const cap = o.t === 'BRCH' || o.t === 'CHPT' || o.t === 'JCHP';
      const [sig, socn] = cap ? (v.sociedad ? [v.sociedad, v.sociedad_nombre] : sociedad(o.name)) : ['', ''];
      const rama = o.br ? ((ous.get(o.br) || {}).name || '') : '';
      unidades.push({
        spoid: sp, unidad: o.name, tipo: TIPO[o.t] || o.t, estado: o.st === 'AC' ? 'Activa' : 'Inactiva', rama_spoid: o.br, rama,
        lugar: rama || (o.t !== 'STBR' ? 'Sección Perú' : o.name), sociedad: sig, sociedad_nombre: socn, grupo: o.t === 'AFFN' ? (v.grupo || grupo(o.name)) : '',
        eventos: e ? e.n : 0, reportados: e ? e.r : 0, con_asistencia: e ? e.ca : 0, asist_ieee: e ? e.ie : 0, asist_invitados: e ? e.gu : 0, asistentes: e ? e.ie + e.gu : 0,
        virtuales: e ? e.v : 0, meses_activos: mesesAct.get(sp) || 0, ultimo_evento: e ? e.last : '',
        // oficiales: del último corte (vTools pidió no consultarlos en cada visita)
        cargos: v.cargos == null ? '' : v.cargos, cargos_cubiertos: v.cargos_cubiertos == null ? '' : v.cargos_cubiertos, oficiales_activos: v.oficiales_activos == null ? '' : v.oficiales_activos,
        eventos_ant: x ? x.n : 0, reportados_ant: x ? x.r : 0, asistentes_ant: x ? x.ie + x.gu : 0, ultimo_evento_ant: x ? x.last : '',
      });
    }
    // histórico mensual: los meses que esta consulta cubre completos reemplazan a los guardados; los más antiguos se conservan
    const m0 = desdeAnt.slice(0, 7);
    const nuevos = [...MU.values()].filter((r) => r.mes > m0);
    const mesesNuevos = new Set(nuevos.map((r) => r.mes));
    const historico = [...(corte.historico || []).filter((r) => !mesesNuevos.has(String(r.mes))), ...nuevos].sort((a, b) => (a.mes + a.spoid < b.mes + b.spoid ? -1 : 1));
    const destacados = [...[...TOP.values()].map((t) => ({ tipo: 'TOP', rol: '', ...t })), ...RMR.sort((a, b) => (a.fecha + a.spoid < b.fecha + b.spoid ? -1 : 1))];
    const hora = new Date(Date.parse(raw.generado) + CFG.utcOffsetHoras * 3600e3).toISOString().slice(11, 16);
    const corteNuevo = [{ fecha_corte: ahora, hora_corte: hora, periodo_desde: desde, periodo_hasta: ahora, generado_utc: raw.generado }];
    return { unidades, historico, destacados, corte: corteNuevo, _info: { eventos: validos, unidades: unidades.length, oficialesDe: ((corte.corte || [])[0] || {}).fecha_corte || '' } };
  }

  // valores a texto, como llegan desde un CSV (calc.js trabaja con texto)
  const texto = (rows) => rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v == null ? '' : String(v)])));

  // la caché guarda las tablas ya armadas (unos 150 KB), no la respuesta completa de vTools
  const leerCache = () => {
    try { const c = JSON.parse(localStorage.getItem(CLAVE) || 'null'); if (c && c.v === 1 && Date.now() - c.t < CFG.cacheHoras * 3600e3) return c; } catch (e) { /* sin caché */ }
    return null;
  };
  const guardarCache = (datos, info) => { try { localStorage.setItem(CLAVE, JSON.stringify({ v: 1, t: Date.now(), datos, info })); } catch (e) { /* caché llena o bloqueada: no pasa nada */ } };

  // corte: las tablas del último corte guardado ({unidades, historico, destacados, corte}).
  // Devuelve {datos, origen: 'vivo'|'cache'|'corte', error?, info?}
  async function cargar(corte, { forzar = false } = {}) {
    const c = forzar ? null : leerCache();
    if (c) return { origen: 'cache', info: c.info, datos: c.datos };
    try {
      const t = transformar(await descargar(), corte);
      const datos = { unidades: texto(t.unidades), historico: texto(t.historico), destacados: texto(t.destacados), corte: texto(t.corte) };
      guardarCache(datos, t._info);
      return { origen: 'vivo', info: t._info, datos };
    } catch (e) {
      console.warn('[vTools en vivo] se usa el último corte guardado:', e);
      const motivo = e && e.name === 'AbortError' ? 'vTools tardó demasiado en responder'
        : e && e.name === 'TypeError' ? 'sin conexión, o vTools no permite consultas desde esta página'
        : String((e && e.message) || e);
      return { origen: 'corte', error: motivo, datos: corte };
    }
  }
  return { cargar, transformar, CFG };
})();
