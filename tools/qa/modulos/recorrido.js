'use strict';
/* =========================================================
   Módulo «recorrido»: el recorrido de cámara por la pista (sticky,
   js/movimiento/recorrido.js) con GPU real, con la memoria de GPU normal
   y con la «justa» del módulo hero (misma fórmula, memoriaJusta).
   En cada parada del recorrido (8 progresos, ida y vuelta):
     · la escena viva (.recorrido-vivo) y el lienzo con la caja de la escena;
     · ningún bloque negro en la escena (la escena de día no tiene negro:
       un negro absoluto son teselas sin pintar) y nunca un lienzo liso;
     · la escena sticky dentro de la ventana (no se va con el scroll);
     · sin errores de página.
   ========================================================= */
const { leerPng, pixel } = require('../lib/png');
const E = require('../lib/hero-escenarios');

const NEGRO = 18;          /* suma R+G+B de «negro» (como en lib/hero.js) */
const MIN_PUNTOS = 3;      /* un punto suelto es suavizado; una tesela perdida da decenas */
const PROGRESOS = [0, 0.12, 0.25, 0.4, 0.55, 0.7, 0.85, 1, 0.5, 0.05];
const DISPOSITIVOS = ['e1440', 'e1920d2', 'm390'];

async function ejecutar(entorno, esc, d) {
  const disp = E.DISPOSITIVOS[d];
  const justa = esc === 'gpu-justa';
  const mb = E.memoriaJusta(disp);
  const nav = await entorno.lanzar(justa ? 'recorrido-justa-' + mb + '-' + d : 'gpu', justa ? E.LANZAR.justa(mb) : E.LANZAR.gpu);
  const ctx = await nav.newContext({ viewport: { width: disp.ancho, height: disp.alto }, deviceScaleFactor: disp.dpr, isMobile: disp.movil, hasTouch: disp.movil, locale: 'es-ES', serviceWorkers: 'block' });
  const p = await ctx.newPage();
  const errores = []; p.on('pageerror', e => errores.push(e.message));
  const f = [];
  const fallo = (clave, detalle) => f.push({ tipo: 'recorrido', clave, detalle });
  try {
    await p.goto(entorno.base + '/pizarra', { waitUntil: 'load' });
    await p.waitForTimeout(1200);
    const caja = await p.evaluate(() => { const r = document.querySelector('.recorrido').getBoundingClientRect(); return { top: r.top + scrollY, h: r.height, vh: innerHeight, mov: document.documentElement.classList.contains('mov') }; });
    if (!caja.mov || caja.h < caja.vh * 3) { fallo('el recorrido no tiene su tramo de scroll', JSON.stringify(caja)); return f; }
    await p.evaluate(y => scrollTo(0, y), Math.max(0, Math.round(caja.top - caja.vh)));
    const vivo = await p.waitForFunction(() => document.querySelector('.recorrido').classList.contains('recorrido-vivo'), null, { timeout: 15000 }).then(() => true, () => false);
    if (!vivo) { fallo('la escena del recorrido no llega', 'sin .recorrido-vivo en 15 s'); return f; }
    for (const t of PROGRESOS) {
      await p.evaluate(y => scrollTo(0, y), Math.round(caja.top + t * (caja.h - caja.vh)));
      await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      await p.waitForTimeout(450);
      const m = await p.evaluate(() => {
        const esc = document.querySelector('.recorrido-escena').getBoundingClientRect();
        const lz = document.querySelector('.recorrido canvas');
        const l = lz ? lz.getBoundingClientRect() : null;
        let perdido = null; try { const gl = lz && lz.getContext('webgl2'); perdido = gl ? gl.isContextLost() : null; } catch (e) { perdido = 'error'; }
        return { esc: { x: esc.left, y: esc.top, w: esc.width, h: esc.height }, lz: l && { x: l.left, y: l.top, w: l.width, h: l.height, op: parseFloat(getComputedStyle(lz).opacity) }, perdido, vh: innerHeight, cab: document.querySelector('.cabecera').getBoundingClientRect().bottom };
      });
      const et = 'al ' + Math.round(t * 100) + ' %';
      if (!m.lz) { fallo(et + ': sin lienzo', ''); continue; }
      if (m.perdido === true) fallo(et + ': contexto WebGL perdido con el lienzo a la vista', '');
      if (Math.abs(m.lz.w - m.esc.w) > 1 || Math.abs(m.lz.h - m.esc.h) > 1) fallo(et + ': lienzo con otra caja que la escena', `${Math.round(m.lz.w)}×${Math.round(m.lz.h)} frente a ${Math.round(m.esc.w)}×${Math.round(m.esc.h)}`);
      if (m.esc.y > m.cab + 1 || m.esc.y + m.esc.h < m.vh - 1) fallo(et + ': la escena no está fija en la ventana', `arriba ${Math.round(m.esc.y)} (cabecera ${Math.round(m.cab)}), abajo ${Math.round(m.esc.y + m.esc.h)} (ventana ${m.vh})`);
      const img = leerPng(await p.screenshot());
      const k = disp.dpr;
      const negros = [], vistos = new Set(); let n = 0;
      const y0 = Math.max(m.esc.y, m.cab) + 6, y1 = Math.min(m.esc.y + m.esc.h, m.vh) - 6;
      for (let y = y0; y < y1; y += 24) for (let x = m.esc.x + 6; x < m.esc.x + m.esc.w - 6; x += 24) {
        const [r, g, b] = pixel(img, x * k, y * k); n++;
        vistos.add((r >> 3) + ',' + (g >> 3) + ',' + (b >> 3));
        if (r + g + b <= NEGRO) negros.push(Math.round(x) + ',' + Math.round(y));
      }
      if (negros.length >= MIN_PUNTOS) fallo(et + ': negro en la escena (teselas sin pintar)', `${negros.length}/${n} puntos; p. ej. ${negros.slice(0, 4).join(' · ')}`);
      if (vistos.size < 4) fallo(et + ': escena lisa (el lienzo no pinta)', `${vistos.size} colores en ${n} puntos`);
    }
  } finally {
    errores.forEach(t => f.push({ tipo: 'error-de-pagina', clave: t.slice(0, 160), detalle: '' }));
    await ctx.close().catch(() => {});
    if (justa) await nav.close().catch(() => {});
  }
  return f;
}

function casos() {
  const lista = [];
  for (const esc of ['gpu', 'gpu-justa']) for (const d of DISPOSITIVOS) {
    lista.push({ id: 'recorrido · ' + esc + ' · ' + d, pagina: 'pizarra', rapido: esc === 'gpu-justa' && d === 'e1440', limiteMs: 120000, ejecutar: entorno => ejecutar(entorno, esc, d) });
  }
  return lista;
}

module.exports = { nombre: 'recorrido', descripcion: 'recorrido de cámara por la pista (sticky) con GPU real y memoria de GPU justa', casos };
