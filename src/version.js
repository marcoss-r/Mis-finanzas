// Versión de la app. Es la ÚNICA fuente: la usa el service worker (sw.js, con importScripts)
// para nombrar su caché y la cabecera para mostrarla. Súbela cada vez que cambies cualquier
// archivo de la app para que los móviles descarguen la versión nueva.
self.APP_VERSION = 'v11';
