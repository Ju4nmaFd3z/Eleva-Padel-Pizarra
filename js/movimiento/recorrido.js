/* ================================================================
   Eleva Pádel — movimiento/recorrido.js (PROTOTIPO, propuesta A)
   Recorrido de cámara por la pista a la luz del día, guiado por el scroll
   nativo: .recorrido mide 280 svh y su marco es position: sticky (nada de
   pin ni de inercia cambiada). Progreso p = cuánto se ha recorrido el
   tramo (0 → 1). Encuadres (pista.js, VISTAS): vista general → altura del
   jugador → junto a la red → desde el fondo → vista alta de salida.
   · Con WebGL2 y GPU (mismas condiciones que la pista del hero, tres-d.js)
     se crea la escena de día en un lienzo propio cuando el tramo está a
     una pantalla de distancia, y solo pinta cuando cambia el progreso.
   · Sin ellas, tres encuadres renderizados (general, red, fondo), opacos,
     se suceden con una cortinilla (clip-path) en el centro de cada tramo:
     nunca dos a la vez (sin doble exposición).
   · Sin JS o con movimiento reducido (sin html.mov) no se carga: queda un
     solo encuadre, estático (main.css).
   Riesgo conocido: es un segundo contexto WebGL en la página (el del hero
   sigue vivo, congelado). Medir en móvil antes de implantarlo.
   ================================================================ */
(function () {
  'use strict';
  var M = window.ElevaMov;
  if (!M) return;

  var script = document.currentScript;
  var version = script && /[?&]v=([^&]+)/.exec(script.src);
  var URL_PISTA = './pista.js' + (version ? '?v=' + version[1] : '');

  var raiz, marco, cuadros = [], lienzo = null, pista = null, VISTAS = null;
  var activo = false, pausado = true, cargando = false, pendiente = false, ultimo = -1;
  var io = null;
  var tactil = window.matchMedia('(pointer: coarse)');
  var vertical = window.matchMedia('(max-aspect-ratio: 1/1)');
  var RUTA = ['general', 'jugador', 'red', 'fondo', 'alta'];

  function progreso() {
    var r = raiz.getBoundingClientRect();
    var tramo = r.height - window.innerHeight;
    return tramo > 0 ? M.limitar(-r.top / tramo, 0, 1) : 0;
  }

  function suave(t) { return t * t * (3 - 2 * t); }
  function mezclar(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function camara(p) {
    var n = RUTA.length - 1, x = p * n, i = Math.min(n - 1, Math.floor(x)), t = suave(x - i);
    var a = VISTAS[RUTA[i]], b = VISTAS[RUTA[i + 1]];
    return { pos: mezclar(a.pos, b.pos, t), mira: mezclar(a.mira, b.mira, t), fov: a.fov + (b.fov - a.fov) * t };
  }

  /* Sin WebGL: cortinilla entre los tres encuadres. Cada tramo descansa
     en su encuadre y el siguiente entra de derecha a izquierda en el 40 %
     central del tramo */
  function fundir(p) {
    var n = cuadros.length - 1;
    cuadros.forEach(function (c, i) {
      if (!i) return;
      var r = suave(M.limitar((p * n - (i - 1) - 0.3) / 0.4, 0, 1));
      c.style.clipPath = r >= 1 ? 'none' : 'inset(0 0 0 ' + ((1 - r) * 100).toFixed(2) + '%)';
    });
  }

  function pintar() {
    pendiente = false;
    if (!activo || pausado) return;
    var p = progreso();
    if (Math.abs(p - ultimo) < 1e-4) return;
    ultimo = p;
    if (pista) pista.pintar({ camara: camara(p) });
    else fundir(p);
  }
  function pedir() { if (!pendiente) { pendiente = true; requestAnimationFrame(pintar); } }

  function apto() {
    if (M.reducido() || !('WebGL2RenderingContext' in window)) return false;
    var c = navigator.connection;
    if (c && (c.saveData || /(^|-)2g$/.test(c.effectiveType || ''))) return false;
    if (navigator.deviceMemory && navigator.deviceMemory < 4) return false;
    try {
      var k = document.createElement('canvas');
      var gl = k.getContext('webgl2', { failIfMajorPerformanceCaveat: true });
      if (!gl) return false;
      var info = gl.getExtension('WEBGL_debug_renderer_info');
      var nombre = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
      var perder = gl.getExtension('WEBGL_lose_context');
      if (perder) perder.loseContext();
      return !/swiftshader|llvmpipe|software|basic render/i.test(nombre);
    } catch (e) { return false; }
  }

  function medir() {
    if (!pista || !marco) return;
    var r = marco.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, tactil.matches ? 1.5 : 2);
    pista.redimensionar(r.width, r.height, dpr, vertical.matches ? 'vertical' : 'horizontal');
    ultimo = -1; pedir();
  }

  function cargar() {
    if (pista || cargando || !activo || !apto()) return;
    cargando = true;
    import(URL_PISTA).then(function (mod) {
      VISTAS = mod.VISTAS;
      lienzo = document.createElement('canvas');
      lienzo.className = 'recorrido-lienzo';
      marco.appendChild(lienzo);
      return mod.crearPista(lienzo, {
        luz: 'tarde', alfa: true,
        suavizado: !tactil.matches && (window.devicePixelRatio || 1) < 2,
        ceder: function () { return new Promise(function (r) { setTimeout(r, 0); }); }
      });
    }).then(function (p) {
      cargando = false;
      if (!activo) { p.destruir(); return; }
      pista = p;
      lienzo.addEventListener('webglcontextlost', function (e) { e.preventDefault(); quitar(); });
      medir();
      pista.pintar({ camara: camara(progreso()) });
      requestAnimationFrame(function () { raiz.classList.add('recorrido-vivo'); });
    }).catch(function (err) {
      cargando = false;
      console.info('[Eleva recorrido] se quedan los encuadres fijos:', err && err.message);
      quitar();
    });
  }

  function quitar() {
    if (raiz) raiz.classList.remove('recorrido-vivo');
    if (pista) { try { pista.destruir(); } catch (e) { /* no-op */ } }
    pista = null;
    if (lienzo && lienzo.parentNode) lienzo.parentNode.removeChild(lienzo);
    lienzo = null; ultimo = -1;
  }

  M.registrar('recorrido', {
    activar: function () {
      raiz = document.querySelector('.recorrido');
      marco = raiz && raiz.querySelector('.recorrido-marco');
      if (!marco) return;
      cuadros = Array.prototype.slice.call(marco.querySelectorAll('.recorrido-cuadro'));
      activo = true; pausado = false;
      window.addEventListener('scroll', pedir, { passive: true });
      window.addEventListener('resize', medir);
      /* la escena se crea cuando el tramo está a una pantalla */
      if ('IntersectionObserver' in window) {
        io = new IntersectionObserver(function (e) {
          if (e.some(function (x) { return x.isIntersecting; })) {
            var crear = function () { cargar(); };
            if ('requestIdleCallback' in window) requestIdleCallback(crear, { timeout: 1500 }); else setTimeout(crear, 200);
            io.disconnect();
          }
        }, { rootMargin: '100% 0px' });
        io.observe(raiz);
      }
      pedir();
    },
    pausar: function () { pausado = true; },
    reanudar: function () { pausado = false; ultimo = -1; pedir(); },
    reenganchar: function () { ultimo = -1; medir(); pedir(); },
    desactivar: function () {
      activo = false; pausado = true;
      window.removeEventListener('scroll', pedir);
      window.removeEventListener('resize', medir);
      if (io) io.disconnect();
      quitar();
      cuadros.forEach(function (c) { c.style.clipPath = ''; });
    }
  }, { raiz: '.recorrido' });
})();
