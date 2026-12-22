# Eleva Pádel — web

Web estática: HTML, CSS y JavaScript sin dependencias, sin build y sin `npm` en la
raíz. Se publica en Vercel desde la rama `main`.

| URL           | Archivo                                   | Qué es                                   |
|---------------|-------------------------------------------|------------------------------------------|
| `/`           | `index.html`                              | Web de la marca Eleva Pádel              |
| `/pizarra`    | `pizarra/index.html` (generado) + `pizarra/manifest.js` | Web del club Eleva Pádel Pizarra |
| `/privacidad` | `privacidad.html` + `js/legal-textos.js`   | Aviso legal, cancelaciones, privacidad y cookies (ES, EN, NL; vale el español) |
| *(404)*       | `404.html`                                | Página de «no encontrado»                |

Nada se carga desde internet: fuentes, iconos e imágenes están en el propio sitio.
Si algún día se añade un servicio externo, hay que actualizar la CSP de
`vercel.json`, la página legal (`js/legal-textos.js`) **y** las constantes
`CSP_SITIO` / `CSP_MANTENIMIENTO` de `tools/qa/modulos/servidor.js` (la batería falla
si la CSP servida no es exactamente esa).

---

## Ver la web en tu ordenador

Con Node 22 o superior, desde la raíz del repo:

```sh
node tools/servidor-local.js
```

y abre <http://localhost:3000> y <http://localhost:3000/pizarra>. El servidor imita
a Vercel: URLs sin `.html` y sin barra final, cabeceras y CSP de `vercel.json`, lo
excluido en `.vercelignore` (y `vercel.json` y `middleware.js`, que tampoco se sirven), la página 404 y el modo mantenimiento.

> No previsualices con doble clic ni con `python3 -m http.server`: tratan
> `/pizarra` como `/pizarra/` y esconden errores de rutas. Por eso todas las rutas
> de la página del club llevan `../`.

## Generar y validar

El HTML de cada club se **genera** desde su manifest, para que todo lo confirmado
se vea también sin JavaScript (y lo lean los buscadores). Vercel no ejecuta nada:
el HTML generado se versiona.

```sh
node tools/generar.js    # pinta el HTML de cada club desde su manifest
node tools/validar.js    # pendientes, fechas, avisos, i18n, cache-buster y HTML al día
```

La URL del sitio (`https://elevapadel.com`) está en una sola constante, `SITIO` de
`tools/sitio.js`: de ahí salen canónicas, og:url, og:image, JSON-LD, `sitemap.xml` y
`robots.txt` (los escribe `generar.js`; no se editan a mano). El dominio tiene que servir
HTTPS antes de llevar esto a `main` y de quitar el mantenimiento.

Con los hooks activados lo hace Git solo en cada commit:

```sh
git config core.hooksPath tools/hooks
```

Convención de commits y normas de trabajo: **[CONTRIBUTING.md](CONTRIBUTING.md)**.

## Batería de QA

Pruebas de navegador (Playwright y axe-core) en `tools/qa/`, con sus dependencias
aisladas ahí: la raíz sigue sin `npm`. Se pasa **completa** antes de cada commit que toque la web.

```sh
cd tools/qa && npm ci && npx playwright install chromium   # una vez
node tools/qa/bateria.js            # completa, antes de cada commit (desde la raíz, ~190 s)
node tools/qa/bateria.js --rapido   # subconjunto, solo como ayuda mientras se trabaja
```

Arranca su propio servidor local y sale con error si algo falla. Opciones, qué
comprueba y cómo añadir un módulo: [`tools/qa/README.md`](tools/qa/README.md).

---

## Modo mantenimiento

Lo gestiona `middleware.js`: con el modo activo, todas las rutas responden **503**
con `Retry-After` y `noindex` y muestran una página con los canales de contacto,
en el idioma guardado o del navegador (ES, EN o NL) y con el selector de idioma;
sin JavaScript, en español. Se sirven tal cual solo los archivos que necesita esa
página (lista `LIBRES` de `middleware.js`: favicon, logo, glifos, iconos, `robots.txt`
y los JS del idioma).

- **Activar:** en Vercel → Settings → Environment Variables, `MANTENIMIENTO` = `1`
  (Production) y **Redeploy** del último despliegue.
- **Desactivar:** borra la variable (o ponla a `0`) y haz **Redeploy**.
- **Saltártelo:** abre cualquier URL con `?acceso=<clave>`, donde `<clave>` es la
  variable `MANTENIMIENTO_CLAVE` (nunca en el repo: es público). Deja la cookie
  `eleva-acceso` durante 30 días; guarda un HMAC de la clave, no la clave (al cambiar
  la clave, las cookies dadas dejan de valer).

En local: `MANTENIMIENTO=1 MANTENIMIENTO_CLAVE=prueba node tools/servidor-local.js`.

---

## Publicar

Cada `push` a `main` publica en producción. Se trabaja en ramas: cada rama tiene
su preview en Vercel. Publica siempre desde Git, nunca arrastrando la carpeta a
Vercel: la carpeta local tiene material interno (`CONFIRMAR.md`, capturas,
borradores) que está fuera de Git y excluido en `.vercelignore`.

---

## Cambiar los datos del club

Todo lo del club está en `pizarra/manifest.js`: contacto, coordenadas, instalaciones,
tarifas de pista, clases, pools y su horario semanal, otros servicios, cancelaciones,
equipo, «Colaborar con el club», patrocinadores,
galería y avisos. Después de cambiarlo, `node tools/generar.js`.

- **Solo datos confirmados por el club.** Lo pendiente se marca `PENDIENTE_CLUB`
  y no se pinta; su valor propuesto se apunta en `CONFIRMAR.md`, nunca en el repo.
- Los datos que pueden cambiar llevan `verificado` (fecha de la confirmación) y
  `fuente`. Al reconfirmarlos, actualiza la fecha. `tools/validar.js` da error si
  un dato que caduca se publica sin `verificado` o sin `fuente`, y avisa cuando
  la fecha pasa de 90 días.
- **Avisos con fecha** (`eventos`): `hasta` es obligatorio y se ocultan solos al
  pasar esa fecha. Nunca se ponen en el HTML fijo.
- El JSON-LD y los enlaces de reservas y WhatsApp los escribe el generador. Los
  textos del `<head>` (meta description y Open Graph) salen de `js/translations.js`
  (claves `meta.*`); solo el `<title>` neutro de `/pizarra` se escribe a mano.
- Patrocinadores: la sección solo se muestra con la lista completa confirmada.

## Cambiar los textos

Cada texto tiene **una sola fuente**, con sus tres idiomas y la huella del español
de cada traducción (`{ es, en, nl, h: { en, nl } }`):

- Interfaz (menú, botones, rótulos, `<head>`, 404 y mantenimiento):
  `js/translations.js`, una entrada por clave. Página legal: `js/legal-textos.js`,
  igual; sus párrafos con enlaces usan `data-i18n-html` y un marcado mínimo
  (`**negrita**`, `` `código` ``, `[texto](destino)`). En la página legal vale el
  español: en EN y NL sale un aviso que lo dice. En el HTML se enlaza con
  `data-i18n="clave"` (texto) y `data-i18n-attr="aria-label:clave"` (atributos);
  el español lo escribe `node tools/generar.js`: no se edita a mano.
- Datos del club: en su manifest, con el mismo formato.
- Al cambiar un texto en español, sus traducciones quedan **desfasadas** y
  `validar.js` falla hasta que se retraducen (y se pone la huella nueva).
  Un texto sin traducir (**pendiente**) se ve en español, marcado `lang="es"`,
  y `validar.js` falla (`PERMITIR_PENDIENTES = false` en `tools/i18n.js` desde que
  se integraron las traducciones revisadas): un texto nuevo entra con su EN y NL.
- Cada traducción lleva las mismas marcas `{…}`, los mismos destinos de enlace y los
  mismos fragmentos entre comillas invertidas (`código`, que no se traduce) que el español.
- Una traducción idéntica al español es error salvo que sea neutra o lleve
  `igual: ['en', 'nl']` en la fuente («Pools»).
- `node tools/i18n.js estado` lista lo pendiente o desfasado;
  `node tools/i18n.js exportar textos.json` lo saca para traducir.
- Nombres propios que no se traducen y glosario: `CLAUDE.md` (regla 11).
- Idioma de la página: el que eligió el usuario (se guarda en `eleva-lang`); si no
  eligió nunca, el primero de los idiomas del navegador que sea ES, EN o NL; si no
  hay ninguno, español. Sin
  JavaScript, siempre español.

## Logo y tipografía

- Logo oficial: `assets/img/favicon.svg` (aprobado por el club). Es el único origen:
  `favicon.ico` y `apple-touch-icon.png` se renderizan desde él. No se redibuja.
- Variante sin fondo: `assets/img/logo-sin-fondo.svg` (el mismo archivo sin el `<rect>`).
  Va donde el fondo es más oscuro que #1A1A1A: cabecera, pie, `/`, 404, mantenimiento y
  las máscaras del movimiento. El favicon y el icono de iOS, siempre el original.
- Fuentes: Barlow Condensed y Barlow (OFL, `assets/fonts/OFL-Barlow.txt`).
- Iconos: Lucide 1.49.0 en `assets/icons/lucide.svg` (sprite, sin modificar; licencia
  en `assets/icons/LICENSE-lucide.txt`). Se usan solo donde ayudan: menú, idioma,
  ubicación, enlaces externos y flechas. Todos miden `--tam-icono` (1,125 em), como los
  glifos de WhatsApp e Instagram. Para añadir uno, se copia su `<symbol>` tal cual del
  repositorio de Lucide.
- WhatsApp e Instagram: glifos oficiales de Meta en `assets/marcas/`, sin modificar
  (blanco sobre fondo negro, negro sobre botón beige), siempre junto al nombre escrito.

## Fotos

- `assets/img/hero.jpg`: foto de la tarjeta del club en `/` (ya no está en el hero del club).
- `assets/img/pista-azul-*`: imágenes fijas de la pista 3D, renderizadas de la misma escena
  (`js/movimiento/pista.js`). Si cambia la escena, se renderizan con nombre nuevo.
- `assets/img/og-marca-pista.jpg` y `og-pizarra-pista.jpg`: imágenes para redes (1200×630) de
  `/` y `/pizarra`: la pista con el logo oficial y el nombre.
- `assets/img/team-lorena.jpg`: equipo.
- `assets/pools/opt/`: insignias de los pools (AVIF 240/480/720 y JPEG 480).
- `assets/maps/pizarra-claro.svg`: plano del pie (© OpenStreetMap contributors, ODbL).
- Galería: vacía hasta que haya fotos reales (ver `clubs/_plantilla/README.md`).

Procedencia y licencias en `assets/credits.json` (interno). Si sustituyes una
imagen, usa un nombre nuevo: la caché del navegador guarda las imágenes hasta 37 días.

## Cache-buster

Cada `<link>` y `<script>` lleva `?v=YYYYMMDD[letra]` (hoy `20261221a`), igual en todos
los HTML. Súbelo al cambiar CSS, JS o manifest. `tools/validar.js` comprueba que
coincide.

## Añadir un club

Paso a paso en `clubs/_plantilla/README.md`, con `clubs/_plantilla/manifest.js`
como plantilla vacía.

---

## Estructura

```
├── index.html · privacidad.html · 404.html
├── middleware.js        ← modo mantenimiento
├── pizarra/             ← web del club (index.html + manifest.js)
├── css/                 ← main.css (estático), movimiento.css (todo lo animado) y fonts.css
├── js/                  ← main.js, render.js (manifest → HTML), translations.js (textos),
│                          legal-textos.js (página legal) e idioma.js (idioma inicial)
├── js/movimiento/       ← nucleo.js y un módulo por efecto (scroll, puntero, tacto,
│                          tres-d + pista.js, la escena 3D)
├── lib/three/           ← three.js r186 reducido (MIT; cómo regenerarlo en README.txt)
├── assets/              ← fuentes, imágenes, insignias, credits.json (interno)
├── clubs/_plantilla/    ← alta de clubes (no se publica)
├── tools/               ← servidor local, generar, validar, i18n, hooks y qa/ (no se publica)
├── README.md            ← esta guía
├── CONTRIBUTING.md      ← convención de commits
├── CHANGELOG.md         ← historial por etapas
├── CLAUDE.md            ← reglas, arquitectura y decisiones del proyecto
├── robots.txt · sitemap.xml ← generados desde tools/sitio.js · vercel.json
└── .vercelignore · .gitignore · .gitattributes (LF) · .editorconfig
```

## Preguntas frecuentes

**¿La web usa cookies o analítica?** No hay analítica. El navegador guarda el idioma
solo si el usuario lo elige (`eleva-lang`). La única cookie es `eleva-acceso`, que
solo recibe quien usa la clave del modo mantenimiento (y, si Vercel muestra su
comprobación de seguridad, la suya). Está todo en la sección IV de `/privacidad`: si
cambia lo que se guarda, se cambia también ahí (`js/legal-textos.js`).

**¿Dónde van los datos del formulario?** A ningún servidor: el formulario compone
un mensaje de WhatsApp y lo envía el propio usuario. Sin JavaScript, el botón está
desactivado.

**El club no tiene email, ¿es un olvido?** No: es una decisión. Canales:
WhatsApp +34 659 14 31 03 e Instagram @elevapadelpizarra.

**¿Cómo se ve la web de la marca con los textos propuestos?** Solo en local: arranca
`node tools/servidor-local.js` y abre `http://localhost:3000/?borrador`. `js/main.js`
carga `marca-borrador.js` solo en localhost y con `?borrador`; el servidor local lo sirve
aunque esté en `.vercelignore` (excepción `SOLO_LOCAL` en `tools/servidor-local.js`). Los
textos y la arquitectura están en `MARCA-borrador.md`. Los dos archivos están fuera de Git
y de Vercel: en un clon nuevo no existen y `/?borrador` se ve como `/`. Sus textos aún no
están en el sistema de idiomas (`{ es, en, nl }`): queda pendiente para cuando se trabaje el
borrador; la web publicada no lo usa.

---

*Desarrollado por [Biznaga Consulting](https://biznagaconsulting.es/)*
