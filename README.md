# Mis Finanzas

Gestor personal de cuentas, divisiones de dinero, presupuestos y salario. Web app en español, sin build ni npm, pensada para instalarse como PWA en el móvil. Todos los datos se guardan solo en el propio dispositivo (`localStorage`); la app no tiene backend ni hace peticiones de red.

Ver `planificacion-app-finanzas.md` para el diseño completo y la hoja de ruta.

## Desarrollo local

La app usa módulos ES (`import`/`export`), que los navegadores bloquean si abres `index.html` con doble clic (protocolo `file://`). Hay que servirla por HTTP:

```bash
python3 -m http.server 8000
# y abres http://localhost:8000
```

No hace falta instalar nada más: sin `npm`, sin `node_modules`, sin paso de compilación.

## Estructura

```
index.html, manifest.json, styles.css   → shell de la app y PWA
sw.js                                   → service worker (caché para uso sin conexión)
vendor/chart.umd.min.js                 → Chart.js guardado en local
src/main.js                             → arranque y navegación
src/store/                              → localStorage, estado en memoria, backup
src/domain/                             → cuentas, divisiones, movimientos, traspasos,
                                           presupuestos, interés, salario y motor fiscal
src/ui/                                 → las cinco pantallas y componentes reutilizables
src/util/                               → fechas y generación de ids
```

## Uso sin conexión

`sw.js` cachea el shell de la app (HTML, CSS, todos los módulos de `src/` y Chart.js) para
que cargue al instante y funcione sin internet. Si cambias cualquiera de esos archivos,
sube `APP_VERSION` en `src/version.js` (es la única fuente de la versión: el service worker
la usa para nombrar su caché y la cabecera la muestra junto al nombre). Si no lo haces, los
usuarios que ya tengan la app instalada seguirán viendo la versión cacheada antigua.
