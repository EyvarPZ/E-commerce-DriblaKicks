# 🤖 PROMPTS.md · Uso de IA en el desarrollo de DriblaKicks

**Asistente usado:** Claude (Anthropic)
**Método:** cada caso salió de una revisión real del proyecto. Después de cada cambio se comprobó con un navegador automatizado (Chrome): consola sin errores, recursos cargados y funcionamiento con el teclado.

| # | Caso | Archivo(s) | Tipo de mejora |
|---|---|---|---|
| 1 | La galería coverflow llenaba la consola de avisos | `js/app-swiper.js` | Integración con librería |
| 2 | Menú hamburguesa con panel lateral accesible | `index.html`, `css/styles.css`, `js/main.js` (sección 9) | Navegación / accesibilidad con teclado |
| 3 | Sección de Testimonios con tarjetas animadas | `index.html`, `css/styles.css` | HTML semántico / animaciones CSS |
| 4 | Unificar los 13 módulos de JavaScript en un solo archivo | `js/main.js` | Organización del código |
| 5 | Servidor de pagos independiente y seguro | `js/server.js` | Backend / seguridad |
| 6 | El modo oscuro guardado no se aplicaba al recargar | `js/theme-init.js` | Bug de persistencia |
| 7 | Alinear la cabecera y el pie de página a las esquinas de la pantalla | `css/styles.css` | Diseño responsive (CSS Grid) |

---

---

## Caso 1 · Avisos de Swiper en la consola

### Prompt

> Agregué autoplay a la galería coverflow con `loop: true` y la consola muestra un aviso amarillo repetido. ¿Cómo lo quito sin perder el autoplay?

### Respuesta del asistente (resumen)

Con `slidesPerView: 'auto'` y `centeredSlides: true`, el modo `loop` necesita más diapositivas de las que hay (4) para duplicarlas a ambos lados. `rewind: true` da el mismo resultado visual: al terminar, regresa a la primera foto. No requiere duplicados ni genera avisos.

### Versión anterior

```js
const galeriaSwiper = new Swiper('.galeriaSwiper', {
  loop: true,
  autoplay: { delay: 3000, disableOnInteraction: false, pauseOnMouseEnter: true },
  effect: 'coverflow',
  // …
});
```

Consola: `Swiper Loop Warning: The number of slides is not enough for loop mode…` (9 veces).

### Versión mejorada

```js
const galeriaSwiper = new Swiper('.galeriaSwiper', {
  rewind: true, // Con 4 fotos "loop" genera avisos; rewind vuelve a la primera al terminar.
  autoplay: { delay: 3000, disableOnInteraction: false, pauseOnMouseEnter: true },
  effect: 'coverflow',
  // …
});
```

### Explicación del cambio

Se cambió la opción que no encajaba con la cantidad de contenido, en lugar de duplicar fotos en el HTML para «llenar» el loop. Si en el futuro la galería tiene 8 o más fotos, se puede volver a `loop: true`.

**Verificación:** el autoplay recorre 1 → 2 → 3 → 4 → 1, se pausa con el mouse encima y la consola queda vacía.

---

## Caso 2 · Menú hamburguesa con panel lateral

### Prompt

> Incluye un menú hamburguesa para la página web, visible en laptop y en móvil. Debe funcionar con el teclado (Enter, Espacio y Escape), actualizar `aria-expanded` y mover el foco de forma coherente al abrirlo y cerrarlo.

### Respuesta del asistente (resumen)

- **Problema de la primera versión:** el botón ocultaba y mostraba los enlaces de la cabecera. En laptop los enlaces empezaban visibles, así que el botón mostraba una **✕** y no se reconocía como menú hamburguesa.
- **Solución:** un botón **☰** que abre un **panel lateral** con un `<dialog>`. El modal nativo ya cierra con Escape y deja inerte el resto de la página; el asistente agregó el manejo de `aria-expanded`, el foco y el cierre al elegir una sección.
- **Error detectado en la prueba con teclado:** al llegar al último enlace, Tab salía del panel hacia la barra del navegador. Se añadió un ciclo de foco explícito (`trapFocus`).

### Versión anterior

```js
// Colapsaba los enlaces de la cabecera; en laptop el botón mostraba ✕
function setState(open) {
  toggle.setAttribute('aria-expanded', String(open));
  toggle.setAttribute('aria-label', open ? 'Ocultar menú principal' : 'Mostrar menú principal');
  nav.classList.toggle('is-open', open);
  if (icon) icon.className = `fa-solid ${open ? 'fa-xmark' : 'fa-bars'}`;
}

function reset() {
  listen(false);
  setState(!isMobile()); // abierto en laptop → el botón aparecía como ✕
}
```

### Versión mejorada

```html
<!-- Botón ☰: abre el panel lateral -->
<button id="menu-toggle" class="icon-btn menu-toggle" type="button" aria-controls="menu-lateral"
    aria-haspopup="dialog" aria-expanded="false" aria-label="Abrir menú principal">
    <span class="hamburger" aria-hidden="true"><span></span><span></span><span></span></span>
</button>

<dialog class="offcanvas" id="menu-lateral" aria-labelledby="menu-lateral-title"> … </dialog>
```

```js
function initMenu({ toggle, panel }) {
  const setExpanded = (expanded) => {
    toggle.setAttribute('aria-expanded', String(expanded));
    toggle.setAttribute('aria-label', expanded ? 'Cerrar menú principal' : 'Abrir menú principal');
  };

  setupDialog(panel, { onClose: () => setExpanded(false) }); // Escape, ✕ o clic fuera

  function open() {
    openDialog(panel, toggle);                              // al cerrar, el foco vuelve al ☰
    setExpanded(true);
    panel.querySelector('.offcanvas__links a')?.focus();    // foco al primer enlace
  }

  function trapFocus(event) {                               // Tab da la vuelta dentro del panel
    if (event.key !== 'Tab') return;
    const items = [...panel.querySelectorAll('a[href], button:not([disabled])')];
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }

  toggle.addEventListener('click', open);
  panel.addEventListener('keydown', trapFocus);
}
```

### Explicación del cambio

- **Elemento nativo:** usar `<dialog>` en lugar de un `<div>` resuelve Escape y la inercia del fondo sin código extra. También anuncia el panel como diálogo a los lectores de pantalla.
- **Botón:** siempre muestra **☰** y su etiqueta cambia entre «Abrir» y «Cerrar menú principal». `aria-expanded` se sincroniza también cuando el panel se cierra con Escape o con un clic fuera.
- **Foco coherente:** al abrir va al primer enlace, Tab no sale del panel y al cerrar vuelve al botón ☰.
- **Diseño:** los enlaces entran escalonados (`@keyframes offcanvas-link`) y las tres barras del icono se animan con `transform`.

**Verificación (laptop y móvil):**

| Acción | Resultado |
|---|---|
| Enter | Abre el panel y el foco va a «01 Inicio». |
| Tab ×14 | El foco se queda dentro del panel. |
| Escape | Cierra el panel y el foco vuelve a ☰. |
| Espacio | Abre el panel. |
| Clic en «Catálogo» | Cierra el panel y desplaza la página a esa sección. |
| Clic fuera | Cierra el panel. |

En todos los casos `aria-expanded` cambió de valor.

---

## Caso 3 · Sección de Testimonios

### Prompt

> En la sección «Asesoría de cancha», cámbiala por Testimonios, con tarjetas animadas y los avatares de Font Awesome.

### Respuesta del asistente (resumen)

- **Estructura semántica:** cada testimonio usa `<figure>` + `<blockquote>` (la cita) + `<figcaption>` (quién lo dice).
- **Estrellas:** son iconos decorativos (`aria-hidden`), y la calificación se expresa con `aria-label` en su contenedor para que el lector de pantalla diga «Calificación: 5 de 5».
- **Honestidad:** como la marca y los clientes son ficticios, el asistente recomendó marcar los testimonios como **ilustrativos**, para que no pasen por opiniones de personas reales.
- **Enlaces que quedaban rotos:** el banner «Hablar con un asesor» apuntaba a la sección eliminada. Se cambió por «Ver guía de tallas» y la guía recibió `id="guia-tallas"`.

### Versión anterior

```html
<section id="asesoria" class="section section--asesoria" aria-labelledby="asesoriaTitle">
    <h2 id="asesoriaTitle" class="section-title">Asesoría de cancha</h2>
    <article class="advisor reveal">
        <span class="avatar avatar--orange"><i class="fa-solid fa-user-ninja" aria-hidden="true"></i></span>
        <h3>Coach Base</h3>
        <p>Especialista en tenis ligeros de corte bajo y medio para bases.</p>
        <a href="mailto:base@driblakicks.example">Escribir</a>
    </article>
    …
</section>
```

### Versión mejorada

```html
<section id="testimonios" class="section section--testimonios" aria-labelledby="testimoniosTitle">
    <h2 id="testimoniosTitle" class="section-title">Testimonios</h2>
    <p>Testimonios ilustrativos creados para este proyecto académico.</p>
    <figure class="testimonial reveal">
        <i class="fa-solid fa-quote-left testimonial__quote" aria-hidden="true"></i>
        <p class="testimonial__stars" aria-label="Calificación: 5 de 5"> … </p>
        <blockquote>
            <p>Los Velocity son ligerísimos. Por fin un tenis de base que no me pesa en el último cuarto.</p>
        </blockquote>
        <figcaption class="testimonial__author">
            <span class="avatar avatar--orange"><i class="fa-solid fa-user-ninja" aria-hidden="true"></i></span>
            <span><strong>Valeria M.</strong> Base · Liga municipal</span>
        </figcaption>
    </figure>
    …
</section>
```

```css
/* Barra de color que crece al pasar el cursor */
.testimonial::before {
    content: "";
    position: absolute;
    inset: 0 0 auto;
    height: 4px;
    background: linear-gradient(90deg, #ea580c, #fb923c);
    transform: scaleX(0);
    transform-origin: left;
    transition: transform 500ms ease;
}

.testimonial:hover { transform: translateY(-8px); box-shadow: var(--shadow); }
.testimonial:hover::before { transform: scaleX(1); }
```

### Explicación del cambio

- **Semántica:** `<figure>`, `<blockquote>` y `<figcaption>` son la estructura estándar de HTML para una cita con su autor, así que la sección se entiende sin leer el diseño.
- **Animaciones:** solo usan `transform` y `opacity`, como pide la rúbrica. Las tarjetas aparecen escalonadas al hacer scroll (clase `.reveal`); al pasar el cursor se elevan, crece la barra naranja y las comillas giran.
- **Coherencia con el catálogo:** los testimonios mencionan modelos que sí existen en él (Velocity, Blaze y Forest).

**Verificación:** las 3 tarjetas se muestran en los temas claro y oscuro y en móvil, todas las anclas tienen destino (`#testimonios`, `#guia-tallas`) y la consola queda sin errores.

---

## Caso 4 · Todo el JavaScript en un solo `main.js`

### Prompt

> Tengo 13 archivos dentro de `js/modules/` (cart, cart-ui, catalog, checkout, dialogs, menu, payment, payment-rules, pricing, products, reveal, theme, utils). ¿Se puede tener todo dentro de un solo archivo JS?

### Respuesta del asistente (resumen)

- **Sí se puede**, pero antes hay que revisar que ningún módulo repita el nombre de una función o variable. Si se repitiera, al juntarlos el script fallaría. No había ninguno repetido.
- **Orden de las secciones:** primero lo que no depende de nada (utilidades, precios, productos) y al final lo que usa todo lo anterior (pago e inicio).
- **`config.js`** también se integró como la sección 1 de `main.js`.
- **Lo que se quedó aparte:** `theme-init.js` (ver caso 6) y `app-swiper.js`, que conserva la estructura de la práctica de clase.

### Versión anterior

```text
js/
├── main.js
├── config.js
└── modules/
    ├── cart.js  cart-ui.js  catalog.js  checkout.js  dialogs.js
    ├── menu.js  payment.js  payment-rules.js  pricing.js
    └── products.js  reveal.js  theme.js  utils.js
```

```js
// main.js importaba cada módulo
import { initThemeToggle } from './modules/theme.js';
import { initMenu } from './modules/menu.js';
import { initReveal } from './modules/reveal.js';
import { initCatalog } from './modules/catalog.js';
import { loadCart, addToCart } from './modules/cart.js';
import { initCartUI } from './modules/cart-ui.js';
import { initCheckout } from './modules/checkout.js';
import { announce, formatSize } from './modules/utils.js';
```

### Versión mejorada

```js
/**
 * main.js
 * Script principal de DriblaKicks (módulo ES) en un solo archivo.
 * Contiene, en este orden:
 *   1. Configuración del pago          9. Menú hamburguesa (panel lateral)
 *   2. Utilidades                     10. Animaciones al hacer scroll
 *   3. Precios y envío                11. Catálogo de tarjetas y filtros
 *   4. Catálogo de productos          12. Panel del carrito
 *   5. Reglas de pago                 13. Cliente de la pasarela de pago
 *   6. Carrito (estado y localStorage) 14. Formulario de pago
 *   7. Diálogos                       15. Inicio de la aplicación
 *   8. Tema claro/oscuro
 */

/* ==========================================================================
   1. CONFIGURACIÓN DEL PAGO
   ========================================================================== */
const CONFIG = Object.freeze({
  paymentBackend: false, // server.js lo cambia a true al servir este archivo
  apiBase: ''
});
```

### Explicación del cambio

- **Fácil de recorrer:** un solo archivo con un índice al inicio y un encabezado por sección, así que cada parte se encuentra rápido con la búsqueda de VS Code. Cada función conserva su comentario JSDoc (propósito, `@param` y `@returns`).
- **Sigue siendo un módulo:** `index.html` lo carga con `<script type="module" src="./js/main.js">`, como pide la rúbrica. Se ejecuta en modo estricto y sus variables no se mezclan con las de otros scripts.
- **Menos peticiones:** el navegador descarga 1 archivo en lugar de 14.

**Verificación:** `node --check js/main.js` no marca errores, ninguna función quedó sin comentario JSDoc y todo funciona igual (catálogo, filtros, carrito tras recargar, pago, tema y menú) sin errores en la consola.

---

## Caso 5 · Servidor de pagos independiente y seguro

### Prompt

> Si junto todos los módulos en `main.js`, ¿qué pasa con el servidor de pagos? ¿Sigue funcionando y sigue siendo seguro?

### Respuesta del asistente (resumen)

- **El problema:** el servidor importaba `products.js`, `pricing.js` y `payment-rules.js`. Al desaparecer esos archivos, el servidor ya no arrancaría.
- **Por qué no importar `main.js`:** importarlo desde el servidor tampoco sirve, porque `main.js` usa `document` y `window`, que no existen en Node.js.
- **Primera parte de la solución:** el servidor lleva **su propia copia** del catálogo y de las reglas de pago.
- **Segunda parte:** el aviso «hay servidor activo», que antes se hacía entregando un `config.js` especial, ahora se hace modificando `main.js` justo al enviarlo al navegador.
- **Seguridad:** el servidor **nunca confía en el precio que manda el navegador**; reconstruye cada línea del pedido con su propio catálogo.

### Versión anterior

```js
// server.js dependía de los módulos del navegador
import { getProductById } from '../js/modules/products.js';
import { validateCheckout, gatewayDecision, createOrderId, onlyDigits, detectBrand } from '../js/modules/payment-rules.js';

// …y activaba el modo con servidor entregando un config.js distinto
if (pathname === '/js/config.js') {
  res.end("export const CONFIG = Object.freeze({ paymentBackend: true, apiBase: '' });\n");
  return;
}
```

### Versión mejorada

```js
/* Catálogo y reglas de pago del servidor (copia de las secciones 3, 4 y 5 de js/main.js).
   El servidor usa SUS precios: un precio manipulado desde el navegador se ignora.
   Si cambias un precio o un producto en js/main.js, cámbialo también aquí. */
const PRODUCTS = Object.freeze([ /* … 12 productos … */ ]);

// Con servidor activo, el navegador usa la API de pagos en lugar de simular el pago.
if (pathname === '/js/main.js') {
  const code = await readFile(join(ROOT, 'js/main.js'), 'utf8');
  res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': MIME['.js'], 'Cache-Control': 'no-store' });
  res.end(code.replace('paymentBackend: false,', 'paymentBackend: true,'));
  return;
}
```

```js
// Las líneas del pedido se reconstruyen con datos del catálogo: el precio del cliente se ignora.
items.forEach((item) => {
  const product = findProduct(String(item?.id ?? ''));
  const size = Number(item?.size);
  if (!product || !product.sizes.includes(size)) return;
  lines.push({ id: product.id, size, qty: clampQty(item.qty), price: product.price });
});
```

### Explicación del cambio

- **Independiente:** `js/server.js` ya no necesita ningún otro archivo de JavaScript y solo usa módulos integrados de Node.js. Se arranca con `node js/server.js`.
- **Seguro:** aunque alguien cambie el precio en el navegador, el servidor cobra el del catálogo. También limita el tamaño del pedido a 10 KB, envía encabezados de seguridad (`Content-Security-Policy`, `X-Content-Type-Options`) y solo guarda los últimos 4 dígitos de la tarjeta.
- **Desventaja aceptada:** si cambias un precio en `main.js`, debes cambiarlo también en `server.js`. Quedó anotado en ambos archivos.

**Verificación:**

| Prueba | Resultado |
|---|---|
| `GET /api/health` | `{"ok":true,"service":"driblakicks-payments"}` |
| Pedido de AirCourt Blaze con `"price": 1` | El servidor respondió `"total": 6598`, el precio real de 2 pares, e ignoró el precio falso. |
| Pago desde la página con servidor | Aprobado con `4242 4242 4242 4242` y rechazado con `4000 0000 0000 0002`. |

---

## Caso 6 · El modo oscuro guardado no se aplicaba al recargar

### Prompt

> Revisa que el script que guarda el tema y `theme-init.js`, que lo lee antes de pintar la página, usen el mismo formato en `localStorage`.

### Respuesta del asistente (resumen)

- **El problema:** el selector de tema guardaba la preferencia con `JSON.stringify("dark")`, así que en `localStorage` quedaba `"dark"` **con comillas**. `theme-init.js` leía el valor sin convertirlo y lo comparaba con `'dark'` **sin comillas**. La comparación nunca coincidía, así que se ignoraba la preferencia guardada y siempre se aplicaba el tema del sistema.
- **Por qué este archivo va aparte:** `theme-init.js` debe seguir separado de `main.js` y cargarse en el `<head>` sin `defer`. Así aplica el tema **antes** de que se dibuje la página; si esperara a `main.js`, la página parpadearía en blanco antes de ponerse oscura.

### Versión anterior

```js
// theme-init.js
var saved = window.localStorage.getItem('driblakicks:theme'); // → '"dark"'
if (saved === 'light' || saved === 'dark') {                   // nunca es verdadero
  theme = saved;
}
```

### Versión mejorada

```js
// theme-init.js
(function applySavedTheme() {
  var theme = 'light';
  try {
    // theme.js guarda el valor como JSON (por ejemplo "\"dark\"").
    var saved = JSON.parse(window.localStorage.getItem('driblakicks:theme'));
    if (saved === 'light' || saved === 'dark') {
      theme = saved;
    } else if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
      theme = 'dark';
    }
  } catch (error) {
    // Si el almacenamiento está bloqueado se usa el tema claro.
  }
  document.documentElement.setAttribute('data-theme', theme);
})();
```

### Explicación del cambio

- **Mismo formato en ambos lados:** guardar y leer usan JSON. `JSON.parse(null)` devuelve `null` cuando aún no hay preferencia, y entonces se usa la del sistema operativo.
- **Seguro ante errores:** el `try/catch` evita que la página falle si el almacenamiento está bloqueado (modo privado o políticas del navegador) o si el valor guardado está dañado.
- **Script clásico:** es un script sin `type="module"` y sin `defer`, a propósito, para que se ejecute de inmediato y la página nunca parpadee entre claro y oscuro.

**Verificación:** con un clic en el botón de tema, la página cambia a `data-theme="dark"` y el botón a `aria-pressed="true"`. Al recargar, la página inicia directamente en modo oscuro, sin parpadeo.

---

## Caso 7 · Cabecera y pie de página alineados a las esquinas

### Prompt

> Distribuye y alinea correctamente la cabecera para que se vea ordenada en su esquina correspondiente: el logo a la izquierda y los botones a la derecha. Que el pie de página use la misma alineación.

### Respuesta del asistente (resumen)

- **Causa:** la cabecera usaba la clase `.container`, que limita el ancho a 76 rem (unos 1216 px) y lo centra. En una pantalla de 1920 px, el logo y los botones quedaban flotando con un hueco grande a cada lado, en lugar de pegados a las esquinas.
- **Solución:** una rejilla (CSS Grid) de **3 columnas** a todo lo ancho: `1fr auto 1fr`. Las columnas laterales miden lo mismo, así que el menú del centro queda centrado exactamente en la pantalla, sin importar lo que midan el logo o los botones.
- **Error detectado en la prueba en móvil:** en móvil el menú en línea se oculta, así que los botones caían en la **columna del centro**, a mitad de la pantalla. Se corrigió con una rejilla de 2 columnas en pantallas pequeñas.
- **Pie de página:** usa el mismo margen lateral (`padding-inline`) que la cabecera, así que el logo y el botón «Volver arriba» quedan alineados con los de arriba.

### Versión anterior

```css
.header_bar {
    position: relative;
    display: flex;
    align-items: center;
    gap: 1rem;
    min-height: var(--header-h);
    /* además tenía la clase .container: ancho máximo de 76rem, centrado */
}

.brand {
    margin-right: auto; /* empujaba el menú y los botones a la derecha */
}
```

### Versión mejorada

```css
/* Cabecera a todo lo ancho: logo a la izquierda, menú al centro y botones a la derecha */
.site-header .header_bar {
    position: relative;
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    gap: 1.5rem;
    width: 100%;
    max-width: none;
    min-height: var(--header-h);
    padding-inline: clamp(1rem, 3vw, 3rem);
}

.brand          { justify-self: start; }   /* esquina izquierda */
.site-nav       { justify-self: center; }  /* centro exacto */
.header-actions { justify-self: end; }     /* esquina derecha */

/* Pie de página: mismo margen lateral que la cabecera */
.site-footer__inner {
    position: relative;
    z-index: 1;
    padding-inline: clamp(1rem, 3vw, 3rem);
}

@media (max-width: 980px) {
    /* Sin menú en línea: solo dos columnas, logo a la izquierda y botones a la derecha */
    .site-header .header_bar {
        grid-template-columns: 1fr auto;
    }
}
```

### Explicación del cambio

- **Grid en lugar de Flexbox:** con Flexbox y `margin-right: auto` el menú quedaba pegado a los botones y su posición dependía del ancho del logo. Con `1fr auto 1fr` las columnas laterales son iguales y el menú queda siempre en el centro real.
- **`clamp(1rem, 3vw, 3rem)`:** el margen lateral crece con la pantalla, desde 16 px en móvil hasta 48 px en pantallas grandes, sin escribir un media query para cada tamaño.
- **Coherencia visual:** cabecera y pie usan el mismo margen, así que la página se ve «enmarcada» por los mismos bordes arriba y abajo.

**Verificación:** se midió la posición de cada elemento en cuatro anchos de pantalla.

| Ancho | Logo (izq.) | Botones (der.) | Centro del menú |
|---|---|---|---|
| 1920 px | 48 px | 1872 px (48 px del borde) | 960 px = centro de la pantalla |
| 1366 px | 41 px | 1325 px (41 px del borde) | 683 px = centro de la pantalla |
| 1024 px | 31 px | 993 px (31 px del borde) | 512 px = centro de la pantalla |
| 390 px | 16 px | 374 px (16 px del borde) | — (menú en el ☰) |

En los cuatro anchos, el logo y el botón «Volver arriba» del pie quedaron exactamente bajo los de la cabecera, y no hubo desbordamiento horizontal.

