/* ================================================================
   Eleva Pádel — pista.js (módulo ES, se importa bajo demanda)
   La pista del club en 3D. Todo en metros, medidas interiores.

   Reglamento: FIP, «Rules of Padel», versión «in force as of 1.01.2026»
   (https://www.padelfip.com/wp-content/uploads/2024/11/FIP-Rules-of-Padel.pdf),
   página 6 del documento (página 7 del PDF), diagrama «Laterales –
   Variante 1 (dimensiones interiores)». Cotas del lateral, de fondo a
   fondo: 2 m | 2 m | 12 ± 0,1 m (simétricos respecto a la red) | 2 m | 2 m.
   Texto de las medidas: versión «Review of application 01.01.2026»,
   págs. 5-7. El club confirmó la variante 1 (01/10/2026).
   · Pista de 10 × 20 m, red en la mitad.
   · Líneas de 5 cm: de saque a 6,95 m de la red; central de saque
     prolongada 20 cm más allá de cada línea de saque.
   · Red de 10 m: 0,88 m en el centro y 0,92 m en los extremos (postes de
     hasta 1,05 m: no se dibujan).
   · Fondos (10 m): 3 m de pared (en este club, cristal) + 1 m de malla
     (hasta 4 m).
   · Laterales, en cada extremo: primer tramo de 2 m con pared de 3 m de
     alto y 1 m de malla encima (hasta 4 m); segundo tramo de 2 m con pared
     de 2 m y malla encima hasta 3 m. Los 12 m centrales (6 m a cada lado
     de la red): malla hasta 3 m.
   El diagrama dibuja una puerta en el lateral: no se modela (no está
   confirmada). Tampoco color de suelo, focos, postes de luz, gradas ni
   entorno. La luz LED (confirmada) se expresa como iluminación de la
   escena y un brillo en el canto superior del cristal. Colores de la
   marca, sin fotorrealismo.

   Lo usan js/movimiento/tres-d.js (la escena viva) y el guion que
   renderiza la imagen fija del hero (assets/img/pista-*), para que las
   dos salgan de la misma escena y el relevo no se note.
   ================================================================ */
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, LineSegments,
  BufferGeometry, Float32BufferAttribute, ShaderMaterial, Vector3,
  DoubleSide, AdditiveBlending, LinearSRGBColorSpace, ColorManagement
} from '../../lib/three/three.eleva.js';

/* Paleta de las insignias (sRGB, 0-1). Se escribe tal cual: sin gestión de color. */
function rgb(hex) { return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255]; }
const CREMA = rgb(0xEDE4DC), CLARO = rgb(0xDBD2CC), ANILLO = rgb(0xA18572);
/* Atardecer (propuesta B): colores DERIVADOS de la paleta (PROPUESTA.md).
   Cénit = tinta #181411 (beige al 16 % sobre negro); horizonte = anillo
   #A18572 al 62 % sobre tinta = #6D5A4C; resplandor = beige #947E6B al 85 %
   sobre tinta = #83705F; bajo el horizonte = tinta al 50 % sobre negro =
   #0C0A09. Sin entorno modelado (ni edificios, ni árboles, ni focos): solo luz. */
const CENIT = rgb(0x181411), HORIZONTE = rgb(0x6D5A4C), SOL = rgb(0x83705F), SUELO = rgb(0x0C0A09);

/* Medidas (m) */
const ANCHO = 10, LARGO = 20, MEDIO_A = ANCHO / 2, MEDIO_L = LARGO / 2;
const LINEA = 0.05, SAQUE = 6.95, PROLONGA = 0.20;
const RED_CENTRO = 0.88, RED_EXTREMO = 0.92;

/* Encuadres de referencia. La imagen fija se renderiza con estas mismas
   proporciones y se muestra con object-fit: cover; la escena viva recorta
   igual (setViewOffset), así que el primer fotograma coincide con la foto. */
export const REFERENCIA = {
  horizontal: { ancho: 1920, alto: 1080 },
  vertical:   { ancho: 1000, alto: 2000 }
};

/* Cámara: vista alta (progreso 0) → altura de jugador (progreso 1).
   El jugador está en su campo, a 1,4 m del fondo, con los ojos a 1,7 m. */
const CAMARA = {
  horizontal: {
    fov: 34,
    alta: { pos: [11.5, 26, 20], mira: [-4.8, 0, 0.4] },
    baja: { pos: [1.4, 1.7, 8.6], mira: [-0.4, 1.1, -6] }
  },
  vertical: {
    fov: 46,
    alta: { pos: [3.2, 38, 17.5], mira: [0, 0, 4.8] },
    baja: { pos: [1.1, 1.7, 8.6], mira: [-0.3, 1.0, -6] }
  }
};

/* Vértices con la posición en el mundo (cielo y ola de las LED) */
const VERT_MUNDO = /* glsl */`
  varying vec2 vUv;
  varying vec3 vMundo;
  void main() {
    vUv = uv;
    vMundo = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

/* Recorrido de cámara guiado por el scroll (propuesta B): fotogramas clave
   (posición y punto de mira, m) a intervalos iguales del recorrido 0 → 1:
   vista general (= la imagen fija) · bajada con las LED encendiéndose ·
   altura del jugador · junto a la red · desde el fondo (tras el cristal) ·
   salida. Interpolación Catmull-Rom: sin saltos de velocidad. */
export const RECORRIDO = {
  horizontal: [
    { pos: [17, 10.5, 21],     mira: [-3.5, 1.6, -1.5] },
    { pos: [12.5, 5.5, 12],   mira: [-1.2, 0.6, -2] },
    { pos: [1.4, 1.7, 8.6],   mira: [-0.4, 1.1, -6] },
    { pos: [4.3, 1.25, 2.3],  mira: [-3.2, 0.8, -1.8] },
    { pos: [0.6, 2.3, -13.4], mira: [0, 1.1, 0] },
    { pos: [0, 8.5, -18.5],   mira: [0, 0, 2] }
  ],
  vertical: [
    { pos: [5, 17, 31],       mira: [0, -1.8, 2] },
    { pos: [7.5, 6.5, 15],    mira: [0, 0.6, -1] },
    { pos: [1.1, 1.7, 8.6],   mira: [-0.3, 1.0, -6] },
    { pos: [3.9, 1.3, 2.6],   mira: [-2.6, 0.8, -2.4] },
    { pos: [0.4, 2.4, -14.5], mira: [0, 1.0, 0] },
    { pos: [0, 10, -21],      mira: [0, 0, 1] }
  ]
};
function catmull(out, ks, campo, r) {
  const n = ks.length - 1, x = Math.min(n - 1e-6, Math.max(0, r * n)), i = Math.floor(x), t = x - i;
  const p0 = ks[Math.max(0, i - 1)][campo], p1 = ks[i][campo], p2 = ks[i + 1][campo], p3 = ks[Math.min(n, i + 2)][campo];
  const t2 = t * t, t3 = t2 * t;
  for (let k = 0; k < 3; k++) {
    out[k] = 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t3);
  }
  return out;
}

const VERT = /* glsl */`
  varying vec2 vUv;
  varying vec3 vLocal;
  attribute vec3 local;
  void main() {
    vUv = uv;
    vLocal = local;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

function material(frag, uniforms, extra) {
  return new ShaderMaterial(Object.assign({
    uniforms, vertexShader: VERT, fragmentShader: frag, transparent: true, depthWrite: false, side: DoubleSide
  }, extra || {}));
}

/* Geometría de rectángulos sueltos (posición, uv 0-1 y coordenada local en metros) */
function Quads() {
  const pos = [], uv = [], local = [], idx = [];
  return {
    /* a, b, c, d: esquinas (abajo-izq, abajo-der, arriba-der, arriba-izq); ancho/alto en m */
    add(a, b, c, d, w, h) {
      const n = pos.length / 3;
      pos.push(...a, ...b, ...c, ...d);
      uv.push(0, 0, 1, 0, 1, 1, 0, 1);
      local.push(0, 0, 0, w, 0, 0, w, h, 0, 0, h, 0);
      idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
    },
    geo() {
      const g = new BufferGeometry();
      g.setAttribute('position', new Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
      g.setAttribute('local', new Float32BufferAttribute(local, 3));
      g.setIndex(idx);
      return g;
    }
  };
}

/* Panel vertical en x = cte (lateral) o z = cte (fondo) */
function panelLateral(q, x, z0, z1, y0, y1) { q.add([x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0], Math.abs(z1 - z0), y1 - y0); }
function panelFondo(q, z, x0, x1, y0, y1) { q.add([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], Math.abs(x1 - x0), y1 - y0); }

/* Se crea por pasos (async): entre paso y paso cede el hilo principal
   (opciones.ceder, una función que devuelve una promesa), así ninguna tarea
   bloquea el scroll ni la entrada del usuario. */
export async function crearPista(canvas, opciones) {
  const op = opciones || {};
  const ceder = op.ceder || (() => Promise.resolve());
  ColorManagement.enabled = false;

  const renderer = new WebGLRenderer({
    canvas, antialias: op.suavizado !== false, alpha: false, powerPreference: 'high-performance',
    preserveDrawingBuffer: !!op.conservarImagen
  });
  renderer.outputColorSpace = LinearSRGBColorSpace;
  renderer.setClearColor(0x000000, 1);
  await ceder();

  const escena = new Scene();
  const pista = new Group();
  escena.add(pista);
  const camara = new PerspectiveCamera(34, 16 / 9, 0.1, 200);

  const enc = { value: 0 };               /* encendido de las LED: 0 penumbra, 1 iluminada */
  const noche = { value: 0 };             /* recorrido: 0 atardecer, 1 anochecido con todas las LED */

  /* ── Cielo de atardecer: un cubo lejano, color según la dirección ── */
  {
    const q = Quads(), R = 80;
    const v = [[-R, -R, -R], [R, -R, -R], [R, R, -R], [-R, R, -R], [-R, -R, R], [R, -R, R], [R, R, R], [-R, R, R]];
    const cara = (i, j, k, l) => q.add(v[i], v[j], v[k], v[l], 1, 1);
    cara(0, 1, 2, 3); cara(5, 4, 7, 6); cara(4, 0, 3, 7); cara(1, 5, 6, 2); cara(3, 2, 6, 7); cara(4, 5, 1, 0);
    const cielo = new Mesh(q.geo(), material(/* glsl */`
      uniform float uNoche; uniform vec3 uCenit, uHorizonte, uSol, uSuelo;
      varying vec3 vMundo;
      void main() {
        vec3 d = normalize(vMundo - cameraPosition);
        float h = d.y;
        float sol = pow(max(dot(normalize(d.xz + 1e-4), vec2(-0.8, -0.6)), 0.0), 3.0);
        vec3 horiz = mix(uHorizonte, uSol, sol * 0.8) * (1.0 - 0.55 * uNoche);
        vec3 arriba = mix(horiz, uCenit * (1.0 - 0.35 * uNoche), smoothstep(0.0, 0.55, h));
        /* bajo el horizonte, el resplandor se apaga hacia la oscuridad (sin suelo modelado) */
        vec3 abajo = mix(horiz, uSuelo, pow(smoothstep(0.0, 0.75, -h), 0.55));
        gl_FragColor = vec4(h >= 0.0 ? arriba : abajo, 1.0);
      }`, { uNoche: noche, uCenit: { value: CENIT }, uHorizonte: { value: HORIZONTE }, uSol: { value: SOL }, uSuelo: { value: SUELO } },
      { vertexShader: VERT_MUNDO, transparent: false, depthWrite: false, depthTest: false }));
    cielo.renderOrder = -1;
    escena.add(cielo);
  }

  /* ── Suelo: negro; la luz LED lo levanta hacia el centro ─────── */
  {
    const q = Quads();
    q.add([-MEDIO_A, 0, MEDIO_L], [MEDIO_A, 0, MEDIO_L], [MEDIO_A, 0, -MEDIO_L], [-MEDIO_A, 0, -MEDIO_L], ANCHO, LARGO);
    pista.add(new Mesh(q.geo(), material(/* glsl */`
      uniform float uEnc; uniform float uNoche;
      varying vec3 vLocal;
      void main() {
        vec2 p = (vLocal.xy - vec2(5.0, 10.0)) / vec2(8.0, 13.0);
        float charco = 1.0 - smoothstep(0.0, 1.0, length(p));
        vec3 penumbra = vec3(0.012, 0.011, 0.010);
        vec3 luz = mix(vec3(0.030, 0.027, 0.024), vec3(0.105, 0.092, 0.082), charco) * (0.75 + 0.5 * uNoche);
        gl_FragColor = vec4(mix(penumbra, luz, uEnc), 1.0);
      }`, { uEnc: enc, uNoche: noche }, { transparent: false, depthWrite: true })));
  }

  /* ── Líneas de 5 cm ───────────────────────────────────────── */
  {
    const q = Quads(), y = 0.004, m = LINEA / 2;
    const tira = (x0, z0, x1, z1) => q.add([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], 1, 1);
    for (const s of [-1, 1]) tira(-MEDIO_A, s * SAQUE - m, MEDIO_A, s * SAQUE + m);
    tira(-m, -(SAQUE + PROLONGA), m, SAQUE + PROLONGA);
    pista.add(new Mesh(q.geo(), material(/* glsl */`
      uniform float uEnc; uniform vec3 uColor;
      void main() { gl_FragColor = vec4(uColor * (0.32 + 0.68 * uEnc), 1.0); }`,
      { uEnc: enc, uColor: { value: CREMA } }, { transparent: false })));
  }

  await ceder();

  /* ── Cristal: planos translúcidos ─────────────────────────── */
  const cristal = Quads(), cantos = [];
  for (const s of [-1, 1]) {
    panelFondo(cristal, s * MEDIO_L, -MEDIO_A, MEDIO_A, 0, 3);
    cantos.push([[-MEDIO_A, 3, s * MEDIO_L], [MEDIO_A, 3, s * MEDIO_L]]);
    for (const x of [-MEDIO_A, MEDIO_A]) {
      panelLateral(cristal, x, s * 10, s * 8, 0, 3);
      panelLateral(cristal, x, s * 8, s * 6, 0, 2);
      cantos.push([[x, 3, s * 10], [x, 3, s * 8]], [[x, 2, s * 8], [x, 2, s * 6]]);
    }
  }
  pista.add(new Mesh(cristal.geo(), material(/* glsl */`
    uniform float uEnc; uniform vec3 uColor;
    varying vec2 vUv;
    void main() {
      float arriba = pow(vUv.y, 4.0);
      float a = 0.035 + uEnc * (0.035 + 0.13 * arriba);
      gl_FragColor = vec4(uColor, a);
    }`, { uEnc: enc, uColor: { value: CLARO } })));

  /* ── Malla metálica: retícula fina ────────────────────────── */
  const malla = Quads();
  for (const s of [-1, 1]) {
    panelFondo(malla, s * MEDIO_L, -MEDIO_A, MEDIO_A, 3, 4);
    for (const x of [-MEDIO_A, MEDIO_A]) {
      panelLateral(malla, x, s * 10, s * 8, 3, 4);
      panelLateral(malla, x, s * 8, s * 6, 2, 3);
    }
  }
  for (const x of [-MEDIO_A, MEDIO_A]) panelLateral(malla, x, -6, 6, 0, 3);
  const RETICULA = /* glsl */`
    uniform float uEnc; uniform vec3 uColor; uniform float uCelda; uniform float uAlfa;
    varying vec3 vLocal;
    void main() {
      vec2 c = vLocal.xy / uCelda;
      vec2 w = fwidth(c);
      vec2 g = abs(fract(c - 0.5) - 0.5) / max(w, 1e-4);
      float hilo = 1.0 - min(min(g.x, g.y), 1.0);
      /* Si la celda mide menos de ~3 px, la retícula se funde en un velo (sin muaré) */
      float densa = smoothstep(0.18, 0.4, max(w.x, w.y));
      float a = mix(hilo, 0.22, densa);
      gl_FragColor = vec4(uColor, a * uAlfa * (0.35 + 0.65 * uEnc));
    }`;
  pista.add(new Mesh(malla.geo(), material(RETICULA,
    { uEnc: enc, uColor: { value: ANILLO }, uCelda: { value: 0.1 }, uAlfa: { value: 0.75 } })));

  await ceder();

  /* ── Red: 10 m, 0,88 en el centro y 0,92 en los extremos ───── */
  const alturaRed = x => RED_CENTRO + (RED_EXTREMO - RED_CENTRO) * (x / MEDIO_A) * (x / MEDIO_A);
  {
    const q = Quads(), N = 20;
    for (let i = 0; i < N; i++) {
      const x0 = -MEDIO_A + (ANCHO * i) / N, x1 = -MEDIO_A + (ANCHO * (i + 1)) / N;
      q.add([x0, 0, 0], [x1, 0, 0], [x1, alturaRed(x1), 0], [x0, alturaRed(x0), 0], 0, 0);
    }
    const g = q.geo();
    /* coordenada local en metros reales para la retícula de la red */
    const p = g.getAttribute('position'), l = g.getAttribute('local');
    for (let i = 0; i < p.count; i++) l.setXYZ(i, p.getX(i) + MEDIO_A, p.getY(i), 0);
    pista.add(new Mesh(g, material(RETICULA,
      { uEnc: enc, uColor: { value: CLARO }, uCelda: { value: 0.045 }, uAlfa: { value: 0.4 } })));
  }

  /* ── Bordes finos: cristal y malla en color anillo ────────── */
  const bordes = [];
  const rect = (a, b, c, d) => bordes.push(...a, ...b, ...b, ...c, ...c, ...d, ...d, ...a);
  for (const s of [-1, 1]) {
    const z = s * MEDIO_L;
    rect([-MEDIO_A, 0, z], [MEDIO_A, 0, z], [MEDIO_A, 4, z], [-MEDIO_A, 4, z]);
    bordes.push(-MEDIO_A, 3, z, MEDIO_A, 3, z);
    for (const x of [-MEDIO_A, MEDIO_A]) {
      rect([x, 0, s * 10], [x, 0, s * 8], [x, 4, s * 8], [x, 4, s * 10]);
      rect([x, 0, s * 8], [x, 0, s * 6], [x, 3, s * 6], [x, 3, s * 8]);
      bordes.push(x, 3, s * 10, x, 3, s * 8, x, 2, s * 8, x, 2, s * 6);
    }
  }
  for (const x of [-MEDIO_A, MEDIO_A]) rect([x, 0, -6], [x, 0, 6], [x, 3, 6], [x, 3, -6]);
  {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(bordes, 3));
    g.setAttribute('uv', new Float32BufferAttribute(new Array((bordes.length / 3) * 2).fill(0), 2));
    g.setAttribute('local', new Float32BufferAttribute(new Array(bordes.length).fill(0), 3));
    pista.add(new LineSegments(g, material(/* glsl */`
      uniform float uEnc; uniform vec3 uColor;
      void main() { gl_FragColor = vec4(uColor, 0.45 + 0.4 * uEnc); }`,
      { uEnc: enc, uColor: { value: ANILLO } })));
  }

  /* ── Cinta superior de la red y verticales de sus extremos ── */
  {
    const v = [], N = 40;
    for (let i = 0; i < N; i++) {
      const x0 = -MEDIO_A + (ANCHO * i) / N, x1 = -MEDIO_A + (ANCHO * (i + 1)) / N;
      v.push(x0, alturaRed(x0), 0, x1, alturaRed(x1), 0);
    }
    v.push(-MEDIO_A, 0, 0, -MEDIO_A, RED_EXTREMO, 0, MEDIO_A, 0, 0, MEDIO_A, RED_EXTREMO, 0);
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(v, 3));
    g.setAttribute('uv', new Float32BufferAttribute(new Array((v.length / 3) * 2).fill(0), 2));
    g.setAttribute('local', new Float32BufferAttribute(new Array(v.length).fill(0), 3));
    pista.add(new LineSegments(g, material(/* glsl */`
      uniform float uEnc; uniform vec3 uColor;
      void main() { gl_FragColor = vec4(uColor, 0.5 + 0.5 * uEnc); }`,
      { uEnc: enc, uColor: { value: CREMA } })));
  }

  /* ── Brillo LED en el canto superior del cristal ──────────── */
  {
    const q = Quads(), H = 0.35;
    for (const [a, b] of cantos) {
      /* banda vertical centrada en el canto, en el plano del cristal */
      q.add([a[0], a[1] - H, a[2]], [b[0], b[1] - H, b[2]], [b[0], b[1] + H, b[2]], [a[0], a[1] + H, a[2]], 1, 2 * H);
    }
    /* Ola de encendido (recorrido): cada canto pasa de la luz de atardecer
       (40 %) a la plena con una ola que cruza la pista de fondo a fondo
       (z = -10 → 10) mientras avanza la noche */
    pista.add(new Mesh(q.geo(), material(/* glsl */`
      uniform float uEnc; uniform float uNoche; uniform vec3 uColor;
      varying vec2 vUv; varying vec3 vMundo;
      void main() {
        float d = abs(vUv.y - 0.5) * 2.0;
        float nucleo = 1.0 - smoothstep(0.0, 0.07, d);
        float halo = exp(-d * 5.0) * 0.35;
        float frente = mix(-13.0, 13.0, uNoche);
        float ola = 0.4 + 0.6 * (1.0 - smoothstep(frente - 1.5, frente + 1.5, vMundo.z));
        gl_FragColor = vec4(uColor * (nucleo + halo) * uEnc * ola, 1.0);
      }`, { uEnc: enc, uNoche: noche, uColor: { value: CREMA } }, { blending: AdditiveBlending, vertexShader: VERT_MUNDO })));
  }

  await ceder();

  /* ── Cámara ───────────────────────────────────────────────── */
  let modo = 'horizontal', ancho = 1, alto = 1;
  const pos = new Vector3(), mira = new Vector3(), a = new Vector3(), b = new Vector3();
  const suave = t => t * t * t * (t * (t * 6 - 15) + 10);   /* smootherstep */

  function redimensionar(w, h, dpr, orientacion) {
    ancho = Math.max(1, w); alto = Math.max(1, h);
    modo = orientacion || (w / h <= 1 ? 'vertical' : 'horizontal');
    renderer.setPixelRatio(dpr || 1);
    renderer.setSize(ancho, alto, false);
    const ref = REFERENCIA[modo];
    /* Recorte tipo object-fit: cover del encuadre de referencia */
    const k = Math.max(ancho / ref.ancho, alto / ref.alto);
    const fw = ref.ancho * k, fh = ref.alto * k;
    camara.aspect = ref.ancho / ref.alto;
    camara.fov = CAMARA[modo].fov;
    camara.setViewOffset(fw, fh, (fw - ancho) / 2, (fh - alto) / 2, ancho, alto);
  }

  /* estado: { progreso 0-1, px/py paralaje -1..1, giro (rad), encendido 0-1 } */
  const tmp = [0, 0, 0];
  /* estado: { recorrido 0-1 (propuesta B) o progreso 0-1, noche 0-1 opcional,
     px/py paralaje -1..1, giro (rad), encendido 0-1 } */
  function pintar(e) {
    const c = CAMARA[modo];
    let t;
    if (e.recorrido != null) {
      const r = Math.min(1, Math.max(0, e.recorrido));
      const ks = RECORRIDO[modo];
      pos.fromArray(catmull(tmp, ks, 'pos', r));
      mira.fromArray(catmull(tmp, ks, 'mira', r));
      /* paralaje amplio arriba, contenido desde la altura del jugador */
      t = Math.min(1, r * (ks.length - 1) / 2);
      noche.value = e.noche != null ? e.noche : suave(Math.min(1, Math.max(0, (r - 0.3) / 0.32)));
    } else {
      t = suave(Math.min(1, Math.max(0, e.progreso || 0)));
      pos.fromArray(c.alta.pos).lerp(b.fromArray(c.baja.pos), t);
      mira.fromArray(c.alta.mira).lerp(a.fromArray(c.baja.mira), t);
      noche.value = e.noche || 0;
    }
    /* Paralaje del ratón: más amplio arriba, contenido a la altura del jugador */
    const amp = 1.6 - 1.2 * t;
    pos.x += (e.px || 0) * amp;
    pos.y += (e.py || 0) * amp * 0.6;
    camara.position.copy(pos);
    camara.lookAt(mira);
    camara.updateProjectionMatrix();
    pista.rotation.y = e.giro || 0;
    enc.value = e.encendido == null ? 1 : e.encendido;
    renderer.render(escena, camara);
  }

  function destruir() {
    escena.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
    renderer.dispose();
  }

  return {
    renderer, redimensionar, pintar, destruir,
    /* Compila los shaders pieza a pieza, cediendo entre una y otra
       (KHR_parallel_shader_compile si existe) */
    async preparar() {
      if (!renderer.compileAsync) return;
      for (const pieza of pista.children.slice()) {
        await renderer.compileAsync(pieza, camara, escena);
        await ceder();
      }
    }
  };
}
