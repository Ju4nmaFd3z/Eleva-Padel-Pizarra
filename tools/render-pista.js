#!/usr/bin/env node
/* =========================================================
   IMÁGENES DE LA PISTA 3D (luz de tarde, propuesta A)
   ---------------------------------------------------------
   Renderiza con Playwright la misma escena de js/movimiento/pista.js
   (luz «tarde») y guarda:
   · imágenes de sección: encuadres de VISTAS, fondo transparente, WebP con
     alfa en assets/img/pista-tarde-<vista>-<ancho>.webp;
   · imagen fija del hero (progreso 0, LED encendidas, fondo tinta), la
     misma que pinta tres-d.js al empezar: assets/img/pista-tarde-h-<ancho>
     (.webp y .jpg) y pista-tarde-v-<ancho> (vertical).
   Si cambia la escena o un encuadre: volver a renderizar con un nombre
   nuevo (regla de imágenes reemplazadas). No hay codificador AVIF.
   Uso: node tools/render-pista.js [puerto]   (por defecto 3853)
   Usa el Playwright de tools/qa (npm ci dentro de tools/qa).
   ========================================================= */
'use strict';
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const { chromium } = require('./qa/node_modules/playwright');

const ROOT = path.resolve(__dirname, '..');
const PUERTO = Number(process.argv[2]) || 3853;
/* vista → [proporción ancho/alto, anchos] */
const SALIDAS = {
  general: [4 / 3, [720, 1280]],
  jugador: [16 / 9, [960, 1600]],
  red:     [4 / 3, [720, 1280]],
  fondo:   [4 / 3, [720, 1280]],
  alta:    [4 / 3, [720, 1280]],
  esquina: [4 / 3, [720, 1280]]
};
/* hero: nombre → [ancho, alto, orientación, formatos] */
const HERO = {
  'h-1920': [1920, 1080, 'horizontal', ['webp', 'jpeg']],
  'h-1280': [1280, 720, 'horizontal', ['webp']],
  'v-1000': [1000, 2000, 'vertical', ['webp', 'jpeg']],
  'v-600':  [600, 1200, 'vertical', ['webp']]
};
const CALIDAD = 0.86;

function guardar(dataUrl, nombre) {
  const buf = Buffer.from(dataUrl.split(',')[1], 'base64');
  const f = path.join(ROOT, 'assets', 'img', nombre);
  fs.writeFileSync(f + '.tmp', buf);
  fs.renameSync(f + '.tmp', f);
  console.log(`✓ ${path.relative(ROOT, f)} ${(buf.length / 1024).toFixed(1)} KB`);
}

(async () => {
  const srv = spawn(process.execPath, [path.join(__dirname, 'servidor-local.js'), String(PUERTO)], { stdio: 'ignore' });
  try {
    for (let i = 0; i < 50; i++) {
      try { await fetch(`http://localhost:${PUERTO}/`); break; } catch (e) { await new Promise(r => setTimeout(r, 100)); }
    }
    const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    const p = await b.newPage({ bypassCSP: true });
    await p.goto(`http://localhost:${PUERTO}/404.html`);
    const pintar = (o) => p.evaluate(async ({ ancho, alto, orient, vista, alfa, formatos, calidad }) => {
      const mod = await import('/js/movimiento/pista.js');
      const c = document.createElement('canvas');
      const pista = await mod.crearPista(c, { luz: 'tarde', alfa, conservarImagen: true, suavizado: true });
      /* superMuestreo ×2: bordes y retícula limpios */
      pista.redimensionar(ancho, alto, 2, orient);
      pista.pintar(vista ? { camara: mod.VISTAS[vista], encendido: 1 } : { progreso: 0, encendido: 1 });
      const o = document.createElement('canvas');
      o.width = ancho; o.height = alto;
      const x = o.getContext('2d');
      x.imageSmoothingQuality = 'high';
      x.drawImage(c, 0, 0, ancho, alto);
      pista.destruir();
      return formatos.map(f => o.toDataURL('image/' + f, calidad));
    }, Object.assign({ calidad: CALIDAD }, o));
    for (const [vista, [prop, anchos]] of Object.entries(SALIDAS)) {
      for (const ancho of anchos) {
        const alto = Math.round(ancho / prop);
        const [webp] = await pintar({ ancho, alto, orient: 'horizontal', vista, alfa: true, formatos: ['webp'] });
        guardar(webp, `pista-tarde-${vista}-${ancho}.webp`);
      }
    }
    for (const [nombre, [ancho, alto, orient, formatos]] of Object.entries(HERO)) {
      const urls = await pintar({ ancho, alto, orient, vista: null, alfa: false, formatos });
      formatos.forEach((f, i) => guardar(urls[i], `pista-tarde-${nombre}.${f === 'jpeg' ? 'jpg' : f}`));
    }
    await b.close();
  } finally {
    srv.kill();
  }
})().catch(e => { console.error(e); process.exit(1); });
