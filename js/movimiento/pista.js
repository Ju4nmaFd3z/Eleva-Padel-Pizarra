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
   confirmada). Tampoco gradas ni entorno.

   Luz: solo focos en postes. Disposición estándar de pista exterior,
   PENDIENTE de confirmar con el club (número y posición): 4 postes por
   fuera de los laterales, 2 a cada lado, a 6 m de la red, con 2
   proyectores cada uno; la parte baja de los proyectores, a 6 m (mismo
   reglamento, pág. 9 del documento, «Ilumination»: postes fuera de la
   pista y altura mínima de 6 m). Sin tiras de luz ni brillo en el
   cristal. Césped azul oscuro (CESPED).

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
const CREMA = rgb(0xEDE4DC), CLARO = rgb(0xDBD2CC);
/* Césped (color del material; en pantalla varía con la luz que recibe) */
const CESPED = rgb(0x15346B);
/* Acero pintado de la estructura, la malla y los postes */
const ACERO = rgb(0x6E6A67), ACERO_OSCURO = rgb(0x514E4C);
/* Luz de los proyectores (blanco apenas cálido) */
const LUZ = rgb(0xFFF6EA);
/* Atardecer (propuesta B): colores DERIVADOS de la paleta (PROPUESTA.md).
   Cénit = tinta #181411 (beige al 16 % sobre negro); horizonte = anillo
   #A18572 al 62 % sobre tinta = #6D5A4C; resplandor = beige #947E6B al 85 %
   sobre tinta = #83705F; bajo el horizonte = tinta al 50 % sobre negro =
   #0C0A09. Sin entorno modelado (ni edificios ni árboles). */
const CENIT = rgb(0x181411), HORIZONTE = rgb(0x6D5A4C), SOL = rgb(0x83705F), SUELO = rgb(0x0C0A09);

/* Medidas (m) */
const ANCHO = 10, LARGO = 20, MEDIO_A = ANCHO / 2, MEDIO_L = LARGO / 2;
const LINEA = 0.05, SAQUE = 6.95, PROLONGA = 0.20;
const RED_CENTRO = 0.88, RED_EXTREMO = 0.92;

/* Postes (x fuera del lateral, z desde la red) y altura de los proyectores */
const POSTE_X = MEDIO_A + 0.45, POSTE_Z = 6, FOCO_Y = 6.0;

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

/* Vértices con la posición en el mundo (cielo) */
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
   vista general (= la imagen fija) · bajada mientras anochece ·
   altura del jugador · junto a la red · desde el fondo (tras el cristal) ·
   salida. Interpolación Catmull-Rom: sin saltos de velocidad. */
export const RECORRIDO = {
  horizontal: [
    { pos: [17, 10.5, 21],     mira: [-3.5, 1.6, -1.5] },
    { pos: [14, 7.5, 3],     mira: [-1, 2.6, -0.5] },
    { pos: [1.4, 1.7, 8.6],   mira: [-0.4, 2.0, -6] },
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
    { pos: [0, 11, -24],      mira: [0, 0.5, 1] }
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
  varying vec3 vObj;          /* posición en la pista (m), sin el giro */
  attribute vec3 local;
  void main() {
    vUv = uv;
    vLocal = local;
    vObj = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

/* Iluminancia en el suelo de los 4 grupos de proyectores, en unidades
   relativas (≈1 en el centro de cada campo): inversa del cuadrado, ángulo de
   incidencia, haz asimétrico apuntado hacia la pista y sombra de la red. */
const FOCOS = /* glsl */`
  float foco(vec3 p, float sx, float sz) {
    vec3 L = vec3(sx * ${(POSTE_X - 0.2).toFixed(2)}, ${(FOCO_Y + 0.1).toFixed(2)}, sz * ${POSTE_Z.toFixed(2)});
    vec3 v = L - p;
    float d2 = dot(v, v);
    vec3 dir = v * inversesqrt(d2);
    vec3 eje = normalize(vec3(sx * 1.2, 0.0, sz * 4.6) - L);
    float haz = max(dot(-dir, eje), 0.0);
    float e = max(dir.y, 0.0) * haz * haz * haz * haz / d2;
    /* la red tapa parte de la luz que llega desde el otro campo */
    if (p.z * sz < 0.0) {
      vec3 q = p + v * (-p.z / v.z);
      float tapa = (1.0 - smoothstep(4.9, 5.1, abs(q.x))) * (1.0 - smoothstep(0.75, 0.95, q.y));
      e *= 1.0 - 0.5 * tapa;
    }
    return e;
  }
  float luz(vec3 p) {
    return 46.0 * (foco(p, -1.0, -1.0) + foco(p, 1.0, -1.0) + foco(p, -1.0, 1.0) + foco(p, 1.0, 1.0));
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
    add(a, b, c, d, w, h, k = 0) {
      const n = pos.length / 3;
      pos.push(...a, ...b, ...c, ...d);
      uv.push(0, 0, 1, 0, 1, 1, 0, 1);
      local.push(0, 0, k, w, 0, k, w, h, k, 0, h, k);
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

/* Caja recta (postes y proyectores): cada cara con su luz propia */
function caja(q, x, y, z, sx, sy, sz) {
  const x0 = x - sx / 2, x1 = x + sx / 2, y0 = y - sy / 2, y1 = y + sy / 2, z0 = z - sz / 2, z1 = z + sz / 2;
  const haciaPista = x > 0 ? 0 : 1;          /* la cara que mira a la pista recibe más */
  q.add([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], 1, 1, 0.75);
  q.add([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], 1, 1, 0.6);
  q.add([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], 1, 1, haciaPista ? 0.5 : 1);
  q.add([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], 1, 1, haciaPista ? 1 : 0.5);
  q.add([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], 1, 1, 0.85);
  q.add([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], 1, 1, 0.45);
}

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

  const enc = { value: 0 };               /* encendido de los focos: 0 apagados, 1 encendidos */
  const noche = { value: 0 };             /* recorrido: 0 atardecer, 1 anochecido */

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

  /* Luz ambiente del cielo (se apaga al anochecer) más la de los focos */
  const ILUMINA = /* glsl */`
    uniform float uEnc; uniform float uNoche; uniform vec3 uLuz;
  ` + FOCOS + /* glsl */`
    vec3 ilumina(vec3 p) {
      vec3 cielo = vec3(1.0, 0.93, 0.88) * mix(0.42, 0.2, uNoche);
      return cielo + uLuz * uEnc * min(luz(p), 1.5) * 0.85;
    }`;
  const conLuz = extra => Object.assign({ uEnc: enc, uNoche: noche, uLuz: { value: LUZ } }, extra);

  /* ── Césped azul: el color sale de la luz que le llega ───────── */
  {
    const q = Quads();
    q.add([-MEDIO_A, 0, MEDIO_L], [MEDIO_A, 0, MEDIO_L], [MEDIO_A, 0, -MEDIO_L], [-MEDIO_A, 0, -MEDIO_L], ANCHO, LARGO);
    pista.add(new Mesh(q.geo(), material(ILUMINA + /* glsl */`
      uniform vec3 uColor;
      varying vec3 vObj;
      void main() {
        /* fibra del césped: grano de 3 cm que se funde cuando no se distingue */
        vec2 c = vObj.xz / 0.03;
        float grano = fract(sin(dot(floor(c), vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
        float fino = 1.0 - smoothstep(0.5, 1.2, max(fwidth(c.x), fwidth(c.y)));
        gl_FragColor = vec4(uColor * (1.0 + 0.14 * grano * fino) * ilumina(vObj), 1.0);
      }`, conLuz({ uColor: { value: CESPED } }), { transparent: false, depthWrite: true })));
  }

  /* ── Líneas de 5 cm ───────────────────────────────────────── */
  {
    const q = Quads(), y = 0.004, m = LINEA / 2;
    const tira = (x0, z0, x1, z1) => q.add([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], 1, 1);
    for (const s of [-1, 1]) tira(-MEDIO_A, s * SAQUE - m, MEDIO_A, s * SAQUE + m);
    tira(-m, -(SAQUE + PROLONGA), m, SAQUE + PROLONGA);
    pista.add(new Mesh(q.geo(), material(ILUMINA + /* glsl */`
      uniform vec3 uColor;
      varying vec3 vObj;
      void main() { gl_FragColor = vec4(uColor * min(ilumina(vObj), vec3(1.0)), 1.0); }`,
      conLuz({ uColor: { value: CREMA } }), { transparent: false })));
  }

  /* ── Charcos de luz alrededor (se apagan antes del borde) ───── */
  {
    const q = Quads(), y = -0.01, X = 11, Z = 15;
    q.add([-X, y, Z], [X, y, Z], [X, y, -Z], [-X, y, -Z], 2 * X, 2 * Z);
    pista.add(new Mesh(q.geo(), material(ILUMINA + /* glsl */`
      varying vec3 vObj;
      void main() {
        float borde = (1.0 - smoothstep(5.0, 11.0, abs(vObj.x))) * (1.0 - smoothstep(10.0, 15.0, abs(vObj.z)));
        gl_FragColor = vec4(uLuz * uEnc * min(luz(vObj), 1.5) * 0.085 * borde, 1.0);
      }`, conLuz(), { blending: AdditiveBlending })));
  }

  await ceder();

  /* ── Cristal: planos translúcidos, sin brillo en sus cantos ──── */
  const cristal = Quads();
  for (const s of [-1, 1]) {
    panelFondo(cristal, s * MEDIO_L, -MEDIO_A, MEDIO_A, 0, 3);
    for (const x of [-MEDIO_A, MEDIO_A]) {
      panelLateral(cristal, x, s * 10, s * 8, 0, 3);
      panelLateral(cristal, x, s * 8, s * 6, 0, 2);
    }
  }
  pista.add(new Mesh(cristal.geo(), material(/* glsl */`
    uniform float uEnc; uniform vec3 uColor;
    void main() { gl_FragColor = vec4(uColor, 0.045 + 0.025 * uEnc); }`, { uEnc: enc, uColor: { value: CLARO } })));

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
    { uEnc: enc, uColor: { value: ACERO }, uCelda: { value: 0.1 }, uAlfa: { value: 0.9 } })));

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

  /* ── Estructura de acero: marcos del cristal y de la malla ──── */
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
      void main() { gl_FragColor = vec4(uColor * (0.75 + 0.25 * uEnc), 0.95); }`,
      { uEnc: enc, uColor: { value: ACERO } })));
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

  await ceder();

  /* ── Postes y proyectores ─────────────────────────────────── */
  const focos = [];                       /* centro de cada lente */
  {
    const q = Quads(), lentes = Quads();
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const x = sx * POSTE_X, z = sz * POSTE_Z;
        caja(q, x, (FOCO_Y + 0.25) / 2, z, 0.16, FOCO_Y + 0.25, 0.16);
        caja(q, x, 0.03, z, 0.42, 0.06, 0.42);                      /* placa de anclaje */
        caja(q, x - sx * 0.08, FOCO_Y + 0.22, z, 0.1, 0.08, 1.0);   /* travesaño */
        for (const d of [-0.3, 0.3]) {
          const fx = x - sx * 0.22, fz = z + d;
          caja(q, fx, FOCO_Y + 0.16, fz, 0.3, 0.2, 0.4);
          /* lente inclinada hacia la pista, por debajo de la carcasa */
          const xa = fx + sx * 0.12, xb = fx - sx * 0.19, ya = FOCO_Y - 0.01, yb = FOCO_Y + 0.09;
          const e = [[xa, ya, fz - 0.19], [xa, ya, fz + 0.19], [xb, yb, fz + 0.19], [xb, yb, fz - 0.19]];
          if (sx > 0) lentes.add(e[1], e[0], e[3], e[2], 1, 1); else lentes.add(e[0], e[1], e[2], e[3], 1, 1);
          focos.push([fx - sx * 0.05, FOCO_Y + 0.04, fz]);
        }
      }
    }
    pista.add(new Mesh(q.geo(), material(/* glsl */`
      uniform float uEnc; uniform vec3 uColor;
      varying vec3 vLocal; varying vec3 vObj;
      void main() {
        /* el poste recoge la luz de su propio foco cerca de la cabeza */
        float cabeza = uEnc * smoothstep(2.0, 6.0, vObj.y) * 0.35;
        gl_FragColor = vec4(uColor * vLocal.z * (1.0 + cabeza), 1.0);
      }`, { uEnc: enc, uColor: { value: ACERO_OSCURO } }, { transparent: false, depthWrite: true })));
    pista.add(new Mesh(lentes.geo(), material(/* glsl */`
      uniform float uEnc; uniform vec3 uColor;
      void main() { gl_FragColor = vec4(mix(vec3(0.16), uColor, uEnc), 1.0); }`,
      { uEnc: enc, uColor: { value: LUZ } }, { transparent: false, depthWrite: true })));
  }

  /* ── Deslumbramiento de cada foco (siempre de cara a la cámara) ─ */
  {
    const pos = [], local = [], uv = [], idx = [];
    for (const f of focos) {
      const n = pos.length / 3;
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(...f); local.push(u, v, f[0] > 0 ? 1 : -1); uv.push(u, v); }
      idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    g.setAttribute('local', new Float32BufferAttribute(local, 3));
    g.setIndex(idx);
    const halos = new Mesh(g, material(/* glsl */`
      uniform float uEnc; uniform vec3 uColor;
      varying vec2 vUv; varying float vFrente;
      void main() {
        float d = length(vUv);
        float a = (exp(-d * d * 30.0) * 0.75 + exp(-d * 4.5) * 0.3) * (1.0 - smoothstep(0.7, 1.0, d));
        gl_FragColor = vec4(uColor * a * uEnc * vFrente, 1.0);
      }`, { uEnc: enc, uColor: { value: LUZ } }, { blending: AdditiveBlending, vertexShader: /* glsl */`
      attribute vec3 local;
      varying vec2 vUv; varying float vFrente;
      void main() {
        vUv = uv;
        vec4 centro = modelViewMatrix * vec4(position, 1.0);
        /* de frente al haz brilla entero; por detrás de la carcasa, poco */
        vec3 eje = normalize((modelViewMatrix * vec4(-local.z, -1.0, 0.0, 0.0)).xyz);
        vFrente = 0.3 + 0.7 * smoothstep(-0.2, 0.7, dot(eje, normalize(-centro.xyz)));
        vec4 v = centro;
        /* adelantado para que la carcasa no lo corte */
        v.xyz += normalize(-centro.xyz) * 0.5;
        v.xy += local.xy * 1.15;
        gl_Position = projectionMatrix * v;
      }` }));
    halos.renderOrder = 1;
    pista.add(halos);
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
