/**
 * server.js
 * Servidor Node.js sin dependencias externas:
 *  1. Sirve los archivos estáticos del proyecto.
 *  2. Procesa los pagos en POST /api/checkout: valida, recalcula precios
 *     con su propio catálogo y guarda cada pedido aprobado en data/orders.json.
 *  3. Responde GET /api/health para que la tienda sepa si está en línea.
 *
 * Uso: node js/server.js   →   http://localhost:3000
 * Variables: PORT (por defecto 3000), HOST (por defecto 127.0.0.1),
 *            ALLOWED_ORIGIN (opcional: dominio del front-end si vive en otro
 *            hosting, por ejemplo https://usuario.github.io, para habilitar CORS).
 */
import { createServer } from 'node:http';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/* ==========================================================================
   Catálogo y reglas de pago del servidor (copia de las secciones 3, 4 y 5 de js/main.js).
   El servidor usa SUS precios: un precio manipulado desde el navegador se ignora.
   Si cambias un precio o un producto en js/main.js, cámbialo también aquí.
   ========================================================================== */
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

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '127.0.0.1';
const MAX_BODY_BYTES = 10 * 1024;
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || '';

const MIME = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.md': 'text/markdown; charset=utf-8'
});

/** Encabezados de seguridad comunes a todas las respuestas. */
const SECURITY_HEADERS = Object.freeze({
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'"
});

/** Base de datos de pedidos (archivo JSON en data/orders.json; sin datos de tarjeta). */
const DB_FILE = join(ROOT, 'data', 'orders.json');
let dbQueue = Promise.resolve();

/**
 * Guarda un pedido aprobado en la base de datos. Las escrituras se encadenan
 * en una cola para que dos pagos simultáneos no se pisen.
 * @param {object} order - Registro creado con createOrderRecord.
 * @returns {Promise<void>} Se resuelve cuando el pedido quedó guardado.
 */
function saveOrder(order) {
  const task = dbQueue.then(async () => {
    await mkdir(dirname(DB_FILE), { recursive: true });
    let list = [];
    try {
      list = JSON.parse(await readFile(DB_FILE, 'utf8'));
    } catch {
      list = [];
    }
    list.push(order);
    await writeFile(DB_FILE, JSON.stringify(list, null, 2));
  });
  dbQueue = task.catch(() => {});
  return task;
}

/**
 * Envía una respuesta JSON.
 * @param {import('node:http').ServerResponse} res - Respuesta HTTP.
 * @param {number} status - Código de estado.
 * @param {object} body - Objeto a serializar.
 * @returns {void}
 */
function sendJSON(res, status, body) {
  res.writeHead(status, { ...SECURITY_HEADERS, 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

/**
 * Lee el cuerpo de la petición como JSON con límite de tamaño.
 * @param {import('node:http').IncomingMessage} req - Petición HTTP.
 * @returns {Promise<object>} Objeto recibido.
 */
function readJSONBody(req) {
  return new Promise((resolveBody, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('Payload demasiado grande'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolveBody(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch {
        reject(Object.assign(new Error('JSON inválido'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

/**
 * Procesa un pago: valida, recalcula importes con el catálogo del servidor
 * y autoriza el cargo. Los rechazos se responden con 200 y ok:false
 * (resultado de negocio); los 4xx quedan para peticiones mal formadas.
 * @param {import('node:http').IncomingMessage} req - Petición HTTP.
 * @param {import('node:http').ServerResponse} res - Respuesta HTTP.
 * @returns {Promise<void>}
 */
async function handleCheckout(req, res) {
  if (!String(req.headers['content-type'] || '').includes('application/json')) {
    sendJSON(res, 415, { ok: false, status: 'unsupported_media_type', message: 'Se esperaba JSON.' });
    return;
  }
  let payload;
  try {
    payload = await readJSONBody(req);
  } catch (error) {
    sendJSON(res, error.status || 400, { ok: false, status: 'bad_request', message: error.message });
    return;
  }

  const result = validateCheckout(payload, getProductById);
  if (!result.ok) {
    sendJSON(res, 422, { ok: false, status: 'invalid', message: 'Revisa los datos marcados.', errors: result.errors });
    return;
  }

  const decision = gatewayDecision(payload.card?.number);
  if (!decision.approved) {
    sendJSON(res, 200, { ok: false, status: decision.code, message: decision.message });
    return;
  }

  const order = createOrderRecord(payload, result);
  try {
    await saveOrder(order);
  } catch (error) {
    console.error('[db] No se pudo guardar el pedido:', error.message);
    sendJSON(res, 500, { ok: false, status: 'db_error', message: 'No pudimos registrar tu pedido. Intenta de nuevo.' });
    return;
  }
  console.log(`[pago] ${order.orderId} aprobado · ${order.totals.total} MXN · ${order.method} ${order.account}`);
  sendJSON(res, 201, { ok: true, status: 'approved', orderId: order.orderId, total: order.totals.total, method: order.method, message: decision.message });
}

/**
 * Sirve un archivo estático evitando salir de la carpeta del proyecto.
 * @param {string} pathname - Ruta solicitada.
 * @param {import('node:http').ServerResponse} res - Respuesta HTTP.
 * @returns {Promise<void>}
 */
async function serveStatic(pathname, res) {
  const decoded = decodeURIComponent(pathname);
  const relative = normalize(decoded === '/' ? '/index.html' : decoded).replace(/^([/\\])+/, '');
  const filePath = join(ROOT, relative);
  const blocked = /(^|[/\\])(server|data|node_modules|tools|\.git)([/\\]|$)/.test(relative);

  if (!filePath.startsWith(ROOT + sep) || blocked) {
    res.writeHead(403, SECURITY_HEADERS).end('Prohibido');
    return;
  }
  try {
    const info = await stat(filePath);
    if (!info.isFile()) throw new Error('No es archivo');
    const body = await readFile(filePath);
    res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': MIME[extname(filePath)] || 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' }).end('No encontrado');
  }
}

/**
 * Agrega encabezados CORS cuando el front-end se publica en otro dominio.
 * @param {import('node:http').IncomingMessage} req - Petición HTTP.
 * @param {import('node:http').ServerResponse} res - Respuesta HTTP.
 * @returns {void}
 */
function applyCors(req, res) {
  if (!ALLOWED_ORIGIN || req.headers.origin !== ALLOWED_ORIGIN) return;
  res.setHeader('Access-Control-Allow-Origin', ALLOWED_ORIGIN);
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
  res.setHeader('Vary', 'Origin');
}

const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

  if (pathname.startsWith('/api/')) {
    applyCors(req, res);
    if (req.method === 'OPTIONS') {
      res.writeHead(204).end();
      return;
    }
  }

  if (pathname === '/api/health' && req.method === 'GET') {
    sendJSON(res, 200, { ok: true, service: 'driblakicks-payments' });
    return;
  }
  if (pathname === '/api/checkout') {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      sendJSON(res, 405, { ok: false, status: 'method_not_allowed', message: 'Usa POST.' });
      return;
    }
    await handleCheckout(req, res);
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { ...SECURITY_HEADERS, Allow: 'GET, HEAD' }).end();
    return;
  }
  await serveStatic(pathname, res);
});

server.listen(PORT, HOST, () => {
  console.log(`DriblaKicks listo en http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
  console.log(`Servidor de pagos activo · pedidos en ${DB_FILE}`);
});
