/**
 * main.js
 * Script principal de DriblaKicks (módulo ES) en un solo archivo.
 * Contiene, en este orden:
 *   1. Configuración del pago
 *   2. Utilidades
 *   3. Precios y envío
 *   4. Catálogo de productos
 *   5. Reglas de pago
 *   6. Carrito (estado y localStorage)
 *   7. Diálogos
 *   8. Tema claro/oscuro
 *   9. Menú hamburguesa (panel lateral)
 *  10. Animaciones al hacer scroll
 *  11. Catálogo de tarjetas y filtros
 *  12. Panel del carrito
 *  13. Cliente de la pasarela de pago
 *  14. Formulario de pago
 *  15. Inicio de la aplicación
 * Las galerías Swiper están en js/app-swiper.js y el tema se aplica antes
 * de pintar con js/theme-init.js.
 */

/* ==========================================================================
   1. CONFIGURACIÓN DEL PAGO
   ========================================================================== */
/*   Configuración del pago.

   Todos los pagos los procesa el servidor de DriblaKicks (js/server.js):
   valida el pedido, recalcula los precios y guarda la orden en data/orders.json.

   - Si abres la tienda desde el servidor (node js/server.js), deja apiBase vacío.
   - Si la página vive en otro dominio (por ejemplo GitHub Pages) y el servidor
     en Render o Railway, escribe aquí su URL, por ejemplo
     'https://driblakicks-api.onrender.com', y arranca el servidor con
     ALLOWED_ORIGIN=https://jambdeep.github.io
*/
const CONFIG = Object.freeze({
  apiBase: ''
});

/* ==========================================================================
   2. UTILIDADES
   ========================================================================== */
/*   Utilidades de interfaz: selección de elementos, almacenamiento seguro,
   retardo (debounce) y avisos accesibles.
*/

/**
 * Selecciona el primer elemento que coincide con un selector.
 * @param {string} selector - Selector CSS.
 * @param {ParentNode} [scope=document] - Contenedor donde buscar.
 * @returns {Element|null} Elemento encontrado o null.
 */
function $(selector, scope = document) {
  return scope.querySelector(selector);
}

/**
 * Selecciona todos los elementos que coinciden con un selector.
 * @param {string} selector - Selector CSS.
 * @param {ParentNode} [scope=document] - Contenedor donde buscar.
 * @returns {Element[]} Arreglo de elementos.
 */
function $$(selector, scope = document) {
  return [...scope.querySelectorAll(selector)];
}

/**
 * Envoltura de localStorage que no rompe la app si el almacenamiento
 * está bloqueado (modo privado, políticas del navegador, etc.).
 */
const storage = {
  /**
   * Lee y convierte un valor JSON.
   * @param {string} key - Clave de almacenamiento.
   * @returns {any|null} Valor guardado o null si no existe o es inválido.
   */
  get(key) {
    try {
      const raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },

  /**
   * Guarda un valor como JSON.
   * @param {string} key - Clave de almacenamiento.
   * @param {any} value - Valor serializable.
   * @returns {boolean} true si se guardó correctamente.
   */
  set(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }
};

/**
 * Retrasa la ejecución de una función hasta que dejen de llegar llamadas.
 * @param {Function} fn - Función a ejecutar.
 * @param {number} [wait=200] - Milisegundos de espera.
 * @returns {Function} Función envuelta.
 */
function debounce(fn, wait = 200) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

/**
 * Normaliza texto para búsquedas: minúsculas y sin acentos.
 * @param {string} text - Texto original.
 * @returns {string} Texto normalizado.
 */
function normalizeText(text) {
  return String(text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/**
 * Formatea una talla numérica para mostrarla (26.5 → "26.5").
 * @param {number} size - Talla en centímetros.
 * @returns {string} Talla con formato local.
 */
function formatSize(size) {
  return new Intl.NumberFormat('es-MX', { maximumFractionDigits: 1 }).format(size);
}

let toastTimer;

/**
 * Muestra un aviso breve que también leen los lectores de pantalla
 * (el contenedor #toast tiene role="status" y aria-live="polite").
 * @param {string} message - Texto a anunciar.
 * @param {number} [duration=2800] - Milisegundos visible.
 * @returns {void}
 */
function announce(message, duration = 2800) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.classList.add('is-visible');
  toastTimer = setTimeout(() => {
    toast.classList.remove('is-visible');
    toastTimer = setTimeout(() => { toast.textContent = ''; }, 300);
  }, duration);
}

/**
 * Indica si el usuario pidió reducir animaciones.
 * @returns {boolean} true si prefiere movimiento reducido.
 */
function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/* ==========================================================================
   3. PRECIOS Y ENVÍO
   ========================================================================== */
/*   Reglas de precios compartidas por el navegador y el servidor (sin acceso al DOM).
   Tener una sola implementación evita que el carrito y el backend calculen
   totales distintos.
*/

/** Costo de envío en MXN: el envío es gratis en todos los pedidos. */
const SHIPPING_COST = 0;

/** Subtotal a partir del cual el envío es gratis (MXN): 0 = siempre gratis. */
const FREE_SHIPPING_FROM = 0;

/** Cantidad máxima permitida por línea del carrito. */
const MAX_QTY = 10;

/**
 * Normaliza una cantidad a un entero entre 1 y MAX_QTY.
 * @param {number|string} qty - Cantidad solicitada.
 * @returns {number} Cantidad válida.
 */
function clampQty(qty) {
  const n = Math.floor(Number(qty));
  if (!Number.isFinite(n)) return 1;
  return Math.min(MAX_QTY, Math.max(1, n));
}

/**
 * Redondea un monto a dos decimales evitando errores de punto flotante.
 * @param {number} amount - Monto a redondear.
 * @returns {number} Monto redondeado.
 */
function roundMoney(amount) {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

/**
 * Calcula subtotal, envío y total de un conjunto de líneas.
 * @param {Array<{price:number, qty:number}>} lines - Líneas con precio unitario y cantidad.
 * @returns {{count:number, subtotal:number, shipping:number, total:number, remainingForFreeShipping:number}}
 *   Resumen de importes en MXN.
 */
function computeTotals(lines) {
  const count = lines.reduce((acc, line) => acc + line.qty, 0);
  const subtotal = roundMoney(lines.reduce((acc, line) => acc + line.price * line.qty, 0));
  const shipping = count === 0 || subtotal >= FREE_SHIPPING_FROM ? 0 : SHIPPING_COST;
  return {
    count,
    subtotal,
    shipping,
    total: roundMoney(subtotal + shipping),
    remainingForFreeShipping: count === 0 ? FREE_SHIPPING_FROM : Math.max(0, roundMoney(FREE_SHIPPING_FROM - subtotal))
  };
}

/**
 * Da formato de moneda mexicana a un monto.
 * @param {number} amount - Monto en pesos.
 * @returns {string} Texto con formato, por ejemplo "$2,899.00".
 */
function formatMXN(amount) {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(amount);
}

/* ==========================================================================
   4. CATÁLOGO DE PRODUCTOS
   ========================================================================== */
/*   Catálogo de DriblaKicks (fuente única de datos).
   Lo usan el catálogo y el carrito en el navegador, y el servidor de pagos
   (server/server.js) para recalcular los precios de forma segura.
   Línea de producto ficticia "AirCourt" (proyecto académico).
*/

/** Ruta de las imágenes, relativa a index.html. */
const PRODUCT_IMG_PATH = './assets/images/';

/** Etiquetas legibles para tarjetas, filtros y textos alternativos. */
const LABELS = Object.freeze({
  cut: { bajo: 'corte bajo', medio: 'corte medio', alto: 'corte alto' },
  position: { base: 'base', alero: 'alero', poste: 'poste' }
});

/** Productos del catálogo (precios en MXN, IVA incluido). */
const PRODUCTS = Object.freeze([
  {
    id: 'velocity-azul-rey', brand: 'AirCourt', model: 'Velocity', colorway: 'Azul Rey',
    colorDesc: 'azul rey con blanco', image: 'aircourt-1.jpg',
    price: 2899, cut: 'medio', position: 'base', rating: 4.8, tag: 'Nuevo',
    sizes: [25, 25.5, 26, 26.5, 27, 27.5, 28],
    description: 'Cámara de aire visible en el talón y malla transpirable para arrancadas rápidas.'
  },
  {
    id: 'blaze-negro-naranja', brand: 'AirCourt', model: 'Blaze', colorway: 'Negro Fuego',
    colorDesc: 'negro con naranja', image: 'aircourt-2.jpg',
    price: 3299, cut: 'medio', position: 'alero', rating: 4.9, tag: 'Más vendido',
    sizes: [26, 26.5, 27, 27.5, 28, 28.5, 29],
    description: 'Amortiguación completa y soporte lateral para cortes agresivos.'
  },
  {
    id: 'sunset-crema-naranja', brand: 'AirCourt', model: 'Sunset', colorway: 'Crema',
    colorDesc: 'crema con naranja', image: 'aircourt-3.jpg',
    price: 2499, cut: 'bajo', position: 'base', rating: 4.6, tag: '',
    sizes: [24.5, 25, 25.5, 26, 26.5, 27],
    description: 'Corte bajo ligero para máxima movilidad de tobillo en el perímetro.'
  },
  {
    id: 'forest-verde-lima', brand: 'AirCourt', model: 'Forest', colorway: 'Verde Bosque',
    colorDesc: 'verde bosque con lima', image: 'aircourt-4.jpg',
    price: 3199, cut: 'alto', position: 'poste', rating: 4.7, tag: 'Edición limitada',
    sizes: [27, 27.5, 28, 28.5, 29, 30],
    description: 'Bota alta con refuerzo de tobillo para juego de poste y rebote.'
  },
  {
    id: 'royal-azul', brand: 'AirCourt', model: 'Royal', colorway: 'Azul Total',
    colorDesc: 'azul rey monocromático', image: 'aircourt-5.jpg',
    price: 2699, cut: 'alto', position: 'poste', rating: 4.5, tag: '',
    sizes: [26, 27, 27.5, 28, 29, 30],
    description: 'Diseño monocromático con suela de goma de alta tracción.'
  },
  {
    id: 'inferno-rojo-negro', brand: 'AirCourt', model: 'Inferno', colorway: 'Rojo y Negro',
    colorDesc: 'rojo con negro', image: 'aircourt-6.jpg',
    price: 2999, cut: 'medio', position: 'alero', rating: 4.8, tag: 'Nuevo',
    sizes: [25.5, 26, 26.5, 27, 27.5, 28, 29],
    description: 'Clásico rojo y negro con placa de torsión para cambios de dirección.'
  },
  {
    id: 'volt-neon-negro', brand: 'AirCourt', model: 'Volt', colorway: 'Neón',
    colorDesc: 'verde neón con negro', image: 'aircourt-7.jpg',
    price: 2799, cut: 'medio', position: 'base', rating: 4.6, tag: '',
    sizes: [25, 25.5, 26, 27, 27.5, 28],
    description: 'Colores de alta visibilidad y espuma reactiva para jugadores explosivos.'
  },
  {
    id: 'dusk-naranja-morado', brand: 'AirCourt', model: 'Dusk', colorway: 'Atardecer',
    colorDesc: 'naranja con morado', image: 'aircourt-8.jpg',
    price: 2299, cut: 'bajo', position: 'alero', rating: 4.4, tag: 'Oferta',
    sizes: [25, 26, 26.5, 27, 28],
    description: 'Ligero y versátil para entrenar todos los días en duela o exterior.'
  },
  {
    id: 'navy-pro-plata', brand: 'AirCourt', model: 'Navy Pro', colorway: 'Marino',
    colorDesc: 'azul marino con plata', image: 'aircourt-9.jpg',
    price: 3499, cut: 'medio', position: 'poste', rating: 4.9, tag: 'Premium',
    sizes: [27, 27.5, 28, 28.5, 29, 29.5, 30],
    description: 'Materiales premium y amortiguación de alto volumen para todo el partido.'
  },
  {
    id: 'classic-blanco-gris', brand: 'AirCourt', model: 'Classic', colorway: 'Gris Humo',
    colorDesc: 'blanco con gris', image: 'aircourt-10.jpg',
    price: 1999, cut: 'alto', position: 'alero', rating: 4.3, tag: 'Oferta',
    sizes: [24, 25, 26, 27, 28, 29],
    description: 'Silueta retro de bota alta, cómoda dentro y fuera de la cancha.'
  },
  {
    id: 'royal-morado', brand: 'AirCourt', model: 'Royal', colorway: 'Morado Eléctrico',
    colorDesc: 'morado monocromático', image: 'aircourt-11.jpg',
    price: 2799, cut: 'alto', position: 'alero', rating: 4.6, tag: 'Nuevo',
    sizes: [25.5, 26, 26.5, 27, 28, 29],
    description: 'Versión morada del Royal con malla ligera y suela de agarre multidireccional.'
  },
  {
    id: 'inferno-turquesa-negro', brand: 'AirCourt', model: 'Inferno', colorway: 'Turquesa',
    colorDesc: 'turquesa con negro', image: 'aircourt-12.jpg',
    price: 3099, cut: 'medio', position: 'base', rating: 4.7, tag: 'Edición limitada',
    sizes: [25, 25.5, 26, 26.5, 27, 27.5, 28],
    description: 'El Inferno en turquesa y negro, con placa de torsión para cambios de dirección rápidos.'
  }
]);

/**
 * Busca un producto por su identificador.
 * @param {string} id - Identificador del producto.
 * @returns {object|undefined} Producto encontrado o undefined.
 */
function getProductById(id) {
  return PRODUCTS.find((product) => product.id === id);
}

/**
 * Devuelve la ruta relativa de la imagen de un producto.
 * @param {object} product - Producto del catálogo.
 * @returns {string} Ruta a la imagen.
 */
function getProductImage(product) {
  return `${PRODUCT_IMG_PATH}${product.image}`;
}

/**
 * Genera un texto alternativo descriptivo (modelo, color y uso).
 * @param {object} product - Producto del catálogo.
 * @returns {string} Texto para el atributo alt.
 */
function getProductAlt(product) {
  return `Tenis de basquetbol ${product.brand} ${product.model} ${product.colorway}, ` +
    `${product.colorDesc}, ${LABELS.cut[product.cut]}, para jugar de ${LABELS.position[product.position]}`;
}

/* ==========================================================================
   5. REGLAS DE PAGO
   ========================================================================== */
/*   Validaciones de pago y autorización del servidor.
   Módulo puro (sin DOM ni red): lo usan checkout.js en el navegador y
   server/server.js en el backend, que vuelve a validar todo por seguridad.

   Importante: es una pasarela de PRUEBAS. En producción los datos de tarjeta
   deben tokenizarse con el SDK del proveedor (Stripe, Mercado Pago, Conekta…)
   y nunca pasar por un servidor propio.
*/

/** Tarjetas de prueba documentadas en la interfaz y en el README. */
const TEST_CARDS = Object.freeze({
  approved: '4242424242424242',
  declined: '4000000000000002'
});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Métodos de pago aceptados (valor del radio → nombre visible). */
const PAYMENT_METHODS = Object.freeze({
  visa: 'VISA',
  mastercard: 'Mastercard',
  paypal: 'PayPal',
  stripe: 'Stripe'
});

/**
 * Elimina todo lo que no sea dígito.
 * @param {unknown} value - Valor de entrada.
 * @returns {string} Solo los dígitos del valor.
 */
function onlyDigits(value) {
  return String(value ?? '').replace(/\D/g, '');
}

/**
 * Verifica un número de tarjeta con el algoritmo de Luhn.
 * @param {string} cardNumber - Número de tarjeta (con o sin espacios).
 * @returns {boolean} true si el número es válido.
 */
function luhnCheck(cardNumber) {
  const digits = onlyDigits(cardNumber);
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let d = Number(digits[i]);
    if (double) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    double = !double;
  }
  return sum % 10 === 0;
}

/**
 * Identifica la red de la tarjeta por su prefijo.
 * @param {string} cardNumber - Número de tarjeta.
 * @returns {'visa'|'mastercard'|'amex'|'otra'} Red detectada.
 */
function detectBrand(cardNumber) {
  const digits = onlyDigits(cardNumber);
  if (/^4/.test(digits)) return 'visa';
  if (/^(5[1-5]|2[2-7])/.test(digits)) return 'mastercard';
  if (/^3[47]/.test(digits)) return 'amex';
  return 'otra';
}

/**
 * Valida una fecha de vencimiento con formato MM/AA (vigente hasta fin de mes).
 * @param {string} exp - Fecha de vencimiento.
 * @param {Date} [now=new Date()] - Fecha de referencia.
 * @returns {boolean} true si la tarjeta no ha vencido.
 */
function validateExpiry(exp, now = new Date()) {
  const match = /^(\d{2})\s*\/\s*(\d{2})$/.exec(String(exp ?? '').trim());
  if (!match) return false;
  const month = Number(match[1]);
  const year = 2000 + Number(match[2]);
  if (month < 1 || month > 12) return false;
  const endOfMonth = new Date(year, month, 0, 23, 59, 59);
  return endOfMonth >= now;
}

/**
 * Valida el código de seguridad según la red.
 * @param {string} cvc - Código de seguridad.
 * @param {string} brand - Red de la tarjeta.
 * @returns {boolean} true si la longitud es correcta.
 */
function validateCVC(cvc, brand) {
  const digits = String(cvc ?? '');
  return brand === 'amex' ? /^\d{4}$/.test(digits) : /^\d{3}$/.test(digits);
}

/**
 * Valida un pedido completo y recalcula los importes con los precios del catálogo.
 * @param {{customer:object, card:object, items:Array}} payload - Datos enviados por el cliente.
 * @param {(id:string) => object|undefined} findProduct - Búsqueda de productos por id.
 * @param {Date} [now=new Date()] - Fecha de referencia para el vencimiento.
 * @returns {{ok:boolean, errors:Object<string,string>, lines:Array, totals:object}}
 *   Resultado con errores por campo, líneas confiables y totales recalculados.
 */
function validateCheckout(payload, findProduct, now = new Date()) {
  const errors = {};
  const customer = payload?.customer ?? {};
  const card = payload?.card ?? {};

  const name = String(customer.name ?? '').trim();
  const email = String(customer.email ?? '').trim();
  const address = String(customer.address ?? '').trim();
  const zip = String(customer.zip ?? '').trim();

  if (name.length < 3) errors.name = 'Escribe tu nombre completo (mínimo 3 caracteres).';
  if (!EMAIL_RE.test(email)) errors.email = 'Escribe un correo válido, por ejemplo nombre@correo.com.';
  if (address.length < 8) errors.address = 'Escribe calle, número y colonia.';
  if (!/^\d{5}$/.test(zip)) errors.zip = 'El código postal debe tener 5 dígitos.';

  const method = String(payload?.method ?? '');
  if (!Object.hasOwn(PAYMENT_METHODS, method)) {
    errors.method = 'Elige un método de pago.';
  } else if (method === 'paypal') {
    if (!EMAIL_RE.test(String(payload?.paypalEmail ?? '').trim())) errors.paypalEmail = 'Escribe el correo de tu cuenta PayPal.';
  } else {
    const brand = detectBrand(card.number);
    if (!luhnCheck(card.number)) errors.cardNumber = 'El número de tarjeta no es válido.';
    else if (method === 'visa' && brand !== 'visa') errors.cardNumber = 'Esta tarjeta no es VISA. Revisa el número o cambia el método.';
    if (!validateExpiry(card.exp, now)) errors.exp = 'Usa el formato MM/AA con una fecha futura.';
    if (!validateCVC(card.cvc, brand)) errors.cvc = brand === 'amex' ? 'El CVC debe tener 4 dígitos.' : 'El CVC debe tener 3 dígitos.';
  }

  // Las líneas se reconstruyen con datos del catálogo: el precio del cliente se ignora.
  const lines = [];
  const items = Array.isArray(payload?.items) ? payload.items : [];
  items.forEach((item) => {
    const product = findProduct(String(item?.id ?? ''));
    const size = Number(item?.size);
    if (!product || !product.sizes.includes(size)) return;
    lines.push({ id: product.id, name: `${product.brand} ${product.model} ${product.colorway}`, size, qty: clampQty(item.qty), price: product.price });
  });
  if (lines.length === 0 || lines.length !== items.length) errors.items = 'El carrito contiene productos no válidos o está vacío.';

  return { ok: Object.keys(errors).length === 0, errors, lines, totals: computeTotals(lines) };
}

/**
 * Autoriza o rechaza el cargo (la tarjeta 4000 0000 0000 0002 siempre se rechaza para probar errores).
 * @param {string} cardNumber - Número de tarjeta ya validado.
 * @returns {{approved:boolean, code:string, message:string}} Respuesta de la pasarela.
 */
function gatewayDecision(cardNumber) {
  if (onlyDigits(cardNumber) === TEST_CARDS.declined) {
    return { approved: false, code: 'card_declined', message: 'El banco rechazó la tarjeta. Intenta con otra.' };
  }
  return { approved: true, code: 'approved', message: 'Pago aprobado.' };
}

/**
 * Crea un folio de pedido legible.
 * @param {number} [timestamp=Date.now()] - Marca de tiempo.
 * @returns {string} Folio con formato "RB-XXXXXX-YYYY".
 */
function createOrderId(timestamp = Date.now()) {
  const random = Math.floor(Math.random() * 36 ** 4).toString(36).padStart(4, '0');
  return `RB-${timestamp.toString(36).toUpperCase()}-${random.toUpperCase()}`;
}

/**
 * Crea el registro del pedido que se guarda en la base de datos.
 * Solo guarda los últimos 4 dígitos: nunca el número completo ni el CVC.
 * @param {object} payload - Pedido enviado por el cliente.
 * @param {{lines:Array, totals:object}} check - Resultado de validateCheckout.
 * @returns {object} Registro listo para guardar.
 */
function createOrderRecord(payload, check) {
  const c = payload.customer;
  const isPaypal = payload.method === 'paypal';
  return {
    orderId: createOrderId(),
    createdAt: new Date().toISOString(),
    status: 'approved',
    method: PAYMENT_METHODS[payload.method],
    account: isPaypal ? String(payload.paypalEmail).trim() : `•••• ${onlyDigits(payload.card?.number).slice(-4)}`,
    customer: { name: c.name.trim(), email: c.email.trim(), address: c.address.trim(), zip: c.zip.trim() },
    lines: check.lines,
    totals: check.totals
  };
}

/* ==========================================================================
   6. CARRITO (ESTADO Y LOCALSTORAGE)
   ========================================================================== */
/*   Estado del carrito (modelo). No toca el DOM: notifica cambios con eventos
   y persiste en localStorage para conservar el carrito al recargar.
   Solo se guardan {id, talla, cantidad}; los precios se leen siempre del catálogo.
*/

const CART_STORAGE_KEY = 'driblakicks:cart:v1';

const events = new EventTarget();
/** @type {Array<{id:string, size:number, qty:number}>} */
let lines = [];

/**
 * Genera la clave única de una línea (mismo modelo en otra talla = otra línea).
 * @param {string} id - Id del producto.
 * @param {number} size - Talla.
 * @returns {string} Clave de la línea.
 */
function lineKey(id, size) {
  return `${id}__${size}`;
}

/**
 * Limpia datos leídos del almacenamiento: descarta productos o tallas que ya
 * no existen, une duplicados y limita cantidades.
 * @param {unknown} items - Datos crudos.
 * @returns {Array<{id:string, size:number, qty:number}>} Líneas válidas.
 */
function sanitizeLines(items) {
  if (!Array.isArray(items)) return [];
  const merged = new Map();
  items.forEach((item) => {
    const product = getProductById(String(item?.id ?? ''));
    const size = Number(item?.size);
    if (!product || !product.sizes.includes(size)) return;
    const key = lineKey(product.id, size);
    const prev = merged.get(key)?.qty ?? 0;
    merged.set(key, { id: product.id, size, qty: clampQty(prev + clampQty(item.qty)) });
  });
  return [...merged.values()];
}

/**
 * Guarda el carrito en localStorage.
 * @returns {void}
 */
function persist() {
  storage.set(CART_STORAGE_KEY, { items: lines, savedAt: new Date().toISOString() });
}

/**
 * Notifica a los suscriptores que el carrito cambió.
 * @param {object} [detail={}] - Información del cambio (acción, línea).
 * @returns {void}
 */
function emit(detail = {}) {
  events.dispatchEvent(new CustomEvent('change', { detail }));
}

/**
 * Aplica un nuevo estado, lo persiste y notifica.
 * @param {Array} next - Nuevas líneas.
 * @param {object} detail - Información del cambio.
 * @returns {void}
 */
function commit(next, detail) {
  lines = next;
  persist();
  emit(detail);
}

/**
 * Carga el carrito guardado (si existe) y sincroniza entre pestañas.
 * @returns {object} Instantánea del carrito (ver getCartSnapshot).
 */
function loadCart() {
  lines = sanitizeLines(storage.get(CART_STORAGE_KEY)?.items);
  window.addEventListener('storage', (event) => {
    if (event.key !== CART_STORAGE_KEY) return;
    lines = sanitizeLines(storage.get(CART_STORAGE_KEY)?.items);
    emit({ action: 'sync' });
  });
  emit({ action: 'load' });
  return getCartSnapshot();
}

/**
 * Suscribe una función a los cambios del carrito.
 * @param {(snapshot:object, detail:object) => void} callback - Función a ejecutar.
 * @returns {Function} Función para cancelar la suscripción.
 */
function onCartChange(callback) {
  const handler = (event) => callback(getCartSnapshot(), event.detail);
  events.addEventListener('change', handler);
  return () => events.removeEventListener('change', handler);
}

/**
 * Agrega un producto en una talla (o suma cantidad si ya existe).
 * @param {string} id - Id del producto.
 * @param {number} size - Talla elegida.
 * @param {number} [qty=1] - Cantidad a sumar.
 * @returns {{ok:boolean, capped:boolean, message?:string}} Resultado de la operación.
 */
function addToCart(id, size, qty = 1) {
  const product = getProductById(id);
  const numericSize = Number(size);
  if (!product || !product.sizes.includes(numericSize)) {
    return { ok: false, capped: false, message: 'Talla no disponible.' };
  }
  const key = lineKey(id, numericSize);
  const current = lines.find((line) => lineKey(line.id, line.size) === key);
  const wanted = (current?.qty ?? 0) + clampQty(qty);
  const capped = wanted > MAX_QTY;
  const next = current
    ? lines.map((line) => (lineKey(line.id, line.size) === key ? { ...line, qty: clampQty(wanted) } : line))
    : [...lines, { id, size: numericSize, qty: clampQty(wanted) }];
  commit(next, { action: 'add', key });
  return { ok: true, capped };
}

/**
 * Cambia la cantidad de una línea.
 * @param {string} key - Clave de la línea.
 * @param {number} qty - Nueva cantidad (se limita entre 1 y MAX_QTY).
 * @returns {void}
 */
function setQuantity(key, qty) {
  commit(lines.map((line) => (lineKey(line.id, line.size) === key ? { ...line, qty: clampQty(qty) } : line)), { action: 'qty', key });
}

/**
 * Elimina una línea del carrito.
 * @param {string} key - Clave de la línea.
 * @returns {void}
 */
function removeFromCart(key) {
  commit(lines.filter((line) => lineKey(line.id, line.size) !== key), { action: 'remove', key });
}

/**
 * Vacía el carrito.
 * @returns {void}
 */
function clearCart() {
  commit([], { action: 'clear' });
}

/**
 * Devuelve el carrito enriquecido con datos del catálogo y los totales.
 * @returns {{lines:Array<{key:string,id:string,size:number,qty:number,product:object,price:number,lineTotal:number}>, totals:object}}
 *   Instantánea inmutable del carrito.
 */
function getCartSnapshot() {
  const detailed = lines.map((line) => {
    const product = getProductById(line.id);
    return { ...line, key: lineKey(line.id, line.size), product, price: product.price, lineTotal: product.price * line.qty };
  });
  return { lines: detailed, totals: computeTotals(detailed) };
}

/**
 * Devuelve las líneas mínimas para enviar a la pasarela de pago.
 * @returns {Array<{id:string, size:number, qty:number}>} Copia de las líneas.
 */
function getCartItemsForCheckout() {
  return lines.map(({ id, size, qty }) => ({ id, size, qty }));
}

/* ==========================================================================
   7. DIÁLOGOS
   ========================================================================== */
/*   Ayudas para los <dialog> modales (vista rápida, carrito y pago).
   showModal() ya aporta: foco atrapado dentro del diálogo, cierre con Escape
   y contenido de fondo inerte. Aquí se añade cierre por fondo, botones
   [data-close], bloqueo de scroll y retorno del foco al disparador.
*/

const returnTargets = new WeakMap();

/**
 * Abre un diálogo como modal y recuerda qué elemento lo abrió.
 * @param {HTMLDialogElement} dialog - Diálogo a abrir.
 * @param {HTMLElement} [trigger=document.activeElement] - Elemento que recibirá el foco al cerrar.
 * @returns {void}
 */
function openDialog(dialog, trigger = document.activeElement) {
  if (!dialog || dialog.open) return;
  returnTargets.set(dialog, trigger);
  dialog.showModal();
  document.body.classList.add('is-locked');
}

/**
 * Cierra un diálogo.
 * @param {HTMLDialogElement} dialog - Diálogo a cerrar.
 * @param {{returnFocus?:boolean}} [options] - Si se devuelve el foco al disparador.
 * @returns {void}
 */
function closeDialog(dialog, { returnFocus = true } = {}) {
  if (!dialog?.open) return;
  if (!returnFocus) returnTargets.delete(dialog);
  dialog.close();
}

/**
 * Conecta los comportamientos comunes de un diálogo.
 * @param {HTMLDialogElement} dialog - Diálogo a preparar.
 * @param {{onClose?:Function}} [options] - Función a ejecutar al cerrarse.
 * @returns {void}
 */
function setupDialog(dialog, { onClose } = {}) {
  if (!dialog) return;

  dialog.addEventListener('click', (event) => {
    // Clic en el fondo (fuera de la caja del contenido).
    if (event.target === dialog) closeDialog(dialog);
    if (event.target.closest('[data-close]')) closeDialog(dialog);
  });

  dialog.addEventListener('close', () => {
    if (!document.querySelector('dialog[open]')) document.body.classList.remove('is-locked');
    onClose?.();
    const target = returnTargets.get(dialog);
    returnTargets.delete(dialog);
    if (target && document.contains(target)) target.focus();
  });
}

/* ==========================================================================
   8. TEMA CLARO/OSCURO
   ========================================================================== */
/*   Selector de modo claro/oscuro que recuerda la preferencia del usuario.
*/

const THEME_STORAGE_KEY = 'driblakicks:theme';
const META_COLORS = { light: '#f7f5f2', dark: '#111114' };

/**
 * Obtiene el tema activo leyendo el atributo data-theme de <html>.
 * @returns {'light'|'dark'} Tema actual.
 */
function getCurrentTheme() {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

/**
 * Aplica un tema y actualiza el botón y el color de la barra del navegador.
 * @param {'light'|'dark'} theme - Tema a aplicar.
 * @param {HTMLButtonElement} [button] - Botón selector a sincronizar.
 * @returns {void}
 */
function applyTheme(theme, button) {
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', META_COLORS[theme]);
  if (!button) return;
  const isDark = theme === 'dark';
  button.setAttribute('aria-pressed', String(isDark));
  button.setAttribute('aria-label', isDark ? 'Activar modo claro' : 'Activar modo oscuro');
  const icon = button.querySelector('i');
  if (icon) icon.className = `fa-solid ${isDark ? 'fa-sun' : 'fa-moon'}`;
}

/**
 * Conecta el botón del encabezado para alternar y guardar el tema.
 * @param {HTMLButtonElement} button - Botón selector de tema.
 * @returns {void}
 */
function initThemeToggle(button) {
  if (!button) return;
  applyTheme(getCurrentTheme(), button);
  button.addEventListener('click', () => {
    const next = getCurrentTheme() === 'dark' ? 'light' : 'dark';
    applyTheme(next, button);
    storage.set(THEME_STORAGE_KEY, next);
  });
}

/* ==========================================================================
   9. MENÚ HAMBURGUESA (PANEL LATERAL)
   ========================================================================== */
/*   El botón ☰ abre un panel lateral (<dialog>) con todas las secciones.
   - Enter y Espacio lo activan de forma nativa (es un <button>).
   - Al abrir, el foco pasa al primer enlace; Tab y Shift+Tab dan la vuelta
     dentro del panel.
   - Escape, el botón ✕, un clic en el fondo o elegir un enlace lo cierran,
     y el foco vuelve al botón ☰.
   - aria-expanded del botón refleja el estado en todo momento.
*/

/**
 * Inicializa el menú hamburguesa con panel lateral.
 * @param {object} options - Elementos del menú.
 * @param {HTMLButtonElement} options.toggle - Botón ☰.
 * @param {HTMLDialogElement} options.panel - Panel lateral (<dialog>).
 * @returns {{open:Function, close:Function}} API pública del menú.
 */
function initMenu({ toggle, panel }) {
  if (!toggle || !panel) return { open() {}, close() {} };

  /**
   * Sincroniza el estado del botón con el panel.
   * @param {boolean} expanded - true si el panel está abierto.
   * @returns {void}
   */
  const setExpanded = (expanded) => {
    toggle.setAttribute('aria-expanded', String(expanded));
    toggle.setAttribute('aria-label', expanded ? 'Cerrar menú principal' : 'Abrir menú principal');
  };

  setupDialog(panel, { onClose: () => setExpanded(false) });

  /**
   * Abre el panel y mueve el foco al primer enlace.
   * @returns {void}
   */
  function open() {
    openDialog(panel, toggle);
    setExpanded(true);
    panel.querySelector('.offcanvas__links a')?.focus();
  }

  /**
   * Cierra el panel.
   * @param {{returnFocus?:boolean}} [options] - Si el foco vuelve al botón ☰.
   * @returns {void}
   */
  function close(options) {
    closeDialog(panel, options);
  }

  toggle.addEventListener('click', open);

  /**
   * Mantiene el foco dentro del panel: Tab en el último elemento vuelve al
   * primero y Shift+Tab en el primero salta al último.
   * @param {KeyboardEvent} event - Evento de teclado.
   * @returns {void}
   */
  function trapFocus(event) {
    if (event.key !== 'Tab') return;
    const items = [...panel.querySelectorAll('a[href], button:not([disabled])')];
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  panel.addEventListener('keydown', trapFocus);

  // Al elegir una sección se cierra el panel y la página se desplaza a ella.
  panel.addEventListener('click', (event) => {
    if (event.target.closest('a[href^="#"]')) close({ returnFocus: false });
  });

  return { open, close };
}

/* ==========================================================================
   10. ANIMACIONES AL HACER SCROLL
   ========================================================================== */
/*   Animaciones al hacer scroll: los elementos con la clase .reveal aparecen
   (fade + subida) cuando entran en pantalla, y los números con [data-count]
   se cuentan desde 0. Respeta prefers-reduced-motion.
*/

/**
 * Anima un número desde 0 hasta su valor final.
 * @param {HTMLElement} el - Elemento con atributo data-count.
 * @returns {void}
 */
function countUp(el) {
  const target = Number(el.dataset.count);
  const suffix = el.dataset.suffix || '';
  const duration = 1200;
  const start = performance.now();

  /**
   * Dibuja un cuadro de la animación.
   * @param {number} now - Marca de tiempo del cuadro.
   * @returns {void}
   */
  const step = (now) => {
    const progress = Math.min((now - start) / duration, 1);
    const eased = 1 - (1 - progress) ** 3;
    el.textContent = `${Math.round(target * eased)}${suffix}`;
    if (progress < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/**
 * Inicia el observador de animaciones.
 * @returns {(el:Element) => void} Función para observar elementos nuevos.
 */
function initReveal() {
  const reduced = prefersReducedMotion();
  const supported = 'IntersectionObserver' in window;

  /**
   * Muestra un elemento (y cuenta sus números si los tiene).
   * @param {Element} el - Elemento a revelar.
   * @returns {void}
   */
  const show = (el) => {
    el.classList.add('is-visible');
    if (el.matches('[data-count]')) {
      if (reduced) el.textContent = `${el.dataset.count}${el.dataset.suffix || ''}`;
      else countUp(el);
    }
  };

  if (reduced || !supported) {
    document.querySelectorAll('.reveal, [data-count]').forEach(show);
    return show;
  }

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      show(entry.target);
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.15, rootMargin: '0px 0px -40px 0px' });

  document.querySelectorAll('.reveal, [data-count]').forEach((el) => observer.observe(el));

  return (el) => observer.observe(el);
}

/* ==========================================================================
   11. CATÁLOGO DE TARJETAS Y FILTROS
   ========================================================================== */
/*   Catálogo de tarjetas animadas: pinta los productos desde la <template>,
   aplica los filtros del formulario y gestiona el botón "Agregar".
*/

/**
 * Lee el estado de los filtros del formulario.
 * @param {HTMLFormElement} form - Formulario #filters.
 * @returns {{search:string, cut:string, position:string, maxPrice:number, sort:string}} Filtros actuales.
 */
function readFilters(form) {
  const data = new FormData(form);
  return {
    search: normalizeText(data.get('search')),
    cut: String(data.get('cut') || 'todos'),
    position: String(data.get('position') || 'todos'),
    maxPrice: Number(data.get('maxPrice')) || Infinity,
    sort: String(data.get('sort') || 'destacados')
  };
}

/**
 * Filtra y ordena los productos según los filtros.
 * @param {object[]} products - Catálogo completo.
 * @param {object} filters - Filtros devueltos por readFilters.
 * @returns {object[]} Productos que cumplen los criterios, ya ordenados.
 */
function applyFilters(products, filters) {
  const list = products.filter((p) => {
    const text = normalizeText(`${p.brand} ${p.model} ${p.colorway} ${p.colorDesc}`);
    return (!filters.search || text.includes(filters.search))
      && (filters.cut === 'todos' || p.cut === filters.cut)
      && (filters.position === 'todos' || p.position === filters.position)
      && p.price <= filters.maxPrice;
  });
  if (filters.sort === 'precio-asc') list.sort((a, b) => a.price - b.price);
  if (filters.sort === 'precio-desc') list.sort((a, b) => b.price - a.price);
  if (filters.sort === 'calificacion') list.sort((a, b) => b.rating - a.rating);
  return list;
}

/**
 * Crea la tarjeta de un producto a partir de la plantilla.
 * @param {HTMLTemplateElement} template - Plantilla #product-card-template.
 * @param {object} product - Producto del catálogo.
 * @param {number} index - Posición en la lista (escalona la animación).
 * @returns {HTMLElement} Elemento <article> listo para insertar.
 */
function createCard(template, product, index) {
  const card = template.content.firstElementChild.cloneNode(true);
  const name = `${product.brand} ${product.model} ${product.colorway}`;
  card.dataset.id = product.id;
  card.style.setProperty('--delay', `${(index % 4) * 90}ms`);
  card.setAttribute('aria-labelledby', `t-${product.id}`);

  const img = card.querySelector('.product-card__img');
  img.src = getProductImage(product);
  img.alt = getProductAlt(product);

  const badge = card.querySelector('.product-card__badge');
  badge.hidden = !product.tag;
  badge.textContent = product.tag;

  card.querySelector('.product-card__rating').append(` ${product.rating.toFixed(1)}`);
  card.querySelector('.product-card__brand').textContent = product.brand;
  const title = card.querySelector('.product-card__title');
  title.id = `t-${product.id}`;
  title.textContent = `${product.model} · ${product.colorway}`;
  card.querySelector('.product-card__meta').textContent =
    `${product.colorDesc} · ${LABELS.cut[product.cut]} · ${LABELS.position[product.position]}`;
  card.querySelector('.product-card__desc').textContent = product.description;
  card.querySelector('.product-card__price').textContent = formatMXN(product.price);

  const label = card.querySelector('.product-card__size-label');
  const select = card.querySelector('.product-card__size');
  const error = card.querySelector('.field__error');
  label.htmlFor = `s-${product.id}`;
  select.id = `s-${product.id}`;
  error.id = `e-${product.id}`;
  select.setAttribute('aria-describedby', error.id);
  product.sizes.forEach((size) => select.append(new Option(formatSize(size), String(size))));

  card.querySelector('.product-card__add').setAttribute('aria-label', `Agregar ${name} al carrito`);
  return card;
}

/**
 * Valida la talla elegida en una tarjeta y muestra el error si falta.
 * @param {HTMLElement} card - Tarjeta de producto.
 * @returns {number|null} Talla elegida o null.
 */
function getSelectedSize(card) {
  const select = card.querySelector('.product-card__size');
  const error = card.querySelector('.field__error');
  const ok = Boolean(select.value);
  error.hidden = ok;
  if (ok) select.removeAttribute('aria-invalid');
  else {
    select.setAttribute('aria-invalid', 'true');
    select.focus();
  }
  return ok ? Number(select.value) : null;
}

/**
 * Muestra la confirmación animada en el botón "Agregar".
 * @param {HTMLButtonElement} button - Botón presionado.
 * @returns {void}
 */
function flashAdded(button) {
  const text = button.querySelector('span');
  button.classList.add('is-added');
  text.textContent = 'Agregado';
  setTimeout(() => {
    button.classList.remove('is-added');
    text.textContent = 'Agregar';
  }, 1400);
}

/**
 * Inicializa el catálogo: filtros, pintado y eventos de las tarjetas.
 * @param {object} options - Elementos y callbacks.
 * @param {(product:object, size:number) => void} options.onAdd - Agrega al carrito.
 * @param {(el:Element) => void} options.onRender - Se llama por cada tarjeta nueva (animación).
 * @returns {{setSearch:(term:string) => void}} API para buscar desde otras secciones.
 */
function initCatalog({ onAdd, onRender }) {
  const form = document.getElementById('filters');
  const grid = document.getElementById('product-grid');
  const template = document.getElementById('product-card-template');
  const status = document.getElementById('results-status');
  const empty = document.getElementById('empty-state');
  const price = document.getElementById('fPrice');
  const priceOut = document.getElementById('fPriceOut');

  /**
   * Vuelve a pintar las tarjetas según los filtros.
   * @returns {void}
   */
  function render() {
    const list = applyFilters([...PRODUCTS], readFilters(form));
    grid.replaceChildren(...list.map((product, i) => createCard(template, product, i)));
    grid.querySelectorAll('.product-card').forEach(onRender);
    empty.hidden = list.length > 0;
    status.textContent = list.length === 1 ? '1 modelo encontrado' : `${list.length} modelos encontrados`;
  }

  /**
   * Actualiza el texto del precio máximo.
   * @returns {void}
   */
  function updatePrice() {
    const text = formatMXN(Number(price.value)).replace('.00', '');
    priceOut.textContent = text;
    price.setAttribute('aria-valuetext', `${text} pesos`);
  }

  const renderSoon = debounce(render, 180);
  form.addEventListener('input', (event) => {
    if (event.target === price) updatePrice();
    if (event.target.type === 'search') renderSoon();
    else render();
  });
  form.addEventListener('submit', (event) => event.preventDefault());
  form.addEventListener('reset', () => setTimeout(() => { updatePrice(); render(); }));
  document.getElementById('empty-reset').addEventListener('click', () => form.reset());

  grid.addEventListener('change', (event) => {
    if (!event.target.matches('.product-card__size')) return;
    event.target.removeAttribute('aria-invalid');
    event.target.closest('.product-card').querySelector('.field__error').hidden = true;
  });

  grid.addEventListener('click', (event) => {
    const button = event.target.closest('.product-card__add');
    if (!button) return;
    const card = button.closest('.product-card');
    const size = getSelectedSize(card);
    if (size === null) return;
    onAdd(getProductById(card.dataset.id), size);
    flashAdded(button);
  });

  updatePrice();
  render();

  return {
    /**
     * Escribe un término en el buscador y filtra el catálogo.
     * @param {string} term - Texto a buscar.
     * @returns {void}
     */
    setSearch(term) {
      form.reset();
      setTimeout(() => {
        form.querySelector('#fSearch').value = term;
        updatePrice();
        render();
      });
    }
  };
}

/* ==========================================================================
   12. PANEL DEL CARRITO
   ========================================================================== */
/*   Vista del carrito: contador del encabezado y panel lateral (<dialog>).
   Escucha al modelo (cart.js) y vuelve a pintar en cada cambio, conservando
   el foco del teclado en el control equivalente.
*/

/**
 * Crea un botón de icono.
 * @param {string} icon - Clase de Font Awesome.
 * @param {string} label - Etiqueta accesible.
 * @param {object} data - Atributos data-* a asignar.
 * @returns {HTMLButtonElement} Botón creado.
 */
function iconButton(icon, label, data) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'icon-btn';
  button.setAttribute('aria-label', label);
  Object.assign(button.dataset, data);
  const i = document.createElement('i');
  i.className = `fa-solid ${icon}`;
  i.setAttribute('aria-hidden', 'true');
  button.append(i);
  return button;
}

/**
 * Crea el elemento de lista de una línea del carrito.
 * @param {object} line - Línea enriquecida de getCartSnapshot().
 * @returns {HTMLLIElement} Elemento <li> de la línea.
 */
function createCartItem(line) {
  const { product, key, qty, size } = line;
  const name = `${product.brand} ${product.model} ${product.colorway}`;
  const li = document.createElement('li');
  li.className = 'cart-item';
  li.dataset.key = key;

  const img = Object.assign(document.createElement('img'), {
    src: getProductImage(product, 'lateral'),
    alt: getProductAlt(product, 'lateral'),
    width: 800,
    height: 600
  });

  const info = document.createElement('div');
  const title = document.createElement('h3');
  title.textContent = name;
  const meta = document.createElement('p');
  meta.textContent = `Talla ${formatSize(size)} · ${formatMXN(product.price)} c/u`;

  const qtyGroup = document.createElement('div');
  qtyGroup.className = 'qty';
  qtyGroup.setAttribute('role', 'group');
  qtyGroup.setAttribute('aria-label', `Cantidad de ${name}, talla ${formatSize(size)}`);
  const dec = iconButton('fa-minus', `Quitar uno: ${name}`, { action: 'dec', key });
  const inc = iconButton('fa-plus', `Agregar uno: ${name}`, { action: 'inc', key });
  dec.disabled = qty <= 1;
  inc.disabled = qty >= MAX_QTY;
  const output = document.createElement('output');
  output.textContent = String(qty);
  output.setAttribute('aria-label', `${qty} pares`);
  qtyGroup.append(dec, output, inc);
  info.append(title, meta, qtyGroup);

  const side = document.createElement('div');
  side.className = 'cart-item__side';
  const total = document.createElement('p');
  total.className = 'cart-item__price';
  total.textContent = formatMXN(line.lineTotal);
  const remove = iconButton('fa-trash-can', `Eliminar ${name} talla ${formatSize(size)}`, { action: 'remove', key });
  remove.classList.add('cart-item__remove');
  side.append(total, remove);

  li.append(img, info, side);
  return li;
}

/**
 * Inicializa la interfaz del carrito.
 * @param {object} els - Elementos del DOM.
 * @param {HTMLDialogElement} els.drawer - Panel #cart-drawer.
 * @param {HTMLButtonElement} els.toggle - Botón del encabezado.
 * @param {(trigger:HTMLElement) => void} els.onCheckout - Abre el pago.
 * @returns {{open:Function, close:Function, render:Function}} API pública.
 */
function initCartUI({ drawer, toggle, onCheckout }) {
  const list = drawer.querySelector('#cart-items');
  const empty = drawer.querySelector('#cart-empty');
  const summary = drawer.querySelector('#cart-summary');
  const count = document.getElementById('cart-count');
  const toggleLabel = document.getElementById('cart-toggle-label');
  let lastCount = null;

  setupDialog(drawer);

  /**
   * Actualiza el contador del encabezado y anima si aumentó.
   * @param {number} n - Número de pares en el carrito.
   * @returns {void}
   */
  function updateBadge(n) {
    count.textContent = String(n);
    toggleLabel.textContent = `Abrir carrito, ${n} ${n === 1 ? 'artículo' : 'artículos'}`;
    if (lastCount !== null && n > lastCount) {
      count.classList.remove('is-bumping');
      void count.offsetWidth; // Reinicia la animación.
      count.classList.add('is-bumping');
    }
    lastCount = n;
  }

  /**
   * Pinta el contenido del carrito.
   * @param {{lines:Array, totals:object}} snapshot - Estado del carrito.
   * @returns {void}
   */
  function render(snapshot) {
    const { lines, totals } = snapshot;
    updateBadge(totals.count);
    list.replaceChildren(...lines.map(createCartItem));
    const isEmpty = lines.length === 0;
    empty.hidden = !isEmpty;
    list.hidden = isEmpty;
    summary.hidden = isEmpty;
    drawer.querySelector('#cart-subtotal').textContent = formatMXN(totals.subtotal);
    drawer.querySelector('#cart-shipping').textContent = totals.shipping === 0 ? 'Gratis' : formatMXN(totals.shipping);
    drawer.querySelector('#cart-total').textContent = formatMXN(totals.total);
    drawer.querySelector('#shipping-hint').textContent = totals.remainingForFreeShipping > 0
      ? `Te faltan ${formatMXN(totals.remainingForFreeShipping)} para el envío gratis.`
      : '¡Envío gratis en todos tus pedidos!';
  }

  /**
   * Devuelve el foco a un control equivalente tras volver a pintar.
   * @param {string} key - Clave de la línea afectada.
   * @param {string} action - Acción que se ejecutó.
   * @param {number} index - Posición original de la línea.
   * @returns {void}
   */
  function restoreFocus(key, action, index) {
    const same = list.querySelector(`[data-key="${CSS.escape(key)}"][data-action="${action}"]`);
    if (same && !same.disabled) return same.focus();
    const other = list.querySelector(`[data-key="${CSS.escape(key)}"] .icon-btn:not(:disabled)`);
    if (other) return other.focus();
    const items = list.querySelectorAll('.cart-item');
    const next = items[Math.min(index, items.length - 1)];
    if (next) return next.querySelector('.cart-item__remove').focus();
    return drawer.querySelector('[data-close]').focus();
  }

  list.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const { action, key } = button.dataset;
    const snapshot = getCartSnapshot();
    const index = snapshot.lines.findIndex((line) => line.key === key);
    const line = snapshot.lines[index];
    if (!line) return;
    if (action === 'inc') setQuantity(key, line.qty + 1);
    if (action === 'dec') setQuantity(key, line.qty - 1);
    if (action === 'remove') {
      removeFromCart(key);
      announce(`${line.product.model} ${line.product.colorway} eliminado del carrito.`);
    }
    restoreFocus(key, action, index);
  });

  drawer.querySelector('#cart-clear').addEventListener('click', () => {
    clearCart();
    announce('Carrito vacío.');
    drawer.querySelector('[data-close]').focus();
  });

  drawer.querySelector('#checkout-open').addEventListener('click', () => {
    closeDialog(drawer, { returnFocus: false });
    onCheckout(toggle);
  });

  toggle.addEventListener('click', () => openDialog(drawer, toggle));

  onCartChange((snapshot) => render(snapshot));
  render(getCartSnapshot());

  return {
    open: (trigger = toggle) => openDialog(drawer, trigger),
    close: () => closeDialog(drawer),
    render
  };
}

/* ==========================================================================
   13. CLIENTE DE LA PASARELA DE PAGO
   ========================================================================== */
/*   Cliente del servidor de pagos: todo pedido se envía a POST /api/checkout.
   No existe modo de demostración: si el servidor no responde, no se cobra.
*/

/**
 * Comprueba si el servidor de pagos está disponible.
 * @returns {Promise<boolean>} true si /api/health responde correctamente.
 */
async function checkPaymentServer() {
  try {
    const response = await fetch(`${CONFIG.apiBase}/api/health`, { headers: { Accept: 'application/json' }, cache: 'no-store' });
    if (!response.ok) return false;
    const data = await response.json();
    return data.ok === true;
  } catch {
    return false;
  }
}

/**
 * Envía el pedido al servidor de pagos.
 * @param {object} payload - Pedido con customer, method, card/paypalEmail e items.
 * @returns {Promise<{ok:boolean, status:string, orderId?:string, total?:number, method?:string, message:string, errors?:object}>}
 *   Respuesta normalizada del servidor.
 */
async function processPayment(payload) {
  try {
    const response = await fetch(`${CONFIG.apiBase}/api/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await response.json();
    return { ok: Boolean(data.ok), ...data };
  } catch {
    return { ok: false, status: 'network_error', message: 'No pudimos conectar con el servidor de pagos. Intenta de nuevo.' };
  }
}

/* ==========================================================================
   14. FORMULARIO DE PAGO
   ========================================================================== */
/*   Formulario de pago: formato de campos, validación accesible y envío
   a la pasarela (payment.js). Nunca guarda datos de tarjeta.
*/

/** Relación entre la clave de error y el id del campo. */
const FIELD_IDS = Object.freeze({
  name: 'c-name', email: 'c-email', address: 'c-address', zip: 'c-zip',
  method: 'c-method', cardNumber: 'c-card', exp: 'c-exp', cvc: 'c-cvc', paypalEmail: 'c-paypal'
});

/** Ayuda con tarjetas de prueba según el método elegido. */
const CARD_HINTS = Object.freeze({
  visa: 'Solo tarjetas VISA (empiezan con 4).',
  mastercard: 'Acepta cualquier tarjeta de crédito o débito.',
  stripe: 'Acepta tarjetas VISA o Mastercard.'
});

/**
 * Agrupa los dígitos de la tarjeta de 4 en 4 mientras se escribe.
 * @param {string} value - Valor del campo.
 * @returns {string} Valor con espacios.
 */
function formatCardNumber(value) {
  return onlyDigits(value).slice(0, 19).replace(/(\d{4})(?=\d)/g, '$1 ');
}

/**
 * Inserta la diagonal de la fecha MM/AA mientras se escribe.
 * @param {string} value - Valor del campo.
 * @returns {string} Fecha con formato MM/AA.
 */
function formatExpiry(value) {
  const digits = onlyDigits(value).slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
}

/**
 * Inicializa el diálogo de pago.
 * @param {{dialog:HTMLDialogElement}} options - Diálogo #checkout.
 * @returns {{open:(trigger?:HTMLElement) => void}} API pública.
 */
function initCheckout({ dialog }) {
  const form = dialog.querySelector('#checkout-form');
  const alertBox = dialog.querySelector('#checkout-alert');
  const submit = dialog.querySelector('#checkout-submit');
  const success = dialog.querySelector('#checkout-success');
  let payLabel = 'Pagar ahora';

  /**
   * Muestra u oculta el error de un campo y sincroniza aria-invalid.
   * @param {string} key - Clave del campo (name, email, cardNumber…).
   * @param {string} [message] - Mensaje de error; vacío para limpiar.
   * @returns {void}
   */
  function setFieldError(key, message = '') {
    const input = dialog.querySelector(`#${FIELD_IDS[key]}`);
    const error = dialog.querySelector(`#${FIELD_IDS[key]}-error`);
    if (!input || !error) return;
    error.textContent = message;
    error.hidden = !message;
    if (message) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }

  /**
   * Limpia todos los errores y la alerta general.
   * @returns {void}
   */
  function clearErrors() {
    Object.keys(FIELD_IDS).forEach((key) => setFieldError(key));
    alertBox.hidden = true;
    alertBox.textContent = '';
  }

  /**
   * Muestra los errores devueltos por la validación y enfoca el primero.
   * @param {Object<string,string>} errors - Errores por campo.
   * @returns {void}
   */
  function showErrors(errors) {
    Object.entries(errors).forEach(([key, message]) => setFieldError(key, message));
    if (errors.items) showAlert(errors.items);
    const firstKey = Object.keys(FIELD_IDS).find((key) => errors[key]);
    if (firstKey) dialog.querySelector(`#${FIELD_IDS[firstKey]}`).focus();
  }

  /**
   * Muestra una alerta general (role="alert").
   * @param {string} message - Texto de la alerta.
   * @returns {void}
   */
  function showAlert(message) {
    alertBox.textContent = message;
    alertBox.hidden = false;
  }

  /**
   * Construye el pedido con los datos del formulario y el carrito.
   * @returns {{customer:object, card:object, items:Array}} Pedido listo para enviar.
   */
  function buildPayload() {
    const data = new FormData(form);
    return {
      customer: {
        name: String(data.get('name') ?? ''),
        email: String(data.get('email') ?? ''),
        address: String(data.get('address') ?? ''),
        zip: String(data.get('zip') ?? '')
      },
      method: String(data.get('method') ?? ''),
      paypalEmail: String(data.get('paypalEmail') ?? ''),
      card: {
        number: onlyDigits(data.get('cardNumber')),
        exp: String(data.get('exp') ?? ''),
        cvc: String(data.get('cvc') ?? '')
      },
      items: getCartItemsForCheckout()
    };
  }

  /**
   * Activa o desactiva el estado de "procesando".
   * @param {boolean} busy - true mientras se procesa el pago.
   * @returns {void}
   */
  function setBusy(busy) {
    submit.disabled = busy;
    submit.classList.toggle('is-loading', busy);
    submit.querySelector('span').textContent = busy ? 'Procesando…' : payLabel;
    form.setAttribute('aria-busy', String(busy));
  }

  /**
   * Borra los datos sensibles de la tarjeta del formulario.
   * @returns {void}
   */
  function wipeCard() {
    ['c-card', 'c-exp', 'c-cvc', 'c-paypal'].forEach((id) => { dialog.querySelector(`#${id}`).value = ''; });
  }

  /**
   * Muestra los campos del método elegido (tarjeta o PayPal) y desactiva los otros
   * para que no se validen ni se envíen.
   * @returns {void}
   */
  function syncMethod() {
    const method = form.elements.method.value;
    const isPaypal = method === 'paypal';
    dialog.querySelector('#card-fields').hidden = isPaypal;
    dialog.querySelector('#paypal-fields').hidden = !isPaypal;
    ['c-card', 'c-exp', 'c-cvc'].forEach((id) => { dialog.querySelector(`#${id}`).disabled = isPaypal; });
    dialog.querySelector('#c-paypal').disabled = !isPaypal;
    if (!isPaypal) dialog.querySelector('#card-help').textContent = CARD_HINTS[method];
    ['method', 'cardNumber', 'exp', 'cvc', 'paypalEmail'].forEach((key) => setFieldError(key));
  }

  form.addEventListener('change', (event) => {
    if (event.target.name === 'method') syncMethod();
  });

  dialog.querySelector('#c-card').addEventListener('input', (event) => {
    event.target.value = formatCardNumber(event.target.value);
  });
  dialog.querySelector('#c-exp').addEventListener('input', (event) => {
    event.target.value = formatExpiry(event.target.value);
  });
  ['c-zip', 'c-cvc'].forEach((id) => {
    dialog.querySelector(`#${id}`).addEventListener('input', (event) => {
      event.target.value = onlyDigits(event.target.value);
    });
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearErrors();
    const payload = buildPayload();
    const check = validateCheckout(payload, getProductById);
    if (!check.ok) {
      showErrors(check.errors);
      return;
    }

    setBusy(true);
    const result = await processPayment(payload);
    setBusy(false);

    if (result.ok) {
      wipeCard();
      form.hidden = true;
      success.hidden = false;
      dialog.querySelector('#checkout-success-text').textContent =
        `Folio ${result.orderId}. Pagaste ${formatMXN(result.total)} con ${result.method} y enviamos la confirmación a ${payload.customer.email}.`;
      clearCart();
      success.focus();
      announce('Pago aprobado. ¡Gracias por tu compra!');
      return;
    }

    if (result.errors) showErrors(result.errors);
    showAlert(result.message || 'No se pudo completar el pago.');
    dialog.querySelector(payload.method === 'paypal' ? '#c-paypal' : '#c-card').focus();
  });

  setupDialog(dialog, {
    onClose: () => {
      wipeCard();
      clearErrors();
      form.hidden = false;
      success.hidden = true;
    }
  });

  /**
   * Consulta el servidor de pagos y bloquea el botón si no está disponible.
   * @returns {Promise<void>}
   */
  async function updateServerStatus() {
    const mode = dialog.querySelector('#checkout-mode');
    mode.classList.remove('is-online', 'is-offline');
    mode.textContent = 'Conectando con el servidor de pagos…';
    const online = await checkPaymentServer();
    mode.classList.add(online ? 'is-online' : 'is-offline');
    mode.textContent = online
      ? 'Servidor de pagos conectado. Tu pedido se valida y se registra en el servidor.'
      : 'El servidor de pagos está en construcción.';
    submit.disabled = !online;
  }

  /**
   * Abre el pago con el resumen actual del carrito.
   * @param {HTMLElement} [trigger] - Elemento que recibe el foco al cerrar.
   * @returns {void}
   */
  function open(trigger) {
    const { totals } = getCartSnapshot();
    if (totals.count === 0) {
      announce('Tu carrito está vacío.');
      return;
    }
    updateServerStatus();
    dialog.querySelector('#checkout-count').textContent = String(totals.count);
    dialog.querySelector('#checkout-total').textContent = formatMXN(totals.total);
    payLabel = `Pagar ${formatMXN(totals.total)}`;
    submit.querySelector('span').textContent = payLabel;
    syncMethod();
    openDialog(dialog, trigger);
    dialog.querySelector('#c-name').focus();
  }

  return { open };
}

/* ==========================================================================
   15. INICIO DE LA APLICACIÓN
   ========================================================================== */
/*   Módulo principal de DriblaKicks. Conecta: tema, menú hamburguesa,
   catálogo de tarjetas animadas, tarjetas giratorias de Novedades,
   carrito persistente y pago. Las galerías Swiper viven en js/app-swiper.js.
*/

/**
 * Agrega un producto al carrito y avisa al usuario.
 * @param {object} product - Producto elegido.
 * @param {number} size - Talla elegida.
 * @returns {void}
 */
function handleAdd(product, size) {
  const result = addToCart(product.id, size, 1);
  if (!result.ok) {
    announce(result.message);
    return;
  }
  const extra = result.capped ? ' (máximo 10 pares por talla)' : '';
  announce(`Agregado: ${product.model} ${product.colorway}, talla ${formatSize(size)}${extra}.`);
}

/**
 * Tarjetas giratorias de Novedades: en pantallas táctiles se giran con un toque
 * (con mouse giran al pasar encima y con teclado al enfocar su botón).
 * @param {(term:string) => void} setSearch - Filtra el catálogo por un modelo.
 * @returns {void}
 */
function initFlipCards(setSearch) {
  document.querySelectorAll('.flip-card').forEach((card) => {
    card.addEventListener('click', (event) => {
      const link = event.target.closest('[data-search]');
      if (link) {
        setSearch(link.dataset.search);
        return;
      }
      card.classList.toggle('is-flipped');
    });
  });
}

/**
 * Inicia la aplicación.
 * @returns {void}
 */
function init() {
  document.getElementById('year').textContent = String(new Date().getFullYear());

  initThemeToggle(document.getElementById('theme-toggle'));
  initMenu({ toggle: document.getElementById('menu-toggle'), panel: document.getElementById('menu-lateral') });
  const observe = initReveal();

  loadCart();
  const checkout = initCheckout({ dialog: document.getElementById('checkout') });
  initCartUI({ drawer: document.getElementById('cart-drawer'), toggle: document.getElementById('cart-toggle'), onCheckout: checkout.open });

  const catalog = initCatalog({ onAdd: handleAdd, onRender: observe });
  initFlipCards(catalog.setSearch);
}

init();
