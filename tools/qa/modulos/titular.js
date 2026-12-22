/* =========================================================
   Módulo «titular»
   ---------------------------------------------------------
   Los huecos del aviso legal (manifest, `titular`). Sin datos no se ve nada:
   ni fila, ni frase, ni marcador, ni correo. Con datos de prueba (evidentemente
   ficticios, puestos solo en el navegador de la batería; validar.js falla si
   aparecen en lo servido) salen en los tres idiomas y caben a 320 px.
   ========================================================= */
'use strict';
const { vista } = require('../lib/vistas');
const { abrir, estabilizar, problemasDeRegistro } = require('../lib/pagina');
const T = require('../../../js/translations.js');

/* El correo se compone aquí: en el repo no hay ninguna dirección escrita */
const PRUEBA = {
  nombre: 'Nombre de prueba FICTICIO', nif: 'X0000000X', domicilio: 'Calle Ficticia 0, 00000 FICTICIA',
  registro: 'Registro FICTICIO, tomo 0, folio 0', correo: ['correo-ficticio', 'ejemplo.invalid'].join('@')
};

async function ejecutar(entorno, pag, lang, conDatos) {
  const v = vista('320x640');
  const { ctx, p, registro } = await abrir(entorno.navegador, { vista: v, lang, base: entorno.base });
  const f = [];
  const ok = (c, clave, detalle) => { if (!c) f.push({ tipo: 'titular', clave, detalle: detalle === undefined ? '' : String(detalle) }); };
  try {
    if (conDatos) await p.route('**/pizarra/manifest.js*', async ruta => {
      const r = await ruta.fetch();
      await ruta.fulfill({ response: r, body: await r.text() + '\nwindow.__ELEVA__.titular = ' + JSON.stringify(PRUEBA) + ';\n' });
    });
    await p.goto(entorno.base + (pag === 'privacidad' ? '/privacidad' : '/pizarra'), { waitUntil: 'load' });
    await estabilizar(p);
    /* En español no se repinta al cargar (va en el HTML generado): se cambia de
       idioma y se vuelve para que pinte los datos puestos por la prueba */
    if (conDatos && lang === 'es') for (const i of [1, 0]) {
      await p.focus('.idioma-boton');
      for (const tecla of ['Enter', 'Home', ...Array(i).fill('ArrowDown'), 'Enter']) await p.keyboard.press(tecla);
      await estabilizar(p);
    }
    const d = await p.evaluate(() => ({
      texto: document.body.textContent,
      mailto: document.querySelectorAll('a[href^="mailto:"]').length,
      filas: [...document.querySelectorAll('[data-gen="titular"] > div')].map(x => [x.querySelector('dt').textContent, x.querySelector('dd').textContent, x.getClientRects().length > 0]),
      vacia: [...document.querySelectorAll('[data-gen="titular"]')].every(x => x.hidden && !x.getClientRects().length),
      frases: [...document.querySelectorAll('[data-gen^="titular-"] p')].map(x => x.textContent),
      datos: [...document.querySelectorAll('#contacto dt')].map(x => x.textContent),
      sobra: document.documentElement.scrollWidth - innerWidth
    }));
    const t = k => T.textos[k][lang];
    const en = (k, datos) => t(k).replace(/\{([a-z]+)\}/g, (m, x) => datos[x]);
    ok(!/PENDIENTE|\{(titular|nif|domicilio|correo)\}/.test(d.texto), 'marcador visible');
    ok(d.sobra <= 0, 'desborde horizontal', d.sobra + ' px');
    if (!conDatos) {
      ok(d.mailto === 0, 'hay un enlace de correo sin correo', d.mailto);
      ok(d.filas.length === 0 && d.frases.length === 0 && d.vacia, 'se pinta algo del titular sin datos', JSON.stringify([d.filas, d.frases]));
      ok(!d.datos.includes(t('contact.email')), 'fila de correo en Contacto sin correo');
    } else if (pag === 'privacidad') {
      const esperado = [['legal.aviso.titularDt', 'nombre'], ['legal.aviso.nifDt', 'nif'], ['legal.aviso.domicilioTitularDt', 'domicilio'],
        ['legal.aviso.registroDt', 'registro'], ['contact.email', 'correo']].map(([k, c]) => [t(k), PRUEBA[c], true]);
      ok(JSON.stringify(d.filas) === JSON.stringify(esperado), 'filas del aviso legal', JSON.stringify(d.filas));
      const frases = [en('legal.priv.responsable', { titular: PRUEBA.nombre, nif: PRUEBA.nif, domicilio: PRUEBA.domicilio }), en('legal.priv.ejercerCorreo', { correo: PRUEBA.correo })];
      ok(JSON.stringify(d.frases) === JSON.stringify(frases), 'responsable y ejercicio de derechos', JSON.stringify(d.frases));
      ok(d.mailto === 2, 'enlaces de correo en el aviso legal', d.mailto);
    } else {
      ok(d.datos.includes(t('contact.email')) && d.mailto === 1, 'el correo no está en Contacto', d.datos.join(', '));
    }
    f.push(...await problemasDeRegistro(p, registro, { esperado: 200 }));
    if (f.length) await entorno.capturar(p, 'titular ' + pag + ' ' + lang);
    return f;
  } finally {
    await ctx.close();
  }
}

function casos() {
  const lista = [];
  for (const pag of ['privacidad', 'pizarra']) for (const lang of ['es', 'en', 'nl']) for (const conDatos of [false, true]) {
    lista.push({ id: ['titular', pag, lang, conDatos ? 'con datos de prueba' : 'sin datos'].join(' · '), pagina: pag, rapido: lang === 'es', ejecutar: e => ejecutar(e, pag, lang, conDatos) });
  }
  return lista;
}

module.exports = { nombre: 'titular', descripcion: 'huecos del aviso legal: ocultos sin datos y completos con datos de prueba', casos };
