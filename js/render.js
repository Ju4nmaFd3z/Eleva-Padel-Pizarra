/* ================================================================
   Eleva Pádel — render.js
   Convierte el manifest de un club en HTML. Lo usan:
   · tools/generar.js (Node), que escribe el HTML en español en la página,
     para que todo lo confirmado se vea sin JavaScript;
   · js/main.js (navegador), que vuelve a pintar al cambiar de idioma.
   Regla: un dato vacío o marcado PENDIENTE_* no se pinta, y una sección
   sin datos se oculta. Los avisos con fecha (eventos) NO pasan por aquí:
   solo los pinta el navegador, para que caduquen solos.
   ================================================================ */
(function (root) {
  'use strict';

  var POOLS_BASE = '../assets/pools/opt/';
  var ASSETS = '../assets/';

  /* Iconos: Lucide (sprite assets/icons/lucide.svg, color del texto) y
     glifos oficiales de WhatsApp e Instagram (assets/marcas/, sin modificar,
     siempre junto a su nombre escrito, nunca en su lugar). */
  function icono(id) {
    return '<svg class="icono" aria-hidden="true" focusable="false"><use href="' + ASSETS + 'icons/lucide.svg#' + id + '"></use></svg>';
  }
  function glifo(marca, color) {
    return '<img class="glifo" src="' + ASSETS + 'marcas/' + marca + '-glifo-' + (color || 'blanco') + '.svg" width="20" height="20" alt="">';
  }

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function presente(v) {
    if (v == null || v === '' || v === false) return false;
    if (Array.isArray(v)) return v.length > 0;
    if (typeof v === 'string') return v.indexOf('PENDIENTE_') !== 0;
    return true;
  }

  /* Contexto de pintado: idioma y función de traducción de la interfaz.
     Un texto { es, en, nl } sin el idioma pedido (traducción pendiente) se
     pinta en español y su elemento lleva lang="es": nunca se presenta
     español como si fuera inglés o neerlandés. En español no cambia nada. */
  function crear(data, lang, t) {
    function L(v) {
      if (v == null) return '';
      if (typeof v === 'string') return v;
      return v[lang] || v.es || '';
    }
    /* ' lang="es"' si algún texto cae al español; '' si no (o si es neutro) */
    function la() {
      if (lang === 'es') return '';
      for (var i = 0; i < arguments.length; i++) {
        var v = arguments[i];
        if (v && typeof v === 'object' && !v[lang]) return ' lang="es"';
      }
      return '';
    }
    /* Texto suelto de una zona: dentro de <span lang="es"> si cae al español */
    function H(v) {
      return la(v) ? '<span lang="es">' + esc(L(v)) + '</span>' : esc(L(v));
    }
    function lista(items, cls) {
      return '<ul' + (cls ? ' class="' + cls + '"' : '') + '>' +
        items.map(function (i) { return '<li' + la(i) + '>' + esc(L(i)) + '</li>'; }).join('') + '</ul>';
    }
    /* antes / despues: HTML de icono ya construido (no texto del usuario) */
    function enlace(url, texto, cls, antes, despues) {
      return '<a' + (cls ? ' class="' + cls + '"' : '') + ' href="' + esc(url) +
        '" target="_blank" rel="noopener noreferrer">' + (antes || '') + '<span>' + esc(texto) + '</span>' + (despues || '') + '</a>';
    }

    var d = data || {};
    var c = d.contacto || {};
    var s = {};   /* id → { html, visible } */

    /* El club */
    var filas = [];
    if (d.instalaciones && presente(d.instalaciones.items)) {
      filas.push([t('club.facilities'), lista(d.instalaciones.items)]);
    }
    if (presente(c.horario)) filas.push([t('club.hours'), '<p class="con-icono">' + icono('clock') + '<span' + la(c.horario) + '>' + esc(L(c.horario)) + '</span></p>']);
    if (d.reservas && presente(c.reservas)) {
      filas.push([t('club.bookings'), '<p' + la(d.reservas.canales) + '>' + esc(L(d.reservas.canales)) + '</p>' +
        enlace(c.reservas, t('club.bookOnline'), 'enlace', '', icono('external-link'))]);
    }
    /* El club, Contacto y Colaborar van sobre claro (propuesta B): glifos en negro, oficiales */
    if (presente(c.comunidad)) filas.push([t('club.community'), enlace(c.comunidad, t('contact.communityLink'), 'enlace', glifo('whatsapp', 'negro'))]);
    s.club = {
      html: filas.map(function (f) { return '<div class="dato"><dt>' + esc(f[0]) + '</dt><dd>' + f[1] + '</dd></div>'; }).join(''),
      visible: filas.length > 0
    };

    /* Recorrido del hero (propuesta B): las instalaciones confirmadas, una
       frase por tramo del recorrido de cámara (el mismo texto que la ficha) */
    var hayRecorrido = !!(d.instalaciones && presente(d.instalaciones.items));
    s.recorrido = {
      html: hayRecorrido ? d.instalaciones.items.map(function (i) {
        return '<li class="paso"><p class="paso-texto"' + la(i) + '>' + esc(L(i)) + '</p></li>';
      }).join('') : '',
      visible: hayRecorrido
    };

    /* Tarifas de pista: cada tramo con sus duraciones y precios, tal cual */
    var tp = (d.tarifas || {}).pistas;
    var hayTarifas = presente(tp) && presente(tp.tramos);
    /* El aviso dice si el precio es por pista (confirmado) y con IVA */
    var porPista = tp && tp.unidad && tp.unidad.porPista === true;
    var clAviso = d.tarifas && d.tarifas.ivaIncluido === true ? (porPista ? 'club.ratesPerCourtVat' : 'classes.vat') : '';
    /* t('clave') literal: tools/i18n.js busca así los usos de cada clave */
    var aviso = clAviso ? '<p class="aviso-iva"' + (t.falta && t.falta(clAviso) ? ' lang="es"' : '') + '>' +
      esc(porPista ? t('club.ratesPerCourtVat') : t('classes.vat')) + '</p>' : '';
    s.tarifas = {
      html: hayTarifas ? (aviso +
        '<div class="tramos">' + tp.tramos.map(function (tr) {
          /* la hora y su «h» nunca se separan («17:00 h» no se parte a 320 px) */
          return '<div class="tramo"><h4' + la(tr.cuando) + '>' + esc(L(tr.cuando)).replace(/(\d{1,2}:\d{2}) h\b/g, '<span class="sin-corte">$1 h</span>') + '</h4><dl class="tarifa">' +
            tr.precios.map(function (x) {
              return '<div><dt' + la(x.duracion) + '>' + esc(L(x.duracion)) + '</dt><dd' + la(x.precio) + '>' + esc(L(x.precio)) + '</dd></div>';
            }).join('') + '</dl></div>';
        }).join('') + '</div>') : '',
      visible: hayTarifas
    };

    /* Clases */
    function tarjeta(b) {
      if (!b) return '';
      /* La cifra del precio va aparte para pintarla a escala grande */
      return '<article class="tarjeta' + (presente(b.precio) ? ' tarjeta-precio' : '') + '">' +
        '<h3 class="tarjeta-titulo"' + la(b.titulo) + '>' + esc(L(b.titulo)) + '</h3>' +
        (presente(b.precio) ? '<p class="precio">' + esc(b.precio).replace(/^([\d.,]+)/, '<span class="precio-cifra">$1</span>') +
          ' <span class="precio-unidad"' + la(b.unidad) + '>' + esc(L(b.unidad)) + '</span></p>' : '') +
        (presente(b.detalle) ? lista(b.detalle, 'lista') : '') +
        '</article>';
    }
    var tf = d.tarifas || {};
    var cl = presente(tf.clases) ? tf.clases : null;
    var inf = presente(tf.infantil) ? tf.infantil : null;
    s.clases = {
      html: (cl ? tarjeta(cl.grupo) + tarjeta(cl.otras) : '') + (inf ? tarjeta(inf) : ''),
      visible: !!(cl || inf)
    };

    /* Actividades extraescolares: dentro de Clases y aparte de la escuela
       infantil (no comparten grupos ni precios). Una tarjeta con los grupos
       (nombre y edad | días y horas) y otra con la cuota mensual por días a
       la semana, como las tarifas de pista. */
    var ex = d.extraescolares;
    var hayGrupos = presente(ex) && presente(ex.grupos) && presente(ex.grupos.items);
    var hayCuota = presente(ex) && presente(ex.cuota) && presente(ex.cuota.items);
    var hayExtra = hayGrupos || hayCuota;
    function hora(h) { return '<time datetime="' + esc(h) + '">' + esc(h) + '</time>'; }
    function parrafo(v, cls) { return presente(v) ? '<p' + (cls ? ' class="' + cls + '"' : '') + la(v) + '>' + esc(L(v)) + '</p>' : ''; }
    s.extraescolares = {
      html: hayExtra ? parrafo(ex.edades, 'extra-edades') +
        (presente(ex.detalle) ? lista(ex.detalle, 'lista') : '') +
        '<div class="tarjetas extra-tarjetas">' +
        (hayGrupos ? '<article class="tarjeta"><h4 class="tarjeta-titulo"' + la(ex.grupos.titulo) + '>' + esc(L(ex.grupos.titulo)) + '</h4>' +
          '<ul class="extra-grupos">' + ex.grupos.items.map(function (g) {
            return '<li><span><span class="extra-grupo"' + la(g.nombre) + '>' + esc(L(g.nombre)) + '</span> ' +
              '<span' + la(g.edad) + '>' + esc(L(g.edad)) + '</span></span> ' +
              '<span><span class="extra-dias"' + la(g.dias) + '>' + esc(L(g.dias)) + '</span> ' +
              '<span class="extra-horas">' + hora(g.desde) + '–' + hora(g.hasta) + '</span></span></li>';
          }).join('') + '</ul></article>' : '') +
        (hayCuota ? '<article class="tarjeta"><h4 class="tarjeta-titulo"' + la(ex.cuota.titulo) + '>' + esc(L(ex.cuota.titulo)) + '</h4>' +
          '<dl class="tarifa">' + ex.cuota.items.map(function (x) {
            return '<div><dt' + la(x.cuando) + '>' + esc(L(x.cuando)) + '</dt><dd>' + esc(x.precio) + '</dd></div>';
          }).join('') + '</dl></article>' : '') +
        '</div>' +
        (presente(ex.plazas) ? parrafo(ex.plazas.texto, 'extra-plazas') : '') + parrafo(ex.contacto) : '',
      visible: hayExtra
    };
    /* La sección de Clases se ve también si solo hubiera extraescolares */
    s.clases.visible = s.clases.visible || hayExtra;

    /* Pools: insignias reales */
    var p = d.pools;
    var hayPools = !!(p && presente(p.insignias));
    /* Cada insignia es una pieza con dos caras: delante la imagen (recortada
       en círculo por CSS); detrás, el mismo texto del alt (nada nuevo): su
       nombre (traducible) y el del club. El alt se compone de los dos,
       separados por una coma (el lector de pantalla no lee el punto medio).
       js/movimiento/tacto.js la convierte en botón para girarla; sin JS el
       reverso no se ve. El color de cada insignia (manifest, muestreado de
       su imagen) es el único que marca su categoría: aro y reverso. */
    function color(v) { return /^#[0-9a-f]{6}$/i.test(v || '') ? v : ''; }
    s.pools = {
      html: hayPools ? p.insignias.map(function (i) {
        var b = POOLS_BASE + i.img;
        var nombre = L(i.nombre), club = (d.sede || {}).nombre || '';
        var estilo = (color(i.color) ? '--acento:' + color(i.color) + ';' : '') +
          (color(i.colorAro) ? '--acento-aro:' + color(i.colorAro) + ';' : '');
        return '<li class="insignia"' + la(i.nombre) + (estilo ? ' style="' + estilo + '"' : '') + '>' +
          '<span class="insignia-pieza">' +
          '<span class="insignia-cara"><picture>' +
          '<source type="image/avif" srcset="' + b + '-240.avif 240w, ' + b + '-480.avif 480w, ' + b + '-720.avif 720w" ' +
          'sizes="(min-width: 64rem) 14rem, (min-width: 40rem) 30vw, 45vw">' +
          '<img src="' + b + '-480.jpg" width="480" height="480" loading="lazy" decoding="async" alt="' + esc(club ? nombre + ', ' + club : nombre) + '">' +
          '</picture></span>' +
          '<span class="insignia-dorso" aria-hidden="true"><span class="insignia-nombre">' + esc(nombre) + '</span>' +
          (club ? '<span class="insignia-club">' + esc(club) + '</span>' : '') +
          '</span></span></li>';
      }).join('') : '',
      visible: hayPools
    };
    s['pools-texto'] = { html: hayPools ? H(p.texto) : '', visible: hayPools };
    /* Nota bajo las insignias (qué son SNP y Rocha) */
    var hayNota = hayPools && presente(p.nota);
    s['pools-nota'] = { html: hayNota ? H(p.nota) : '', visible: hayNota };

    /* Horario semanal (cartel): día y hora | pool y pistas, una fila por pool */
    var ph = p && p.horario;
    var hayHorario = presente(ph) && presente(ph.items);
    s['pools-horario'] = {
      html: hayHorario ? '<h3' + la(ph.titulo) + '>' + esc(L(ph.titulo)) + '</h3><ul class="horario">' + ph.items.map(function (i) {
        return '<li><span class="horario-cuando"><span class="horario-dia"' + la(i.dia) + '>' + esc(L(i.dia)) + '</span> ' +
          '<time class="horario-hora" datetime="' + esc(i.hora) + '">' + esc(i.hora) + '</time></span> ' +
          '<span class="horario-que"><span class="horario-pool"' + la(i.pool) + '>' + esc(L(i.pool)) + '</span> ' +
          '<span class="horario-pistas"' + la(i.pistas) + '>(' + esc(L(i.pistas)) + ')</span></span></li>';
      }).join('') + '</ul>' : '',
      visible: hayHorario
    };

    /* Otros servicios */
    var os = d.otrosServicios;
    s.servicios = { html: presente(os) ? H(os.texto) : '', visible: presente(os) };

    /* Cancelaciones */
    var cn = d.cancelaciones;
    /* Cada norma, con su rótulo (lo que va antes de los dos puntos, si lo
       hay) en su propia pieza para destacarlo: el texto no cambia */
    function norma(i) {
      var txt = L(i), k = txt.indexOf(': ');
      return '<li' + la(i) + '>' + (k > 0 && k < 48 ? '<span class="norma-rotulo">' + esc(txt.slice(0, k + 1)) + '</span>' + esc(txt.slice(k + 1)) : esc(txt)) + '</li>';
    }
    s.cancelaciones = {
      html: presente(cn) ? [cn.pistas, cn.clases].filter(Boolean).map(function (b) {
        return '<div class="bloque"><h3' + la(b.titulo) + '>' + esc(L(b.titulo)) + '</h3><ul class="lista">' + b.items.map(norma).join('') + '</ul></div>';
      }).join('') + (cn.nota ? '<p class="nota"' + la(cn.nota) + '>' + esc(L(cn.nota)) + '</p>' : '') : '',
      visible: presente(cn)
    };

    /* Foto preparada con tools/fotos: <base>-<ancho>.{avif,webp,jpg} */
    function fotoPreparada(f, anchos, sizes, atributos) {
      function lista(ext) { return anchos.map(function (a) { return esc(f.base) + '-' + a + '.' + ext + ' ' + a + 'w'; }).join(', '); }
      return '<picture>' +
        '<source type="image/avif" srcset="' + lista('avif') + '" sizes="' + sizes + '">' +
        '<source type="image/webp" srcset="' + lista('webp') + '" sizes="' + sizes + '">' +
        '<img src="' + esc(f.base) + '-' + (anchos[1]) + '.jpg" srcset="' + lista('jpg') + '" sizes="' + sizes + '" width="' + esc(f.w) + '" height="' + esc(f.h) + '" loading="lazy" decoding="async"' + atributos + '>' +
        '</picture>';
    }

    /* Equipo: nombre siempre; foto, cargo y bio solo si están confirmados */
    s.equipo = {
      html: presente(d.equipo) ? d.equipo.map(function (m) {
        var foto = presente(m.foto)
          ? (m.foto.base ? fotoPreparada(m.foto, [320, 632], '(min-width: 40rem) 17rem, 50vw', ' class="persona-foto" alt=""')
            : '<img class="persona-foto" src="' + esc(m.foto) + '" width="632" height="800" loading="lazy" decoding="async" alt="">')
          : '<span class="persona-foto persona-inicial" aria-hidden="true">' + esc(String(m.nombre).charAt(0)) + '</span>';
        return '<li class="persona">' + foto + '<h3>' + esc(m.nombre) + '</h3>' +
          (presente(m.rol) ? '<p class="persona-rol"' + la(m.rol) + '>' + esc(L(m.rol)) + '</p>' : '') +
          (presente(m.bio) ? '<p' + la(m.bio) + '>' + esc(L(m.bio)) + '</p>' : '') + '</li>';
      }).join('') : '',
      visible: presente(d.equipo)
    };

    /* Patrocinadores: solo con la lista completa confirmada */
    var pt = d.patrocinadores || {};
    var hayPatro = pt.listaCompleta === true && presente(pt.items);
    s.patrocinadores = {
      html: hayPatro ? pt.items.map(function (x) {
        return '<li>' + esc(x.nombre) + (presente(x.tipo) ? ' <span' + la(x.tipo) + '>' + esc(L(x.tipo)) + '</span>' : '') + '</li>';
      }).join('') : '',
      visible: hayPatro
    };

    /* Colaborar con el club (anuncio de patrocinadores). El número solo se
       enlaza a WhatsApp (nunca tel:); data-wa: main.js le pone el mensaje en
       el idioma activo. El glifo va mudo (alt=""): la frase ya dice «por
       WhatsApp» y el lector de pantalla lo repetía. */
    var co = d.colaborar;
    var hayCol = presente(co) && typeof co === 'object' && presente(co.opciones);
    function contactoCol() {
      var partes = esc(L(co.contacto)).split('{numero}');
      if (partes.length !== 2 || !presente(co.numero) || !presente(c.whatsapp)) return '';
      /* La última palabra antes del número va unida al enlace (y lo que le
         sigue pegado, como el punto): el enlace nunca baja solo y deja la
         frase suelta */
      var antes = partes[0].match(/^([\s\S]*?)(\S*\s*)$/);
      var despues = partes[1].match(/^(\S*)([\s\S]*)$/);
      return '<p class="colaborar-contacto"' + la(co.contacto) + '>' + antes[1] + '<span class="sin-corte">' + antes[2] +
        '<a class="enlace" href="https://wa.me/' + esc(c.whatsapp) + '" data-wa="wa.collab" target="_blank" rel="noopener noreferrer">' +
        '<img class="glifo" src="' + ASSETS + 'marcas/whatsapp-glifo-negro.svg" width="20" height="20" alt="">' +
        '<span>' + esc(co.numero) + '</span></a>' + despues[1] + '</span>' + despues[2] + '</p>';
    }
    s['colaborar-titulo'] = { html: hayCol ? H(co.titulo) : '', visible: hayCol };
    s.colaborar = {
      html: hayCol ? '<p class="colaborar-intro"' + la(co.intro) + '>' + esc(L(co.intro)) + '</p>' +
        '<h3' + la(co.opcionesTitulo) + '>' + esc(L(co.opcionesTitulo)) + '</h3>' + lista(co.opciones, 'colaborar-opciones') +
        (presente(co.disponibilidad) ? '<p class="colaborar-disponible"' + la(co.disponibilidad.texto) + '>' + esc(L(co.disponibilidad.texto)) + '</p>' : '') +
        (presente(co.cierre) ? '<p' + la(co.cierre) + '>' + esc(L(co.cierre)) + '</p>' : '') +
        (presente(co.pregunta) ? '<p class="colaborar-pregunta"' + la(co.pregunta) + '>' + esc(L(co.pregunta)) + '</p>' : '') +
        (presente(co.contacto) ? contactoCol() : '') : '',
      visible: hayCol
    };

    /* Galería: solo fotos reales, preparadas con tools/fotos */
    s.galeria = {
      html: presente(d.galeria) ? d.galeria.map(function (f) {
        return '<li' + la(f.alt) + '>' + fotoPreparada(f, [480, 960, 1440],
          '(min-width: 64rem) 33vw, (min-width: 40rem) 50vw, 100vw', ' alt="' + esc(L(f.alt)) + '"') + '</li>';
      }).join('') : '',
      visible: presente(d.galeria)
    };

    /* Titular (aviso legal): cada dato se pinta solo si está; las frases, solo
       con todo lo que nombran */
    var ti = d.titular || {};
    function correo(cls) { return '<a' + (cls ? ' class="' + cls + '"' : '') + ' href="mailto:' + esc(ti.correo) + '">' + esc(ti.correo) + '</a>'; }
    function frase(es, clave, datos) {
      var falta = false;
      var texto = esc(es).replace(/\{([a-z]+)\}/g, function (m, k) {
        if (!(k in datos)) falta = true;
        return datos[k] || '';
      });
      var cae = lang !== 'es' && t.falta && t.falta(clave);
      return falta ? '' : '<p' + (cae ? ' lang="es"' : '') + '>' + texto + '</p>';
    }
    var filas = [['nombre', 'legal.aviso.titularDt'], ['nif', 'legal.aviso.nifDt'], ['domicilio', 'legal.aviso.domicilioTitularDt'],
      ['registro', 'legal.aviso.registroDt'], ['correo', 'contact.email']].filter(function (f) { return presente(ti[f[0]]); });
    var rotulo = { 'legal.aviso.titularDt': t('legal.aviso.titularDt'), 'legal.aviso.nifDt': t('legal.aviso.nifDt'),
      'legal.aviso.domicilioTitularDt': t('legal.aviso.domicilioTitularDt'), 'legal.aviso.registroDt': t('legal.aviso.registroDt'),
      'contact.email': t('contact.email') };
    s.titular = {
      html: filas.map(function (f) {
        return '<div><dt>' + esc(rotulo[f[1]]) + '</dt><dd>' + (f[0] === 'correo' ? correo() : esc(ti[f[0]])) + '</dd></div>';
      }).join(''),
      visible: filas.length > 0
    };
    var datos = {};
    if (presente(ti.nombre)) datos.titular = esc(ti.nombre);
    if (presente(ti.nif)) datos.nif = esc(ti.nif);
    if (presente(ti.domicilio)) datos.domicilio = esc(ti.domicilio);
    var responsable = frase(t('legal.priv.responsable'), 'legal.priv.responsable', datos);
    s['titular-responsable'] = { html: responsable, visible: !!responsable };
    var ejercer = frase(t('legal.priv.ejercerCorreo'), 'legal.priv.ejercerCorreo', presente(ti.correo) ? { correo: correo() } : {});
    s['titular-correo'] = { html: ejercer, visible: !!ejercer };

    /* Contacto */
    var dc = [];
    if (presente(c.whatsapp)) dc.push(['WhatsApp', enlace('https://wa.me/' + c.whatsapp, c.whatsappDisplay, 'enlace', glifo('whatsapp', 'negro'))]);
    if (presente(c.instagram)) dc.push(['Instagram', enlace(c.instagram.url, c.instagram.handle, 'enlace', glifo('instagram', 'negro'))]);
    if (presente(c.direccion)) {
      dc.push([t('contact.address'), '<p class="con-icono">' + icono('map-pin') + '<span>' + esc(c.direccion) + '</span></p>' +
        (presente(c.mapsUrl) ? enlace(c.mapsUrl, t('contact.maps'), 'enlace', '', icono('external-link')) : '')]);
    }
    if (presente(c.comunidad)) dc.push([t('contact.community'), enlace(c.comunidad, t('contact.communityLink'), 'enlace', glifo('whatsapp', 'negro'))]);
    /* El correo, al final: no descoloca las filas de los demás */
    if (presente(ti.correo)) dc.push([t('contact.email'), correo('enlace')]);
    s.contacto = {
      html: dc.map(function (f) { return '<div class="dato"><dt>' + esc(f[0]) + '</dt><dd>' + f[1] + '</dd></div>'; }).join(''),
      visible: dc.length > 0
    };

    /* Plano estático (OpenStreetMap, ODbL): solo con coordenadas confirmadas */
    var hayMapa = presente(c.mapImage) && presente(c.geo) && presente(c.mapsUrl);
    s.mapa = {
      html: hayMapa ? '<a href="' + esc(c.mapsUrl) + '" target="_blank" rel="noopener noreferrer">' +
        '<img src="' + esc(c.mapImage) + '" width="1200" height="480" loading="lazy" decoding="async" alt="' + esc(t('contact.mapAlt')) + '"></a>' +
        '<figcaption>© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors</figcaption>' : '',
      visible: hayMapa
    };

    /* Pie */
    var pie = [];
    if (presente(c.whatsapp)) pie.push(enlace('https://wa.me/' + c.whatsapp, 'WhatsApp ' + c.whatsappDisplay, '', glifo('whatsapp')));
    if (presente(c.instagram)) pie.push(enlace(c.instagram.url, 'Instagram ' + c.instagram.handle, '', glifo('instagram')));
    if (presente(c.reservas)) pie.push(enlace(c.reservas, t('footer.bookings'), '', '', icono('external-link')));
    s['pie-contacto'] = { html: pie.map(function (x) { return '<li>' + x + '</li>'; }).join(''), visible: pie.length > 0 };

    return s;
  }

  /* JSON-LD del club (solo datos confirmados; nunca eventos ni horarios sin confirmar) */
  function jsonld(data, base) {
    var d = data || {}, c = d.contacto || {}, sede = d.sede || {};
    var url = base + '/' + sede.slug;
    var o = {
      '@context': 'https://schema.org',
      '@type': 'SportsActivityLocation',
      '@id': url + '#club',
      name: sede.nombre,
      url: url
    };
    if (presente(d.seo) && presente(d.seo.descripcion)) o.description = d.seo.descripcion;
    if (presente(d.seo) && presente(d.seo.imagen)) o.image = base + '/' + d.seo.imagen;
    if (presente(c.direccionPostal)) {
      o.address = Object.assign({ '@type': 'PostalAddress' }, c.direccionPostal);
    }
    if (presente(c.geo)) o.geo = { '@type': 'GeoCoordinates', latitude: c.geo.lat, longitude: c.geo.lng };
    if (presente(c.mapsUrl)) o.hasMap = c.mapsUrl;
    if (presente(c.instagram)) o.sameAs = [c.instagram.url];
    o.parentOrganization = { '@type': 'Organization', '@id': base + '/#organization', name: 'Eleva Pádel', url: base + '/' };
    return JSON.stringify(o, null, 2);
  }

  var api = { crear: crear, jsonld: jsonld, presente: presente, esc: esc };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ElevaRender = api;
})(this);
