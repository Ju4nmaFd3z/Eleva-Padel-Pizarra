/* ================================================================
   Eleva Pádel — movimiento/recorrido.js · PROTOTIPO de la propuesta C
   Recorrido de cámara por la pista guiado por el scroll NATIVO (sin
   secuestrarlo): el bloque .recorrido es alto (css/movimiento.css) y su
   escena va fija con position: sticky; el progreso sale solo de la caja
   del bloque frente a la ventana. Pasos (solo lo confirmado: pista
   exterior, de cristal, con LED, medidas FIP; ni puertas ni colocación de
   las cuatro pistas): plano cenital con sus cotas → vista general desde la
   esquina → encendido de las LED → altura del jugador → junto a la red →
   desde el fondo → vuelta al plano.
   · Con WebGL apto (las mismas condiciones que tres-d.js): la escena 3D de
     día (pista.js, pintarLibre) en su propio lienzo, creada al acercarse
     el bloque y pintada solo cuando cambia el progreso.
   · Sin WebGL: las cinco vistas renderizadas se relevan por pasos.
   · Sin JS o con movimiento reducido: el bloque es una sola vista (el
     plano con sus cotas), de alto normal (main.css).
   ================================================================ */
(function () {
  'use strict';
  var M = window.ElevaMov;
  if (!M) return;

  var script = document.currentScript;
  var version = script && /[?&]v=([^&]+)/.exec(script.src);
  var URL_PISTA = './pista.js' + (version ? '?v=' + version[1] : '');
  var GIRO = Math.PI / 2;

  /* Fotogramas clave: en qué punto del recorrido (0-1) y con qué cámara.
     vista: la imagen renderizada equivalente (relevo sin WebGL). */
  var CLAVES = [
    { t: 0.00, pos: [0, 30, 0.6], mira: [0, 0, 1.2], fov: 46, giro: GIRO, led: 0.55, vista: 0, cotas: 1 },
    { t: 0.08, pos: [0, 30, 0.6], mira: [0, 0, 1.2], fov: 46, giro: GIRO, led: 0.55, vista: 0, cotas: 1 },
    { t: 0.24, pos: [15, 12, 19], mira: [0, 0.6, 0], fov: 38, giro: 0, led: 0.55, vista: 1, cotas: 0 },
    { t: 0.40, pos: [12, 8, 14], mira: [0, 0.8, 0], fov: 40, giro: 0, led: 2.2, vista: 1, cotas: 0 },
    { t: 0.56, pos: [1.4, 1.7, 8.6], mira: [-0.4, 1.1, -6], fov: 50, giro: 0, led: 1.2, vista: 2, cotas: 0 },
    { t: 0.72, pos: [4.4, 1.25, 1.6], mira: [-3.2, 0.8, -2.2], fov: 50, giro: 0, led: 0.9, vista: 3, cotas: 0 },
    { t: 0.88, pos: [0, 3.4, 14.5], mira: [0, 1, 0], fov: 44, giro: 0, led: 0.9, vista: 4, cotas: 0 },
    { t: 1.00, pos: [0, 30, 0.6], mira: [0, 0, 1.2], fov: 46, giro: GIRO, led: 0.55, vista: 0, cotas: 1 }
  ];

  var bloque, escena, vistas = [], cotas, lienzo = null, pista = null, cargando = false;
  var activo = false, pausado = true, pendiente = false, ultimo = -1, io = null;
  var vertical = window.matchMedia('(max-aspect-ratio: 1/1)');

  function apto() {
    if (M.reducido() || !('WebGL2RenderingContext' in window)) return false;
    var c = navigator.connection;
    if (c && (c.saveData || /(^|-)2g$/.test(c.effectiveType || ''))) return false;
    if (navigator.deviceMemory && navigator.deviceMemory < 4) return false;
    return hayGPU();
  }
  /* Sin GPU (WebGL por software) no se crea la escena: se relevan las vistas */
  var gpu = null;
  function hayGPU() {
    if (gpu !== null) return gpu;
    gpu = false;
    try {
      var c = document.createElement('canvas'); c.width = c.height = 1;
      var gl = c.getContext('webgl2', { failIfMajorPerformanceCaveat: true });
      if (gl) {
        var info = gl.getExtension('WEBGL_debug_renderer_info');
        gpu = !/swiftshader|llvmpipe|software|basic render/i.test(info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '');
        var x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext();
      }
    } catch (e) { gpu = false; }
    return gpu;
  }
  function suave(x) { return x * x * (3 - 2 * x); }
  function mezclar(a, b, k) { return a.map(function (v, i) { return v + (b[i] - v) * k; }); }

  function camara(p) {
    var i = 0;
    while (i < CLAVES.length - 2 && p > CLAVES[i + 1].t) i++;
    var a = CLAVES[i], b = CLAVES[i + 1];
    var k = suave(M.limitar((p - a.t) / Math.max(1e-6, b.t - a.t), 0, 1));
    var fov = a.fov + (b.fov - a.fov) * k;
    var ver = vertical.matches;
    return {
      pos: mezclar(a.pos, b.pos, k), mira: mezclar(a.mira, b.mira, k),
      /* en vertical se abre el campo y el plano no gira (la pista ya es vertical) */
      fov: ver ? Math.min(75, fov * 1.55) : fov,
      giro: ver ? 0 : a.giro + (b.giro - a.giro) * k,
      led: a.led + (b.led - a.led) * k, encendido: 1,
      vista: k < 0.5 ? a.vista : b.vista,
      cotas: a.cotas + (b.cotas - a.cotas) * k
    };
  }

  function progreso() {
    var r = bloque.getBoundingClientRect(), vh = window.innerHeight;
    return M.limitar(-r.top / Math.max(1, r.height - vh), 0, 1);
  }

  function pintar() {
    pendiente = false;
    if (!activo || pausado) return;
    var p = progreso();
    if (Math.abs(p - ultimo) < 1e-4) return;
    ultimo = p;
    var c = camara(p);
    if (cotas) cotas.style.opacity = c.cotas.toFixed(3);
    if (pista) pista.pintarLibre(c);
    else vistas.forEach(function (v, i) { v.classList.toggle('activa', i === c.vista); });
  }
  function pedir() { if (!pendiente) { pendiente = true; requestAnimationFrame(pintar); } }

  function medir() {
    if (!pista || !escena) return;
    var r = escena.getBoundingClientRect();
    pista.redimensionar(r.width, r.height, Math.min(window.devicePixelRatio || 1, 1.5), vertical.matches ? 'vertical' : 'horizontal');
    ultimo = -1; pedir();
  }

  function cargar() {
    if (pista || cargando || !apto()) return;
    cargando = true;
    import(URL_PISTA).then(function (mod) {
      lienzo = document.createElement('canvas');
      lienzo.className = 'recorrido-lienzo';
      escena.insertBefore(lienzo, cotas);
      return mod.crearPista(lienzo, { tema: 'dia', suavizado: (window.devicePixelRatio || 1) < 2 });
    }).then(function (p) {
      cargando = false;
      if (!activo) { p.destruir(); return; }
      pista = p;
      bloque.classList.add('recorrido-vivo');
      medir();
    }).catch(function (e) {
      cargando = false;
      console.info('[Eleva recorrido] se quedan las vistas fijas:', e && e.message);
      if (lienzo && lienzo.parentNode) lienzo.parentNode.removeChild(lienzo);
      lienzo = null;
    });
  }

  M.registrar('recorrido', {
    activar: function () {
      bloque = document.querySelector('.recorrido');
      if (!bloque) return;
      escena = bloque.querySelector('.recorrido-escena');
      vistas = Array.prototype.slice.call(bloque.querySelectorAll('.recorrido-vista'));
      cotas = bloque.querySelector('.recorrido-cotas');
      activo = true; pausado = false;
      window.addEventListener('scroll', pedir, { passive: true });
      window.addEventListener('resize', medir);
      /* La escena se crea cuando el bloque está a menos de una pantalla */
      if ('IntersectionObserver' in window) {
        io = new IntersectionObserver(function (e) { if (e.some(function (x) { return x.isIntersecting; })) cargar(); }, { rootMargin: '100% 0px' });
        io.observe(bloque);
      }
      ultimo = -1; pedir();
    },
    pausar: function () { pausado = true; },
    reanudar: function () { pausado = false; ultimo = -1; pedir(); },
    reenganchar: function () { ultimo = -1; medir(); pedir(); },
    desactivar: function () {
      activo = false; pausado = true;
      window.removeEventListener('scroll', pedir);
      window.removeEventListener('resize', medir);
      if (io) io.disconnect();
      if (pista) { try { pista.destruir(); } catch (e) { /* no-op */ } }
      pista = null;
      if (lienzo && lienzo.parentNode) lienzo.parentNode.removeChild(lienzo);
      lienzo = null;
      if (bloque) bloque.classList.remove('recorrido-vivo');
      vistas.forEach(function (v) { v.classList.remove('activa'); });
      if (cotas) cotas.style.opacity = '';
    }
  }, { raiz: '.recorrido' });
})();
