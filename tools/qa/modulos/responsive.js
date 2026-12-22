/* =========================================================
   Módulo «responsive»
   ---------------------------------------------------------
   Cada caso abre una página en un tamaño, idioma y modo, la
   recorre entera pantalla a pantalla y en cada parada revisa
   (lib/en-pagina.js): desborde horizontal, contenido fuera de
   la vista, texto cortado, objetivos < 44 px y campos < 16 px.
   Además: titular dentro de la primera
   pantalla, cabecera sin solapes ni segunda línea, regla del
   nombre del club (< 408 px oculto, con y sin JS), menú y
   selector de idioma abiertos, idioma aplicado, y el registro
   de la página (consola, errores, peticiones, CSP, terceros).
   Y el CLS de la carga con las fuentes tarde (casoCls).
   ========================================================= */
'use strict';
const { VISTAS, vista, PAGINAS } = require('../lib/vistas');
const { abrir, estabilizar, recorrer, problemasDeRegistro, agrupar } = require('../lib/pagina');
const { revisarVista, revisarCabecera, revisarRetirados } = require('../lib/en-pagina');
const { leerPng } = require('../lib/png');

/* Objetivos: 44 px en táctil (regla del proyecto); con ratón, 24 px con la
   excepción de espaciado de WCAG 2.5.8 */
const objetivos = (v, modo) => Object.assign(v.movil ? { minObjetivo: 44, espaciado: false } : { minObjetivo: 24, espaciado: true }, { anchoVista: v.ancho, sinJs: modo === 'sinjs' });

/* Tamaños con cobertura extra (idiomas y modos) */
/* 1024-1180: tramo justo de la cabecera de escritorio (menú en línea con
   «Colaborar» y el nombre del club): se prueba en los tres idiomas */
const EXTRA_IDIOMAS = ['320x640', '390x844', '1024x768', '1100x800', '1180x800', '1440x900'];
const EXTRA_MODOS = ['390x844', '1440x900'];
const SINJS_ESTRECHAS = ['320x640', '414x896', 'zoom200'];
const RAPIDAS = ['320x640', '390x844', '844x390-apaisado', '1440x900', 'zoom200'];

async function revisarDesplegables(p, pag, v) {
  const prob = [];
  /* Menú móvil abierto */
  const hayMenu = await p.evaluate(() => { const b = document.querySelector('.menu-boton'); return !!b && b.getBoundingClientRect().width > 0; });
  if (hayMenu) {
    await p.click('.menu-boton');
    await estabilizar(p);
    const abierto = await p.evaluate(() => document.querySelector('.menu-boton').getAttribute('aria-expanded'));
    if (abierto !== 'true') prob.push({ tipo: 'menu', clave: 'no se abre con un clic', detalle: 'aria-expanded=' + abierto });
    for (const x of await p.evaluate(revisarVista, objetivos(v, 'normal'))) prob.push(Object.assign(x, { tipo: x.tipo + ' (menú abierto)' }));
    for (const x of await p.evaluate(revisarCabecera, { reglaNombre: !!pag.reglaNombre, anchoVista: v.ancho })) prob.push(Object.assign(x, { tipo: x.tipo + ' (menú abierto)' }));
    await p.click('.menu-boton');
    await estabilizar(p);
  }
  /* Selector de idioma abierto */
  const haySelector = await p.evaluate(() => { const b = document.querySelector('.idioma-boton'); return !!b && b.getBoundingClientRect().width > 0; });
  if (haySelector) {
    await p.click('.idioma-boton');
    await estabilizar(p);
    for (const x of await p.evaluate(revisarVista, objetivos(v, 'normal'))) prob.push(Object.assign(x, { tipo: x.tipo + ' (idiomas abiertos)' }));
    await p.keyboard.press('Escape');
    await estabilizar(p);
  }
  return prob;
}

function caso(v, pag, lang, modo, rapido) {
  const id = ['responsive', pag.nombre, v.nombre, lang, modo].join(' · ');
  return {
    id,
    pagina: pag.nombre,
    rapido,
    async ejecutar(entorno) {
      const base = pag.mantenimiento ? entorno.baseMantenimiento : entorno.base;
      const { ctx, p, registro } = await abrir(entorno.navegador, { vista: v, modo, lang: lang === 'es' ? null : lang, base });
      try {
        const prob = [];
        await p.goto(base + pag.ruta, { waitUntil: 'load' });
        const pendientes = await estabilizar(p);
        if (pendientes) prob.push({ tipo: 'animacion-sin-fin', clave: pendientes.join(', '), detalle: 'siguen en marcha a los 6 s de cargar' });
        if (pag.idiomas && modo !== 'sinjs') {
          const l = await p.evaluate(() => document.documentElement.lang);
          if (l !== lang) prob.push({ tipo: 'idioma', clave: 'lang=' + l, detalle: 'se esperaba ' + lang });
        }
        /* Sin desplazar nada, el titular de `/` y de /pizarra cabe entero bajo
           la cabecera (en apaisado quedaba fuera). Sin JS el menú va desplegado. */
        if (pag.cabecera && modo !== 'sinjs') {
          const t = await p.evaluate(() => {
            const r = document.querySelector('h1').getBoundingClientRect();
            return { arriba: Math.round(r.top), abajo: Math.round(r.bottom), alto: innerHeight, cab: Math.round(document.querySelector('.cabecera').getBoundingClientRect().bottom) };
          });
          if (t.abajo > t.alto + 1 || t.arriba < t.cab - 1) prob.push({ tipo: 'titular', clave: 'fuera de la primera pantalla', detalle: 'de ' + t.arriba + ' a ' + t.abajo + ' px (visible de ' + t.cab + ' a ' + t.alto + ')' });
        }
        if (pag.cabecera) prob.push(...await p.evaluate(revisarCabecera, { reglaNombre: !!pag.reglaNombre, anchoVista: v.ancho, sinJs: modo === 'sinjs' }));
        await recorrer(p, async () => { prob.push(...await p.evaluate(revisarVista, objetivos(v, modo))); });
        prob.push(...await p.evaluate(revisarRetirados, { sinJs: modo === 'sinjs' }));
        if (pag.cabecera && modo !== 'sinjs') {
          /* Si algo tapa el botón (p. ej. una cabecera solapada), el clic no llega:
             es un fallo más, sin perder los ya encontrados */
          try { prob.push(...await revisarDesplegables(p, pag, v)); } catch (e) {
            prob.push({ tipo: 'desplegables', clave: 'no se pueden abrir el menú o el selector de idioma', detalle: String(e.message).split('\n')[0] });
          }
        }
        prob.push(...await problemasDeRegistro(p, registro, { esperado: pag.estado }));
        const fallos = agrupar(prob);
        if (fallos.length) await entorno.capturar(p, id);
        return fallos;
      } finally {
        await ctx.close();
      }
    }
  };
}

/* CLS con las fuentes tarde: las tres Barlow se sirven 3 s después de
   pedirlas (peor caso de red; la precarga no basta si la red es lenta). Se
   suma cada layout-shift sin interacción reciente desde la carga hasta que
   las fuentes están puestas; falla con 0,1 o más (umbral «bueno» de Core Web
   Vitals). Así se vio el salto de la cabecera de /privacidad a 412 px. */
const CLS_VISTAS = ['320x640', '390x844', '414x896', '768x1024', '1440x900'];
const CLS_RETRASO_MS = 3000;
const CLS_UMBRAL = 0.1;

function casoCls(v, pag) {
  const id = ['responsive', pag.nombre, v.nombre, 'es', 'cls con fuentes tarde'].join(' · ');
  return {
    id,
    pagina: pag.nombre,
    rapido: false,
    async ejecutar(entorno) {
      const base = pag.mantenimiento ? entorno.baseMantenimiento : entorno.base;
      const { ctx, p, registro } = await abrir(entorno.navegador, { vista: v, modo: 'normal', base });
      try {
        let pedidas = 0, servidas = 0;
        await ctx.route(/\/assets\/fonts\/barlow[^/]*\.woff2/, async r => {
          pedidas++;
          await new Promise(z => setTimeout(z, CLS_RETRASO_MS));
          await r.continue();
          servidas++;
        });
        await ctx.addInitScript(() => {
          window.__qaCls = [];
          new PerformanceObserver(l => {
            for (const e of l.getEntries()) if (!e.hadRecentInput) window.__qaCls.push({ v: e.value, de: e.sources.map(s => s.node ? s.node.nodeName.toLowerCase() + (s.node.id ? '#' + s.node.id : '') + (typeof s.node.className === 'string' && s.node.className ? '.' + s.node.className.split(' ')[0] : '') : '?') });
          }).observe({ type: 'layout-shift', buffered: true });
        });
        await p.goto(base + pag.ruta, { waitUntil: 'load' });
        /* Espera por condición: todas las fuentes pedidas ya servidas y puestas */
        await p.waitForFunction(() => document.fonts.status === 'loaded', null, { timeout: 15000 });
        for (let i = 0; i < 300 && (pedidas === 0 || servidas < pedidas); i++) await p.waitForTimeout(20);
        await p.evaluate(() => document.fonts.ready);
        await estabilizar(p);
        const prob = [];
        if (!pedidas) prob.push({ tipo: 'cls', clave: 'no se ha pedido ninguna fuente Barlow', detalle: 'la prueba no ejerce nada' });
        const r = await p.evaluate(() => ({ total: window.__qaCls.reduce((a, x) => a + x.v, 0), de: [...new Set(window.__qaCls.flatMap(x => x.de))].slice(0, 6) }));
        if (r.total >= CLS_UMBRAL) prob.push({ tipo: 'cls', clave: 'CLS ≥ ' + CLS_UMBRAL + ' con las fuentes ' + CLS_RETRASO_MS + ' ms tarde', detalle: r.total.toFixed(3) + ': ' + r.de.join(', ') });
        prob.push(...await problemasDeRegistro(p, registro, { esperado: pag.estado }));
        const fallos = agrupar(prob);
        if (fallos.length) await entorno.capturar(p, id);
        return fallos;
      } finally {
        await ctx.close();
      }
    }
  };
}

/* Con el scroll el logo dorado de / crece por detrás del titular: las letras
   tienen que seguir a 3:1 (texto grande) contra lo que las rodea. Por píxeles:
   la máscara de las letras sale de una captura con ellas en magenta; en la
   captura normal se mide el anillo de fondo a 2 px de cada letra. */
const LOGO_VISTAS = ['320x640', '390x844', '430x932', '768x1024', '844x390-apaisado', '1440x900'];
const lum = (r, g, b) => {
  const c = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  return 0.2126 * c(r) + 0.7152 * c(g) + 0.0722 * c(b);
};
const contraste = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/* Fracción del anillo que no llega a 3:1 */
function anilloBajo(normal, marcada, color) {
  const a = leerPng(normal), m = leerPng(marcada), w = a.ancho, h = a.alto;
  const letra = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const j = i * m.canales;
    if (m.datos[j] > 120 && m.datos[j + 1] < 90 && m.datos[j + 2] > 120) letra[i] = 1;
  }
  const cerca = (x, y, d) => {
    for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
      const X = x + dx, Y = y + dy;
      if (X >= 0 && Y >= 0 && X < w && Y < h && letra[Y * w + X]) return true;
    }
    return false;
  };
  const L = lum(...color);
  let n = 0, bajos = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (cerca(x, y, 1) || !cerca(x, y, 2)) continue;
    const j = (y * w + x) * a.canales;
    n++;
    if (contraste(L, lum(a.datos[j], a.datos[j + 1], a.datos[j + 2])) < 3) bajos++;
  }
  return n < 200 ? 0 : bajos / n;
}

function casoLogoTitular(v) {
  const id = ['responsive', 'marca', v.nombre, 'es', 'titular legible al bajar'].join(' · ');
  return {
    id,
    pagina: 'marca',
    rapido: v.nombre === '390x844',
    async ejecutar(entorno) {
      const { ctx, p, registro } = await abrir(entorno.navegador, { vista: Object.assign({}, v, { dpr: 1 }), modo: 'normal', base: entorno.base });
      try {
        const prob = [];
        await p.goto(entorno.base + '/', { waitUntil: 'load' });
        await estabilizar(p);
        const fotogramas = () => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
        for (let i = 0; i <= 10 && !prob.length; i++) {
          await p.evaluate(y => window.scrollTo({ top: y, behavior: 'instant' }), Math.round(i / 10 * 0.7 * v.alto));
          await fotogramas();
          await estabilizar(p);
          const lineas = await p.evaluate(() => {
            const cab = document.querySelector('.cabecera').getBoundingClientRect().bottom;
            return [...document.querySelectorAll('.marca-titulo .hero-linea')].map(l => {
              const g = document.createRange(); g.selectNodeContents(l);
              const t = g.getBoundingClientRect();
              const x = Math.max(0, Math.floor(t.left) - 4), y = Math.max(Math.ceil(cab), Math.floor(t.top));
              return { color: getComputedStyle(l).color.match(/\d+/g).slice(0, 3).map(Number),
                clip: { x, y, width: Math.min(innerWidth, Math.ceil(t.right) + 4) - x, height: Math.min(innerHeight, Math.ceil(t.bottom)) - y } };
            });
          });
          const pintar = c => p.evaluate(c => { for (const l of document.querySelectorAll('.marca-titulo .hero-linea')) l.style.color = c; }, c);
          for (let k = 0; k < lineas.length; k++) {
            const { clip, color } = lineas[k];
            if (clip.height < 20 || clip.width < 20) continue;
            const normal = await p.screenshot({ clip });
            await pintar('#ff00ff');
            await fotogramas();
            const marcada = await p.screenshot({ clip });
            await pintar('');
            await fotogramas();
            const bajo = anilloBajo(normal, marcada, color);
            if (bajo > 0.02) prob.push({ tipo: 'titular', clave: 'sin contraste al bajar (línea ' + (k + 1) + ')', detalle: 'progreso ' + (i / 10).toFixed(1) + ': ' + Math.round(bajo * 100) + ' % del contorno < 3:1' });
          }
        }
        prob.push(...await problemasDeRegistro(p, registro, { esperado: 200 }));
        const fallos = agrupar(prob);
        if (fallos.length) await entorno.capturar(p, id);
        return fallos;
      } finally {
        await ctx.close();
      }
    }
  };
}

function casos() {
  const lista = [];
  for (const v of VISTAS) for (const pag of PAGINAS) {
    lista.push(caso(v, pag, 'es', 'normal', RAPIDAS.includes(v.nombre)));
  }
  for (const n of EXTRA_IDIOMAS) for (const pag of PAGINAS.filter(x => x.idiomas)) for (const lang of ['en', 'nl']) {
    lista.push(caso(vista(n), pag, lang, 'normal', n === '390x844'));
  }
  for (const n of EXTRA_MODOS) {
    for (const pag of PAGINAS) {
      lista.push(caso(vista(n), pag, 'es', 'reducido', false));
      lista.push(caso(vista(n), pag, 'es', 'sinjs', n === '390x844'));
    }
    for (const pag of PAGINAS.filter(x => x.idiomas)) for (const lang of ['en', 'nl']) lista.push(caso(vista(n), pag, lang, 'reducido', false));
  }
  for (const n of SINJS_ESTRECHAS) for (const pag of PAGINAS.filter(x => x.cabecera)) {
    lista.push(caso(vista(n), pag, 'es', 'sinjs', n === '320x640'));
  }
  /* mantenimiento no usa fuentes web (system-ui): no hay nada que retrasar */
  for (const n of CLS_VISTAS) for (const pag of PAGINAS.filter(x => !x.mantenimiento)) lista.push(casoCls(vista(n), pag));
  for (const n of LOGO_VISTAS) lista.push(casoLogoTitular(vista(n)));
  return lista;
}

module.exports = {
  nombre: 'responsive',
  descripcion: 'tamaños, idiomas, sin JS, movimiento reducido y zoom 200 %: desbordes, cortes, objetivos, cabecera y registro',
  casos
};
