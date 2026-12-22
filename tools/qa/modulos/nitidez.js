/* =========================================================
   Módulo «nitidez»: el logo nítido mientras crece con el scroll
   ---------------------------------------------------------
   Regresión del logo pixelado de / (diciembre de 2026): el logo
   era una capa compuesta (animación CSS en pausa + will-change)
   que el compositor rasterizaba a la escala de partida y estiraba
   al crecer con el scroll; quieta, en cambio, se volvía a pintar
   nítida, así que una captura normal no lo veía.
   Para cada animación del logo ligada al scroll (el hero de / y
   el telón del hero de /pizarra) y cada dispositivo (densidad 1,
   2 y 3): graba los fotogramas reales del compositor mientras la
   rueda baja por el hero (lib/nitidez.js) y, en los fotogramas
   clave (progreso 0,1 · 0,2 · 0,3 · 0,4 · 0,5; desde 0,55 el logo
   se funde), compara la zona del vértice con la misma zona
   capturada en reposo con el mismo scroll.
   Falla si los bordes del fotograma son más de UMBRAL veces más
   anchos que los de la referencia. Medido (diciembre de 2026,
   estable en 3 ejecuciones): con el fallo, el logo de / da
   1,37-1,50 en el progreso 0,3, 1,61-1,74 en 0,4 y 1,89-2,06 en
   0,5 (crece con la escala; en 0,1-0,2 aún no se nota); nítido,
   0,99-1,01 en / y 1,00-1,14 en el telón de /pizarra (que se
   vuelve a pintar cada fotograma: el 1,1 es el ajuste al píxel de
   la máscara). 1,35 queda por encima de todo lo nítido y por
   debajo de todo el fallo desde 0,3.
   Los cortes de sección no entran: su logo solo se ve desde una
   escala de ×7 (progreso 0,57), tapado en parte por el contenido,
   y ahí ya está nítido (medido); la transición entre páginas se
   pinta de nuevo en cada fotograma (mask-size).
   ========================================================= */
'use strict';
const fs = require('fs');
const path = require('path');
const { vista } = require('../lib/vistas');
const { opcionesContexto, estabilizar } = require('../lib/pagina');
const { anchoBorde, grabar, reposar } = require('../lib/nitidez');

const UMBRAL = 1.35;
/* el logo de / se ve hasta el progreso 0,92 (se funde desde 0,55): se mide
   hasta 0,8, con escala ×5,8; el de /pizarra, hasta 0,5 (luego, el velo) */
const CLAVES = [0.1, 0.2, 0.3, 0.4, 0.5];
const CLAVES_MARCA = CLAVES.concat([0.6, 0.7, 0.8]);
const RANGO = 0.7;                 /* scroll.js: el hero va de 0 a 70 % de pantalla de scroll */
const DISPOSITIVOS = {};
for (const [sufijo, nombre] of [['esc', '1440x900'], ['movil', '390x844']]) {
  for (const dpr of [1, 2, 3]) DISPOSITIVOS[sufijo + '-d' + dpr] = Object.assign({}, vista(nombre), { dpr });
}

/* Zona que se compara, medida en la página (px CSS): 120 px de ancho centrados
   en el logo, desde 40 px sobre su vértice interior (50 % · 27 % del logo: el
   borde que siempre está a la vista mientras crece desde el 50 % · 24 %), bajo
   la cabecera y dentro del hero. zona() devuelve el centro (ox), el vértice
   interior (vy) y los límites. */
const ANIMACIONES = {
  marca: {
    pagina: 'marca', ruta: '/',
    claves: CLAVES_MARCA,
    /* sin la pista de fondo (sus luces falsean el contraste de la medida); no
       cambia cómo se pinta el logo, que es lo que se mide */
    css: '.marca-fondo { visibility: hidden !important; }',
    zona: () => {
      const el = document.querySelector('.marca-logo');
      const r = el.getBoundingClientRect();
      const techo = document.querySelector('.cabecera').getBoundingClientRect().bottom + 1;
      const suelo = Math.min(innerHeight, document.querySelector('.marca-hero').getBoundingClientRect().bottom);
      let ox = r.x + r.width * 0.5, vy = r.y + r.height * 0.27;
      /* a mucho zoom el vértice ya ha salido por arriba: se mide el borde
         interior de la pata derecha del logo (de 50,27 a 74,70 en el SVG) */
      if (vy < techo + 20) {
        const t = (techo + 60 - r.y) / r.height;
        ox = Math.min(innerWidth - 60, r.x + r.width * (0.5 + 0.24 * (t - 0.27) / 0.43));
        vy = techo + 40;
      }
      return { ox, vy, techo, suelo };
    }
  },
  pizarra: {
    pagina: 'pizarra', ruta: '/pizarra',
    claves: CLAVES,
    /* la escena, blanca: el borde del hueco del telón (negro) tiene contraste
       fijo. No cambia el telón, que es lo que se mide. */
    css: '.hero-imagen, .hero-penumbra, .hero-tinte, .hero-lienzo, .hero-foto, .hero-velo { visibility: hidden !important; } .hero-escena { background: #fff !important; }',
    zona: () => {
      /* sonda dentro de la máscara: hereda todas sus transformaciones (como lib/hero.js) */
      const masc = document.querySelector('.hero-mascara');
      const caja = document.createElement('div');
      caja.style.cssText = 'position:absolute;left:0;top:0;width:calc(100% - var(--L));height:calc(100% - var(--L));visibility:hidden;pointer-events:none;';
      const logo = document.createElement('div');
      logo.style.cssText = 'position:absolute;left:var(--mx);top:var(--my);width:var(--L);height:var(--L);';
      caja.appendChild(logo);
      masc.appendChild(caja);
      const r = logo.getBoundingClientRect();
      caja.remove();
      return { ox: r.x + r.width * 0.5, vy: r.y + r.height * 0.27,
        techo: document.querySelector('.cabecera').getBoundingClientRect().bottom + 1,
        suelo: Math.min(innerHeight, document.querySelector('.hero').getBoundingClientRect().bottom) };
    }
  }
};

function caso(nombre, disp) {
  const an = ANIMACIONES[nombre], v = DISPOSITIVOS[disp];
  const id = ['nitidez', nombre, v.nombre, 'densidad ' + v.dpr].join(' · ');
  return {
    id, pagina: an.pagina, rapido: disp === 'esc-d2',
    async ejecutar(entorno) {
      /* navegador propio por densidad: sin --force-device-scale-factor el
         screencast sale en px CSS aunque el contexto emule la densidad */
      const nav = await entorno.lanzar('nitidez-d' + v.dpr, { args: ['--force-device-scale-factor=' + v.dpr] });
      const ctx = await nav.newContext(opcionesContexto(v, 'normal'));
      const fallos = [];
      try {
        const p = await ctx.newPage();
        await p.goto(entorno.base + an.ruta, { waitUntil: 'load' });
        if (an.css) await p.addStyleTag({ content: an.css });
        await estabilizar(p);
        await reposar(p, 0);
        const vh = await p.evaluate(() => innerHeight);
        const fotos = await grabar(p, Math.ceil((an.claves[an.claves.length - 1] + 0.02) * RANGO * vh));
        const medidos = [];
        for (const pc of an.claves) {
          /* el fotograma grabado más cercano al progreso clave */
          const objetivo = pc * RANGO * vh;
          const f = fotos.reduce((m, x) => (!m || Math.abs(x.scrollY - objetivo) < Math.abs(m.scrollY - objetivo) ? x : m), null);
          if (!f || Math.abs(f.scrollY - objetivo) > 0.03 * RANGO * vh) { fallos.push({ tipo: 'nitidez', clave: 'sin fotograma grabado en el progreso ' + pc, detalle: fotos.length + ' fotogramas' }); continue; }
          await reposar(p, f.scrollY);
          const z = await p.evaluate(an.zona);
          const y1 = Math.ceil(Math.max(z.techo, z.vy - 40)), y2 = Math.floor(Math.min(z.suelo, y1 + 120));
          const clip = { x: Math.round(z.ox - 60), y: y1, width: 120, height: y2 - y1 };
          if (clip.height < 30) { fallos.push({ tipo: 'nitidez', clave: 'zona del vértice fuera de la vista en el progreso ' + pc, detalle: JSON.stringify(clip) }); continue; }
          const ref = await p.screenshot({ clip });
          const m = anchoBorde(f.png, ref, clip, v.dpr);
          if (m.error) { fallos.push({ tipo: 'nitidez', clave: m.error + ' en el progreso ' + pc, detalle: JSON.stringify(clip) }); continue; }
          medidos.push(pc + ': ×' + m.razon.toFixed(2));
          /* QA_NITIDEZ_DIR=carpeta: guarda el fotograma entero y la referencia (evidencia) */
          if (process.env.QA_NITIDEZ_DIR) {
            const base = path.join(process.env.QA_NITIDEZ_DIR, [nombre, disp, 'p' + pc].join('-'));
            fs.mkdirSync(process.env.QA_NITIDEZ_DIR, { recursive: true });
            fs.writeFileSync(base + '-fotograma.png', f.png);
            fs.writeFileSync(base + '-referencia.png', ref);
            fs.writeFileSync(base + '-zona.json', JSON.stringify({ clip, dpr: v.dpr, razon: m.razon }));
          }
          if (m.razon > UMBRAL) {
            fallos.push({ tipo: 'nitidez', clave: 'logo pixelado en movimiento (progreso ' + pc + ')',
              detalle: 'bordes ×' + m.razon.toFixed(2) + ' los del logo nítido (máx. ' + UMBRAL + ')' });
          }
        }
        if (fallos.length) await entorno.capturar(p, id);
        /* QA_NITIDEZ_VERBOSO=1: la razón de cada fotograma clave (para medir) */
        if (process.env.QA_NITIDEZ_VERBOSO) console.log('  ' + id + ' → ' + medidos.join(' · '));
      } finally {
        await ctx.close();
      }
      return fallos;
    }
  };
}

function casos() {
  const lista = [];
  for (const n of Object.keys(ANIMACIONES)) for (const d of Object.keys(DISPOSITIVOS)) lista.push(caso(n, d));
  return lista;
}

module.exports = { nombre: 'nitidez', descripcion: 'el logo nítido en los fotogramas clave de las animaciones con el scroll (densidad 1, 2 y 3)', casos };
