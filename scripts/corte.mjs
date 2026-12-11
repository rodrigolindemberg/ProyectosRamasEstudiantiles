#!/usr/bin/env node
// Corte mensual del dashboard, en JavaScript (Node 20 o superior, sin dependencias).
// Consulta vTools igual que la página (docs/vivo.js) y, además, los oficiales de cada unidad activa,
// una unidad a la vez como pidió vTools. Escribe en la carpeta de datos:
//   unidades.csv, historico_unidad.csv, eventos_destacados.csv y corte.csv
// Uso:  node scripts/corte.mjs docs/datos
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const DEST = process.argv[2] || path.join(AQUI, '..', 'docs', 'datos');
const PAUSA_MS = +(process.env.PAUSA_MS || 300); // entre consultas de oficiales
const UA = 'dashboard-ieee-seccion-peru (github actions)';

// ---------- la misma lógica de la página ----------
const leerConfig = () => {
  const html = fs.readFileSync(path.join(AQUI, '..', 'docs', 'index.html'), 'utf8');
  const m = /window\.V2_CONFIG\s*=\s*(\{[^;]*\})\s*;/.exec(html);
  return m ? vm.runInNewContext('(' + m[1] + ')') : {};
};
const cfg = leerConfig();
if (process.env.VTOOLS_FEED) cfg.feed = process.env.VTOOLS_FEED; // solo para pruebas
if (process.env.VTOOLS_OUS) cfg.ous = process.env.VTOOLS_OUS;
const ctx = { window: { V2_CONFIG: cfg }, fetch: (u, o = {}) => fetch(u, { ...o, headers: { ...(o.headers || {}), 'User-Agent': UA } }), AbortController, setTimeout, clearTimeout, console, localStorage: { getItem: () => null, setItem: () => {} } };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(AQUI, '..', 'docs', 'vivo.js'), 'utf8'), ctx);
const V = ctx.window.V2Vivo;
const OUS_OFICIALES = (V.CFG.ous || '').replace(/[?&]include=[^&]*/, '').replace('{seccion}', '{spoid}') + (V.CFG.ous.includes('?') ? '&' : '?') + 'include=designations';

// ---------- CSV ----------
const parseCSV = (txt) => {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < txt.length; i++) {
    const c = txt[i];
    if (q) { if (c === '"') { if (txt[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && txt[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  const [cab, ...resto] = rows.filter((r) => r.length > 1 || r[0] !== '');
  return resto.map((r) => Object.fromEntries(cab.map((k, i) => [k, r[i] ?? ''])));
};
const celda = (v) => { const s = v == null ? '' : String(v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const escribir = (nombre, filas, cols) => {
  fs.writeFileSync(path.join(DEST, nombre), [cols.join(','), ...filas.map((r) => cols.map((c) => celda(r[c])).join(','))].join('\n') + '\n');
  console.log(`  ${nombre}: ${filas.length} filas`);
};
const leer = (nombre) => { const p = path.join(DEST, nombre); return fs.existsSync(p) ? parseCSV(fs.readFileSync(p, 'utf8')) : []; };

const getJSON = async (u, intentos = 4) => {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(u, { headers: { Accept: 'application/json', 'User-Agent': UA } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } catch (e) {
      if (i >= intentos) throw e;
      console.log(`  fallo (${e.message}); reintento en ${20 * i}s`);
      await new Promise((ok) => setTimeout(ok, 20000 * i));
    }
  }
};
const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  fs.mkdirSync(DEST, { recursive: true });
  const anterior = { unidades: leer('unidades.csv'), historico: leer('historico_unidad.csv'), destacados: leer('eventos_destacados.csv'), corte: leer('corte.csv') };

  console.log('1. Eventos y unidades de vTools (sección ' + V.CFG.seccion + ')');
  const r = await V.cargar(anterior, { forzar: true });
  if (r.origen !== 'vivo') throw new Error('no se pudo consultar vTools: ' + r.error);
  console.log(`  ${r.info.eventos} eventos en 24 meses, ${r.info.unidades} unidades`);
  const { unidades, historico, destacados, corte } = r.datos;

  console.log('2. Oficiales, una unidad a la vez');
  const activas = unidades.filter((u) => u.estado === 'Activa');
  let errores = 0;
  for (const [i, u] of activas.entries()) {
    try {
      const j = await getJSON(OUS_OFICIALES.replace('{spoid}', encodeURIComponent(u.spoid)));
      const d = (((j.data || [{}])[0] || {}).attributes || {}).designations || [];
      const n = d.map((x) => { const a = (x && (x.attributes || x)) || {}; const v = a.active_officer_count ?? a['active-officer-count'] ?? 0; return typeof v === 'number' ? v : 0; });
      u.cargos = String(n.length); u.cargos_cubiertos = String(n.filter((x) => x > 0).length); u.oficiales_activos = String(n.reduce((s, x) => s + x, 0));
    } catch (e) {
      errores++; console.log(`  sin oficiales para ${u.spoid}: ${e.message} (se conserva el dato anterior)`);
    }
    if ((i + 1) % 25 === 0 || i + 1 === activas.length) console.log(`  oficiales: ${i + 1}/${activas.length}`);
    await dormir(PAUSA_MS);
  }
  if (errores > activas.length / 2) throw new Error(`fallaron ${errores} de ${activas.length} consultas de oficiales`);

  console.log('3. Archivos del corte en ' + DEST);
  const COLS_U = ['spoid', 'unidad', 'tipo', 'estado', 'rama_spoid', 'rama', 'lugar', 'sociedad', 'sociedad_nombre', 'grupo', 'eventos', 'reportados', 'con_asistencia', 'asist_ieee', 'asist_invitados', 'asistentes', 'virtuales', 'meses_activos', 'ultimo_evento', 'cargos', 'cargos_cubiertos', 'oficiales_activos', 'eventos_ant', 'reportados_ant', 'asistentes_ant', 'ultimo_evento_ant'];
  unidades.sort((a, b) => (+b.eventos - +a.eventos) || a.unidad.localeCompare(b.unidad));
  escribir('unidades.csv', unidades, COLS_U);
  escribir('historico_unidad.csv', historico, ['spoid', 'mes', 'eventos', 'reportados', 'asistentes']);
  escribir('eventos_destacados.csv', destacados, ['tipo', 'rol', 'spoid', 'fecha', 'titulo', 'asistentes', 'asist_ieee', 'asist_invitados', 'reportado', 'virtual', 'categoria', 'url']);
  escribir('corte.csv', corte, ['fecha_corte', 'hora_corte', 'periodo_desde', 'periodo_hasta', 'generado_utc']);
  const sinSoc = unidades.filter((u) => u.tipo.startsWith('Capítulo') && !u.sociedad).map((u) => u.unidad);
  if (sinSoc.length) console.log('SOCIEDADES SIN CLASIFICAR (agrégalas a SOC en docs/vivo.js):', sinSoc.join('; '));
  console.log(`Listo: corte del ${corte[0].fecha_corte}, ${unidades.reduce((s, u) => s + +u.eventos, 0)} eventos en 12 meses, ${errores} unidades sin oficiales nuevos.`);
}
main().catch((e) => { console.error('ERROR:', e.message); process.exit(1); });
