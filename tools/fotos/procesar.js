#!/usr/bin/env node
/* =========================================================
   FOTOS: del original a la web en un paso (guía: README.md)
   ---------------------------------------------------------
   node procesar.js --hueco galeria --nombre pista-noche \
     --original "C:/fotos-originales/IMG_1234.jpg" \
     --autor "…" --fecha 2027-01-15 --permiso "…" \
     --personas ninguna|adultos|menores [--consentimiento AUT-2027-001] \
     --alt "Texto alternativo en español" [--foco 0.5,0.4] [--raiz <copia>]

   Escribe assets/fotos/<nombre>-<ancho>.{avif,webp,jpg} sin ningún
   metadato (ni EXIF ni GPS) y su entrada en assets/credits.json, e
   imprime lo que hay que pegar en la web. No escribe nada si algo falla.
   ========================================================= */
'use strict';
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

/* Un hueco = una proporción y unos anchos. El mayor es también la
   resolución mínima del recorte: nunca se amplía una foto. */
const HUECOS = {
  galeria: { ancho: 4, alto: 3, anchos: [480, 960, 1440], sizes: '(min-width: 64rem) 33vw, (min-width: 40rem) 50vw, 100vw' },
  equipo:  { ancho: 4, alto: 5, anchos: [320, 632],       sizes: '(min-width: 40rem) 17rem, 50vw' },
  club:    { ancho: 4, alto: 3, anchos: [400, 800, 1200], sizes: '(min-width: 40rem) 55vw, 100vw' }
};
const FORMATOS = [['avif', { quality: 55, effort: 5 }], ['webp', { quality: 78 }], ['jpg', { quality: 80, mozjpeg: true }]];
const PERSONAS = ['ninguna', 'adultos', 'menores'];

function opciones(args) {
  const o = {};
  for (let i = 0; i < args.length; i += 2) {
    if (!args[i].startsWith('--') || args[i + 1] === undefined) throw new Error('Argumento sin valor o sin «--»: ' + args[i]);
    o[args[i].slice(2)] = args[i + 1];
  }
  return o;
}

/* El mayor recorte con la proporción del hueco, centrado en el punto de
   interés (fracciones 0-1) sin salirse de la foto */
function recorte(w, h, hueco, foco) {
  const r = hueco.ancho / hueco.alto;
  const cw = Math.min(w, Math.round(h * r)), ch = Math.min(h, Math.round(w / r));
  const dentro = (v, max) => Math.max(0, Math.min(max, Math.round(v)));
  return { left: dentro(foco[0] * w - cw / 2, w - cw), top: dentro(foco[1] * h - ch / 2, h - ch), width: cw, height: ch };
}

async function procesar(o) {
  const hueco = HUECOS[o.hueco];
  if (!hueco) throw new Error('--hueco: uno de ' + Object.keys(HUECOS).join(', '));
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(o.nombre || '')) throw new Error('--nombre: minúsculas, cifras y guiones');
  for (const k of ['original', 'autor', 'permiso', 'alt']) if (!String(o[k] || '').trim()) throw new Error('Falta --' + k);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(o.fecha || '')) throw new Error('--fecha: AAAA-MM-DD');
  if (!PERSONAS.includes(o.personas)) throw new Error('--personas (reconocibles): ' + PERSONAS.join(', '));
  const consentimiento = String(o.consentimiento || '').trim();
  if (o.personas !== 'ninguna' && !consentimiento) {
    throw new Error((o.personas === 'menores' ? 'Hay menores: ' : 'Hay personas reconocibles: ') +
      'la foto no se publica sin --consentimiento (referencia de la autorización firmada, sin nombres)');
  }
  const foco = (o.foco || '0.5,0.5').split(',').map(Number);
  if (foco.length !== 2 || foco.some(n => !(n >= 0 && n <= 1))) throw new Error('--foco: x,y entre 0 y 1 (p. ej. 0.5,0.3)');

  const raiz = path.resolve(o.raiz || path.join(__dirname, '..', '..'));
  const original = path.resolve(o.original);
  if (!path.relative(raiz, original).startsWith('..') && !path.isAbsolute(path.relative(raiz, original))) {
    throw new Error('El original tiene que estar fuera del repositorio (lleva metadatos y el repo es público)');
  }
  const creditos = path.join(raiz, 'assets', 'credits.json');
  const registro = JSON.parse(fs.readFileSync(creditos, 'utf8'));
  const base = 'assets/fotos/' + o.nombre;
  const destino = path.join(raiz, 'assets', 'fotos');
  if (registro.images.some(e => e.base === base) || hueco.anchos.some(a => FORMATOS.some(([f]) => fs.existsSync(path.join(destino, `${o.nombre}-${a}.${f}`))))) {
    throw new Error('Ya existe una foto «' + o.nombre + '»: una imagen que se reemplaza lleva nombre nuevo (regla 12)');
  }

  /* rotate() sin argumentos aplica la orientación EXIF; la salida va en sRGB
     y sin metadatos (sharp no copia ninguno si no se le pide) */
  const { data, info } = await sharp(original).rotate().toColourspace('srgb').flatten({ background: '#000' })
    .raw().toBuffer({ resolveWithObject: true });
  const zona = recorte(info.width, info.height, hueco, foco);
  const maximo = hueco.anchos[hueco.anchos.length - 1];
  const minimoAlto = Math.round(maximo * hueco.alto / hueco.ancho);
  if (zona.width < maximo) {
    throw new Error(`Resolución insuficiente para el hueco «${o.hueco}»: hacen falta ${maximo}×${minimoAlto} px tras recortar a ` +
      `${hueco.ancho}:${hueco.alto} y esta foto da ${zona.width}×${zona.height}. No se amplía: pide el original sin comprimir`);
  }

  const salidas = [];
  for (const ancho of hueco.anchos) for (const [formato, ajustes] of FORMATOS) {
    const alto = Math.round(ancho * hueco.alto / hueco.ancho);
    const buf = await sharp(data, { raw: info }).extract(zona).resize(ancho, alto)
      .toFormat(formato === 'jpg' ? 'jpeg' : formato, ajustes).toBuffer();
    salidas.push({ ruta: path.join(destino, `${o.nombre}-${ancho}.${formato}`), buf });
  }

  registro.images.push({
    file: `../fotos/${o.nombre}-{${hueco.anchos.join(',')}}.{avif,webp,jpg}`,
    base,
    description: o.alt.trim(),
    source: 'Foto original entregada por su autor (procesada con tools/fotos)',
    license: o.permiso.trim(),
    credit: o.autor.trim(),
    fecha: o.fecha,
    personas: o.personas,
    ...(consentimiento ? { consentimiento } : {}),
    status: 'real'
  });
  fs.mkdirSync(destino, { recursive: true });
  for (const s of salidas) fs.writeFileSync(s.ruta, s.buf);
  fs.writeFileSync(creditos + '.tmp', JSON.stringify(registro, null, 2) + '\n');
  fs.renameSync(creditos + '.tmp', creditos);

  const ancho = hueco.anchos[hueco.anchos.length - 1];
  const medida = o.hueco === 'galeria' ? 960 : ancho;
  return { base, hueco, w: medida, h: Math.round(medida * hueco.alto / hueco.ancho), archivos: salidas.map(s => s.ruta) };
}

/* Lo que se pega en la web según el hueco */
function pegar(r, o) {
  const alt = o.alt.trim().replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  if (o.hueco === 'galeria') {
    return `En <club>/manifest.js, dentro de \`galeria\` (añade en, nl y sus huellas al alt):\n\n  { base: '../${r.base}', w: ${r.w}, h: ${r.h}, alt: { es: '${alt}' } },`;
  }
  if (o.hueco === 'equipo') {
    return `En <club>/manifest.js, en la persona de \`equipo\`:\n\n  foto: { base: '../${r.base}', w: ${r.w}, h: ${r.h} },`;
  }
  const lista = f => r.hueco.anchos.map(a => `${r.base}-${a}.${f} ${a}w`).join(', ');
  return `En index.html, en lugar del <img> de la tarjeta del club (.club-foto):\n\n` +
    `  <picture>\n    <source type="image/avif" srcset="${lista('avif')}" sizes="${r.hueco.sizes}">\n` +
    `    <source type="image/webp" srcset="${lista('webp')}" sizes="${r.hueco.sizes}">\n` +
    `    <img src="${r.base}-${r.w}.jpg" srcset="${lista('jpg')}" sizes="${r.hueco.sizes}" width="${r.w}" height="${r.h}" alt="" loading="lazy" decoding="async">\n  </picture>`;
}

module.exports = { HUECOS, recorte, procesar, pegar };

if (require.main === module) {
  (async () => {
    const o = opciones(process.argv.slice(2));
    const r = await procesar(o);
    console.log(`✓ ${r.archivos.length} archivos en assets/fotos/ y entrada en assets/credits.json\n`);
    console.log(pegar(r, o));
    console.log('\nDespués: sube el cache-buster, node tools/generar.js, node tools/validar.js --estricto y la batería.');
  })().catch(e => { console.error('✗ ' + e.message); process.exit(1); });
}
