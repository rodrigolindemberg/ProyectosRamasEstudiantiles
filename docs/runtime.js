// Motor mínimo para publicar el dashboard fuera de Claude (GitHub Pages u otro hosting estático).
// Ofrece la misma interfaz `dash` que usan calc.js y ui.js: datos, cálculos, dibujos, filtros y enlaces.
(() => {
  const sources = {}; // id -> {status, data}
  const calcs = {}; // id -> {inputs, fn}
  const cache = {};
  const draws = {};
  const params = {};
  let defaults = {};

  const visible = (el) => !el.closest('[hidden]');
  const runDraw = (name) => {
    const fn = draws[name]; if (!fn) return;
    document.querySelectorAll(`[data-draw="${name}"]`).forEach((el) => {
      if (!visible(el)) return;
      try { fn(el); } catch (e) { console.error('[dashboard] dibujo ' + name, e); }
    });
  };
  const redrawAll = () => Object.keys(draws).forEach(runDraw);
  const clearCalcs = () => Object.keys(cache).forEach((k) => delete cache[k]);

  window.dash = {
    colors: ['var(--v2-serie-0)', 'var(--v2-serie-1)', 'var(--v2-serie-2)', 'var(--v2-serie-3)'],
    params: () => ({ ...defaults, ...params }),
    setParams: (p) => { Object.assign(params, p); clearCalcs(); redrawAll(); },
    resetParams: () => { Object.keys(params).forEach((k) => delete params[k]); clearCalcs(); redrawAll(); },
    setLink: (name) => { try { history.replaceState(null, '', '#' + name); } catch (e) { /* sin historial */ } },
    onData: (fn) => fn(),
    refresh: () => {},
    calc: (id, o) => { calcs[id] = o; },
    data: (id) => {
      if (sources[id]) return sources[id];
      const c = calcs[id];
      if (!c) return { status: 'missing', data: [] };
      const ins = c.inputs.map((i) => dash.data(i));
      const bad = ins.find((d) => d.status !== 'ok');
      if (bad) return { status: bad.status === 'error' ? 'error' : 'loading', data: null };
      if (!(id in cache)) {
        try { cache[id] = { status: 'ok', data: c.fn(...ins.map((d) => d.data)) }; } catch (e) { console.error('[dashboard] cálculo ' + id, e); cache[id] = { status: 'error', data: null, message: String(e) }; }
      }
      return cache[id];
    },
    draw: (name, fn) => { if (fn) draws[name] = fn; else runDraw(name); },
  };

  // para la página anfitriona
  window.dashHost = {
    setDefaults: (d) => { defaults = { ...d }; },
    setSource: (id, data, status = 'ok') => { sources[id] = { status, data }; },
    setLoading: (ids) => ids.forEach((id) => { sources[id] = { status: 'loading', data: [] }; }),
    update: () => { clearCalcs(); redrawAll(); },
    redrawAll,
  };
  // una sección que se muestra dibuja lo que tiene adentro; un cambio de ancho vuelve a dibujar
  new MutationObserver((ms) => { if (ms.some((m) => m.attributeName === 'hidden')) redrawAll(); })
    .observe(document.documentElement, { attributes: true, subtree: true, attributeFilter: ['hidden'] });
  let w = window.innerWidth, t = null;
  window.addEventListener('resize', () => { if (Math.abs(window.innerWidth - w) < 8) return; w = window.innerWidth; clearTimeout(t); t = setTimeout(redrawAll, 150); });
})();
