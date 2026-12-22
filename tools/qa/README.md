# Batería de QA (`tools/qa`)

Pruebas de navegador del sitio con Playwright (Chromium) y axe-core. Es una
herramienta de desarrollo: no se publica (`tools/` está en `.vercelignore`) y
sus dependencias viven solo aquí, nunca en la raíz del repo.

**Se pasa completa antes de cada commit** que toque HTML, CSS, JS, manifest o
la configuración del sitio, y en la QA final. `--rapido` es solo una ayuda
mientras se trabaja: nunca da un commit por bueno. Ningún commit se sube con
fallos nuevos.

## Instalar (una vez, y cuando cambie `package-lock.json`)

```sh
cd tools/qa
npm ci
npx playwright install chromium
```

Versiones fijadas en `package.json`: Playwright 1.63.0 y axe-core 4.13.0.
Node 22 o superior.

## Ejecutar (desde la raíz del repo)

```sh
node tools/qa/bateria.js            # todo: antes de cada commit (~190 s con 8 a la vez)
node tools/qa/bateria.js --rapido   # subconjunto, solo como ayuda mientras se trabaja
```

La batería arranca su propio `tools/servidor-local.js` (dos instancias: la
normal y otra con `MANTENIMIENTO=1`) en puertos libres, ejecuta los casos y
los para al terminar. Sale con código 0 si todo está bien, 1 si hay fallos y
2 si no ha podido ejecutarse.

| Opción | Qué hace |
|---|---|
| `--rapido` | solo los casos marcados como rápidos |
| `--modulo a,b` | solo esos módulos (`responsive`, `interaccion`, `servidor`, `accesibilidad`, `hero`, `idiomas`, `nitidez`, `recorrido`, `titular`) |
| `--pagina a,b` | solo esas páginas (`marca`, `pizarra`, `privacidad`, `404`, `mantenimiento`) |
| `--caso texto` | casos cuyo id contiene el texto; `--caso "/regex/"` para una expresión |
| `--lista` | muestra los casos que se ejecutarían y sale |
| `--puerto N` | puerto del servidor normal (el de mantenimiento, el siguiente libre) |
| `--paralelo N` | casos a la vez (por defecto los núcleos menos dos, entre 2 y 8) |

Resultados en `tools/qa/resultados/` (fuera de Git): `resultado.json` con
todos los casos y `capturas/` con una captura de página completa de cada caso
que falla.

## Qué comprueba

- **responsive**: 21 tamaños (320 a 2560 px, apaisados, tabletas y zoom 200 %
  = 640×400 px CSS), las cinco páginas (`/`, `/pizarra`, `/privacidad`, 404 y
  mantenimiento), ES/EN/NL, sin JS y con movimiento reducido. Recorre cada
  página pantalla a pantalla y en cada parada revisa: desborde horizontal,
  contenido fuera de la vista, texto recortado, objetivos de menos de 44 px en
  táctil (24 px con ratón, con la excepción de espaciado de WCAG 2.5.8; los
  enlaces dentro de un texto quedan exentos), campos con letra de menos de
  16 px, cajas sin texto (fondo o borde) que salen de la vista, y contenido
  que debería verse y no se ve (opacidad 0 o `visibility: hidden` en
  pantalla; `display: none` en cualquier sitio), con o sin JS. Solo tres
  ocultaciones están previstas: sin JS, el selector de idioma y el formulario
  de `/pizarra` (necesitan JS), y el menú móvil cerrado. Un contenedor con scroll horizontal solo vale si es una región
  accesible (`tabindex="0"` y nombre, como las tablas de `/privacidad`); la cabecera sin solapes ni segunda línea; el nombre del club oculto
  por debajo de 408 px (con y sin JS); el menú y el selector de idioma
  abiertos; y en cada carga, errores y avisos de consola, errores de página,
  peticiones fallidas o con error, peticiones a terceros, CSP (cabecera y
  violaciones) y estado HTTP. Y el CLS de la carga con las tres fuentes Barlow
  servidas 3 s tarde (peor caso de red), en `/`, `/pizarra`, `/privacidad` y la 404
  a 320, 390, 414, 768 y 1440 px: falla con 0,1 o más (mantenimiento usa fuentes
  del sistema).
- **interaccion**: cursor del sistema siempre visible bajo el punto propio,
  selector de idioma con teclado y ratón, menú móvil (foco
  en ciclo, Escape, paso a escritorio), orden e indicador del foco, giro de
  las insignias, abanico de los pools dentro de su celda, idioma recordado
  solo al elegirlo, sin JS (menú desplegado, selector oculto) y que la pista
  3D no se pide al entrar por un ancla ni sin GPU.
- **servidor**: CSP fijada en el módulo (la de `vercel.json` y la del
  mantenimiento tienen que ser exactamente esas, sin orígenes externos, comodines,
  eval ni scripts inline), cabeceras de seguridad, URLs limpias, 404,
  excluidos de `.vercelignore` (y `vercel.json` y `middleware.js`, que Vercel
  no sirve), el modo mantenimiento (503, `Retry-After`,
  noindex, clave y cookie) y la URL del sitio (caso `sitio`: canónicas, hreflang,
  og:url, JSON-LD, `sitemap.xml` y `robots.txt` salen de `SITIO`; ningún
  `*.vercel.app` ni otro dominio de la marca en lo servido).
- **accesibilidad**: axe-core, WCAG 2.2 A/AA, infracciones graves y críticas.
- **idiomas**: en `/`, `/pizarra`, 404 y mantenimiento, a 390 (táctil) y 1280 px,
  EN y NL sin ningún texto, atributo, `<title>`, meta description ni mensaje de
  WhatsApp igual al de la página en español, salvo nombres propios y neutros
  (`tools/i18n.js`: también navegadores, dominios sueltos y rutas del sitio), el
  contenido de `<code>` y traducciones iguales a propósito; un texto pendiente de
  traducir solo pasa si va marcado `lang="es"` y mientras `PERMITIR_PENDIENTES`
  sea `true` (hoy `false`: ninguno pasa). Ida y vuelta ES → EN → NL → ES con el teclado (tras crearse la pista
  3D y en reposo): `outerHTML` idéntico, comentarios `<!--gen-->` incluidos. Con
  EN/NL guardado, ningún fotograma con textos traducibles en español antes de
  aplicar el idioma, y aplicado en menos de 1,5 s (red sin limitar). Idioma recordado de `/` a
  `/pizarra` y a la 404; con el almacenamiento bloqueado, sin errores. Idioma del
  navegador sin preferencia guardada (EN y NL sí; otros, español; lo guardado
  manda y nunca se guarda solo). Formulario: errores en el idioma de la página,
  ninguno del idioma anterior tras cambiarlo y el mensaje de WhatsApp traducido.
  Sin JS, 404 y mantenimiento en español y sin selector. En las cuatro páginas, a
  320 y 1280 px, la lista de idiomas cerrada no se ve y se abre y cierra con el
  botón. Cambiar de idioma a media página (clic a 1280 px, toque a 390 px con movimiento
  normal, y teclado) no mueve lo que se está leyendo (±2 px en la vista). Cada enlace de WhatsApp lleva en EN/NL el mensaje de su clave (sin
  `text=` es fallo). Los desbordes en EN/NL
  (palabras largas del NL a 320 px) los mira `responsive`, que recorre las cuatro
  páginas con selector también en EN y NL.
- **hero**: el hero de /pizarra en 16 escenarios × 6 dispositivos (1920,
  1440 y 1280 con ratón, 1920 también a densidad 2; 390 y 360 táctiles) con
  GPU real (ANGLE): carga en
  frío, recarga a mitad de página, atrás/adelante con bfcache (ventana fuera
  de la pantalla), cambio de tamaño u orientación y de densidad durante la
  entrada, pestaña oculta antes de los 6 s del 3D, primer gesto, scroll
  rápido mientras se crea la escena, fuentes lentas, CPU y red lentas,
  contexto WebGL perdido y recuperado, sin WebGL, movimiento reducido y
  GPU con poca memoria (`gpu-justa`: `--force-gpu-mem-available-mb`
  32 MB a 1920×1080 y en proporción a los píxeles físicos, 128 MB a 1920 con
  densidad 2; `gpu-compartida`: lo mismo con otras cuatro páginas del hero
  abiertas en el mismo navegador; `gpu-movimiento`: el doble de esa memoria,
  con tomas mientras la rueda mueve el hero, sin esperar a reposo). Los dos
  primeros se comprueban en el estado
  estable del hero: nada en movimiento, la pista 3D sin crearse a medias y,
  si está, congelada; si el estado cambia durante la captura, se espera a
  que vuelva a ser estable (no es un reintento: esa captura no valía). En
  cada momento comprueba (`lib/hero.js`) que la caja del logo es la que
  dicta el CSS (`--L`, `--mx`, `--my`, escala del progreso) y muestrea la
  captura: fuera del logo solo negro, dentro el tinte; y al final, o la
  pista 3D a la vista o la imagen fija, nunca nada a medias. Los tiempos
  salen de una semilla por repetición (aparece en el fallo). Una repetición
  por caso; la QA final, 50, **con dos casos a la vez**:
  `QA_HERO_REP=50 node tools/qa/bateria.js --modulo hero --paralelo 2` (más de una
  hora). Con el paralelismo por defecto (hasta 8 navegadores con GPU) algunos casos
  agotan plazos (`page.goto`, `page.screenshot` o la llegada de la pista 3D) sin que
  falle ninguna comprobación: es contención del equipo. El valor por defecto de
  `--paralelo` no cambia: con una repetición (la batería de cada commit) va bien.
- **nitidez**: el logo nítido mientras crece con el scroll, en el hero de `/`
  y en el telón del hero de /pizarra, a 1440x900 y 390x844 con densidad 1, 2 y 3. Una captura normal no sirve: pide un fotograma nuevo y el
  compositor vuelve a rasterizar, así que una capa estirada sale nítida. Graba
  los fotogramas reales del compositor (CDP `Page.startScreencast`) mientras
  la rueda baja por el hero y, en los progresos 0,1 a 0,5 (el de /, hasta 0,8, su zoom casi máximo; desde que el vértice sale de la vista, el borde de la pata derecha), compara la zona del
  vértice interior del logo con la misma zona capturada en reposo con el mismo
  scroll (`lib/nitidez.js`): ancho medio de los bordes, fila a fila. Falla por
  encima de 1,35 veces el ancho nítido (umbral medido: el logo pixelado de
  diciembre de 2026 daba 1,4-2,1 desde el progreso 0,3; nítido, 0,99-1,14).
  `QA_NITIDEZ_VERBOSO=1` imprime la razón de cada fotograma clave y
  `QA_NITIDEZ_DIR=<carpeta>` guarda fotogramas y referencias.

- **recorrido**: el tramo sticky del hero de /pizarra a 1440, 390, 320 y en
  apaisado, con movimiento, reducido y sin JS: longitud (con movimiento, no
  más de 2,5 pantallas), hero pegado bajo la cabecera, cada frase entera en
  algún punto, sin desbordes ni errores de página.
- **titular**: huecos del aviso legal; sin datos, nada visible; con datos de prueba ficticios
  (solo en el navegador de la batería), filas y frases en ES, EN y NL a 320 px.

La espera es siempre por condición (fuentes, imágenes de la pantalla y
animaciones con fin terminadas), nunca por tiempo fijo, y sin reintentos: si
un caso falla una vez, es un fallo.

## Fallos conocidos

`lib/conocidos.js` lista los fallos reales del sitio ya apuntados y pendientes
de arreglo, uno a uno, con tipo, elemento y medida exactos (se comparan como
texto): un fallo nuevo en el mismo elemento o con otra medida no queda tapado.
La batería los imprime en su propio bloque en cada ejecución y no cambian el
código de salida mientras sigan ocurriendo igual. Si uno deja de ocurrir, la
batería falla hasta que se quita su línea: quien lo arregla la quita en el
mismo commit. Nunca se añade una entrada para silenciar un fallo
nuevo: los fallos se arreglan.

- **Cuándo se da por resuelto.** Solo en una ejecución que pasa por *todos*
  los casos que cubre su entrada (su `caso`). Con `--rapido`, `--pagina`,
  `--caso` o `--modulo` puede faltar justo el caso donde aparece, así que ahí
  no se decide: hace falta la batería completa.
- **Si cambia la medida** de un conocido (otro tamaño, otro elemento, otro
  destino), es un fallo nuevo: se investiga qué ha cambiado. No se reescribe
  la línea solo para que vuelva a pasar.
- La clave de enlaces y controles lleva su destino (`href`, `aria-controls`,
  `name` o `data-lang`): dos enlaces con el mismo texto y la misma medida
  pero distinto destino son fallos distintos.

## Qué no cubre

- **WebKit / Safari de iOS**: la batería usa solo Chromium. Lo de iPhone se
  prueba a mano (lista para el iPhone de la QA final).
- **Firefox** y otros motores.
- **La pista 3D en los módulos responsive e interaccion**: su Chromium sin
  interfaz no tiene GPU, así que la escena no se crea y se ve la imagen fija.
  La pista con GPU real solo la ejerce el módulo `hero`, y depende de la GPU
  del equipo que lo ejecuta.
- **Rendimiento** (Lighthouse, fps, trazas): herramientas aparte, en la QA final
  (la batería solo mide el CLS con las fuentes tarde, en `responsive`).
- **Contenido y datos**: si un texto es correcto o está confirmado lo revisan
  `tools/validar.js` y las personas, no la batería.

## Añadir un módulo

1. Crea `modulos/<nombre>.js` que exporte:

   ```js
   module.exports = {
     nombre: 'hero',
     descripcion: 'escenarios de carga del hero',
     casos: () => [{
       id: 'hero · carga en frío · 1920x1080',   // único; empieza por el nombre del módulo
       pagina: 'pizarra',                      // para --pagina
       rapido: false,                          // entra en --rapido
       limiteMs: 180000,                       // opcional
       async ejecutar(entorno) {               // devuelve una lista de fallos
         // entorno: navegador, lanzar(clave, opcionesDeLaunch), base,
         //          baseMantenimiento, claveMantenimiento, capturar(p, id)
         return [{ tipo: 'hero', clave: 'máscara desalineada', detalle: '12 px' }];
       }
     }]
   };
   ```

2. Regístralo en la lista `MODULOS` de `bateria.js`.
3. Usa `lib/pagina.js` (`abrir`, `estabilizar`, `recorrer`,
   `problemasDeRegistro`) y `lib/vistas.js` para no repetir código, y
   `entorno.capturar(p, id)` cuando un caso falle.
4. Si necesitas GPU u otras opciones de Chromium, pide un navegador propio con
   `await entorno.lanzar('gpu', { args: [...] })`; la batería lo cierra al final.
5. Ejecuta el módulo tres veces seguidas: los tres resultados tienen que ser
   idénticos antes de subirlo.
