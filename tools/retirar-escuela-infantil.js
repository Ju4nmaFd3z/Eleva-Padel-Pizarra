#!/usr/bin/env node
/* =========================================================
   PREPARADO, SIN APLICAR: retirar la escuela infantil
   ---------------------------------------------------------
   Solo si el club confirma que las extraescolares sustituyen a la escuela
   infantil (pregunta 44). Hace el cambio completo en pizarra/manifest.js:
     1. tarifas.infantil pasa a null (su tarjeta deja de pintarse);
     2. la norma de cancelaciones que la nombra queda solo con las clases en
        grupo (sale igual en /pizarra y en /privacidad).
   Las extraescolares no se tocan. Guía: clubs/_plantilla/README.md.
   Uso: node tools/retirar-escuela-infantil.js
   ========================================================= */
'use strict';
const fs = require('fs');
const path = require('path');
const { huella } = require('./i18n.js');

const archivo = path.join(__dirname, '..', 'pizarra', 'manifest.js');
let s = fs.readFileSync(archivo, 'utf8');
const nl = s.includes('\r\n') ? '\r\n' : '\n';

const bloque = /^ {6}infantil: \{[\s\S]*?^ {6}\}(,?)\r?$/m;
const norma = /es: 'Clases en grupo y escuela infantil: [^\n]*\n\s*en: [^\n]*\n\s*nl: [^\n]*\n\s*h: \{[^}]*\}/;
if (!bloque.test(s) || !norma.test(s)) {
  console.error('✗ No encuentro la escuela infantil o su norma en pizarra/manifest.js: ¿ya está retirada? No se ha tocado nada.');
  process.exit(1);
}

const es = 'Clases en grupo: la cuota mensual te guarda la plaza en tu grupo.';
const h = huella(es);
s = s.replace(bloque, (m, coma) => '      infantil: null' + coma + (m.endsWith('\r') ? '\r' : ''));
s = s.replace(norma, [
  "es: '" + es + "',",
  "            en: 'Group lessons: the monthly fee holds your place in your group.',",
  "            nl: 'Groepslessen: met het maandelijkse lesgeld houd je je plek in je groep.',",
  "            h: { en: '" + h + "', nl: '" + h + "' }"
].join(nl));
fs.writeFileSync(archivo, s);
console.log('✓ Escuela infantil retirada de pizarra/manifest.js.');
console.log('Ahora: sube el cache-buster, node tools/generar.js, node tools/validar.js --estricto, node tools/qa/bateria.js y un solo commit.');
