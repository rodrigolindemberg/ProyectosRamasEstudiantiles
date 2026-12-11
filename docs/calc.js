// Cálculos de la versión 2. Todo sale de dos archivos de vTools: la lista de unidades (con sus oficiales)
// y los eventos por unidad y por mes. El período (3, 6 o 12 meses) se compara siempre con el período
// anterior de igual duración. Los meses se cuentan hasta el mes de la fecha de corte.
window.V2 = (() => {
  const n = (v) => (v === '' || v == null || isNaN(+v) ? 0 : +v);
  const addM = (m, k) => { let y = +m.slice(0, 4), mo = +m.slice(5, 7) - 1 + k; y += Math.floor(mo / 12); mo = ((mo % 12) + 12) % 12; return y + '-' + String(mo + 1).padStart(2, '0'); };
  const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const mLbl = (m) => MES[+m.slice(5, 7) - 1] + ' ' + m.slice(2, 4);
  const meses = () => { const m = +(dash.params().meses || 12); return [3, 6, 12].includes(m) ? m : 12; };
  const corto = (s) => String(s || '').replace(/^Pontificia Universidad Catolica del Peru/i, 'PUCP').replace(/^Inst Superior Tec Privado /, '')
    .replace(/^Universidad Nacional Mayor de San Marcos/, 'UNMSM').replace(/^Universidad Nacional de Ingenieria Lima/, 'UNI')
    .replace(/^Universidad Nacional /, 'U. Nac. ').replace(/^Universidad /, 'U. ');
  const gCorto = (g) => { const m = /\(([^)]+)\)/.exec(g || ''); return m ? m[1] : String(g || 'Grupo'); };
  // ventanas de meses y sumas por unidad: w[0] = período elegido, w[1] = anterior, w[2] = el de antes
  function base(unid, hist, corte, L) {
    const fc = corte && corte[0] ? String(corte[0].fecha_corte) : d3.max(hist, (h) => h.mes) + '-28';
    const fin = fc.slice(0, 7);
    const win = (off) => d3.range(L).map((k) => addM(fin, -k - off * L)).reverse();
    const W = [new Set(win(0)), new Set(win(1)), new Set(win(2))];
    const hMin = d3.min(hist, (h) => String(h.mes));
    const U = new Map(unid.filter((u) => u.tipo !== 'Sección').map((u) => [u.spoid, { u, w: [0, 1, 2].map(() => ({ ev: 0, rp: 0, as: 0, m: new Set() })) }]));
    hist.forEach((h) => {
      const x = U.get(h.spoid); if (!x) return;
      const mes = String(h.mes).slice(0, 7);
      for (let i = 0; i < 3; i++) if (W[i].has(mes)) { const w = x.w[i]; w.ev += n(h.eventos); w.rp += n(h.reportados); w.as += n(h.asistentes); if (n(h.eventos) > 0) w.m.add(mes); }
    });
    const ramaDe = (u) => (u.tipo === 'Rama estudiantil' ? u.spoid : u.rama_spoid || '');
    return { fc, fin, L, win, ok2: win(2)[0] >= hMin, U, ramaDe };
  }
  const tendencia = (a, b) => (!a && !b ? 'Sin actividad' : !b ? 'Nueva o reactivada' : !a ? 'Se apagó' : a >= b * 1.25 ? 'En crecimiento' : a <= b * 0.75 ? 'En caída' : 'Estable');
  return { n, addM, mLbl, MES, meses, corto, gCorto, base, tendencia };
})();

// ---------- Ramas: una fila por rama, sumando sus capítulos y grupos ----------
dash.calc('ramas2', {
  inputs: ['unidades', 'historico', 'corte', 'ubicaciones'],
  title: 'Ramas en el período',
  description: 'Cada rama sumada con sus capítulos y grupos: eventos, asistentes, reporte, meses con eventos y directiva, en el período elegido y en el anterior; alertas, prioridad, acción sugerida y puntajes de 0 a 10 del perfil.',
  fn: (unidades, historico, corte, ubicaciones) => {
    const { n, base, meses, corto, tendencia, addM } = V2;
    const L = meses(), B = base(unidades, historico, corte, L);
    const ub = new Map(ubicaciones.map((x) => [x.spoid, x]));
    const ramas = unidades.filter((u) => u.tipo === 'Rama estudiantil');
    const miembros = d3.group([...B.U.values()], (x) => B.ramaDe(x.u));
    const meses12 = d3.range(12).map((k) => addM(B.fin, -11 + k));
    const histR = d3.rollup(historico, (v) => d3.sum(v, (h) => n(h.eventos)), (h) => {
      const x = B.U.get(h.spoid); return x ? B.ramaDe(x.u) : '';
    }, (h) => String(h.mes).slice(0, 7));
    const corteD = Date.parse(B.fc.slice(0, 10));
    const rows = ramas.map((r) => {
      const ms = miembros.get(r.spoid) || [];
      const hijos = ms.filter((x) => x.u.spoid !== r.spoid);
      const s = (i, k) => d3.sum(ms, (x) => x.w[i][k]);
      const mAct = (i) => new Set(ms.flatMap((x) => [...x.w[i].m]));
      const ult = d3.max(ms, (x) => [x.u.ultimo_evento, x.u.ultimo_evento_ant].filter(Boolean).sort().pop() || '') || '';
      const m1 = [...mAct(1)].sort().pop();
      const loc = ub.get(r.spoid) || {};
      const ev = s(0, 'ev'), evA = s(1, 'ev'), ev2 = B.ok2 ? s(2, 'ev') : null;
      const o = {
        sp: r.spoid, sigla: loc.sigla || corto(r.unidad), nombre: r.unidad, ciudad: loc.ciudad || '',
        dep: loc.departamento === 'CALLAO' ? 'LIMA' : loc.departamento || '', lon: n(loc.lon), lat: n(loc.lat),
        eventos: ev, eventos_ant: evA, eventos_ant2: ev2, asistentes: s(0, 'as'), asistentes_ant: s(1, 'as'),
        reportados: s(0, 'rp'), reportados_ant: s(1, 'rp'),
        pct_reporte: ev ? s(0, 'rp') / ev : null, pct_reporte_ant: evA ? s(1, 'rp') / evA : null,
        meses_activos: mAct(0).size, meses_activos_ant: mAct(1).size,
        oficiales: n(r.oficiales_activos), ultimo_evento: ult, dias: ult ? Math.round((corteD - Date.parse(ult)) / 864e5) : null,
        dias_ant: m1 ? (L * 30 - ((+B.win(1).indexOf(m1) + 1) * 30)) + 15 : null,
        unidades: hijos.length, unidades_activas: hijos.filter((x) => x.w[0].ev > 0).length, unidades_activas_ant: hijos.filter((x) => x.w[1].ev > 0).length,
        tendencia: tendencia(ev, evA), cambio: evA ? (ev - evA) / evA : null,
        ritmo: meses12.map((m) => (histR.get(r.spoid) || new Map()).get(m) || 0).join(','),
      };
      o.prom = o.reportados ? o.asistentes / o.reportados : 0;
      o.prom_ant = o.reportados_ant ? o.asistentes_ant / o.reportados_ant : 0;
      // alertas y prioridad
      const al = [];
      if (!ev) al.push('Sin eventos');
      if (!o.oficiales) al.push('Sin directiva');
      if (ev && o.dias != null && o.dias > 90) al.push('Sin actividad reciente');
      if (ev && ev < L / 2) al.push('Poca actividad');
      if (evA >= 4 && ev <= evA * 0.75) al.push('En caída');
      if (ev && o.pct_reporte < 0.5) al.push('Reporte bajo');
      if (o.unidades && o.unidades_activas / o.unidades < 0.5) al.push('Unidades inactivas');
      o.alertas = al.join('|'); o.n_alertas = al.length;
      o.prioridad = !al.length ? 'Sin alertas' : (al.includes('Sin eventos') || (al.includes('Sin directiva') && al.includes('Poca actividad')) || al.length >= 3) ? 'Alta' : al.length === 2 ? 'Media' : 'Baja';
      const ACC = {
        'Sin eventos': o.oficiales ? 'Contactar a la directiva para planear al menos un evento este trimestre.' : 'Confirmar con el consejero si la rama sigue operando y ayudar a elegir una directiva.',
        'Sin directiva': 'Ayudar a registrar o renovar su directiva en vTools.',
        'Sin actividad reciente': 'Preguntar qué pasó en los últimos meses y apoyar un evento de reactivación.',
        'En caída': 'Revisar qué dejó de funcionar frente al período anterior y retomar sus actividades fuertes.',
        'Poca actividad': 'Proponer un calendario mínimo: al menos un evento al mes.',
        'Unidades inactivas': 'Reactivar sus capítulos y grupos sin eventos o evaluar si siguen vigentes.',
        'Reporte bajo': 'Pedir que suban los reportes de asistencia en vTools.',
      };
      o.accion = al.length ? ACC[al[0]] : o.cambio != null && o.cambio > 0.25 ? 'Reconocer su crecimiento y compartir lo que le funciona con otras ramas.' : 'Mantener el ritmo y apoyar sus eventos grandes.';
      return o;
    });
    // puntajes de 0 a 10 (10 = al nivel del 10% más activo de las ramas en el período elegido)
    const p90 = (f) => { const v = rows.map(f).filter((x) => x > 0).sort(d3.ascending); return v.length ? d3.quantile(v, 0.9) || 1 : 1; };
    const P = { ev: p90((r) => r.eventos), as: p90((r) => r.asistentes), pr: p90((r) => r.prom), of: p90((r) => r.oficiales) };
    const cap = (x) => Math.round(Math.max(0, Math.min(10, x)) * 10) / 10;
    const rec = (d) => (d == null ? 0 : cap(10 * (1 - (d - 30) / 150)));
    const crec = (a, b) => (b == null ? null : !b ? (a ? 10 : 0) : cap(5 + 5 * Math.max(-1, Math.min(1, (a - b) / b))));
    rows.forEach((r) => {
      Object.assign(r, {
        p_eventos: cap(10 * r.eventos / P.ev), p_eventos_ant: cap(10 * r.eventos_ant / P.ev),
        p_asistentes: cap(10 * r.asistentes / P.as), p_asistentes_ant: cap(10 * r.asistentes_ant / P.as),
        p_prom: cap(10 * r.prom / P.pr), p_prom_ant: cap(10 * r.prom_ant / P.pr),
        p_reporte: cap(10 * (r.pct_reporte || 0)), p_reporte_ant: cap(10 * (r.pct_reporte_ant || 0)),
        p_constancia: cap(10 * r.meses_activos / L), p_constancia_ant: cap(10 * r.meses_activos_ant / L),
        p_reciente: rec(r.eventos ? r.dias : null), p_reciente_ant: rec(r.dias_ant),
        p_crecimiento: crec(r.eventos, r.eventos_ant), p_crecimiento_ant: crec(r.eventos_ant, r.eventos_ant2),
        p_directiva: cap(10 * r.oficiales / P.of), p_directiva_ant: null,
        p_unidades: r.unidades ? cap(10 * r.unidades_activas / r.unidades) : 0, p_unidades_ant: r.unidades ? cap(10 * r.unidades_activas_ant / r.unidades) : 0,
      });
      const ks = ['eventos', 'asistentes', 'prom', 'reporte', 'constancia', 'reciente', 'crecimiento', 'unidades'];
      r.puntaje = Math.round(d3.mean([...ks, 'directiva'], (k) => r['p_' + k] || 0) * 10) / 10;
      const ok = ks.filter((k) => r['p_' + k + '_ant'] != null);
      r.puntaje_cmp = Math.round(d3.mean(ok, (k) => r['p_' + k]) * 10) / 10;
      r.puntaje_ant = Math.round(d3.mean(ok, (k) => r['p_' + k + '_ant']) * 10) / 10;
    });
    return rows;
  },
});

// ---------- Indicadores de la Sección ----------
dash.calc('pulso', {
  inputs: ['ramas2', 'unidades', 'historico', 'corte'],
  title: 'Indicadores de la Sección',
  description: 'Seis indicadores del período elegido frente al período anterior de igual duración. "cambio" es la diferencia en puntos para porcentajes y la variación relativa para cantidades.',
  fn: (ramas2, unidades, historico, corte) => {
    const { base, meses } = V2;
    const B = base(unidades, historico, corte, meses());
    const all = [...B.U.values()];
    const cg = all.filter((x) => x.u.tipo !== 'Rama estudiantil');
    const s = (i, k) => d3.sum(all, (x) => x.w[i][k]);
    const R = ramas2.length || 1;
    const rows = [
      { indicador: 'ramas', nombre: 'Ramas con eventos', actual: ramas2.filter((r) => r.eventos > 0).length / R, anterior: ramas2.filter((r) => r.eventos_ant > 0).length / R, tipo: 'pct', mejor: 'alto' },
      { indicador: 'eventos', nombre: 'Eventos', actual: s(0, 'ev'), anterior: s(1, 'ev'), tipo: 'num', mejor: 'alto' },
      { indicador: 'asistentes', nombre: 'Asistentes reportados', actual: s(0, 'as'), anterior: s(1, 'as'), tipo: 'num', mejor: 'alto' },
      { indicador: 'reporte', nombre: 'Eventos con reporte', actual: s(0, 'rp') / (s(0, 'ev') || 1), anterior: s(1, 'rp') / (s(1, 'ev') || 1), tipo: 'pct', mejor: 'alto' },
      { indicador: 'unidades', nombre: 'Capítulos y grupos activos', actual: cg.filter((x) => x.w[0].ev > 0).length / (cg.length || 1), anterior: cg.filter((x) => x.w[1].ev > 0).length / (cg.length || 1), tipo: 'pct', mejor: 'alto' },
      { indicador: 'alta', nombre: 'Ramas en prioridad alta', actual: ramas2.filter((r) => r.prioridad === 'Alta').length, anterior: null, tipo: 'num', mejor: 'bajo' },
    ];
    rows.forEach((r) => { r.cambio = r.anterior == null ? null : r.tipo === 'pct' ? r.actual - r.anterior : r.anterior ? (r.actual - r.anterior) / r.anterior : null; });
    return rows;
  },
});

// ---------- Eventos por mes: últimos 12 meses frente a los mismos meses del año anterior ----------
dash.calc('mensual2', {
  inputs: ['unidades', 'historico', 'corte'],
  title: 'Eventos por mes',
  description: 'Eventos de cada uno de los últimos 12 meses y del mismo mes un año antes. "en_periodo" marca los meses del período elegido.',
  fn: (unidades, historico, corte) => {
    const { base, addM, mLbl, n, meses } = V2;
    const B = base(unidades, historico, corte, 12), L = meses();
    const ok = new Set([...B.U.keys()]);
    const por = d3.rollup(historico.filter((h) => ok.has(h.spoid)), (v) => d3.sum(v, (h) => n(h.eventos)), (h) => String(h.mes).slice(0, 7));
    return d3.range(12).map((k) => { const m = addM(B.fin, -11 + k); return { mes: m, etiqueta: mLbl(m), actual: por.get(m) || 0, anterior: por.get(addM(m, -12)) || 0, en_periodo: k >= 12 - L ? 1 : 0 }; });
  },
});

// ---------- Capítulos técnicos y grupos de afinidad ----------
dash.calc('unidades2', {
  inputs: ['unidades', 'historico', 'corte', 'ubicaciones'],
  title: 'Capítulos y grupos',
  description: 'Cada capítulo técnico y grupo de afinidad: su sociedad o grupo, nivel, rama, eventos del período y del anterior, asistentes, oficiales y tendencia.',
  fn: (unidades, historico, corte, ubicaciones) => {
    const { base, meses, corto, gCorto, tendencia, n } = V2;
    const B = base(unidades, historico, corte, meses());
    const sig = new Map(ubicaciones.map((x) => [x.spoid, x.sigla]));
    return [...B.U.values()].filter((x) => x.u.tipo !== 'Rama estudiantil').map(({ u, w }) => {
      const cap = u.tipo !== 'Grupo de afinidad';
      const clave = cap ? String(u.sociedad || 'Otra').split(/\s*\/\s*/)[0] : gCorto(u.grupo);
      return {
        spoid: u.spoid, unidad: u.unidad, clase: cap ? 'Capítulo técnico' : 'Grupo de afinidad', clave,
        clave_nombre: cap ? u.sociedad_nombre || '' : String(u.grupo || '').replace(/\s*\([^)]*\)$/, ''),
        nivel: u.rama_spoid ? 'Estudiantil' : 'Profesional', rama_sp: u.rama_spoid || '',
        rama: u.rama_spoid ? sig.get(u.rama_spoid) || corto(u.rama) : 'Sección Perú',
        eventos: w[0].ev, eventos_ant: w[1].ev, asistentes: w[0].as, oficiales: n(u.oficiales_activos), tendencia: tendencia(w[0].ev, w[1].ev),
      };
    });
  },
});
dash.calc('sociedades2', {
  inputs: ['unidades2'],
  title: 'Por sociedad o grupo',
  description: 'Cada sociedad técnica o grupo de afinidad: cuántas unidades tiene, cuántas hicieron eventos, en cuántas ramas está y sus eventos frente al período anterior.',
  fn: (unidades2) => [...d3.group(unidades2, (u) => u.clave)].map(([clave, us]) => ({
    clave, tipo: us[0].clase === 'Grupo de afinidad' ? 'Grupo de afinidad' : 'Sociedad técnica', nombre: (us.find((u) => u.clave_nombre) || {}).clave_nombre || '',
    unidades: us.length, activas: us.filter((u) => u.eventos > 0).length, ramas: new Set(us.filter((u) => u.rama_sp).map((u) => u.rama_sp)).size,
    profesional: us.some((u) => u.nivel === 'Profesional') ? 'Sí' : 'No', eventos: d3.sum(us, (u) => u.eventos), eventos_ant: d3.sum(us, (u) => u.eventos_ant),
  })).sort((a, b) => b.eventos - a.eventos || a.clave.localeCompare(b.clave)),
});

// ---------- Ramas que se activaron o se están apagando ----------
dash.calc('cambios', {
  inputs: ['ramas2', 'corte'],
  title: 'Cambios recientes',
  description: 'Se activó: tuvo eventos en los últimos 2 meses y ninguno en los 3 anteriores. Se está apagando: tuvo eventos hace 4 a 6 meses y ninguno en los últimos 3. Sale de la tira de 12 meses de cada rama.',
  fn: (ramas2) => ramas2.flatMap((r) => {
    const v = r.ritmo.split(',').map(Number), s = (a, b) => d3.sum(v.slice(a, b));
    if (s(10, 12) > 0 && s(7, 10) === 0) return [{ sp: r.sp, sigla: r.sigla, estado: 'Se activó', eventos_recientes: s(10, 12) }];
    if (s(9, 12) === 0 && s(6, 9) > 0) return [{ sp: r.sp, sigla: r.sigla, estado: 'Se está apagando', eventos_recientes: s(6, 9) }];
    return [];
  }),
});

// ---------- Reuniones de ramas ----------
dash.calc('rmr2', {
  inputs: ['destacados', 'ubicaciones', 'unidades', 'corte'],
  title: 'Reuniones de ramas',
  description: 'Reuniones Mensuales (RMR), Nacionales (RNR) y colaborativas de ramas organizadas en los últimos 12 meses, según vTools.',
  fn: (destacados, ubicaciones, unidades, corte) => {
    const sig = new Map(ubicaciones.map((x) => [x.spoid, x.sigla]));
    const un = new Map(unidades.map((u) => [u.spoid, u]));
    const fc = String(corte[0].fecha_corte), desde = (+fc.slice(0, 4) - 1) + fc.slice(4, 10);
    return destacados.filter((d) => d.tipo !== 'TOP' && d.rol === 'organiza' && d.fecha > desde && d.fecha <= fc)
      .map((d) => { const u = un.get(d.spoid) || {}; return { fecha: d.fecha, tipo: d.tipo, organiza: sig.get(d.spoid) || sig.get(u.rama_spoid) || (u.tipo === 'Grupo de afinidad' && !u.rama_spoid ? V2.gCorto(u.grupo) + ' Perú' : V2.corto(u.unidad || d.spoid)), titulo: d.titulo, asistentes: V2.n(d.asistentes), url: d.url }; })
      .sort((a, b) => b.fecha.localeCompare(a.fecha));
  },
});

// ---------- Regiones ----------
dash.calc('regiones2', {
  inputs: ['ramas2'],
  title: 'Por departamento',
  description: 'Ramas de cada departamento (Lima incluye Callao): cuántas hay, cuántas hicieron eventos, sus eventos frente al período anterior y cuántas están en prioridad alta.',
  fn: (ramas2) => [...d3.group(ramas2.filter((r) => r.dep), (r) => r.dep)].map(([dep, rs]) => ({
    dep, ramas: rs.length, activas: rs.filter((r) => r.eventos > 0).length, eventos: d3.sum(rs, (r) => r.eventos), eventos_ant: d3.sum(rs, (r) => r.eventos_ant),
    asistentes: d3.sum(rs, (r) => r.asistentes), alta: rs.filter((r) => r.prioridad === 'Alta').length,
  })).sort((a, b) => b.eventos - a.eventos),
});
