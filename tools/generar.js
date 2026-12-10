#!/usr/bin/env node
/* =========================================================
   GENERADOR DEL HTML (herramienta local; tools/ no se publica)
   ---------------------------------------------------------
   node tools/generar.js          → escribe lo generado
   node tools/generar.js --check  → no escribe; sale con 1 si algo no está al día

   1. Para cada carpeta de club (<slug>/index.html + <slug>/manifest.js):
      · rellena las zonas data-gen="…" (entre <!--gen--> y <!--/gen-->) con el
        HTML en español que produce js/render.js, el mismo código que usa el
        navegador al cambiar de idioma;
      · pone o quita `hidden` en cada elemento data-seccion="…" según haya datos;
      · superficies: crema y claro alternos entre las secciones visibles,
        oscuro la que lleva data-tono="oscuro" y el pie tinta (superficies());
      · logo sobre claro: interruptor LOGO_SOBRE_CLARO (logos());
      · escribe los href de los enlaces data-href="…" desde el manifest;
      · genera el JSON-LD (entre <!--gen:jsonld--> y <!--/gen:jsonld-->).
   2. En cada página servida (las de los clubes, index.html, 404.html,
      privacidad.html y la de mantenimiento, dentro de middleware.js) escribe
      en español, desde js/translations.js, el texto de cada elemento
      data-i18n="clave" y los atributos de data-i18n-attr="atributo:clave;…" y
      data-i18n-fijo="atributo:clave", y el de data-i18n-html="clave" con su
      marcado en línea (los de la página legal salen de js/legal-textos.js);
      en /privacidad, además, la zona de cancelaciones desde el manifest de
      pizarra (ZONAS_DE). Así cada texto tiene una sola fuente.
   3. URL del sitio, desde la constante SITIO de tools/sitio.js (la única):
      href/content de cada <link>/<meta> con data-sitio="/ruta" (canónicas,
      hreflang, og:url, og:image), el JSON-LD de / (la marca y sus clubes) y
      de cada club, sitemap.xml (/ y cada club; /privacidad y la 404 llevan
      noindex) y la línea Sitemap de robots.txt.
   Todo lo confirmado se ve sin JavaScript. Vercel no ejecuta nada: lo
   generado se versiona. El pre-commit lo ejecuta solo.
   ========================================================= */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const { SITIO } = require('./sitio.js');
const render = require(path.join(ROOT, 'js/render.js'));

/* Páginas sin club que llevan textos de interfaz */
const PAGINAS = ['index.html', '404.html', 'privacidad.html'];
/* Páginas sin club con zonas data-gen de un club: la política de
   cancelaciones de /privacidad sale del manifest de pizarra, la misma
   fuente que la de /pizarra (el navegador la repinta igual al cambiar de
   idioma: la página carga ese manifest y js/render.js) */
const ZONAS_DE = { 'privacidad.html': 'pizarra' };
const MANTENIMIENTO = 'middleware.js';

/* Se lee con fin de línea LF aunque la copia de trabajo venga en CRLF
   (Windows con core.autocrlf=true): lo generado se compara exacto */
function leerLF(archivo) {
  return fs.readFileSync(archivo, 'utf8').replace(/\r\n/g, '\n');
}

function cargar(archivo, global) {
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(archivo, 'utf8'), ctx, { filename: archivo });
  return ctx.window[global];
}
/* Claves de interfaz: js/translations.js y las de la página legal
   (js/legal-textos.js), sumadas como en el navegador */
function textos() {
  return require('./i18n.js').todosLosTextos();
}
function enLinea(s) {
  delete require.cache[require.resolve('../js/translations.js')];
  return require('../js/translations.js').enLinea(s);
}

function clubes() {
  return fs.readdirSync(ROOT, { withFileTypes: true })
    .filter(d => d.isDirectory() && !d.name.startsWith('.') && !['clubs', 'tools', 'node_modules', 'assets', 'css', 'js', 'lib'].includes(d.name))
    .map(d => d.name)
    .filter(n => fs.existsSync(path.join(ROOT, n, 'manifest.js')) && fs.existsSync(path.join(ROOT, n, 'index.html')));
}

/* Texto en español de una clave (con {codigo} = ES); lanza si no existe */
function espanol(T, clave, donde) {
  if (!Object.prototype.hasOwnProperty.call(T, clave)) throw new Error(`${donde}: la clave «${clave}» no está en js/translations.js ni en js/legal-textos.js`);
  return T[clave].es.replace(/\{codigo\}/g, 'ES');
}

/* Escribe los textos de interfaz en español en un HTML (o en la plantilla
   de mantenimiento). Los elementos data-i18n solo pueden llevar texto. */
function aplicarTextos(html, donde) {
  const T = textos();
  let hechos = 0;
  html = html.replace(/(<([a-z0-9]+)\b[^>]*?\sdata-i18n="([^"]+)"[^>]*>)([^<]*)(<\/\2>)/g, (m, apertura, tag, clave, dentro, cierre) => {
    hechos++;
    return apertura + render.esc(espanol(T, clave, donde)) + cierre;
  });
  const total = (html.match(/\sdata-i18n="/g) || []).length;
  if (total !== hechos) throw new Error(`${donde}: hay elementos data-i18n con etiquetas dentro (solo pueden llevar texto)`);
  /* data-i18n-html: el contenido es el marcado en línea convertido
     (enLinea: solo <a>, <strong> y <code>). El contenedor no puede ser
     una de esas etiquetas: su cierre se confundiría con el del contenido. */
  let hechosHtml = 0;
  html = html.replace(/(<([a-z0-9]+)\b[^>]*?\sdata-i18n-html="([^"]+)"[^>]*>)([\s\S]*?)(<\/\2>)/g, (m, apertura, tag, clave, dentro, cierre) => {
    if (['a', 'strong', 'code'].includes(tag)) throw new Error(`${donde}: data-i18n-html="${clave}" no puede ir en un <${tag}>`);
    hechosHtml++;
    return apertura + enLinea(espanol(T, clave, donde)) + cierre;
  });
  if ((html.match(/\sdata-i18n-html="/g) || []).length !== hechosHtml) throw new Error(`${donde}: hay elementos data-i18n-html sin cerrar`);
  html = html.replace(/<[a-z0-9]+\b[^>]*\sdata-i18n-(?:attr|fijo)="[^"]*"[^>]*>/g, etiqueta => {
    for (const m of etiqueta.matchAll(/\sdata-i18n-(?:attr|fijo)="([^"]*)"/g)) {
      for (const par of m[1].split(';')) {
        const i = par.indexOf(':');
        if (i < 1) throw new Error(`${donde}: data-i18n-attr mal escrito: «${m[1]}»`);
        const atr = par.slice(0, i).trim(), clave = par.slice(i + 1).trim();
        const valor = render.esc(espanol(T, clave, donde));
        const re = new RegExp('(\\s' + atr + '=")[^"]*(")');
        etiqueta = re.test(etiqueta) ? etiqueta.replace(re, (x, a, b) => a + valor + b)
          : etiqueta.replace(/\sdata-i18n-(attr|fijo)="/, x => ` ${atr}="${valor}"` + x);
      }
    }
    return etiqueta;
  });
  return html;
}

/* URL absolutas del sitio: <link>/<meta> con data-sitio="/ruta" */
function urlsDelSitio(html, donde) {
  return html.replace(/<(link|meta)\b[^>]*\sdata-sitio="([^"]*)"[^>]*>/g, (etiqueta, tag, ruta) => {
    if (!ruta.startsWith('/')) throw new Error(`${donde}: data-sitio="${ruta}" tiene que empezar por /`);
    const atr = tag === 'link' ? 'href' : 'content';
    const re = new RegExp('(\\s' + atr + '=")[^"]*(")');
    if (!re.test(etiqueta)) throw new Error(`${donde}: <${tag} data-sitio> sin atributo ${atr}`);
    return etiqueta.replace(re, (x, a, b) => a + render.esc(SITIO + ruta) + b);
  });
}

/* JSON-LD de / : la marca y sus clubes (los marcadores van fuera del <script>) */
function jsonldMarca() {
  const subs = clubes().map(slug => {
    const d = cargar(path.join(ROOT, slug, 'manifest.js'), '__ELEVA__');
    return { '@type': 'SportsActivityLocation', '@id': SITIO + '/' + d.sede.slug + '#club', name: d.sede.nombre, url: SITIO + '/' + d.sede.slug };
  });
  const o = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': SITIO + '/#organization',
    name: 'Eleva Pádel',
    url: SITIO + '/',
    logo: SITIO + '/apple-touch-icon.png',
    subOrganization: subs.length === 1 ? subs[0] : subs
  };
  return '<!--gen:jsonld--><script type="application/ld+json">\n' + JSON.stringify(o, null, 2) + '\n</script><!--/gen:jsonld-->';
}

/* sitemap.xml y robots.txt: solo las páginas indexables (/ y cada club).
   Sin <lastmod>: no hay una fecha fiable de cambio sin un paso de build (la
   del último commit cambia al hacer el propio commit), y una fecha falsa es
   peor que ninguna. */
function sitemap() {
  const rutas = ['/'].concat(clubes().map(c => '/' + c));
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    rutas.map(r => '  <url><loc>' + SITIO + r + '</loc></url>\n').join('') + '</urlset>\n';
}
function robots() {
  return 'User-agent: *\nAllow: /\n\nSitemap: ' + SITIO + '/sitemap.xml\n';
}
function generarArchivo(rel, contenido) {
  const archivo = path.join(ROOT, rel);
  const original = fs.existsSync(archivo) ? leerLF(archivo) : '';
  return { rel, archivo, html: contenido, cambiado: contenido !== original };
}

/* Zonas generadas desde el manifest (data-gen="…", entre <!--gen--> y <!--/gen-->) */
function zonas(html, s, donde) {
  return html.replace(/(data-gen="([a-z-]+)"[^>]*>)<!--gen-->[\s\S]*?<!--\/gen-->/g, (m, apertura, id) => {
    if (!s[id]) throw new Error(`${donde}: zona data-gen="${id}" desconocida`);
    return `${apertura}<!--gen-->${s[id].html}<!--/gen-->`;
  });
}
/* El club cuyo manifest pinta el español de una zona en un texto de interfaz */
function crearClub(slug) {
  const data = cargar(path.join(ROOT, slug, 'manifest.js'), '__ELEVA__');
  const T = textos();
  return { data, s: render.crear(data, 'es', clave => (T[clave] ? T[clave].es : '')) };
}

/* Superficies (propuesta A, «Crema editorial»): la sección con
   data-tono="oscuro" en el HTML (pools) es negra; entre las demás
   secciones visibles se alternan crema y claro por orden (la primera,
   crema): una sección que aparece o desaparece no deja dos del mismo color
   seguidas. El pie, siempre tinta. */
function superficies(html) {
  let orden = 0;
  html = html.replace(/<section\b([^>]*)>/g, (m, attrs) => {
    if (!/\sclass="(?:[^"]*\s)?seccion(?:\s[^"]*)?"/.test(attrs)) return m;
    const limpio = attrs.replace(/\sdata-superficie="[^"]*"/g, '');
    if (/\shidden\b/.test(limpio)) return `<section${limpio}>`;
    const sup = /\sdata-tono="oscuro"/.test(limpio) ? 'oscuro' : (orden++ % 2 ? 'claro' : 'crema');
    return `<section${limpio.replace(/(\sclass="[^"]*")/, `$1 data-superficie="${sup}"`)}>`;
  });
  return html.replace(/<footer\b([^>]*\sclass="pie"[^>]*)>/, (m, attrs) =>
    `<footer${attrs.replace(/\sdata-superficie="[^"]*"/g, '').replace(/(\sclass="pie")/, '$1 data-superficie="tinta"')}>`);
}

/* Interruptor ÚNICO del logo sobre fondo claro. El oficial
   (logo-sin-fondo.svg, #C4A882) da 1,80:1 sobre crema: no llega a 3:1.
   'logo-negro.svg' es el mismo trazado solo en negro (pendiente de que el
   club lo apruebe, pregunta 46). Para volver al oficial: 'logo-sin-fondo.svg'
   y node tools/generar.js. Afecta solo a los <img data-logo="claro">;
   favicon y apple-touch-icon no cambian. */
const LOGO_SOBRE_CLARO = 'logo-negro.svg';
function logos(html) {
  return html.replace(/<img\b([^>]*\sdata-logo="claro"[^>]*)>/g, (m, at) =>
    '<img' + at.replace(/(\ssrc="[^"]*\/)(?:logo-sin-fondo|logo-negro)\.svg"/, (x, pre) => pre + LOGO_SOBRE_CLARO + '"') + '>');
}

function generar(slug) {
  const htmlPath = path.join(ROOT, slug, 'index.html');
  const data = cargar(path.join(ROOT, slug, 'manifest.js'), '__ELEVA__');
  const T = textos();
  const t = clave => (T[clave] ? T[clave].es : '');
  const s = render.crear(data, 'es', t);
  const c = data.contacto || {};
  const ok = render.presente;

  let html = leerLF(htmlPath);
  const original = html;

  /* JSON-LD: los marcadores van fuera del <script> para que el JSON sea válido */
  html = html.replace(/<!--gen:jsonld-->[\s\S]*?<!--\/gen:jsonld-->/, () =>
    '<!--gen:jsonld--><script type="application/ld+json">\n' + render.jsonld(data, SITIO) + '\n</script><!--/gen:jsonld-->');

  html = zonas(html, s, slug);

  /* Visibilidad de secciones y de sus enlaces */
  html = html.replace(/<([a-z]+)([^>]*?)\sdata-seccion="([a-z-]+)"([^>]*?)>/g, (m, tag, antes, id, despues) => {
    if (!s[id]) return m;
    return `<${tag}${antes.replace(/\shidden\b/g, '')} data-seccion="${id}"${despues.replace(/\shidden\b/g, '')}${s[id].visible ? '' : ' hidden'}>`;
  });

  html = superficies(html);

  /* Enlaces desde el manifest */
  const destinos = {
    reservas:  ok(c.reservas) ? c.reservas : null,
    whatsapp:  ok(c.whatsapp) ? 'https://wa.me/' + c.whatsapp : null,
    instagram: ok(c.instagram) ? c.instagram.url : null,
    comunidad: ok(c.comunidad) ? c.comunidad : null,
    maps:      ok(c.mapsUrl) ? c.mapsUrl : null
  };
  html = html.replace(/<a([^>]*?)\shref="[^"]*"([^>]*?)\sdata-href="([a-z]+)"([^>]*)>/g, (m, a, b, clave, d) => {
    if (!(clave in destinos)) throw new Error(`${slug}: data-href="${clave}" desconocido`);
    const url = destinos[clave];
    return `<a${a} href="${url ? render.esc(url) : '#'}"${b.replace(/\shidden\b/g, '')} data-href="${clave}"${d.replace(/\shidden\b/g, '')}${url ? '' : ' hidden'}>`;
  });

  html = logos(html);
  html = urlsDelSitio(html, slug + '/index.html');
  html = aplicarTextos(html, slug + '/index.html');
  return { rel: slug + '/index.html', archivo: htmlPath, html, cambiado: html !== original };
}

function generarPagina(rel) {
  const archivo = path.join(ROOT, rel);
  const original = leerLF(archivo);
  let html = original;
  if (ZONAS_DE[rel]) html = zonas(html, crearClub(ZONAS_DE[rel]).s, rel);
  if (rel === 'index.html') html = html.replace(/<!--gen:jsonld-->[\s\S]*?<!--\/gen:jsonld-->/, () => jsonldMarca());
  html = superficies(logos(html));
  html = urlsDelSitio(html, rel);
  html = aplicarTextos(html, rel);
  return { rel, archivo, html, cambiado: html !== original };
}

/* La página de mantenimiento es la plantilla PAGINA de middleware.js */
function generarMantenimiento() {
  const archivo = path.join(ROOT, MANTENIMIENTO);
  const original = leerLF(archivo);
  const re = /(const PAGINA = `)([\s\S]*?)(`;)/;
  const m = original.match(re);
  if (!m) throw new Error(MANTENIMIENTO + ': no se encuentra la plantilla PAGINA');
  const pagina = aplicarTextos(m[2], MANTENIMIENTO);
  if (/`|\$\{/.test(pagina)) throw new Error(MANTENIMIENTO + ': un texto rompería la plantilla (` o ${)');
  const html = original.replace(re, (x, a, b, c) => a + pagina + c);
  return { rel: MANTENIMIENTO, archivo, html, cambiado: html !== original };
}

/* Todo lo que genera esta herramienta */
function todo() {
  return clubes().map(generar)
    .concat(PAGINAS.filter(p => fs.existsSync(path.join(ROOT, p))).map(generarPagina))
    .concat([generarMantenimiento(), generarArchivo('sitemap.xml', sitemap()), generarArchivo('robots.txt', robots())]);
}

if (require.main === module) {
  const check = process.argv.includes('--check');
  let pendientes = 0;
  for (const r of todo()) {
    if (!r.cambiado) { console.log(`= ${r.rel} al día`); continue; }
    if (check) { pendientes++; console.log(`✗ ${r.rel} no está generado: ejecuta node tools/generar.js`); }
    else { fs.writeFileSync(r.archivo, r.html); console.log(`✓ ${r.rel} generado`); }
  }
  process.exit(pendientes ? 1 : 0);
}

module.exports = { generar, clubes, todo, aplicarTextos };
