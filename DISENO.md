# Sistema de diseño

Un solo sistema para `/`, `/pizarra`, `/privacidad` y la 404. La fuente es
`:root` de `css/main.css`; esto explica cómo se usa. La pantalla de
mantenimiento queda fuera (tiene su propio CSS en `middleware.js`).

## Color

La base es **clara**; lo oscuro es un toque puntual.

| Token | Valor | Uso |
|---|---|---|
| `--crema` / `--claro` | `#EDE4DC` / `#DBD2CC` | superficies claras, alternas |
| `--crema-calida` / `--claro-calido` | `#DED1C7` / `#D5CAC3` | final de sus degradados |
| `--tinta` | `#181411` | texto y títulos sobre claro; pie |
| `--beige-texto` | `#605246` | rótulos pequeños sobre claro (6,0:1 crema, 5,1:1 claro) |
| `--beige` / `--anillo` | `#947E6B` / `#A18572` | filetes, botones sobre oscuro |
| `--negro` | `#000` | cabecera, hero, Pools |

Los componentes usan las variables **semánticas** (`--texto`, `--titulo`,
`--rotulo`, `--enlace`, `--linea`, `--foco`, `--boton-*`, `--led-brillo`), nunca
un color fijo. Los contextos oscuros (`.cabecera`, `.menu`, `.recorrido`,
`.seccion-pools`, `.pie`, `.marca-hero`) las redefinen. Crema sobre beige
(3,1:1) no se usa.

Oscuro solo en: cabecera, hero (con su recorrido), Pools y pie. El logo oficial
va siempre sobre negro; no se usa logo negro sobre claro (pendiente de
confirmar con el club).

## Tipografía

Barlow Condensed 600 (títulos, cifras, botones) y Barlow 400/500 (texto).
`h2`: `clamp(3rem, 13vw, 6.5rem)`. Rótulo pequeño (antetítulos, `dt`, unidades):
un solo tratamiento, `--rotulo-fuente` + `--rotulo-espacio`, en mayúsculas.
Cada apartado lleva su número (contador CSS) sobre el título. Cifras de precio
con `tabular-nums`.

## Espaciado

`--esp-1` .5 · `--esp-2` .75 · `--esp-3` 1 · `--esp-4` 1,5 · `--esp-5` 2 ·
`--esp-6` 2,5 rem; `--esp-bloque` entre partes de un apartado; `--esp-seccion`
arriba y abajo de cada apartado. Márgenes laterales `--margen`, columna
`--ancho`. Puntos de corte: 40, 64 y 90rem.

## Componentes

- **Botones**: `.boton` (relleno) y `.boton-secundario` (contorno). Mismo alto
  (3rem), radio de 2px; el color sale del contexto.
- **Hueco de imagen** (`.hueco`): proporción fija y filete inferior. Hoy, render
  de la pista; con foto real del club, la foto.
- **Filete de luz** (`--led-brillo`, nunca sobre una imagen de la pista: ahí, filete plano o nada): canto superior de tarjetas y paneles de
  Cancelaciones. Es interfaz, no la pista.
- **Panel de cristal claro**: blanco translúcido con borde `--linea`
  (Cancelaciones, formulario, fichas de `/privacidad`).

## Composición por apartado de /pizarra

| Apartado | Composición |
|---|---|
| Hero | escenario pegado con recorrido de cámara y tres frases |
| 01 El club | ficha técnica en filas, imagen y tabla de tarifas |
| 02 Clases | imagen a lo ancho y columnas con filete y cifra grande |
| 03 Pools | negro con halo beige e insignias como piezas |
| 04 Otros servicios | frase grande |
| 05 Cancelaciones | paneles de cristal |
| 06 Equipo · 07 Patrocinadores · 08 Contacto y pie | filas y fichas sobre claro; pie tinta |

## Transiciones entre claro y oscuro

Sin cortes secos. El bloque oscuro (Pools, pie) y la sección que sigue al hero
de `/` llevan dentro un fundido cálido (claro → anillo → tinta → negro) de
`--fundido` de alto; el texto empieza siempre fuera de él. El recorrido del hero
sale a la crema con `.recorrido-salida`.

## Pista

La misma escena (`js/movimiento/pista.js`) en el 3D, las imágenes fijas y las de redes.
Césped azul oscuro `#15346B` (color del material; en pantalla varía con la luz, de
`#0C1D38` en los rincones a `#2A4E8B` bajo los focos). La luz sale solo de los focos de
cuatro postes: sin tiras de luz ni brillo en el cristal. Estructura de acero gris neutro.

## Movimiento

Tokens `--dur-*`, `--curva-*`, `--retardo-*`, `--dist-*`, `--prof-*` (espejo en
`js/movimiento/nucleo.js`). Todo lo animado está en `css/movimiento.css`;
`main.css` es el estado estático, completo sin JS y con movimiento reducido.

- Recorrido del hero: unas 2,4 pantallas (24svh de entrada, 30svh por frase,
  24svh de salida). Lo vigila el módulo `recorrido` de la batería.
- El logo que crece con el scroll en `/` no va en capa compuesta. Lo vigila el
  módulo `nitidez`.
- Cambiar de idioma no mueve lo que se está leyendo (`js/main.js`). Lo vigila
  `idiomas · sin-salto-scroll`.
