# Fotos: del original a la web en un paso

Herramienta local (`tools/` no se publica), con su propio `package.json`: nada
de npm en la raíz.

```sh
cd tools/fotos
npm ci              # una vez
npm test            # prueba con imágenes ficticias en una carpeta temporal
node procesar.js --hueco galeria --nombre pista-noche \
  --original "C:/fotos-originales/IMG_1234.jpg" \
  --autor "Autor de la foto" --fecha 2027-01-15 --permiso "Cesión escrita del club" \
  --personas ninguna --alt "Pista iluminada de noche" --foco 0.5,0.4
```

## Antes de empezar

- El original se queda en una carpeta **fuera del repositorio** (el repo es
  público y el original lleva metadatos). La herramienta lo rechaza si está dentro.
- **Menores y adultos reconocibles**: `--personas menores|adultos` exige
  `--consentimiento`, la referencia de la autorización firmada (un código, p. ej.
  `AUT-2027-001`; **nunca nombres**: `credits.json` está en el repo público). La
  autorización se guarda fuera del repo. Sin ella la foto no se procesa, y
  `tools/validar.js` falla si una entrada con personas no la tiene.

## Huecos

| `--hueco` | Proporción | Anchos | Mínimo tras recortar | Dónde se pinta |
|---|---|---|---|---|
| `galeria` | 4:3 | 480, 960, 1440 | 1440×1080 | `galeria` del manifest |
| `equipo` | 4:5 | 320, 632 | 632×790 | `equipo[].foto` del manifest |
| `club` | 4:3 | 400, 800, 1200 | 1200×900 | tarjeta del club en `index.html` |

Por cada ancho: AVIF, WebP y JPEG, en sRGB, con la orientación aplicada y **sin
EXIF, GPS, XMP, IPTC ni perfil**. No se amplía nunca: por debajo del mínimo se
rechaza. `--foco x,y` (de 0 a 1) es el punto de interés que el recorte conserva.

## Qué escribe y qué falta después

1. `assets/fotos/<nombre>-<ancho>.{avif,webp,jpg}`.
2. La entrada en `assets/credits.json` (autor, fecha, permiso, personas y
   consentimiento).
3. Imprime lo que hay que pegar en el manifest o en `index.html`.

Después: añadir `en`, `nl` y sus huellas al `alt` (traductor y revisor), subir el
cache-buster, `node tools/generar.js`, `node tools/validar.js --estricto` y la
batería. Una foto que sustituye a otra lleva nombre nuevo.

Los logos de patrocinadores no pasan por aquí: la web aún no pinta logos.
