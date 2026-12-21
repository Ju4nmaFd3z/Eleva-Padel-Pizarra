/* =========================================================
   Nitidez del logo en las animaciones ligadas al scroll
   ---------------------------------------------------------
   Lo que se ve en pantalla durante el scroll no es lo que da
   page.screenshot: la captura pide un fotograma nuevo y el
   compositor vuelve a rasterizar todo a su escala, así que una
   capa pixelada sale nítida en la captura. Por eso:
   · grabar(): fotogramas reales del compositor (CDP
     Page.startScreencast, PNG, con el scrollY de cada uno)
     mientras la rueda baja por el hero en pasos de un fotograma;
   · para cada fotograma clave, la referencia es page.screenshot
     de la misma zona con el mismo scrollY, ya en reposo: el
     mismo dibujo, rasterizado a su tamaño (nítido);
   · anchoBorde(): ancho medio de cada borde, fila a fila: en
     cada fila, cada paso del fondo al relleno (o al revés) cuenta
     los píxeles intermedios (luminancia entre el 10 % y el 90 %
     del contraste de la referencia). Se compara el del fotograma
     con el de la referencia: como el logo crece sin deformarse,
     las pendientes de sus bordes son las mismas a cualquier
     escala, así que la razón no depende de la posición ni del
     tamaño exactos (el fotograma puede ir un paso por detrás
     del scroll). Nítido ≈ 1; un mapa de bits estirado ×s, ≈ s.
   ========================================================= */
'use strict';
const { leerPng } = require('./png');

const lum = (img, i) => img.datos[i] * 0.299 + img.datos[i + 1] * 0.587 + img.datos[i + 2] * 0.114;

/* Extremos de luminancia de una imagen (o de un rectángulo, en px físicos) */
function extremos(img, r) {
  let mn = 255, mx = 0;
  for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
    const l = lum(img, (y * img.ancho + x) * img.canales);
    if (l < mn) mn = l; if (l > mx) mx = l;
  }
  return [mn, mx];
}
/* Pasos fondo ↔ relleno por filas: { pasos, intermedios }. Un tramo de
   intermedios que toca el borde del recorte o no une fondo con relleno no
   cuenta (no es un borde entero). */
function bordes(img, r, f, c) {
  const lo = f + 0.1 * (c - f), hi = f + 0.9 * (c - f);
  let pasos = 0, intermedios = 0;
  for (let y = r.y; y < r.y + r.h; y++) {
    let antes = null, medio = 0;
    for (let x = r.x; x < r.x + r.w; x++) {
      const l = lum(img, (y * img.ancho + x) * img.canales);
      const k = l <= lo ? 0 : (l >= hi ? 1 : -1);
      if (k === -1) { medio++; continue; }
      if (antes !== null && antes !== k) { pasos++; intermedios += medio; }
      antes = k; medio = 0;
    }
  }
  return { pasos, intermedios };
}

/* fotograma: PNG de la pantalla entera; ref: PNG de page.screenshot({ clip }).
   clip en px CSS; dpr: px físicos por px CSS del fotograma. */
function anchoBorde(fotograma, ref, clip, dpr) {
  const a = leerPng(fotograma), b = leerPng(ref);
  const ra = { x: Math.round(clip.x * dpr), y: Math.round(clip.y * dpr), w: b.ancho, h: b.alto };
  if (ra.x + ra.w > a.ancho || ra.y + ra.h > a.alto) return { error: 'zona fuera del fotograma' };
  const rb = { x: 0, y: 0, w: b.ancho, h: b.alto };
  const [f, c] = extremos(b, rb);
  if (c - f < 40) return { error: 'sin borde que medir (contraste ' + Math.round(c - f) + ')' };
  const ba = bordes(a, ra, f, c), bb = bordes(b, rb, f, c);
  if (bb.pasos < 20 || ba.pasos < 20) return { error: 'sin borde que medir (' + Math.min(ba.pasos, bb.pasos) + ' pasos)' };
  /* +1: el ancho de un borde nítido va de 0 a 1 intermedios por fila; sin él,
     la razón de dos bordes nítidos sería ruido de 0,3 frente a 0,6 */
  const anchoA = ba.intermedios / ba.pasos + 1, anchoB = bb.intermedios / bb.pasos + 1;
  return { razon: anchoA / anchoB, fotograma: anchoA, referencia: anchoB };
}

/* Graba la pantalla mientras la rueda baja `distancia` px (pasos de `paso` px,
   uno por fotograma). Devuelve [{ png, scrollY }]. */
async function grabar(p, distancia, paso = 12) {
  const cdp = await p.context().newCDPSession(p);
  const fotos = [];
  cdp.on('Page.screencastFrame', f => {
    fotos.push({ png: Buffer.from(f.data, 'base64'), scrollY: f.metadata.scrollOffsetY });
    cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'png', everyNthFrame: 1 });
  for (let y = 0; y < distancia; y += paso) {
    await p.mouse.wheel(0, paso);
    await p.evaluate(() => new Promise(r => requestAnimationFrame(r)));
  }
  await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  await cdp.send('Page.stopScreencast');
  await cdp.detach().catch(() => {});
  return fotos;
}

/* Lleva la página a scrollY y espera al reposo (sin .en-movimiento: las capas
   pedidas con will-change ya se han soltado) */
async function reposar(p, y) {
  await p.evaluate(y => window.scrollTo({ top: y, behavior: 'instant' }), y);
  /* scroll.js aplica el progreso (y pide las capas) en el siguiente fotograma */
  await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  await p.waitForFunction(() => !document.querySelector('.en-movimiento'), null, { timeout: 5000 });
  await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
}

module.exports = { anchoBorde, grabar, reposar };
