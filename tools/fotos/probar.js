#!/usr/bin/env node
/* Prueba de procesar.js con imágenes generadas aquí (evidentemente ficticias,
   con GPS inventado). Todo ocurre en una carpeta temporal que se borra: nada
   de esto llega al repositorio. Uso: node probar.js */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const sharp = require('sharp');
const { procesar, pegar, HUECOS } = require('./procesar.js');

/* Mitad izquierda roja y derecha azul: se ve qué parte conserva el recorte */
function ficticia(ancho, alto) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${ancho}" height="${alto}">
    <rect width="${ancho / 2}" height="${alto}" fill="#f00"/><rect x="${ancho / 2}" width="${ancho / 2}" height="${alto}" fill="#00f"/>
    <text x="20" y="80" font-size="60" fill="#fff">FOTO DE PRUEBA FICTICIA</text></svg>`;
  return sharp(Buffer.from(svg)).jpeg().withExif({
    IFD0: { Artist: 'Nombre de prueba' },
    IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '1/1 2/1 3/1', GPSLongitudeRef: 'W', GPSLongitude: '4/1 5/1 6/1' }
  }).toBuffer();
}

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'eleva-fotos-'));
  try {
    const raiz = path.join(tmp, 'repo');
    fs.mkdirSync(path.join(raiz, 'assets'), { recursive: true });
    fs.writeFileSync(path.join(raiz, 'assets', 'credits.json'), JSON.stringify({ images: [] }, null, 2) + '\n');
    const original = path.join(tmp, 'original.jpg');
    fs.writeFileSync(original, await ficticia(2400, 1600));
    assert((await sharp(original).metadata()).exif.includes('Nombre de prueba'), 'el original de prueba lleva EXIF');

    const comun = { raiz, original, autor: 'Nombre de prueba', fecha: '2027-01-01', permiso: 'Permiso de prueba', alt: "Foto de prueba d'ejemplo", personas: 'ninguna' };
    for (const [hueco, h] of Object.entries(HUECOS)) {
      const o = { ...comun, hueco, nombre: 'prueba-' + hueco };
      const r = await procesar(o);
      assert.strictEqual(r.archivos.length, h.anchos.length * 3);
      for (const f of r.archivos) {
        const m = await sharp(f).metadata();
        const ancho = Number(f.match(/-(\d+)\.\w+$/)[1]);
        assert.strictEqual(m.width, ancho);
        assert.strictEqual(m.height, Math.round(ancho * h.alto / h.ancho));
        assert(!m.exif && !m.xmp && !m.iptc && !m.icc, 'sin metadatos: ' + f);
        const bytes = fs.readFileSync(f).toString('latin1');
        assert(!bytes.includes('Nombre de prueba') && !/Exif|GPS/.test(bytes), 'ni rastro en los bytes: ' + f);
      }
      assert(pegar(r, o).includes(r.base));
    }

    /* Punto de interés: a la izquierda domina el rojo; a la derecha, el azul */
    for (const [foco, canal] of [['0,0.5', 0], ['1,0.5', 2]]) {
      const r = await procesar({ ...comun, hueco: 'equipo', nombre: 'prueba-foco-' + canal, foco });
      const { channels } = await sharp(r.archivos.find(f => f.endsWith('-632.jpg'))).stats();
      assert(channels[canal].mean > 200 && channels[2 - canal].mean < 60, 'recorte según el foco ' + foco);
    }

    const rechaza = async (cambios, motivo) => {
      const antes = fs.readdirSync(path.join(raiz, 'assets', 'fotos')).length;
      await assert.rejects(procesar({ ...comun, hueco: 'galeria', nombre: 'prueba-no', ...cambios }), motivo);
      assert.strictEqual(fs.readdirSync(path.join(raiz, 'assets', 'fotos')).length, antes, 'no escribe nada si falla');
    };
    const pequena = path.join(tmp, 'pequena.jpg');
    fs.writeFileSync(pequena, await ficticia(1200, 900));
    await rechaza({ original: pequena }, /Resolución insuficiente/);
    await rechaza({ personas: 'menores' }, /menores/);
    await rechaza({ personas: 'adultos' }, /consentimiento/);
    await rechaza({ personas: undefined }, /--personas/);
    await rechaza({ nombre: 'prueba-galeria' }, /Ya existe/);
    await rechaza({ original: path.join(raiz, 'assets', 'fotos', 'prueba-club-1200.jpg') }, /fuera del repositorio/);

    await procesar({ ...comun, hueco: 'galeria', nombre: 'prueba-menores', personas: 'menores', consentimiento: 'AUT-PRUEBA-0' });
    const reg = JSON.parse(fs.readFileSync(path.join(raiz, 'assets', 'credits.json'), 'utf8'));
    const e = reg.images.find(x => x.base === 'assets/fotos/prueba-menores');
    assert.strictEqual(e.consentimiento, 'AUT-PRUEBA-0');
    assert.strictEqual(e.credit, 'Nombre de prueba');
    console.log('BIEN: procesar.js (3 huecos × 3 formatos, sin metadatos, foco, mínimos, menores y credits.json)');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
})().catch(e => { console.error('MAL: ' + e.stack); process.exit(1); });
