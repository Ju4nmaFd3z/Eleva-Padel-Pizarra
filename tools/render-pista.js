#!/usr/bin/env node
/* =========================================================
   IMÁGENES DE SECCIÓN DE LA PISTA 3D (luz de día)
   ---------------------------------------------------------
   Renderiza con Playwright la misma escena de js/movimiento/pista.js
   (luz «dia», fondo transparente) en los encuadres de VISTAS y las
   guarda como WebP con alfa en assets/img/pista-dia-<vista>-<ancho>.webp.
   Si cambia la escena o un encuadre: volver a renderizar con un nombre
   nuevo (regla de imágenes reemplazadas).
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
  fondo:   [4 / 3, [720, 1280]]
};
const CALIDAD = 0.86;

(async () => {
  const srv = spawn(process.execPath, [path.join(__dirname, 'servidor-local.js'), String(PUERTO)], { stdio: 'ignore' });
  try {
    for (let i = 0; i < 50; i++) {
      try { await fetch(`http://localhost:${PUERTO}/`); break; } catch (e) { await new Promise(r => setTimeout(r, 100)); }
    }
    const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    const p = await b.newPage({ bypassCSP: true });
    await p.goto(`http://localhost:${PUERTO}/404.html`);
    for (const [vista, [prop, anchos]] of Object.entries(SALIDAS)) {
      for (const ancho of anchos) {
        const alto = Math.round(ancho / prop);
        const dataUrl = await p.evaluate(async ({ vista, ancho, alto, calidad }) => {
          const mod = await import('/js/movimiento/pista.js');
          const c = document.createElement('canvas');
          const pista = await mod.crearPista(c, { luz: 'dia', alfa: true, conservarImagen: true, suavizado: true });
          /* superMuestreo ×2: bordes y retícula limpios */
          pista.redimensionar(ancho, alto, 2, ancho / alto <= 1 ? 'vertical' : 'horizontal');
          pista.pintar({ camara: mod.VISTAS[vista] });
          const o = document.createElement('canvas');
          o.width = ancho; o.height = alto;
          const x = o.getContext('2d');
          x.imageSmoothingQuality = 'high';
          x.drawImage(c, 0, 0, ancho, alto);
          pista.destruir();
          return o.toDataURL('image/webp', calidad);
        }, { vista, ancho, alto, calidad: CALIDAD });
        const buf = Buffer.from(dataUrl.split(',')[1], 'base64');
        const f = path.join(ROOT, 'assets', 'img', `pista-dia-${vista}-${ancho}.webp`);
        fs.writeFileSync(f + '.tmp', buf);
        fs.renameSync(f + '.tmp', f);
        console.log(`✓ ${path.relative(ROOT, f)} ${ancho}×${alto} ${(buf.length / 1024).toFixed(1)} KB`);
      }
    }
    await b.close();
  } finally {
    srv.kill();
  }
})().catch(e => { console.error(e); process.exit(1); });
