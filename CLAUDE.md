# Eleva Pádel — notas para Claude Code

Web estática (HTML/CSS/JS, **sin build en Vercel, sin npm en la raíz, sin framework**)
desplegada en Vercel desde `main`: cada push a `main` publica en producción
(https://eleva-padel-pizarra.vercel.app). El repo de GitHub es **público**.
Servicio de Biznaga Consulting para Eleva Pádel. Guía de uso en `README.md`;
convención de commits en `CONTRIBUTING.md`; alta de clubes en `clubs/_plantilla/README.md`.

## Páginas
- `/` → `index.html`: web de la **marca** Eleva Pádel. Sigue siendo de la marca
  (no se convierte en la del club); desde ella se accede a los clubes.
- `/pizarra` → `pizarra/index.html` (generado) + `pizarra/manifest.js`: club **Eleva Pádel Pizarra**.
- `/privacidad` → `privacidad.html` (legal, en tres idiomas: vale el español; CSS propio; textos en
  `js/legal-textos.js`; cancelaciones desde `pizarra/manifest.js`) · `404.html`.

## Modo mantenimiento (`middleware.js`: 503 + `Retry-After` + noindex en todo)
- Activar: variable `MANTENIMIENTO=1` en Vercel (Production) + Redeploy.
- Desactivar: borrar la variable o ponerla a `0` + Redeploy.
- Saltárselo: `?acceso=<MANTENIMIENTO_CLAVE>` (cookie `eleva-acceso`, 30 días, `HttpOnly`, `SameSite=Lax` y `Secure` en HTTPS; guarda un HMAC-SHA256 de la clave, nunca la clave: cambiar la clave invalida las cookies dadas). La clave nunca va al repo.
- La página sale en el idioma guardado o del navegador, con selector (CSP propia con
  `script-src 'self'`; `js/idioma.js`, `translations.js`, `main.js` y el sprite se sirven
  también en mantenimiento). Sin JS, en español. Sus textos los escribe `generar.js`.

## Dominio (elevapadel.com, preparado, sin activar)
- **Una sola constante**: `SITIO` en `tools/sitio.js` (`https://elevapadel.com`). De ella salen,
  con `node tools/generar.js`, las canónicas, hreflang, og:url y og:image (`<link>`/`<meta>` con
  `data-sitio="/ruta"`), el JSON-LD de `/` y de cada club, `sitemap.xml` (`/` y cada club, sin
  `lastmod`) y su línea en `robots.txt`. `validar.js` falla si la URL del sitio o la de
  `*.vercel.app` aparece escrita a mano en otro archivo versionado (salvo los `.md`), y también
  si aparece cualquier otro dominio de la marca (con «eleva» y «padel») o uno de `ANTERIORES`
  (lista opcional de `tools/sitio.js`).
- **El dominio tiene que servir HTTPS antes de llevar esto a `main` y antes de quitar el
  mantenimiento**: si no, las canónicas y el sitemap apuntan a un dominio muerto. A 24/11/2026
  `elevapadel.com` no resolvía en DNS. Plan (compra o propiedad, alta en Vercel, `www` con 301 al
  dominio sin `www`, 301 de `eleva-padel-pizarra.vercel.app` sin tocar las previews, HTTPS, salida
  del mantenimiento, Search Console y cambios fuera de la web): documento DOMINIO.md del cierre,
  fuera del repo. Nada en Vercel ni DNS sin OK explícito.
- `/privacidad` y la 404 llevan `noindex` y no tienen canónica ni entran en el sitemap.

## Reglas que no se rompen
1. **No inventar datos.** Solo se publica lo confirmado por el cliente. Lo
   pendiente se marca `PENDIENTE_CLUB` / `PENDIENTE_MARCA` y no se pinta. El valor
   propuesto vive solo en `CONFIRMAR.md` (local; en `.gitignore` y `.vercelignore`):
   nunca en un archivo servido o versionado, ni oculto ni comentado, ni en un mensaje de commit.
2. **Datos que caducan** (tarifas, condiciones, pools, coordenadas…) llevan
   `verificado: 'AAAA-MM-DD'` y `fuente` en el manifest. `tools/validar.js` avisa desde el día 90 (por fechas de calendario, el mismo día en que se cumplen).
3. **Eventos con fecha de fin obligatoria** (`eventos[].hasta`): solo los pinta el
   navegador y se ocultan solos. Nunca en el HTML generado ni en el JSON-LD. Nada de
   textos que caduquen («este verano», «nueva temporada», «recién inaugurado»…).
4. **El HTML del club se genera**: tras tocar un manifest, `node tools/generar.js`.
   No se editan a mano las zonas `data-gen`, el `hidden` de `data-seccion` ni el
   `data-superficie` de las secciones y del pie (crema y claro alternos entre las visibles).
5. **Rutas `../` en la página del club** y el manifest siempre como
   `../<slug>/manifest.js` (Vercel sirve `/pizarra` sin barra final). Excepción:
   `404.html`, con rutas absolutas.
6. **Previsualizar solo con `node tools/servidor-local.js`** (imita Vercel e
   incluye el middleware).
7. **Sin CDN ni terceros en ejecución.** CSP `'self'` en `vercel.json`, sin scripts
   inline (salvo JSON-LD). Añadir un tercero obliga a tocar la CSP **y** la página legal (`js/legal-textos.js`),
   y las constantes `CSP_SITIO` / `CSP_MANTENIMIENTO` de `tools/qa/modulos/servidor.js`
   (la batería falla si la CSP servida no es exactamente esa).
8. **Sin email.** Ninguna dirección de correo en ningún archivo. Canales del club:
   WhatsApp +34 659 14 31 03 e Instagram @elevapadelpizarra. Se rotula «WhatsApp»;
   nada de enlaces `tel:` hasta confirmar que atienden llamadas.
9. **Horario semanal de pools**: se publica tal cual el cartel «Pools semanales» (día,
   hora, pool y pistas) en `pools.horario` del manifest, con `verificado` y `fuente`;
   `tools/validar.js` falla si faltan y avisa desde el día 90 para reconfirmarlo. Solo los
   pools del cartel se presentan como semanales (las insignias no llevan horario). Ni
   «horario fijo» ni «horarios variables».
10. **Patrocinadores**: la sección solo se pinta con la lista completa confirmada
    (`patrocinadores.listaCompleta === true`); nunca una lista parcial. «Colaborar con el
    club» (`colaborar`, anuncio «Buscamos patrocinadores») es otra sección: opciones,
    disponibilidad de pistas (caduca: `colaborar.disponibilidad` con su `verificado`) y
    contacto solo por WhatsApp; nunca nombres de patrocinadores.
11. **i18n ES/EN/NL, una sola fuente por texto**: interfaz en `js/translations.js` (la página
    legal, en `js/legal-textos.js`), una entrada por clave `{ es, en, nl, h: { en, nl } }`; datos del club con el mismo formato en
    su manifest. Nada de textos sueltos: en el HTML, `data-i18n="clave"` (texto),
    `data-i18n-attr="atributo:clave;…"` (`aria-label`, `alt`, `content` de la meta
    description…) y `data-i18n-fijo` (og:*, solo español); `tools/generar.js` escribe el
    español en las páginas y en la de mantenimiento. `h` es la **huella** del español del que
    salió cada traducción (`tools/i18n.js`): si el español cambia, la traducción queda
    **desfasada** y `validar.js` falla. Sin `en`/`nl` = **pendiente**: el navegador pinta el
    español con `lang="es"` (nunca disfrazado de EN/NL); desde el 25/11/2026 (fase B, traducciones
    revisadas integradas) `PERMITIR_PENDIENTES` es `false` en `tools/i18n.js` y un pendiente es
    **error** de `validar.js`: un texto nuevo entra en el mismo commit que su EN y NL revisados. `validar.js`
    falla también si una traducción no tiene las mismas marcas `{…}`, destinos de enlace y
    fragmentos entre comillas invertidas (`código`, que no se traduce) que el español, por un texto visible sin clave, una clave sin uso o la lista de nombres
    propios distinta de la del código, y por una traducción que copia el español sin la marca
    `igual: ['en', 'nl']` (solo «Pools» y similares; lo neutro no la necesita). Textos nuevos: primero en español, a revisión del
    cliente; EN (británico) y NL (de los Países Bajos) después, con traductor y revisor.
    `node tools/i18n.js estado` lista lo pendiente; `exportar` lo saca para traducir.
    - **Nombres propios que no se traducen** (copia exacta de `NOMBRES_PROPIOS` en `js/translations.js`; `validar.js` comprueba que coinciden):
      «Eleva Pádel Pizarra», «Eleva Pádel», «WhatsApp», «Instagram», «Vola», «Biznaga Consulting», «OpenStreetMap», «Google Maps», «Pizarra», «Málaga», «Pasaje Jerez s/n», «@elevapadelpizarra», «Lorena Vano», «Maripaz», «Liga SNP», «Liga LAPI», «SNP», «Series Nacionales de Pádel», «Rocha», «Vercel Inc.», «Meta Platforms Ireland Ltd.», «WhatsApp Ireland Limited», «Español», «English», «Nederlands»

    Neutros (tampoco se traducen): cifras, precios, horas, «60 min», teléfonos, URL, códigos
    ES/EN/NL y la atribución «© OpenStreetMap contributors» (licencia ODbL, en inglés).
    - **Glosario vigente** (el de los revisores EN y NL del 24/11/2026, integrado por delegación
      del usuario; la columna ES, aprobada con los textos el 26/11/2026). Se usa igual en toda la web; cambiar una fila obliga a revisar las
      traducciones que la usan.

      | ES | EN (británico) | NL (Países Bajos) | Criterio |
      |---|---|---|---|
      | pista · reservar pista | court · book a court (cabecera: «Book») | baan (banen) · baan reserveren (rótulo: «Reserveren») | |
      | tarifas de pista · por pista | court hire · per court | baantarieven · per baan | título «Tarifas de pista» (no «Alquiler de pista»): es lo que se busca |
      | pool (femenino: «las pools») | pool («Pools» en menú y título) | pool (pools), nunca «poule» | sin traducir: coincide con las insignias y el cartel |
      | americano | Americano (Americanos) | Americano (americano's) | formato de torneo |
      | 3.ª / 4.ª / 5.ª (categoría) | 3rd / 4th / 5th category; en el nombre del pool, «4th cat.» | 3e / 4e / 5e klasse | nivel de juego; no se convierte a otra escala |
      | masculina / femenina / mixta | men's / women's / mixed (delante) | heren / dames / gemengd | |
      | clases en grupo · particulares | group lessons · private lessons («individual» = one-to-one) | groepslessen · privélessen | |
      | escuela infantil | junior academy | kinderpadel | hasta 12 años, 1 clase semanal |
      | clases sueltas · cuota mensual | pay-as-you-go · monthly | losse les · per maand | clase suelta frente a cuota; nunca «modalidad puntual» |
      | cuota mensual | monthly fee | maandelijks lesgeld (no «contributie») | |
      | recuperar (una clase) | reschedule («recuperación por ausencia» = missed lessons) | inhalen | |
      | colaborar · colaboración | partner · Partnerships | samenwerken · samenwerking | «sponsor(ship)» / «sponsoring» solo donde el ES dice patrocinio (regla 10) |
      | equipaciones · vallas publicitarias · plazas | kit · advertising hoardings · places | teamkleding · reclameborden · plaatsen | |
      | inscripciones | sign-ups | inschrijven | |
      | zona chill-out · iluminación LED | chill-out area · LED lighting | chill-outzone · ledverlichting | |
      | IVA incluido | Prices include VAT. | inclusief btw | |
      | recepción · por WhatsApp | reception · on WhatsApp (at reception) | receptie · via WhatsApp (bij de receptie) | |
      | de lunes a viernes · 17:00 h | Monday to Friday · 17:00 | maandag t/m vrijdag · 17:00 | días completos (no «L–V»), reloj de 24 h, sin la «h» española |
      | fines de semana y festivos · todo el día | weekends and public holidays · all day | weekenden en feestdagen · de hele dag | |
      | cancelaciones (título y menú) · cómo cancelar (botón del hero) · política de cancelaciones (legal) | Cancellations · How to cancel · cancellation policy | Annuleren · Zo annuleer je · regels voor annuleren | «Annuleringsbeleid» no cabe a 320-390 px |
      | pregunta por WhatsApp (botones) | Ask us on WhatsApp | Vraag het via WhatsApp | igual en clases, pools y colaborar |
      | aviso legal · inicio | legal notice · home | juridische informatie · startpagina | |
      | tratamiento | you | je/jij; el club, we/ons; al club, jullie | |
      | «SNP», «Series Nacionales de Pádel», «Rocha» | sin traducir | sin traducir | nombres propios; publicados en `pools.nota` (SNP, competición por equipos para jugadores aficionados; Rocha, pool propia del club) |
12. **Cache-buster** `?v=YYYYMMDD[letra]` (hoy `20261222t`) igual en todos los HTML;
    subirlo al cambiar CSS, JS o manifest. Imágenes y fuentes reemplazadas: nombre nuevo.
13. **Git**: trabajo en ramas; push o merge a `main` solo con OK explícito. Commits según
    `CONTRIBUTING.md`: `tipo(ámbito): resumen` en español, presente, minúscula, ≤72,
    cuerpo con fuente y fecha si toca datos, un cambio lógico por commit, sin emojis y
    **sin firmas ni `Co-Authored-By` de IA**. Hooks: `git config core.hooksPath tools/hooks`.
14. **Batería de QA COMPLETA antes de cada commit** que toque HTML, CSS, JS, manifest o
    configuración: `node tools/qa/bateria.js` (unos 250 s; la pasada del hero con `QA_HERO_REP=50`, `--modulo hero --paralelo 2`, más de una hora). `--rapido` solo como ayuda mientras se
    trabaja, nunca para dar un commit por bueno. Ningún commit sube con fallos nuevos. Los fallos
    reales pendientes van en `tools/qa/lib/conocidos.js`, uno a uno con su elemento y su medida
    exactos (visibles en cada ejecución; quien los arregla quita su línea en el mismo commit).

## Identidad visual
- **Sistema de diseño: `DISENO.md`** (tokens, tipografía, espaciado, composición por apartado,
  transiciones y movimiento). Base clara; lo oscuro (cabecera, hero, Pools, pie), puntual.
  Léelo antes de tocar estilos.
- **Logo oficial: `assets/img/favicon.svg`**, diseñado por Juanma y aprobado por el club.
  No hay otro vectorial y no tiene que coincidir con el de las insignias: en la web manda
  este. Es el único origen: `favicon.ico` y `apple-touch-icon.png` se renderizan desde él.
  Nunca se redibuja ni se copia su trazado.
- **Variante sin fondo: `assets/img/logo-sin-fondo.svg`** (`favicon.svg` sin su `<rect>`).
  Va donde el fondo es más oscuro que #1A1A1A, para que no se vea el «cuadrado
  fantasma»: cabecera, pie, hero de `/`, 404, mantenimiento (`middleware.js`) y todas las
  máscaras del movimiento (hero, cortes de sección, transición). Favicon e icono de iOS:
  siempre el original.
- Tipografía: Barlow Condensed 600 (títulos, botones) y Barlow 400/500 (texto),
  autoalojadas, subconjunto latino, OFL en `assets/fonts/OFL-Barlow.txt`.
- Colores muestreados de las insignias: negro `#000`, crema `#EDE4DC`, claro `#DBD2CC`,
  beige `#947E6B`, anillo `#A18572`. Crema sobre beige (3,1:1) no se usa.
- Tinta `#181411`: **derivada, no muestreada** (beige al 16 % sobre negro); texto sobre
  claro y superficie del pie. Aprobada por el usuario (07/10/2026).
- **Color por insignia, no por género**: campo `color` de cada insignia en
  `pizarra/manifest.js` (muestreado de la palabra de la categoría de su imagen de 720 px,
  04/10/2026; la mixta añade `colorAro`). `render.js` lo lleva al HTML como `--acento` y
  es el único color que marca la categoría (aro y reverso).
- Iconos: Lucide 1.49.0 (`assets/icons/lucide.svg`, `<use href>`, color del texto) solo
  en lo funcional; glifos oficiales de WhatsApp e Instagram (`assets/marcas/`) sin
  modificar, nunca en lugar de la palabra ni como elemento principal. Nada de iconos
  dibujados a mano. Todos miden `--tam-icono` (1,125 em), también el del menú.
- CSS mobile-first con tres puntos de corte: 40rem, 64rem y 90rem. Hover solo dentro de
  `(hover: hover)`. Objetivos táctiles ≥ 44 px; inputs a 16 px.

## Arquitectura
- `js/render.js` convierte el manifest en HTML. Lo usan `tools/generar.js` (escribe el
  HTML en español: todo lo confirmado se ve sin JS) y `js/main.js` (vuelve a pintar al
  cambiar de idioma). `presente(v)`: vacío o `PENDIENTE_*` no se pinta y la sección sin
  datos queda `hidden`.
- **Página legal** (`privacidad.html`): textos en `js/legal-textos.js` (mismo formato que
  `translations.js`; el navegador los suma a `ElevaTextos`, las herramientas con
  `todosLosTextos()` de `tools/i18n.js`). Los párrafos con enlaces o negrita van en
  `data-i18n-html` con marcado en línea (`**negrita**`, `` `código` ``, `[texto](destino)`;
  `ElevaTextos.enLinea`, la misma función en `generar.js` y `main.js`). La política de
  cancelaciones es la zona `data-gen="cancelaciones"` del manifest de pizarra (`ZONAS_DE` en
  `generar.js`): dice siempre lo mismo que `/pizarra`. El aviso «vale el español»
  (`data-solo-traduccion`) solo se ve en EN y NL. Lo que se guarda en el navegador está
  sacado del código: `eleva-lang` (`js/idioma.js`) y `eleva-acceso` (`middleware.js`); si
  cambia, se cambia también la sección IV. Titular, NIF, domicilio, registro y correo: huecos en
  `titular` de `pizarra/manifest.js` (`PENDIENTE_CLUB`, sin nada visible; guía en
  `clubs/_plantilla/README.md`; módulo `titular` de la batería).
- **Extraescolares** (`extraescolares` del manifest): van dentro de Clases y son otra actividad que la
  escuela infantil (no comparten grupos ni precios). No van en `tarifas`: el aviso de IVA va bajo las
  tarjetas de clases y no las alcanza (el cartel no dice nada del IVA).
- `js/main.js`: idioma, menú móvil (con JS; sin JS el menú se ve desplegado), enlaces de
  WhatsApp con mensaje, avisos con fecha y formulario (sin JS no se muestra: `<noscript>`;
  los canales de Contacto siguen a la vista). No hay botón flotante: «Reservar»
  va siempre en la cabecera. Tras repintar al cambiar de idioma emite `eleva:repintado`.
- **Selector de idioma**: en la cabecera, fuera del menú (logo · Reservar · idioma · menú),
  en `/` y `/pizarra` (en la 404, en `/privacidad` y en mantenimiento, arriba a la derecha, con el mismo
  código y su CSS propio). Botón con el idioma actual que despliega ES, EN, NL: Enter/Espacio/
  flechas abren, flechas/Inicio/Fin recorren, Escape cierra y devuelve el foco, la opción
  activa lleva `aria-current`. Sin JS se oculta (`<noscript>`). Por debajo de 25,5rem el
  nombre del club junto al logo se oculta a la vista en `/pizarra`, con y sin JS (queda en
  `aria-label`; el nombre ya está en el hero).
- **Sistema de movimiento** (uno para las dos páginas): tokens `--dur-*`, `--curva-*`,
  `--retardo-*`, `--dist-*`, `--prof-*`, `--fisica-*` en `:root` de `css/main.css` (versión
  reducida en `prefers-reduced-motion`); espejo en JS en `js/movimiento/nucleo.js`, que
  registra cada módulo con la API `activar · pausar · reanudar · desactivar · reenganchar`
  y la gobierna (movimiento reducido, pestaña oculta, fuera de pantalla, bfcache, resize,
  `eleva:repintado`). Módulos: `scroll.js` (motor JS que mueve el `currentTime` de las
  animaciones `sd-*`: las scroll-driven nativas bajaban a 30 fps en móvil; progreso del
  hero; luz de las tarjetas), `puntero.js` (paralaje, inclinación de insignias, imán,
  puntero «punto» sobre el cursor del sistema, que nunca se oculta; solo ratón),
  `tacto.js` (giro de insignias por toque/clic/teclado, pulso del logo), `tres-d.js` +
  `pista.js` (pista 3D). Todo lo animado vive en
  `css/movimiento.css`; `main.css` es el estado estático, completo sin JS y con
  movimiento reducido. Solo `transform`/`opacity` (excepción documentada: la transición
  entre páginas). Nada de cursores ni hovers con el logo.
  El logo que crece con el scroll (`.marca-logo` de `/`, `scale` desde `scroll.js` con
  `--prof-escala-marca`) no va en capa compuesta fija (ni `will-change` ni animación CSS en
  pausa): el compositor la rasteriza a la escala de partida y la estira, pixelada (diciembre de
  2026); sin capa se vuelve a pintar nítido en cada fotograma. Una captura normal no lo ve:
  prueba, módulo `nitidez` de `tools/qa` (fotogramas reales del compositor).
- **Superficies y cortes** (mezcla de propuestas, 22/12/2026): `generar.js` alterna crema (sin
  atributo) y claro (`data-superficie="claro"`) entre las secciones visibles; Pools es oscura por
  su clase y el pie, tinta. Las secciones claras entran por un corte (telón crema y logo en claro
  que crece); Pools entra tal cual. Entre claro y oscuro, fundido cálido (DISENO.md).
- **Cancelaciones**: cada bloque es un panel de cristal claro con canto de luz (rango `precio`
  de `scroll.js`) y un reflejo que lo cruza (rango `paso`); `render.js` separa el rótulo de cada
  norma (antes de «: ») en `.norma-rotulo`, sin cambiar el texto. Solo se anima la luz; sin JS y
  con movimiento reducido, canto encendido.
- **Recorrido del hero del club** (propuesta B): `.recorrido` contiene el `.hero` pegado bajo la
  cabecera y las frases de `instalaciones.items` (zona `recorrido` de `render.js`); `scroll.js`
  emite su progreso y `tres-d.js`/`pista.js` mueven la cámara (`RUTA_HASTA`). Unas 2,4 pantallas;
  lo vigila el módulo `recorrido`.
- **Hero del club y memoria de GPU** (fallo del hero «a trozos», octubre de 2026): si las
  capas compuestas no caben en la memoria de GPU, el navegador deja teselas sin pintar
  (bloques negros, pista fuera del logo, texto que falta). Reglas: una sola capa
  enmascarada (`.hero-mascara`, la única que usa la geometría del logo: `--L`, `--mx`,
  `--my`, `--ox`, `--oy`); el tinte y la penumbra, colores planos de la escena; sin
  animaciones CSS en el hero del club, salvo el encendido de la penumbra (`encender`, una vez
  al cargar, relleno solo hacia atrás: deja de ser capa al terminar) (`scroll.js` escribe
  un solo progreso, `--p-hero`, y la escala del telón; las curvas, en `movimiento.css`); capas (`will-change`) solo con
  `.en-movimiento` (`ElevaMov.enMovimiento`, se sueltan 400 ms después). Excepción: el texto
  del hero (líneas, lugar y botones) va siempre en su capa, cada línea del ancho de su texto
  (compuesto y pintado se suavizan distinto: al soltar la capa el titular saltaba un píxel).
  Lo que no se ve no se pinta: la imagen fija, en cuanto la escena viva está opaca encima;
  el velo, mientras es transparente (`.hero-con-velo` desde `--p-hero` > 0,4; solo con
  máscaras compuestas, `@supports`), y el tinte, transparente desde 0,4, mientras hay velo:
  tinte y velo nunca se pintan a la vez (`VELO_DESDE` de `scroll.js` = 0,4). En reposo
  (400 ms tras el último fotograma) la pista 3D se congela: su último fotograma pasa a un
  `<img>` (`.hero-foto`, `.tres-d-congelada`) y el lienzo sale de las capas (un lienzo WebGL
  visible obliga a componer todo lo que lleva encima); al volver el movimiento se muestra y
  pinta en el mismo fotograma. La pista 3D sin MSAA con densidad ≥ 2, vuelve a la imagen fija
  si se pierde el contexto WebGL y se rehace al recuperarlo. Prueba: módulo `hero` de
  `tools/qa` (`QA_HERO_REP=50` en la QA final), con `gpu-justa` y `gpu-compartida` (memoria
  justa, en el estado estable) y `gpu-movimiento` (en movimiento, con el doble de la memoria
  justa), sin reintentos. Riesgo que queda: con la memoria justa (128 MB a 1920 con densidad 2,
  46 MB en 390; Chrome da 512 MB por pestaña en escritorio), al cruzar `--p-hero` = 0,4 en
  movimiento la aparición del velo puede dejar el telón sin teselas 1,5-2 s; con 1,5× esa
  memoria, no. Con «tinte y velo nunca a la vez» (aplicado el 25/11/2026) bajan las tomas
  rotas de 15/90 a 3/90 a 1920 d2 y a 390 (3 rondas × 5 cargas × 6 tomas). Motivo: con
  la memoria justa, el tinte y el velo pintados a la vez eran una capa de pantalla completa
  de más. Los FPS no empeoran: con orden ABBA contrapesado (3 bloques, 390 d3, CPU ×4),
  10,5 % de fotogramas > 20 ms antes y 9,5 % después, p95 33,3 ms en todas (la medida
  anterior, 7,8 → 8,3 %, iba siempre en el mismo orden y estaba dentro del ruido).
- **Pista 3D** (`js/movimiento/pista.js`, three.js r186 reducido en `lib/three/`, MIT,
  ≤ 160 KB gzip): reglamento FIP «Rules of Padel» versión «in force as of 1.01.2026»,
  pág. 6 del documento (7 del PDF), diagrama «Laterales – Variante 1»: 2 | 2 | 12 | 2 | 2 m;
  primer tramo pared 3 m + malla hasta 4 m, segundo pared 2 m + malla hasta 3 m, 12 m
  centrales malla hasta 3 m; fondos 3 + 1 m. Sin puerta ni entorno. **Luz solo de focos en
  postes** (disposición estándar pendiente de confirmar con el club: 4 postes por fuera de los
  laterales, a 6 m de la red, 2 proyectores cada uno a 6 m de altura; pág. 9 del reglamento,
  «Ilumination»): sin tiras de luz ni brillo en el cristal. **Césped azul oscuro** (`CESPED`,
  #15346B), sin variante de color. La iluminación del césped la calcula su sombreado desde la
  posición de los postes (con la sombra de la red). Se crea
  por pasos (cediendo el hilo) tras la carga, con el primer gesto o a los 6 s, solo si el hero
  se ve (no al entrar por un ancla) y en equipos aptos (WebGL2 con GPU, sin Save-Data);
  imagen fija `assets/img/pista-azul-atardecer-*` (y `pista-azul-general-*`, `-jugador-*`,
  `-fondo-*`; para redes, `og-marca-pista.jpg` y `og-pizarra-pista.jpg`) de la misma escena (si cambia la escena: re-render con nombre nuevo).
- **Borrador de la marca**: `MARCA-borrador.md` y `marca-borrador.js` (raíz, en
  `.gitignore` y `.vercelignore`). `main.js` carga el `.js` solo en localhost con
  `?borrador`; `tools/servidor-local.js` los sirve igualmente (lista `SOLO_LOCAL`), Vercel
  nunca. `/` publicado lleva solo lo confirmado. **Pendiente:** sus textos no están aún en
  `{ es, en, nl }` (la fase A de i18n no lo migró); se hace con el borrador (punto 9).
- `tools/validar.js`: pendientes, fechas de verificación (aviso desde el día 90; `--dias N`, desde el día N) (y que todo bloque que caduca
  publicado lleve `verificado` y `fuente`), eventos, i18n (regla 11: huellas, pendientes,
  textos sin clave, claves sin uso, nombres propios), cache-buster, scripts inline, todo lo
  generado al día (también `sitemap.xml` y `robots.txt`) y la URL del sitio solo desde `SITIO` (ni escrita a mano ni otro dominio de la marca). `tools/i18n.js`: huella, neutros, `estado` y `exportar`.
- `tools/qa/`: batería permanente (Playwright 1.63.0 + axe-core 4.13.0, versiones exactas, con
  su propio `package.json`; `npm ci` dentro de `tools/qa`, nunca en la raíz). Punto de entrada
  único `node tools/qa/bateria.js` (arranca su servidor local normal y otro con mantenimiento;
  `--rapido`, `--modulo`, `--pagina`, `--caso`, `--lista`, `--puerto`, `--paralelo`). La CSP
  esperada está fijada en `tools/qa/modulos/servidor.js`: cambiarla obliga a tocarla también ahí. Módulos en
  `tools/qa/modulos/` (responsive, interaccion, servidor —incluye que lo servido apunte solo a `SITIO`—, accesibilidad, hero, idiomas, nitidez —el logo nítido en movimiento—, recorrido, titular —huecos del aviso legal: sin datos no se ve nada—), registrados en la
  lista `MODULOS` de `bateria.js`; cómo añadir uno en `tools/qa/README.md`.
- `tools/fotos/` (propio `package.json`, sharp; no se publica): del original (fuera del repo) a
  `assets/fotos/` en AVIF, WebP y JPEG sin metadatos, con su entrada en `assets/credits.json`;
  menores o adultos reconocibles solo con referencia de autorización (nunca nombres). `validar.js`
  lo exige y rechaza datos ficticios de prueba en lo servido. Guía: `tools/fotos/README.md`.
- Hooks (`tools/hooks/`): `pre-commit` y `commit-msg` (convención). El `pre-commit` comprueba
  solo lo preparado (el índice), no la copia de trabajo: lo exporta a un temporal
  (`git checkout-index`) y allí ejecuta `generar.js --check` y `validar.js --estricto`. Nunca
  escribe en el árbol ni en el índice: si lo generado preparado no está al día, el commit se para
  y hay que generar y añadir solo lo de ese commit (`git add -p` si comparte archivo con otro cambio).
- Plano del pie: SVG propio generado con `clubs/_plantilla/generar-mapa.js` desde las
  coordenadas confirmadas; atribución «© OpenStreetMap contributors» bajo el plano.
- El idioma solo se guarda en `localStorage` (`eleva-lang`) cuando el usuario lo elige.
- Excluido del despliegue (`.vercelignore`): `clubs/`, `tools/`, docs, `CONFIRMAR.md`,
  `borradores/`, `capturas/`, `assets/credits.json`, `MARCA-borrador.md`, `marca-borrador.js`,
  la configuración del repo (`.gitignore`, `.vercelignore`, `.gitattributes`, `.editorconfig`) y
  `lib/three/README.txt`. `vercel.json` y `middleware.js` se despliegan, pero Vercel no los sirve
  como archivos (404), y `tools/servidor-local.js` tampoco.

## Trampas al verificar
- Las previews de Vercel tienen Vercel Authentication: `curl` recibe 302; usar
  `web_fetch_vercel_url` del conector o pedir al usuario que pruebe.
- Las capturas de página completa salen antes de que carguen las imágenes `loading="lazy"`:
  hacer scroll hasta cada sección antes de capturarla.
- Producción puede responder 403 `x-vercel-mitigated: challenge` con muchas
  peticiones seguidas: no es un fallo del sitio.

## Estado del rediseño (noviembre 2026)
Hechos en la rama `rediseno`: 1 limpieza, 2 datos, estructura y generador, 3 CSS
mobile-first, 4 iconos y la integración «web viva» (mezcla de las propuestas A y C,
04-05/10/2026; las ramas `propuesta-a` y `propuesta-c`, borradas el 07/10/2026; sus
despliegues, en la limpieza final). Tramo de cierre (07/10-25/11/2026, detalle en
`CHANGELOG.md`): datos de los carteles, hero, i18n fase A, M1, C2 y correcciones. Siguen:
mezcla de las propuestas A, B y C del rediseño claro (22/12/2026, `DISENO.md`); después, la pista
(focos en postes y césped azul, con sus renders y las imágenes para redes, 22/12/2026). Siguen: 5 textos en español (a revisión del usuario; al aprobarlos, sus EN/NL se rehacen), 6 EN/NL
revisados (fase B: web y legal integradas el 25/11/2026), 7 legal (hecha el 25/11/2026 en los tres
idiomas: falta titular y NIF del club) y 8 QA con otro agente. Al final, con OK explícito: sustituir el historial de Git por un único commit
documentado en `CHANGELOG.md` (plan aprobado, ver memoria; el repo no tiene forks a
01/10/2026; los commits van con la identidad de Git actual del propietario, por
decisión suya). Pendientes del cliente y de
la marca: `CONFIRMAR.md`.

## Decisiones tomadas (no reabrir sin preguntar)
`/` es la web de la marca · sin email (riesgo LSSI asumido) · i18n solo en cliente,
sin `/en` ni `/nl` · `/privacidad` en tres idiomas, vale el español (D1, 08/11/2026) · enlaces internos como
`…/index.html` (308 en Vercel a cambio de funcionar en local) ·
`'unsafe-inline'` en `style-src` · `hero.jpg` se queda sin rotular como ilustrativa ·
lema del Instagram y «Training & Social Club»: no se usan hasta que el cliente decida ·
logo oficial = `favicon.svg` · tipografía Barlow · HTML generado con `tools/generar.js` ·
commits sin firmas de IA ·
firma del pie «Desarrollado por Biznaga Consulting» (`footer.firma`) en todas las páginas con pie;
la de mantenimiento conserva «Web hecha por» (`footer.credit`, solo la usa `middleware.js`): el
usuario pidió no tocarla.
