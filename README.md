# 🏀 DriblaKicks · E-commerce de tenis de basquetbol

Portal web multimedia e interactivo de una tienda de **tenis de basquetbol**. Está hecho con HTML5 semántico, CSS3 y JavaScript ES6+ (módulos nativos).

Desde la página puedes:

- explorar una **galería destacada en 3D** (Swiper coverflow con autoplay);
- filtrar un **catálogo de tarjetas animadas**;
- ver las **novedades en tarjetas giratorias**;
- armar un **carrito que se conserva al recargar** y pagar con el **servidor de pagos en Node.js**, que valida cada pedido y lo guarda en una base de datos.

La página funciona en computadora y en móvil, tiene modo claro/oscuro y se puede usar completa con el teclado.

> Proyecto académico (Maestría en Diseño de Proyectos Multimedia, USB México). La línea «AirCourt» y los precios son ficticios. El servidor procesa y registra los pedidos, pero no está conectado a un banco: **no se realizan cargos reales**.

---

## Características

| Sección | Qué incluye |
|---|---|
| **Marquesina** | Barra de promociones con desplazamiento continuo (`@keyframes marquee`). Se pausa al pasar el cursor. |
| **Menú hamburguesa** | Botón ☰ (en laptop y móvil) que abre un panel lateral animado con las 7 secciones, botón al catálogo y redes. Enter/Espacio lo abren, Escape lo cierra y el foco vuelve al botón; `aria-expanded` refleja el estado. |
| **Encabezado** | A todo lo ancho: logo en la esquina izquierda, menú al centro y, en la esquina derecha, los botones de modo oscuro (guarda la preferencia), carrito con contador y menú hamburguesa. |
| **Portada** | Foto a pantalla completa con zoom lento, texto que aparece de forma escalonada y contadores animados. |
| **Galería destacada** | Swiper *Effect coverflow* con autoplay de 3 s que se pausa al pasar el cursor; flechas, puntos y teclado. |
| **Catálogo** | 12 tarjetas generadas desde `products.js`. Filtros por búsqueda, corte, posición, precio y orden. Las tarjetas aparecen al hacer scroll y, al pasar el cursor, se elevan, amplían la imagen y muestran un destello. El botón «Agregar» se anima al confirmar. |
| **Novedades** | Tarjetas que giran en 3D (*flip*) con cursor, toque o teclado. «Ver en catálogo» filtra el modelo. |
| **Testimonios** | Tarjetas animadas con avatares de Font Awesome, estrellas y cita (contenido ilustrativo, marcado como tal), más la guía de tallas desplegable. |
| **Pie de página** | Enlaces, datos de contacto e iconos de redes sociales. |
| **Carrito y pago** | Panel lateral con cantidades y envío gratis en todos los pedidos. «Pago seguro» muestra el número de artículos y el total a pagar, pide datos personales y deja elegir VISA, Mastercard, PayPal o Stripe. Todos los pagos pasan por el servidor (`POST /api/checkout`) y cada pedido aprobado se guarda en `data/orders.json`. Si el servidor está apagado, el formulario lo avisa y bloquea el botón de pago. Nunca se guarda el número completo ni el CVC. |

## Tecnologías

- **HTML5 semántico:** `header`, `nav`, `main`, `section`, `article`, `aside`, `footer`, `figure`, `details`, `dialog` y `template`.
- **CSS3:** variables en `:root`, Grid y Flexbox, `clamp()`, `color-mix()`, transformaciones 3D y 9 `@keyframes`.
- **JavaScript ES6+:** un script principal como módulo (`type="module"`), dividido en 15 secciones comentadas, e `IntersectionObserver` para las animaciones al hacer scroll.
- **Librerías locales (sin CDN):** [Swiper](https://swiperjs.com) 14.4.0 y [Font Awesome](https://fontawesome.com) Free 7.3.1.
- **Node.js 22 o superior:** servidor de pagos (`js/server.js`), sin dependencias de npm.

## Instalación y ejecución

```bash
git clone https://github.com/<usuario>/<repositorio>.git
cd <repositorio>
```

**Ejecuta el servidor (obligatorio para pagar)**

```bash
node js/server.js
# Abre http://localhost:3000
```

Variables opcionales: `PORT=8080 node js/server.js` o `HOST=0.0.0.0 node js/server.js`.

Con *Live Server* o `python -m http.server` la tienda se ve completa, pero el pago queda bloqueado con el aviso «El servidor de pagos no está disponible»: abre siempre la tienda desde `http://localhost:3000`.

> ⚠️ No abras `index.html` con doble clic (`file://`): el navegador bloquea los módulos de JavaScript y la consola muestra un error de CORS.

## Uso

1. **Busca tu par.** Filtra el catálogo, elige talla y pulsa **Agregar**.
2. **Carrito.** Ajusta cantidades o elimina artículos. Si recargas la página, el carrito se conserva (`localStorage`).
3. **Pago.** Con el servidor encendido, usa estas tarjetas, con cualquier fecha futura y un CVC de 3 dígitos:

| Tarjeta | Resultado |
|---|---|
| `4242 4242 4242 4242` | Aprobada |
| `4000 0000 0000 0002` | Rechazada |
| `5555 5555 5555 4444` | Aprobada (Mastercard) |

Con **VISA** solo se aceptan números VISA; **Mastercard** y **Stripe** aceptan cualquier tarjeta válida; **PayPal** pide el correo de la cuenta.

### Teclado

| Tecla | Acción |
|---|---|
| `Tab` / `Shift+Tab` | Recorre los controles. Con el menú lateral abierto, el foco se queda dentro del panel. |
| `Enter` / `Espacio` | Abre el menú hamburguesa (panel lateral) y activa botones. |
| `Escape` | Cierra el menú, el carrito o el pago; el foco vuelve al botón que los abrió. |
| `←` / `→` | Cambia de imagen en la galería destacada. |

## Estructura de carpetas

```text
Driblakicks/
├── index.html              # Página única (estructura semántica)
├── README.md
├── PROMPTS.md              # Casos de uso de IA con código refactorizado
├── data/                   # Se crea sola: orders.json con los pedidos aprobados (no se sirve al navegador)
├── assets/│   └── images/             # logo.png, hero.jpg y aircourt-1 … aircourt-12.jpg (optimizadas)
├── css/
│   ├── all.min.css         # Font Awesome (local)
│   ├── swiper-bundle.min.css
│   └── styles.css          # Estilos propios: variables, responsive y animaciones
├── fonts/                  # Fuentes .woff2 de Font Awesome (all.min.css las busca aquí)
└── js/
    ├── swiper-bundle.min.js
    ├── app-swiper.js       # Galería destacada (coverflow + autoplay)
    ├── theme-init.js       # Aplica el tema guardado antes de pintar
    ├── main.js             # Script principal (módulo ES) en un solo archivo, por secciones:
    │                       #  1 config · 2 utilidades · 3 precios · 4 productos · 5 reglas de pago
    │                       #  6 carrito · 7 diálogos · 8 tema · 9 menú hamburguesa · 10 animaciones
    │                       #  11 catálogo y filtros · 12 panel del carrito · 13 pasarela · 14 pago · 15 inicio
    └── server.js           # Servidor estático + API POST /api/checkout (con su propia copia del catálogo)
```

Cada función de JavaScript tiene un comentario JSDoc con su propósito, `@param` y `@returns`.

## Accesibilidad

- Enlace «Saltar al contenido», landmarks, jerarquía de títulos y `aria-labelledby` en cada sección.
- `aria-expanded` en el menú, `aria-pressed` en el tema, `aria-live` en resultados y avisos, y `aria-invalid` en los errores.
- Cada imagen tiene un `alt` que describe modelo, color y uso.
- Las animaciones respetan `prefers-reduced-motion`: si el sistema pide menos movimiento, se desactivan.

## Seguridad del pago

El servidor **vuelve a validar el pedido** y **recalcula los precios con su propio catálogo** (una copia dentro de `js/server.js`; si cambias un precio en `js/main.js`, cámbialo también ahí), así que un precio manipulado desde el navegador se ignora. No se guarda el número completo de la tarjeta ni el CVC.

Para cobrar dinero real habría que conectar el servidor al SDK de un proveedor (Stripe, Mercado Pago, Conekta) con tokenización, para que los datos de tarjeta nunca pasen por un servidor propio.

## Créditos

- Swiper (MIT) y Font Awesome Free (iconos CC BY 4.0, fuentes SIL OFL 1.1, código MIT).
- Fotografías de producto y portada: archivos del proyecto (`assets/images`). `aircourt-11.jpg` y `aircourt-12.jpg` son variantes de color creadas a partir de `aircourt-5.jpg` y `aircourt-6.jpg`.
