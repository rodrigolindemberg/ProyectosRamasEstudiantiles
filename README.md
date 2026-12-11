# Dashboard de actividad vTools · IEEE Sección Perú (versión 2, con datos en vivo)

Todo está hecho en JavaScript: la página corre en el navegador y el corte mensual corre con Node.js en GitHub Actions.
No hay servidor, base de datos, Python ni dependencias que instalar.

Cada vez que alguien  abre la página, el dashboard consulta vTools y se actualiza solo.

## Cómo obtiene los datos

| Dato | De dónde sale | Cuándo |
|---|---|---|
| Eventos, asistentes y reportes (24 meses) | Feed público de eventos de la Sección en vTools | Al abrir la página |
| Unidades y la rama a la que pertenecen | API pública de unidades de vTools | Al abrir la página |
| Oficiales activos de cada unidad | Corte guardado (`docs/datos/unidades.csv`) | Una vez al mes, con GitHub Actions |
| Meses de hace más de 2 años | Corte guardado (`docs/datos/historico_unidad.csv`) | Una vez al mes |

- **Caché:** cada navegador guarda la última consulta por 6 horas. Así no se consulta a vTools en cada recarga.
  El botón **Actualizar ahora** de arriba fuerza una consulta nueva.
- **Respaldo:** si vTools no responde (sin conexión, mantenimiento o porque no permite consultas desde otra
  página), el dashboard muestra el último corte guardado y lo dice en la línea de arriba.
- **Oficiales:** vTools pidió consultarlos una unidad a la vez y no más de una vez al mes (unos 30 minutos para
  ~280 unidades), por eso no se consultan al abrir la página.

## Archivos

| Archivo | Qué hace |
|---|---|
| `docs/index.html` | La página: carga el dashboard, el corte guardado y luego los datos en vivo |
| `docs/vivo.js` | Consulta vTools y arma las tablas. La usan la página y el corte mensual |
| `docs/runtime.js` | Motor del dashboard fuera de Claude |
| `docs/dashboard.html`, `calc.js`, `ui.js` | El dashboard (idéntico al de Claude) |
| `docs/datos/` | Corte guardado: oficiales, historial y respaldo |
| `scripts/corte.mjs` | Corte mensual (Node.js 20): usa `docs/vivo.js` y además consulta los oficiales, una unidad a la vez |
| `.github/workflows/actualizar.yml` | Corre el corte el día 1 de cada mes |

## Publicarlo (GitHub Pages)

1. Crea un repositorio público y sube todo el contenido de esta carpeta (incluida `.github`).
2. **Settings → Actions → General → Workflow permissions → Read and write permissions**.
3. **Settings → Pages → Deploy from a branch → main / docs**.
4. Abre el enlace que da GitHub. Si la línea de arriba dice "Datos de vTools al…", la consulta en vivo funciona.
   Si dice "No se pudo consultar vTools", revisa el punto siguiente.

### Si vTools no permite la consulta desde la página

Los navegadores solo dejan que una página consulte otro sitio si ese sitio lo autoriza (CORS). Si vTools no lo
autoriza, el dashboard seguirá mostrando el corte mensual. Hay dos salidas:
- Pedir al equipo de vTools que habilite el acceso desde el dominio del dashboard (por ejemplo `*.github.io`).
- Correr el corte con más frecuencia en GitHub Actions (cambiando el `cron`), coordinándolo con vTools.

## Probarlo en tu computadora

- La página: en la carpeta `docs/`, `npx serve` (o cualquier servidor estático) y abre el enlace que muestra.
- El corte mensual: `node scripts/corte.mjs docs/datos` (necesita Node.js 20 o superior).

## Otra sección

En `docs/index.html` cambia `seccion` (código vTools) y `utcOffsetHoras` en `V2_CONFIG`; la página y el corte mensual
leen esa misma configuración. Reemplaza `docs/datos/ubicaciones.csv` y `departamentos.json`, y borra los otros CSV de
`docs/datos/` antes del primer corte. Si el corte avisa "sociedades sin clasificar", agrégalas a `SOC` en `docs/vivo.js`.
