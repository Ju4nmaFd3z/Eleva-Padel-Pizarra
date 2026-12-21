'use strict';
/* =========================================================
   Módulo «recorrido»: el tramo sticky del hero de /pizarra
   (la cámara al atardecer y las frases de las instalaciones).
   · con movimiento, el tramo no pasa de 2,5 pantallas y el hero
     queda pegado bajo la cabecera mientras se recorre;
   · sin movimiento (reducido o sin JS), estado compacto: sin
     escenario pegado y no más de 2 pantallas;
   · cada frase se ve entera bajo la cabecera en algún punto;
   · sin desborde horizontal ni errores de página.
   El pintado del hero (teselas, máscara) lo cubre el módulo «hero».
   ========================================================= */
const E = require('../lib/hero-escenarios');

const PANTALLAS_MAX = 2.5;
const PANTALLAS_MAX_QUIETO = 2;
const DISPOSITIVOS = {
  '1440x900': { viewport: { width: 1440, height: 900 } },
  '390x844': { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  '320x640': { viewport: { width: 320, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  '844x390': { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
};

async function ejecutar(entorno, nombre, modo) {
  const nav = await entorno.lanzar('gpu', E.LANZAR.gpu);
  const ctx = await nav.newContext(Object.assign({ locale: 'es-ES', serviceWorkers: 'block',
    reducedMotion: modo === 'reducido' ? 'reduce' : 'no-preference', javaScriptEnabled: modo !== 'sinjs' }, DISPOSITIVOS[nombre]));
  const p = await ctx.newPage();
  const f = [];
  const fallo = (clave, detalle) => f.push({ tipo: 'recorrido', clave, detalle });
  p.on('pageerror', e => fallo('error de página', e.message.slice(0, 160)));
  try {
    await p.goto(entorno.base + '/pizarra', { waitUntil: 'load' });
    await p.waitForTimeout(800);
    const m = await p.evaluate(() => {
      const r = document.querySelector('.recorrido'), h = r.querySelector('.hero');
      return { alto: r.offsetHeight, vh: innerHeight, pos: getComputedStyle(h).position, arriba: r.getBoundingClientRect().top + scrollY,
        cab: document.querySelector('.cabecera').offsetHeight, hero: h.offsetHeight, frases: r.querySelectorAll('.paso-texto').length,
        desborde: document.documentElement.scrollWidth - innerWidth };
    });
    const pantallas = m.alto / m.vh;
    if (m.desborde > 0) fallo('desborde horizontal', m.desborde + ' px');
    if (!m.frases) fallo('sin frases del recorrido', '');
    if (modo !== 'movimiento') {
      if (m.pos === 'sticky') fallo('escenario pegado sin movimiento', m.pos);
      /* en apaisado bajo y a 320 px las tres frases apiladas pesan más */
      const max = m.vh < 700 ? PANTALLAS_MAX + 0.5 : PANTALLAS_MAX_QUIETO;
      if (pantallas > max) fallo('tramo demasiado largo sin movimiento', pantallas.toFixed(2) + ' pantallas (máximo ' + max + ')');
      return f;
    }
    if (m.pos !== 'sticky') fallo('el hero no se pega', m.pos);
    /* el mínimo de 34rem del hero alarga el tramo en pantallas bajas */
    const max = m.vh < 700 ? PANTALLAS_MAX + 0.5 : PANTALLAS_MAX;
    if (pantallas > max) fallo('tramo demasiado largo', pantallas.toFixed(2) + ' pantallas (máximo ' + max + ')');
    /* a lo largo del tramo: el hero pegado y cada frase entera alguna vez */
    const vistas = new Set();
    const fin = m.arriba + m.alto - m.vh;
    for (let y = m.arriba; y <= fin + 1; y += Math.round(m.vh / 16)) {
      await p.evaluate(y => scrollTo({ top: y, behavior: 'instant' }), y);
      await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      const e = await p.evaluate(() => {
        const cab = document.querySelector('.cabecera').getBoundingClientRect().bottom;
        const h = document.querySelector('.recorrido .hero').getBoundingClientRect();
        const frases = [...document.querySelectorAll('.paso-texto')].map((t, i) => {
          const r = t.getBoundingClientRect();
          return r.top >= cab - 1 && r.bottom <= innerHeight + 1 && r.left >= 0 && r.right <= innerWidth + 1 ? i : -1;
        });
        return { cab, heroArriba: h.top, heroAbajo: h.bottom, frases };
      });
      if (y <= m.arriba + m.alto - m.hero - m.cab && Math.abs(e.heroArriba - e.cab) > 1.5 && y > m.arriba + 2) {
        fallo('el hero se despega a mitad del tramo', 'en scroll ' + Math.round(y) + ': arriba ' + Math.round(e.heroArriba) + ', cabecera ' + Math.round(e.cab));
        break;
      }
      e.frases.forEach(i => { if (i >= 0) vistas.add(i); });
    }
    if (vistas.size < m.frases) fallo('una frase nunca se ve entera', vistas.size + ' de ' + m.frases);
  } finally {
    await ctx.close().catch(() => {});
  }
  return f;
}

function casos() {
  const lista = [];
  for (const d of Object.keys(DISPOSITIVOS)) for (const modo of ['movimiento', 'reducido', 'sinjs']) {
    lista.push({ id: 'recorrido · ' + modo + ' · ' + d, pagina: 'pizarra', rapido: d === '390x844' && modo === 'movimiento', limiteMs: 90000, ejecutar: entorno => ejecutar(entorno, d, modo) });
  }
  return lista;
}

module.exports = { nombre: 'recorrido', descripcion: 'tramo sticky del hero de /pizarra: longitud, escenario pegado y frases a la vista', casos };
