# Dar de alta un club

Material interno (no se publica: `clubs/` está en `.vercelignore`).
Esquema de referencia: `pizarra/manifest.js`. Plantilla vacía: `manifest.js`.

## Regla de oro

Solo se publica lo que el club ha confirmado. Lo pendiente se queda como
`PENDIENTE_CLUB` y no se pinta. Su valor propuesto va a `CONFIRMAR.md`
(local, fuera de Git), nunca al repo, que es público.

## Pasos

1. **Copiar la carpeta.** `cp -R pizarra <slug>` y, en `<slug>/index.html`,
   cambiar el script del manifest a `../<slug>/manifest.js`. Siempre con `../`:
   Vercel sirve `/<slug>` sin barra final.
2. **Rellenar el manifest** a partir de `clubs/_plantilla/manifest.js`. Los
   datos que caducan (tarifas, condiciones, coordenadas…) llevan `verificado` y
   `fuente`.
3. **Cabecera de `<slug>/index.html`**: `title`, `description`, canónica, Open
   Graph, el `h1` y la localidad del hero y del pie. Solo con datos confirmados.
   El JSON-LD, los enlaces de reservas y WhatsApp y todas las secciones los
   escribe el generador: no se tocan a mano.
4. **Plano del pie**, solo con coordenadas confirmadas:
   `node clubs/_plantilla/generar-mapa.js <lat> <lng> assets/maps/<slug>.svg` y pásalo a claro con
   `node clubs/_plantilla/generar-mapa.js --claro assets/maps/<slug>.svg assets/maps/<slug>.svg`
   y `contacto.mapImage: '../assets/maps/<slug>.svg'`. Anota el plano en
   `assets/credits.json` (OpenStreetMap, ODbL).
5. **Generar y validar**: `node tools/generar.js` y `node tools/validar.js`
   (con los hooks activos, `git config core.hooksPath tools/hooks`, lo hace el commit).
6. **Darlo a conocer y publicar**: tarjeta del club en `index.html` (lista
   «Clubes»), URL en `sitemap.xml` y `?v=` nuevo en todos los HTML.

## Avisos con fecha (`eventos`)

Cada aviso lleva `hasta` obligatorio, con zona horaria
(`2026-10-11T23:59:00+02:00`). Solo lo pinta el navegador, entre `desde`
(opcional) y `hasta`; pasada la fecha desaparece sin tocar nada. Sin `hasta`
válido no se pinta. Nunca se escriben eventos en el HTML ni en el JSON-LD.

## Patrocinadores

La sección solo aparece con `patrocinadores.listaCompleta: true`, es decir, con
la lista completa confirmada por el club. Nunca se publica una lista parcial.

## Datos del titular (aviso legal)

Hoy sin datos: no se pinta nada. Cuando el cliente los confirme:

1. En `pizarra/manifest.js`, objeto `titular`: cambia cada `PENDIENTE_CLUB` por
   el dato (`nombre`, `nif`, `domicilio`, `registro`, `correo`). Lo que no exista
   (p. ej. `registro` sin ser sociedad, o sin correo) se pone a `null`. No se traducen.
2. Actualiza la fecha de `legal.updated` (`js/legal-textos.js`, ES, EN, NL y huellas).
3. Sube el cache-buster, `node tools/generar.js`, `node tools/validar.js --estricto`
   y `node tools/qa/bateria.js`.

Salen solos: las filas de «Datos identificativos», la frase del responsable (con
nombre, NIF y domicilio) y, si hay correo, la de ejercicio de derechos y la fila
de «Correo electrónico» en el contacto del club. Con correo, anota además en
`CLAUDE.md` la excepción a la regla 8 («sin email»): `validar.js` solo admite la
dirección de `titular.correo`. Los datos de prueba viven solo en la batería
(`tools/qa/modulos/titular.js`) y `validar.js` los rechaza en lo servido.

## Retirar la escuela infantil (preparado, sin aplicar)

Solo si el club confirma que las actividades extraescolares la sustituyen. Es un
solo cambio y un solo commit:

```sh
node tools/retirar-escuela-infantil.js   # tarjeta y norma de cancelaciones
# sube el cache-buster en los HTML y en middleware.js
node tools/generar.js
node tools/validar.js --estricto
node tools/qa/bateria.js
```

La norma queda como «Clases en grupo: la cuota mensual te guarda la plaza en tu
grupo.», con su inglés y neerlandés ya escritos en el script (texto nuevo: que el
cliente lo apruebe al confirmar).

## Fotos

Fotos reales en `assets/galeria/` con `<nombre>-480.avif`, `-960.avif`,
`-1440.avif` y `-960.jpg`, y una entrada en `galeria` del manifest. Sin fotos,
la sección no se muestra. Anota cada foto en `assets/credits.json`.
