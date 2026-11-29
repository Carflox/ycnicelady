const config = window.YCNiceLadyConfig || {};
const {
  appwriteProductsBucket: PRODUCTS_BUCKET,
  appwriteEndpoint: APPWRITE_ENDPOINT,
  appwriteProjectId: APPWRITE_PROJECT_ID,
  appwriteProductsFunctionId: APPWRITE_PRODUCTS_FUNCTION_ID,
  appwriteOrdersFunctionId: APPWRITE_ORDERS_FUNCTION_ID,
  appwriteAnalyticsFunctionId: APPWRITE_ANALYTICS_FUNCTION_ID,
  whatsappNumber: WHATSAPP_NUMBER = ''
} = config;

const missingConfig = [
  ['appwriteEndpoint', APPWRITE_ENDPOINT],
  ['appwriteProjectId', APPWRITE_PROJECT_ID],
  ['appwriteProductsFunctionId', APPWRITE_PRODUCTS_FUNCTION_ID],
  ['appwriteOrdersFunctionId', APPWRITE_ORDERS_FUNCTION_ID],
  ['appwriteProductsBucket', PRODUCTS_BUCKET]
].filter(([, value]) => !value).map(([name]) => name);

if (missingConfig.length) {
  console.error('Falta en window.YCNiceLadyConfig:', missingConfig.join(', '));
}

const grid = document.querySelector('#productGrid');
const productStatusEl = document.querySelector('#productStatus');
const dialog = document.querySelector('#cartDialog');
const cartItemsEl = document.querySelector('#cartItems');
const cartCount = document.querySelector('#cartCount');
const cartTotal = document.querySelector('#cartTotal');
const cartMessage = document.querySelector('#cartMessage');
const checkoutButton = document.querySelector('#checkoutButton');
const orderDialog = document.querySelector('#orderDialog');
const orderForm = document.querySelector('#orderForm');
const orderTotal = document.querySelector('#orderTotal');
const orderMessage = document.querySelector('#orderMessage');
const deliveryFields = document.querySelector('#deliveryFields');
const pickupNote = document.querySelector('#pickupNote');
const deliveryDistrict = document.querySelector('#deliveryDistrict');
const otherDistrictField = document.querySelector('#otherDistrictField');
const otherDistrict = document.querySelector('#otherDistrict');
const deliveryAddress = document.querySelector('#deliveryAddress');
const deliveryNote = document.querySelector('#deliveryNote');
const cashDetails = document.querySelector('#cashDetails');
const cashAmount = document.querySelector('#cashAmount');
const changeAmount = document.querySelector('#changeAmount');
const yapeNote = document.querySelector('#yapeNote');
const sendOrderButton = document.querySelector('#sendOrderButton');
const preview = document.querySelector('#productPreview');
const productSearch = document.querySelector('#productSearch');
const networkNotice = document.querySelector('#networkNotice');

let activeCategory = 'all';

const cartStorageKey = 'yc-nice-lady-cart';
const productsCacheKey = 'yc-nice-lady-public-products-v1';

let products = [];
let cart = loadCart();
let catalogIsFresh = false;
let catalogViewTracked = false;
let previewReturnHash = '';
let activePreviewProductId = null;
let previewClosedByNavigation = false;
const kitSelections = new Map();
let pendingKitClickTimer = null;
const deliveryFlameCanvases = Array.from(
  document.querySelectorAll('.delivery-choice__canvas')
);
const prefersReducedMotion = window.matchMedia(
  '(prefers-reduced-motion: reduce)'
);
const deliveryFlameStates = new WeakMap();
const deliveryFlameFrames = new WeakMap();

function createDeliveryFlameState(width, height) {
  const particleCount = Math.max(12, Math.ceil(width / 29));

  return {
    width,
    height,
    lastFrame: 0,
    particles: Array.from({ length: particleCount }, (_, index) => {
      const side = index % 5 === 0;
      const edgeX = index % 2 ? 0.025 : 0.975;

      return {
        side,
        edgeX,
        x: side ? edgeX : 0.035 + ((index + Math.random() * 0.75) / particleCount) * 0.93,
        base: side ? 0.3 + Math.random() * 0.48 : 0.79 + Math.random() * 0.17,
        width: 0.07 + Math.random() * 0.1,
        height: side ? 0.32 + Math.random() * 0.34 : 0.38 + Math.random() * 0.58,
        speed: 0.009 + Math.random() * 0.019,
        life: Math.random(),
        phase: Math.random() * Math.PI * 2,
        sway: 4 + Math.random() * 9
      };
    }),
    sparks: Array.from({ length: Math.max(8, Math.ceil(width / 22)) }, () => ({
      x: 0.06 + Math.random() * 0.88,
      life: Math.random(),
      speed: 0.012 + Math.random() * 0.022,
      phase: Math.random() * Math.PI * 2,
      size: 0.8 + Math.random() * 1.4
    }))
  };
}

function queueDeliveryFlameFrame(canvas) {
  const frame = window.requestAnimationFrame(timestamp => {
    renderDeliveryFlames(canvas, timestamp);
  });
  deliveryFlameFrames.set(canvas, frame);
}

function renderDeliveryFlames(canvas, timestamp) {
  deliveryFlameFrames.set(canvas, 0);

  if (!orderDialog.open || document.hidden || prefersReducedMotion.matches) return;

  let state = deliveryFlameStates.get(canvas);
  const bounds = canvas.getBoundingClientRect();
  const width = bounds.width;
  const height = bounds.height;

  if (!width || !height) return;
  if (!state || state.width !== width || state.height !== height) {
    state = createDeliveryFlameState(width, height);
    deliveryFlameStates.set(canvas, state);
  }

  if (timestamp - state.lastFrame < 30) {
    queueDeliveryFlameFrame(canvas);
    return;
  }

  const elapsed = state.lastFrame
    ? Math.min(timestamp - state.lastFrame, 50)
    : 16;
  state.lastFrame = timestamp;

  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  const pixelWidth = Math.round(width * pixelRatio);
  const pixelHeight = Math.round(height * pixelRatio);

  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }

  const context = canvas.getContext('2d');
  if (!context) return;

  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  context.clearRect(0, 0, width, height);
  context.globalCompositeOperation = 'screen';

  const baseY = height * 0.86;
  [0.08, 0.5, 0.92].forEach((position, index) => {
    const glow = context.createRadialGradient(
      width * position,
      baseY,
      0,
      width * position,
      baseY,
      width * (index === 1 ? 0.48 : 0.34)
    );
    glow.addColorStop(0, 'rgba(255, 40, 135, 0.2)');
    glow.addColorStop(0.5, 'rgba(255, 74, 160, 0.07)');
    glow.addColorStop(1, 'rgba(255, 91, 150, 0)');
    context.fillStyle = glow;
    context.fillRect(0, 0, width, height);
  });
  context.globalCompositeOperation = 'source-over';

  state.particles.forEach(particle => {
    particle.life += particle.speed * (elapsed / 16);
    if (particle.life >= 1) {
      particle.life = 0;
      particle.x = particle.side ? particle.edgeX : 0.04 + Math.random() * 0.92;
      particle.base = particle.side
        ? 0.3 + Math.random() * 0.48
        : 0.79 + Math.random() * 0.17;
      particle.height = particle.side
        ? 0.32 + Math.random() * 0.34
        : 0.38 + Math.random() * 0.58;
      particle.phase = Math.random() * Math.PI * 2;
    }

    const life = particle.life;
    const baseX = width * particle.x;
    const flameBaseY = height * particle.base;
    const flameHeight = Math.min(
      height * particle.height * (0.35 + life * 0.65),
      flameBaseY + 4
    );
    const flicker = 0.64 + Math.sin(timestamp * 0.017 + particle.phase) * 0.11 +
      Math.random() * 0.12;
    const baseWidth = Math.max(
      7,
      width * particle.width * (1.1 - life * 0.38) * flicker
    );
    const sway = Math.sin(timestamp * 0.006 + particle.phase) *
      (particle.sway + life * 5);
    const tipX = baseX + sway;
    const tipY = Math.max(1, flameBaseY - flameHeight);
    const wave = Math.sin(timestamp * 0.004 + particle.phase + life * 2.5) *
      baseWidth * 0.22;
    const lowerY = flameBaseY - flameHeight * 0.3;
    const midX = baseX + sway * 0.34 + wave;
    const fadeIn = Math.min(1, life * 5);
    const fadeOut = Math.min(1, (1 - life) * 4);
    const alpha = fadeIn * fadeOut * flicker;
    const flame = context.createLinearGradient(
      tipX,
      tipY,
      baseX,
      flameBaseY
    );

    flame.addColorStop(0, 'rgba(255, 94, 177, 0.02)');
    flame.addColorStop(0.2, 'rgba(255, 28, 132, 0.48)');
    flame.addColorStop(0.62, 'rgba(255, 55, 153, 0.78)');
    flame.addColorStop(1, 'rgba(255, 233, 246, 0.9)');

    context.globalAlpha = alpha;
    context.shadowColor = '#ff2387';
    context.shadowBlur = 12;
    context.fillStyle = flame;
    context.beginPath();
    context.moveTo(baseX - baseWidth * 0.52, flameBaseY);
    context.bezierCurveTo(
      baseX - baseWidth * 0.85,
      flameBaseY - flameHeight * 0.18,
      midX - baseWidth * 0.38,
      lowerY + flameHeight * 0.12,
      midX - baseWidth * 0.12,
      lowerY
    );
    context.bezierCurveTo(
      midX + baseWidth * 0.1,
      lowerY - flameHeight * 0.18,
      tipX - baseWidth * 0.32,
      tipY + flameHeight * 0.28,
      tipX,
      tipY
    );
    context.bezierCurveTo(
      tipX + baseWidth * 0.28,
      tipY + flameHeight * 0.32,
      midX + baseWidth * 0.42,
      lowerY - flameHeight * 0.12,
      midX + baseWidth * 0.16,
      lowerY
    );
    context.bezierCurveTo(
      midX + baseWidth * 0.18,
      lowerY + flameHeight * 0.14,
      baseX + baseWidth * 0.82,
      flameBaseY - flameHeight * 0.16,
      baseX + baseWidth * 0.52,
      flameBaseY
    );
    context.closePath();
    context.fill();

    const coreTipY = tipY + flameHeight * 0.58;
    const core = context.createLinearGradient(
      baseX,
      flameBaseY,
      tipX,
      coreTipY
    );
    core.addColorStop(0, 'rgba(255, 250, 253, 0.78)');
    core.addColorStop(0.6, 'rgba(255, 205, 229, 0.42)');
    core.addColorStop(1, 'rgba(255, 180, 214, 0.02)');
    context.globalAlpha = alpha * 0.62;
    context.shadowColor = '#fff0f7';
    context.shadowBlur = 4;
    context.strokeStyle = core;
    context.lineWidth = Math.max(1.2, baseWidth * 0.13);
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(baseX, flameBaseY);
    context.bezierCurveTo(
      baseX - sway * 0.12,
      flameBaseY - flameHeight * 0.22,
      tipX + sway * 0.08,
      coreTipY + flameHeight * 0.22,
      tipX,
      coreTipY
    );
    context.stroke();
  });

  state.sparks.forEach(spark => {
    spark.life += spark.speed * (elapsed / 16);
    if (spark.life >= 1) {
      spark.life = 0;
      spark.x = 0.06 + Math.random() * 0.88;
      spark.phase = Math.random() * Math.PI * 2;
    }

    const rise = spark.life;
    const x = width * spark.x + Math.sin(timestamp * 0.006 + spark.phase) * 5;
    const y = baseY - rise * height * 0.9;
    context.globalAlpha = Math.sin(Math.PI * rise) * 0.9;
    context.fillStyle = rise > 0.55 ? '#fff3f8' : '#ff86bd';
    context.shadowColor = '#ff4a9b';
    context.shadowBlur = 8;
    context.beginPath();
    context.arc(x, y, spark.size, 0, Math.PI * 2);
    context.fill();
  });

  context.globalAlpha = 1;
  context.globalCompositeOperation = 'source-over';
  context.shadowBlur = 0;
  queueDeliveryFlameFrame(canvas);
}

function startDeliveryFlames() {
  if (prefersReducedMotion.matches) return;

  deliveryFlameCanvases.forEach(canvas => {
    if (!deliveryFlameFrames.get(canvas)) {
      const state = deliveryFlameStates.get(canvas);
      if (state) state.lastFrame = 0;
      queueDeliveryFlameFrame(canvas);
    }
  });
}

function stopDeliveryFlames() {
  deliveryFlameCanvases.forEach(canvas => {
    const frame = deliveryFlameFrames.get(canvas);
    if (frame) window.cancelAnimationFrame(frame);
    deliveryFlameFrames.set(canvas, 0);

    const state = deliveryFlameStates.get(canvas);
    if (state) state.lastFrame = 0;
  });
}

function setStatus(text) {
  if (productStatusEl) productStatusEl.textContent = text;
}

function loadCart() {
  try {
    const stored = JSON.parse(localStorage.getItem(cartStorageKey));
    return stored && typeof stored === 'object' ? stored : {};
  } catch {
    return {};
  }
}

function saveCart() {
  try {
    localStorage.setItem(cartStorageKey, JSON.stringify(cart));
  } catch {
    // almacenamiento lleno o bloqueado
  }
}

function escapeHtml(value = '') {
  return String(value).replace(/[&<>'"]/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    "'": '&#39;',
    '"': '&quot;'
  }[character]));
}

function formatMoney(value) {
  return `S/ ${Number(value || 0).toFixed(2)}`;
}

function productImageFileId(path) {
  return String(path || '').trim().split('/').filter(Boolean).pop() || '';
}

function imageUrl(path) {
  if (!path || !APPWRITE_ENDPOINT || !APPWRITE_PROJECT_ID || !PRODUCTS_BUCKET) return '';

  const fileId = productImageFileId(path);

  if (!fileId) return '';

  const query = new URLSearchParams({ project: APPWRITE_PROJECT_ID });

  return `${APPWRITE_ENDPOINT.replace(/\/$/, '')}/storage/buckets/${encodeURIComponent(PRODUCTS_BUCKET)}/files/${encodeURIComponent(fileId)}/view?${query}`;
}

function encodeShortPhotoId(fileId) {
  if (!/^[0-9a-f]{24}$/.test(fileId)) return fileId;

  try {
    const bytes = fileId.match(/.{2}/g)
      .map(byte => String.fromCharCode(Number.parseInt(byte, 16)))
      .join('');

    return `~${btoa(bytes)
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '')}`;
  } catch {
    return fileId;
  }
}

function decodeShortPhotoId(fileId) {
  if (!fileId.startsWith('~')) return fileId;

  const encoded = fileId.slice(1);
  if (!/^[a-zA-Z0-9_-]{16}$/.test(encoded)) return '';

  try {
    const bytes = atob(encoded.replace(/-/g, '+').replace(/_/g, '/'));
    if (bytes.length !== 12) return '';

    return Array.from(bytes, byte =>
      byte.charCodeAt(0).toString(16).padStart(2, '0')
    ).join('');
  } catch {
    return '';
  }
}

const shortPhotoMatch = /^#f=([a-zA-Z0-9._~-]{1,128})$/.exec(window.location.hash);
if (shortPhotoMatch) {
  const fileId = decodeShortPhotoId(shortPhotoMatch[1]);
  const target = fileId ? imageUrl(fileId) : '';
  if (target) window.location.replace(target);
}

function retryProductImage(event) {
  const image = event.target;
  if (!(image instanceof HTMLImageElement)) return;

  if (image.dataset.retryAttempted) {
    const placeholder = document.createElement('span');
    placeholder.className = 'product-placeholder';
    placeholder.setAttribute('aria-hidden', 'true');
    placeholder.textContent = '♡';
    image.replaceWith(placeholder);
    return;
  }

  image.dataset.retryAttempted = 'true';
  image.removeAttribute('srcset');
  const retryUrl = new URL(image.currentSrc || image.src);
  retryUrl.searchParams.set('retry', String(Date.now()));
  image.src = retryUrl.href;
}

function loadProductImage(image) {
  const source = image.dataset.src;
  if (!source) return;

  image.src = source;
  delete image.dataset.src;
}

const productImageObserver = typeof IntersectionObserver === 'function'
  ? new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;

      loadProductImage(entry.target);
      productImageObserver.unobserve(entry.target);
    });
  }, { rootMargin: '350px 0px' })
  : null;

function observeProductImages() {
  const images = grid?.querySelectorAll('img[data-src]');
  if (!images) return;

  productImageObserver?.disconnect();
  images.forEach(image => {
    if (productImageObserver) productImageObserver.observe(image);
    else loadProductImage(image);
  });
}

grid?.addEventListener('error', retryProductImage, true);

async function executeAppwriteFunction(functionId, data = {}, { timeoutMs = 15000 } = {}) {
  if (!APPWRITE_ENDPOINT || !APPWRITE_PROJECT_ID || !functionId) {
    throw new Error('Falta configurar Appwrite o el ID de la Function.');
  }

  const url = `${APPWRITE_ENDPOINT.replace(/\/$/, '')}/functions/${encodeURIComponent(functionId)}/executions`;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    let response;

    try {
      response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Appwrite-Project': APPWRITE_PROJECT_ID
        },
        body: JSON.stringify({
          body: JSON.stringify(data),
          async: false,
          method: 'POST',
          path: '/'
        }),
        signal: controller.signal
      });
    } catch (error) {
      throw new Error(
        error.name === 'AbortError'
          ? 'La conexión tardó demasiado.'
          : 'No se pudo conectar con Appwrite.'
      );
    }

    const execution = await response.json().catch(() => null);

    if (!response.ok) {
      throw new Error(execution?.message || `Appwrite respondió ${response.status}.`);
    }

    let body = execution?.responseBody;

    if (typeof body === 'string' && body.trim()) {
      try {
        body = JSON.parse(body);
      } catch {
        // La respuesta de la Function también puede ser texto plano.
      }
    }

    if (String(execution?.status).toLowerCase() !== 'completed') {
      const details = [
        execution?.errors,
        execution?.logs,
        body?.message,
        body?.error,
        typeof body === 'string' ? body : ''
      ]
        .map(value => Array.isArray(value)
          ? value.join('\n').trim()
          : typeof value === 'string'
            ? value.trim()
            : '')
        .filter(Boolean)
        .join(' · ')
        .slice(0, 500);
      const responseCode = Number(execution?.responseStatusCode);
      const executionId = execution?.$id
        ? ` ID de ejecución: ${execution.$id}.`
        : '';
      const nextStep = details
        ? ` Detalle: ${details}.`
        : ' Revisa Functions > Executions/Logs en Appwrite.';

      throw new Error(
        `Appwrite no completó la Function (estado: ${execution?.status || 'desconocido'}${responseCode >= 400 ? `, HTTP ${responseCode}` : ''}).${nextStep}${executionId}`
      );
    }

    const code = Number(execution.responseStatusCode || 200);

    if (code >= 400) {
      throw new Error(body?.message || body?.error || `La Function respondió ${code}.`);
    }

    return body;
  } finally {
    window.clearTimeout(timer);
  }
}

function shortProductPhotoUrl(product) {
  const fileId = productImageFileId(product?.image_path);
  return fileId
    ? `${window.location.origin}/#f=${encodeURIComponent(encodeShortPhotoId(fileId))}`
    : '';
}

function showCatalogueProblem(title, message) {
  setStatus(title);

  grid.innerHTML = `
    <div class="catalogue-empty catalogue-problem">
      <p>${message}</p>
      <button class="add-cart catalogue-retry" type="button">
        Reintentar
      </button>
    </div>`;

  grid.querySelector('.catalogue-retry')
    .addEventListener('click', () => loadProducts());
}

function stockLabel(stock) {
  if (stock <= 0) {
    return '<span class="stock-badge out">Agotado</span>';
  }

  if (stock === 1) {
    return '<span class="stock-badge low">Última unidad</span>';
  }

  if (stock <= 5) {
    return `<span class="stock-badge low">Quedan ${stock}</span>`;
  }

  return `<span class="stock-badge">Stock: ${stock}</span>`;
}

function getCartQuantity(id) {
  return Number(cart[id] || 0);
}

function trackStoreEvent(eventType, { product = null, quantity = 1 } = {}) {
  if (
    !['catalog_view', 'product_view', 'add_to_cart'].includes(eventType) ||
    !APPWRITE_ANALYTICS_FUNCTION_ID
  ) {
    return;
  }

  const payload = {
    event_type: eventType,
    product_id: product?.id || null,
    product_name: product?.name ||
      ({
        catalog_view: 'Catálogo',
        product_view: 'Producto',
      })[eventType] ||
      'Producto',
    quantity: Math.max(1, Math.min(1000, Math.trunc(Number(quantity) || 1)))
  };

  executeAppwriteFunction(
    APPWRITE_ANALYTICS_FUNCTION_ID,
    payload,
    { timeoutMs: 8000 }
  ).catch(error =>
    console.warn('No se pudo registrar la actividad en Appwrite:', error)
  );
}

function syncCartWithStock() {
  const available = new Map(
    products.map(product => [product.id, product.stock])
  );

  Object.keys(cart).forEach(key => {
    const line = getCartLine(key, cart[key]);
    const stock = available.get(line.productId);

    if (!stock || line.quantity <= 0) {
      delete cart[key];
      return;
    }

    line.quantity = Math.min(line.quantity, stock);

    for (const selection of line.kitSelections) {
      if (!selection.accessory_product_id) continue;

      const componentStock = available.get(selection.accessory_product_id);
      const perKit = Math.max(1, Number(selection.quantity) || 0);

      line.quantity = Math.min(
        line.quantity,
        Math.floor((Number(componentStock) || 0) / perKit)
      );
    }

    if (line.quantity <= 0) {
      delete cart[key];
    } else {
      cart[key] = line.legacy ? line.quantity : line;
    }
  });

  saveCart();
}

function getCartLine(key, value) {
  if (typeof value === 'number') {
    return {
      productId: key,
      quantity: value,
      kitSelections: [],
      legacy: true
    };
  }

  return {
    productId: value?.productId || key,
    quantity: Number(value?.quantity) || 0,
    kitSelections: Array.isArray(value?.kitSelections)
      ? value.kitSelections
      : [],
    legacy: false
  };
}

function normalizeSearchText(value = '') {
  return String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es')
    .trim();
}

function productSlug(name = '') {
  return normalizeSearchText(name)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'producto';
}

function productHash(product) {
  const id = encodeURIComponent(String(product.id));
  const slug = productSlug(product.name);
  return `#producto/${id}/${slug}`;
}

function productIdFromHash(hash = window.location.hash) {
  const match = /^#producto\/([^/]+)(?:\/[^/]*)?$/.exec(hash);
  if (!match) return null;

  try {
    return decodeURIComponent(match[1]);
  } catch {
    return null;
  }
}

function setLocationHash(hash, replace = false) {
  const url = new URL(window.location.href);
  url.hash = hash;

  const method = replace ? 'replaceState' : 'pushState';
  window.history[method](
    window.history.state,
    '',
    `${url.pathname}${url.search}${url.hash}`
  );
}

let searchRenderTimer = null;

function scheduleSearchRender() {
  window.clearTimeout(searchRenderTimer);
  searchRenderTimer = window.setTimeout(renderProducts, 120);
}

function categoryFor(product) {
  const category = normalizeSearchText(product.category || '');

  if (category === 'kits') return 'set';

  if (['libros', 'set', 'maquillaje', 'accesorios'].includes(category)) {
    return category;
  }

  const text = normalizeSearchText(
    `${product.name} ${product.description || ''}`
  );

  if (/\blibro\b/.test(text)) return 'libros';

  if (/\bkit\b/.test(text)) return 'set';

  if (/racimo|cluster|wispy|volumen|efecto rimel/.test(text)) {
    return 'set';
  }

  if (/pestan|lash|rimel|ceja|eyelash/.test(text)) {
    return 'accesorios';
  }

  if (/maquill|labial|base |corrector|rubor|sombra|delineador|polvo/.test(text)) {
    return 'maquillaje';
  }

  return 'accesorios';
}

function renderProducts() {
  if (!products.length) {
    setStatus('Catálogo actualizado');
    grid.innerHTML =
      '<p class="catalogue-empty">Aún no hay productos disponibles. Vuelve pronto ♡</p>';
    return;
  }

  const query = normalizeSearchText(productSearch?.value);

  const visibleProducts = products.filter(product => {
    const matchesSearch = !query ||
      normalizeSearchText(
        `${product.name} ${product.description || ''} ${categoryFor(product)}`
      ).includes(query);

    return (
      matchesSearch &&
      (activeCategory === 'all' || categoryFor(product) === activeCategory)
    );
  });

  if (productStatusEl && catalogIsFresh) {
    if (query || activeCategory !== 'all') {
      setStatus(`${visibleProducts.length} de ${products.length} productos disponibles`);
    } else {
      const suffix = products.length === 1 ? '' : 's';
      setStatus(`${products.length} producto${suffix} disponible${suffix}`);
    }
  }

  if (!visibleProducts.length) {
    grid.innerHTML = `
      <p class="catalogue-empty">
        ${query
          ? 'No encontramos productos que coincidan con tu búsqueda.'
          : 'No hay productos con estos filtros.'}
      </p>`;
    return;
  }

  grid.innerHTML = visibleProducts.map((product, index) => {
    const image = imageUrl(product.image_path);

    const imageMarkup = image
      ? `<img data-src="${escapeHtml(image)}" alt="${escapeHtml(product.name)}" loading="lazy" decoding="async" fetchpriority="${index < 3 ? 'high' : 'auto'}">`
      : '<span class="product-placeholder" aria-hidden="true">♡</span>';

    const isOut = product.stock <= 0;

    const kitItems = Array.isArray(product.kit_items)
      ? product.kit_items.filter(item => item?.name)
      : [];

    if (!kitSelections.has(product.id)) {
      kitSelections.set(product.id, new Map());
    }

    const selected = kitSelections.get(product.id);

    const kitItemsMarkup = kitItems.map(item => {
          const accessory =
            products.find(candidate =>
              String(candidate.id) === String(item.accessory_product_id)
            ) ||
            products.find(candidate =>
              categoryFor(candidate) === 'accesorios' &&
              normalizeSearchText(candidate.name) ===
              normalizeSearchText(item.name)
            );

          const quantity = Number(selected.get(String(item.id)) || 0);

          const outOfStock = Boolean(
            accessory && Number(accessory.stock) <= 0
          );

          return `<div class="kit-option">
            <button
              class="kit-item-button ${quantity > 0 ? 'is-selected' : ''}"
              type="button"
              data-kit-item
              data-product-id="${product.id}"
              data-kit-id="${escapeHtml(item.id)}"
              aria-label="Sumar ${escapeHtml(item.name)} al kit"
              title="${escapeHtml(item.name)}"
              aria-pressed="${quantity > 0}"
              ${outOfStock ? 'disabled' : ''}
            >${escapeHtml(item.name)}</button>

            <button
              class="kit-remove-button"
              type="button"
              data-kit-remove
              data-product-id="${product.id}"
              data-kit-id="${escapeHtml(item.id)}"
              aria-label="Quitar una unidad de ${escapeHtml(item.name)}"
              ${quantity <= 0 ? 'disabled' : ''}
            >Quitar</button>
          </div>`;
        }).join('');

    const kitMarkup = kitItems.length > 0
      ? `<section class="kit-panel" aria-label="Complementos para ${escapeHtml(product.name)}">
          <h4>Kit</h4>
          ${kitItemsMarkup}
        </section>`
      : '';

    return `
      <article class="product product-card">
        <button
          class="product-img"
          type="button"
          data-preview-product="${product.id}"
          aria-label="Ver ${escapeHtml(product.name)}"
        >
          ${imageMarkup}
          <span class="zoom-hint">Ver foto</span>
        </button>

        <div class="product-info">
          ${stockLabel(product.stock)}
          <h3>${escapeHtml(product.name)}</h3>
          <p class="product-description">
            ${escapeHtml(product.description || 'Sin descripción.')}
          </p>
          ${kitMarkup}
          <div class="product-bottom">
            <span class="price">${formatMoney(product.price)}</span>
            <button
              class="add-cart"
              type="button"
              data-add-product="${product.id}"
              ${isOut ? 'disabled' : ''}
            >
              ${isOut ? 'Sin stock' : 'Agregar'}
            </button>
          </div>
        </div>
      </article>`;
  }).join('');

  observeProductImages();
}

function cartEntries() {
  return Object.entries(cart)
    .map(([key, value]) => {
      const line = getCartLine(key, value);

      const product = products.find(
        item => String(item.id) === String(line.productId)
      );

      const kitTotal = line.kitSelections.reduce((sum, selected) => {
        const component = (product?.kit_items || []).find(
          item => String(item.id) === String(selected.id)
        );

        return sum +
          Number(component?.price || selected.price || 0) *
          Number(selected.quantity || 0);
      }, 0);

      return {
        key,
        product,
        quantity: line.quantity,
        kitSelections: line.kitSelections,
        unitPrice: Number(product?.price || 0) + kitTotal
      };
    })
    .filter(({ product, quantity }) => product && quantity > 0);
}

function renderCart() {
  const entries = cartEntries();

  const itemCount = entries.reduce(
    (total, entry) => total + entry.quantity,
    0
  );

  const total = entries.reduce(
    (sum, entry) => sum + entry.unitPrice * entry.quantity,
    0
  );

  cartCount.textContent = itemCount;
  cartTotal.textContent = formatMoney(total);

  checkoutButton.disabled =
    entries.length === 0 ||
    !navigator.onLine ||
    !catalogIsFresh;

  if (!navigator.onLine) {
    cartMessage.textContent =
      'Sin internet. Tu carrito está guardado; podrás pedir por WhatsApp cuando vuelva la conexión.';
  } else if (!catalogIsFresh && entries.length) {
    cartMessage.textContent =
      'Conectando para confirmar el catálogo y el stock antes del pedido…';
  } else if (
    catalogIsFresh &&
    /Sin internet|Conectando para confirmar/.test(cartMessage.textContent)
  ) {
    cartMessage.textContent = '';
  }

  if (!entries.length) {
    cartItemsEl.innerHTML =
      '<p class="cart-empty">Aún no agregaste productos a tu carrito.</p>';
    return;
  }

  cartItemsEl.innerHTML = entries.map(
    ({ key, product, quantity, kitSelections, unitPrice }) => {
      const selectedNames = kitSelections
        .filter(item => Number(item.quantity) > 0)
        .map(item =>
          item.name + (Number(item.quantity) > 1 ? ' ×' + item.quantity : '')
        )
        .join(' + ');

      return `
        <article class="cart-line">
          <div>
            <h3>
              ${escapeHtml(product.name)}
              ${selectedNames ? ` + ${escapeHtml(selectedNames)}` : ''}
            </h3>
            <p>
              ${formatMoney(unitPrice)} c/u · Disponible: ${product.stock}
            </p>
          </div>

          <div>
            <div class="cart-line-total">
              ${formatMoney(unitPrice * quantity)}
            </div>

            <div class="quantity-actions">
              <button
                type="button"
                data-cart-action="decrease"
                data-cart-key="${escapeHtml(key)}"
                aria-label="Restar una unidad de ${escapeHtml(product.name)}"
                ${quantity <= 1 ? 'disabled' : ''}
              >−</button>

              <strong>${quantity}</strong>

              <button
                type="button"
                data-cart-action="increase"
                data-cart-key="${escapeHtml(key)}"
                aria-label="Sumar una unidad de ${escapeHtml(product.name)}"
                ${quantity >= product.stock ? 'disabled' : ''}
              >+</button>

              <button
                class="remove-line"
                type="button"
                data-cart-action="remove"
                data-cart-key="${escapeHtml(key)}"
              >Quitar</button>
            </div>
          </div>
        </article>`;
    }
  ).join('');
}

function updateCart() {
  syncCartWithStock();
  renderCart();
  renderProducts();
}

function addToCart(id, selections = []) {
  const product = products.find(item => item.id === id);

  if (!product || product.stock <= 0) return false;

  const kitSelections = selections
    .filter(item => Number(item.quantity) > 0)
    .map(item => ({
      id: String(item.id),
      name: item.name,
      price: Number(item.price) || 0,
      quantity: Number(item.quantity) || 0,
      accessory_product_id: item.accessory_product_id || null
    }));

  const signature = kitSelections
    .map(item => `${item.id}:${item.quantity}`)
    .join(',');

  const key = kitSelections.length ? `${id}::${signature}` : id;

  const line = getCartLine(
    key,
    cart[key] || {
      productId: id,
      quantity: 0,
      kitSelections
    }
  );

  if (line.quantity >= product.stock) return false;

  line.quantity += 1;
  line.kitSelections = kitSelections;
  cart[key] = line;

  cartMessage.textContent = '';
  updateCart();

  trackStoreEvent('add_to_cart', { product, quantity: 1 });

  return true;
}

function addProductToCart(product) {
  if (!product) return;

  const selected = kitSelections.get(product.id) || new Map();
  const selections = (product.kit_items || [])
    .filter(item => Number(selected.get(String(item.id)) || 0) > 0)
    .map(item => ({
      ...item,
      quantity: Number(selected.get(String(item.id)))
    }));

  const unavailable = selections.find(item =>
    item.accessory_product_id &&
    Number(
      products.find(
        candidate => candidate.id === item.accessory_product_id
      )?.stock || 0
    ) < item.quantity
  );

  if (unavailable) {
    cartMessage.textContent =
      `No hay stock suficiente de ${unavailable.accessory_name || unavailable.name}.`;

    renderCart();
    dialog.showModal();
    return;
  }

  addToCart(product.id, selections);
  renderCart();
  dialog.showModal();
}

function loadCachedCatalog() {
  try {
    const cachedProducts = JSON.parse(
      localStorage.getItem(productsCacheKey) || 'null'
    );

    if (!Array.isArray(cachedProducts) || !cachedProducts.length) {
      return false;
    }

    products = cachedProducts;
    catalogIsFresh = false;

    const offline = !navigator.onLine;

    setStatus(
      offline
        ? `Sin conexión · ${products.length} productos guardados (stock por confirmar)`
        : `Catálogo guardado · ${products.length} productos (stock por confirmar)`
    );

    if (networkNotice) {
      networkNotice.hidden = false;
      networkNotice.textContent = offline
        ? 'Estás sin internet. Puedes explorar el catálogo guardado y preparar el carrito; WhatsApp se habilitará al reconectarte.'
        : 'No pudimos conectar con la tienda. Mostramos el catálogo guardado; reintentaremos en un momento.';
    }

    updateCart();
    return true;
  } catch {
    return false;
  }
}

async function fetchCatalogue() {
  const payload = await executeAppwriteFunction(
    APPWRITE_PRODUCTS_FUNCTION_ID,
    {},
    { timeoutMs: 15000 }
  );

  const list = Array.isArray(payload) ? payload : payload?.products;

  if (!Array.isArray(list)) {
    throw new TypeError(
      payload?.message || 'El catálogo llegó en un formato inesperado.'
    );
  }

  return list;
}

async function loadProducts({ loading = true } = {}) {
  if (loading) {
    setStatus('Cargando catálogo…');
    grid.innerHTML = '<p class="catalogue-loading">Cargando productos…</p>';
  }

  if (!navigator.onLine) {
    if (loadCachedCatalog()) {
      syncProductPreviewToLocation();
      return false;
    }

    showCatalogueProblem(
      'No hay conexión a internet.',
      'Abre la tienda con internet una vez en este dispositivo para guardar el catálogo.'
    );

    return false;
  }

  let lastError;

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      products = await fetchCatalogue();
      catalogIsFresh = true;
      if (!catalogViewTracked) {
        trackStoreEvent('catalog_view');
        catalogViewTracked = true;
      }

      try {
        localStorage.setItem(productsCacheKey, JSON.stringify(products));
      } catch {
        // almacenamiento lleno o bloqueado
      }

      if (networkNotice) networkNotice.hidden = true;

      updateCart();
      syncProductPreviewToLocation();
      return true;
    } catch (error) {
      lastError = error;
      console.warn(`Catálogo: el intento ${attempt} falló:`, error);

      if (attempt < 2) {
        await new Promise(resolve => window.setTimeout(resolve, 1200)); // NOSONAR
      }
    }
  }

  console.error('No se pudo cargar el catálogo:', lastError);

  if (loadCachedCatalog()) {
    syncProductPreviewToLocation();
    return false;
  }

  showCatalogueProblem(
    'No pudimos conectar con el catálogo.',
    'No se pudo consultar el catálogo. Comprueba la conexión e intenta nuevamente.'
  );

  return false;
}

async function reserveCartStock(entries) {
  if (!APPWRITE_ORDERS_FUNCTION_ID) {
    throw new Error(
      'Falta configurar la Function de pedidos/reserva de stock en Appwrite.'
    );
  }

  const quantities = new Map();

  entries.forEach(({ product, quantity, kitSelections }) => {
    quantities.set(
      String(product.id),
      (quantities.get(String(product.id)) || 0) + quantity
    );

    kitSelections.forEach(selection => {
      if (selection.accessory_product_id) {
        const id = String(selection.accessory_product_id);

        quantities.set(
          id,
          (quantities.get(id) || 0) +
          quantity * Number(selection.quantity || 0)
        );
      }
    });
  });

  const payload = {
    order_items: [...quantities].map(([id, quantity]) => ({ id, quantity }))
  };

  const result = await executeAppwriteFunction(
    APPWRITE_ORDERS_FUNCTION_ID,
    payload,
    { timeoutMs: 20000 }
  );

  if (result?.success === false || result?.ok === false) {
    throw new Error(result?.message || 'No pudimos reservar el stock.');
  }

  return result;
}

function getOrderTotal(entries = cartEntries()) {
  return entries.reduce(
    (sum, entry) => sum + entry.unitPrice * entry.quantity,
    0
  );
}

function updateDeliveryNote() {
  const deliveryMethod = orderForm.querySelector(
    'input[name="deliveryMethod"]:checked'
  )?.value;
  const district = deliveryDistrict.value;
  const isDelivery = deliveryMethod === 'delivery';

  deliveryFields.hidden = !isDelivery;
  pickupNote.hidden = deliveryMethod !== 'recojo';
  deliveryDistrict.required = isDelivery;
  deliveryAddress.required = isDelivery;
  otherDistrictField.hidden = district !== 'otro';
  otherDistrict.required = isDelivery && district === 'otro';

  if (!isDelivery || !district) {
    deliveryNote.textContent =
      'Somos un negocio virtual. Puedes recoger tu pedido o solicitar delivery gratis según la zona y dirección. Dentro del distrito de Iquitos es gratis; en algunas zonas de Punchana, San Juan Bautista y Belén también. En otras zonas se cobra una comisión. Verificaremos el costo con la dirección que nos envíes.';
  } else if (district === 'otro') {
    deliveryNote.textContent =
      'El costo del delivery se coordinará según tu zona y disponibilidad.';
  } else if (district === 'Iquitos') {
    deliveryNote.textContent =
      'El delivery dentro del distrito de Iquitos es gratis. Confirma la dirección exacta para coordinar la disponibilidad.';
  } else {
    deliveryNote.textContent =
      `En algunas zonas de ${district} el delivery es gratis; en otras se cobra una comisión. Verificaremos el costo y la disponibilidad con tu dirección exacta.`;
  }
}

function updateCashChange() {
  const total = getOrderTotal();
  const received = cashAmount.valueAsNumber;
  cashAmount.min = total.toFixed(2);

  if (!cashAmount.value || !Number.isFinite(received)) {
    changeAmount.textContent = 'Ingresa cuánto efectivo entregarás.';
    cashAmount.setCustomValidity('');
    return;
  }

  if (received < total) {
    changeAmount.textContent =
      `Faltan ${formatMoney(total - received)} para cubrir el total.`;
    cashAmount.setCustomValidity('El efectivo debe cubrir el total del pedido.');
    return;
  }

  const change = (Math.round(received * 100) - Math.round(total * 100)) / 100;
  changeAmount.textContent = `Tu vuelto será ${formatMoney(change)}.`;
  cashAmount.setCustomValidity('');
}

function updatePaymentFields() {
  const paymentMethod = orderForm.querySelector(
    'input[name="paymentMethod"]:checked'
  )?.value;
  const payingCash = paymentMethod === 'efectivo';

  cashDetails.hidden = !payingCash;
  yapeNote.hidden = paymentMethod !== 'yape';
  cashAmount.required = payingCash;

  if (payingCash) updateCashChange();
  else cashAmount.setCustomValidity('');
}

function openOrderForm() {
  const entries = cartEntries();
  if (!entries.length) return;

  orderForm.reset();
  orderMessage.textContent = '';
  orderTotal.textContent = formatMoney(getOrderTotal(entries));
  updateDeliveryNote();
  updatePaymentFields();
  dialog.close();
  orderDialog.showModal();
  startDeliveryFlames();
}

async function checkout(event) {
  event.preventDefault();

  const checkoutEntries = cartEntries();

  if (!checkoutEntries.length) {
    orderMessage.textContent = 'Tu carrito está vacío.';
    return;
  }

  if (!navigator.onLine || !catalogIsFresh) {
    orderMessage.textContent =
      'No podemos confirmar el stock sin conexión. Tu carrito se conserva; inténtalo nuevamente cuando vuelva internet.';
    return;
  }

  const phone = WHATSAPP_NUMBER.replace(/\D/g, '');

  if (!phone) {
    orderMessage.textContent =
      'Aún falta configurar el WhatsApp del emprendimiento.';
    return;
  }

  const selectedPayment = orderForm.querySelector(
    'input[name="paymentMethod"]:checked'
  )?.value;
  const deliveryMethod = orderForm.querySelector(
    'input[name="deliveryMethod"]:checked'
  )?.value;
  const district = deliveryMethod === 'delivery'
    ? deliveryDistrict.value === 'otro'
      ? otherDistrict.value.trim()
      : deliveryDistrict.value
    : '';
  const address = deliveryMethod === 'delivery'
    ? deliveryAddress.value.trim()
    : '';
  const amountReceived = cashAmount.valueAsNumber;

  if (!selectedPayment || !deliveryMethod ||
      (deliveryMethod === 'delivery' && (!district || !address))) {
    orderMessage.textContent =
      'Elige recojo o delivery, completa los datos solicitados y selecciona cómo pagar.';
    return;
  }

  if (selectedPayment === 'efectivo' && !Number.isFinite(amountReceived)) {
    orderMessage.textContent = 'Indica con cuánto efectivo pagarás.';
    return;
  }

  sendOrderButton.disabled = true;
  sendOrderButton.textContent = 'Confirmando stock…';
  orderMessage.textContent = '';

  try {
    const catalogueUpdated = await loadProducts({ loading: false });

    if (!catalogueUpdated || !navigator.onLine || !catalogIsFresh) {
      throw new Error('No pudimos confirmar el stock en este momento.');
    }

    const entries = cartEntries();

    if (!entries.length) {
      throw new Error('Algunos productos ya no están disponibles. Revisa tu carrito.');
    }

    const total = getOrderTotal(entries);
    orderTotal.textContent = formatMoney(total);

    if (selectedPayment === 'efectivo' && amountReceived < total) {
      updateCashChange();
      throw new Error(
        'El total cambió al actualizar el catálogo. Revisa el monto en efectivo y vuelve a intentar.'
      );
    }

    const lines = entries.map(
      ({ product, quantity, kitSelections, unitPrice }) => {
        const photo = shortProductPhotoUrl(product);
        const addOns = kitSelections
          .filter(item => Number(item.quantity) > 0)
          .map(item =>
            item.name + (item.quantity > 1 ? ' ×' + item.quantity : '')
          )
          .join(' + ');
        const price = quantity > 1
          ? `${formatMoney(unitPrice)} c/u = ${formatMoney(unitPrice * quantity)}`
          : formatMoney(unitPrice);

        return [
          `• ${quantity} × ${product.name}${addOns ? ` (+ ${addOns})` : ''} — ${price}`,
          photo ? `Foto: ${photo}` : ''
        ].filter(Boolean).join('\n');
      }
    );

    const paymentLines = selectedPayment === 'efectivo'
      ? [
          'Pago elegido: Efectivo',
          `Pagaré con ${formatMoney(amountReceived)} · vuelto esperado ${formatMoney(amountReceived - total)}`
        ]
      : ['Pago elegido: Yape'];
    const deliveryLines = deliveryMethod === 'recojo'
      ? [
          'Entrega: Recojo · referencia: Luis Quintanilla'
        ]
      : [
          `Entrega: Delivery · ${district} · ${address}`,
          'Agradeceré confirmar el costo del envío.'
        ];

    const message = [
      'Hola, quisiera confirmar la disponibilidad de este pedido:',
      '',
      lines.join('\n'),
      '',
      `Total: ${formatMoney(total)}`,
      ...paymentLines,
      ...deliveryLines,
      'Gracias.'
    ].join('\n');

    sendOrderButton.textContent = 'Reservando pedido…';
    await reserveCartStock(entries);

    // La Function registra el pedido pendiente de Finanzas junto con la reserva.
    cart = {};
    saveCart();
    await loadProducts({ loading: false });
    updateCart();

    const whatsappUrl =
      `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;

    orderDialog.close();
    dialog.close();

    window.location.assign(whatsappUrl);
  } catch (error) {
    console.error('No se pudo confirmar el pedido:', error);
    orderMessage.textContent = error.message ||
      'No pudimos reservar el pedido. Inténtalo nuevamente.';
  } finally {
    sendOrderButton.disabled = false;
    sendOrderButton.textContent = 'Continuar por WhatsApp ↗';
  }
}

function findAccessory(kitItem) {
  return (
    products.find(
      item => String(item.id) === String(kitItem?.accessory_product_id)
    ) ||
    products.find(
      item =>
        categoryFor(item) === 'accesorios' &&
        normalizeSearchText(item.name) === normalizeSearchText(kitItem?.name)
    )
  );
}

grid.addEventListener('click', (event) => {
  const removeKitButton = event.target.closest('[data-kit-remove]');

  if (removeKitButton) {
    const product = products.find(
      item => item.id === removeKitButton.dataset.productId
    );

    const kitItem = product?.kit_items?.find(
      item => String(item.id) === removeKitButton.dataset.kitId
    );

    if (!product || !kitItem) return;

    const selected = kitSelections.get(product.id) || new Map();

    const quantity = Math.max(
      0,
      Number(selected.get(String(kitItem.id)) || 0) - 1
    );

    selected.set(String(kitItem.id), quantity);
    kitSelections.set(product.id, selected);

    updateKitCard(product);
    return;
  }

  const kitButton = event.target.closest('[data-kit-item]');

  if (kitButton) {
    window.clearTimeout(pendingKitClickTimer);

    pendingKitClickTimer = window.setTimeout(() => {
      const product = products.find(
        item => item.id === kitButton.dataset.productId
      );

      const kitItem = product?.kit_items?.find(
        item => String(item.id) === kitButton.dataset.kitId
      );

      if (!product || !kitItem) return;

      const accessory = findAccessory(kitItem);
      const selected = kitSelections.get(product.id) || new Map();
      const current = Number(selected.get(String(kitItem.id)) || 0);

      if (accessory && current >= Number(accessory.stock || 0)) {
        return;
      }

      selected.set(String(kitItem.id), current + 1);
      kitSelections.set(product.id, selected);

      updateKitCard(product);
    }, 500);

    return;
  }

  const previewButton = event.target.closest('[data-preview-product]');

  if (previewButton) {
    const product = products.find(
      item => item.id === previewButton.dataset.previewProduct
    );

    if (product) openProductPhoto(product);

    return;
  }

  const button = event.target.closest('[data-add-product]');

  if (button) {
    addProductToCart(products.find(
      item => item.id === button.dataset.addProduct
    ));
  }
});

grid.addEventListener('dblclick', event => {
  const kitButton = event.target.closest('[data-kit-item]');

  if (!kitButton) return;

  window.clearTimeout(pendingKitClickTimer);
  pendingKitClickTimer = null;

  const parent = products.find(
    item => item.id === kitButton.dataset.productId
  );

  const kitItem = parent?.kit_items?.find(
    item => String(item.id) === kitButton.dataset.kitId
  );

  const accessory = findAccessory(kitItem);

  if (accessory) openProductPhoto(accessory);
});

function updateProductPreview(product) {
  const previewImage = document.querySelector('#previewImage');
  const previewAdd = document.querySelector('#previewAdd');

  previewImage.src = imageUrl(product.image_path);
  previewImage.alt = product.name;
  previewAdd.dataset.productId = String(product.id);
  previewAdd.disabled = Number(product.stock) <= 0;
  previewAdd.textContent = previewAdd.disabled ? 'Sin stock' : 'Agregar';
}

function openProductPhoto(product, { fromLocation = false } = {}) {
  if (!product) return;

  if (fromLocation) {
    previewReturnHash = '#productos';
    const productsSection = document.querySelector('#productos');
    const headerHeight = document.querySelector('.header')?.offsetHeight || 0;

    if (productsSection) {
      const top = productsSection.getBoundingClientRect().top +
        window.scrollY - headerHeight;
      window.scrollTo({ top: Math.max(0, top), behavior: 'instant' });
    }
  } else {
    previewReturnHash = /^#(?:inicio|productos|pagos|contactar)$/.test(
      window.location.hash
    ) ? window.location.hash : '#productos';

    setLocationHash(productHash(product));
  }

  activePreviewProductId = String(product.id);
  trackStoreEvent('product_view', { product });
  window.catalogueReturnPosition = window.scrollY;

  updateProductPreview(product);
  preview.showModal();
}

function syncProductPreviewToLocation() {
  const productId = productIdFromHash();

  if (!productId) {
    if (preview.open) {
      previewClosedByNavigation = true;
      preview.close();
    }
    return;
  }

  const product = products.find(item => String(item.id) === productId);
  if (!product) {
    if (catalogIsFresh) {
      console.warn('El producto del enlace ya no está disponible en el catálogo.');
      setLocationHash('#productos', true);
      setStatus('El producto de este enlace ya no está disponible.');
    }
    return;
  }

  if (preview.open && activePreviewProductId === productId) {
    updateProductPreview(product);
    return;
  }

  openProductPhoto(product, { fromLocation: true });
}

function updateKitCard(product) {
  const card = grid
    .querySelector(`[data-add-product="${CSS.escape(product.id)}"]`)
    ?.closest('.product-card');

  if (!card) return;

  const selected = kitSelections.get(product.id) || new Map();

  card.querySelectorAll('[data-kit-item]').forEach(button => {
    const quantity = Number(selected.get(button.dataset.kitId) || 0);

    button.classList.toggle('is-selected', quantity > 0);
    button.setAttribute('aria-pressed', String(quantity > 0));

    const removeButton =
      button.parentElement.querySelector('[data-kit-remove]');

    if (removeButton) removeButton.disabled = quantity <= 0;
  });
}

document.querySelector('.category-tabs')
  .addEventListener('click', event => {
    const button = event.target.closest('[data-category]');

    if (!button) return;

    activeCategory = button.dataset.category;

    document.querySelectorAll('[data-category]')
      .forEach(tab => tab.classList.toggle('is-active', tab === button));

    renderProducts();
  });

productSearch.addEventListener('input', scheduleSearchRender);

document.querySelector('.preview-close')
  .addEventListener('click', () => preview.close());

document.querySelector('#previewContinue')
  .addEventListener('click', () => preview.close());

document.querySelector('#previewAdd')
  .addEventListener('click', event => {
    const product = products.find(
      item => String(item.id) === event.currentTarget.dataset.productId
    );

    if (!product) return;

    preview.close();
    addProductToCart(product);
  });

preview.addEventListener('close', () => {
  if (!previewClosedByNavigation && productIdFromHash()) {
    setLocationHash(previewReturnHash || '#productos', true);
  }

  if (
    !previewClosedByNavigation &&
    Number.isFinite(window.catalogueReturnPosition)
  ) {
    window.scrollTo({
      top: window.catalogueReturnPosition,
      behavior: 'instant'
    });
  }

  previewClosedByNavigation = false;
  previewReturnHash = '';
  activePreviewProductId = null;
});

window.addEventListener('popstate', syncProductPreviewToLocation);
window.addEventListener('hashchange', syncProductPreviewToLocation);

preview.addEventListener('click', event => {
  if (event.target === preview) preview.close();
});

cartItemsEl.addEventListener('click', event => {
  const button = event.target.closest('[data-cart-action]');

  if (!button) return;

  const id = button.dataset.cartKey;
  const action = button.dataset.cartAction;

  const line = getCartLine(id, cart[id]);

  const product = products.find(item => item.id === line.productId);

  if (action === 'remove') {
    delete cart[id];
  } else if (action === 'decrease') {
    line.quantity--;
    cart[id] = line.legacy ? line.quantity : line;
  } else if (action === 'increase' && product) {
    line.quantity = Math.min(line.quantity + 1, product.stock);
    cart[id] = line.legacy ? line.quantity : line;
  }

  cartMessage.textContent = '';
  updateCart();
});

document.querySelector('#openCart')
  .addEventListener('click', () => {
    renderCart();
    dialog.showModal();
  });

document.querySelector('#closeCart')
  .addEventListener('click', () => dialog.close());

document.querySelector('#continueShopping')
  .addEventListener('click', () => dialog.close());

dialog.addEventListener('click', event => {
  if (event.target === dialog) dialog.close();
});

deliveryDistrict.addEventListener('change', updateDeliveryNote);
orderDialog.addEventListener('close', stopDeliveryFlames);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopDeliveryFlames();
  else if (orderDialog.open) startDeliveryFlames();
});
orderForm.addEventListener('change', event => {
  if (event.target.name === 'paymentMethod') updatePaymentFields();
  if (event.target.name === 'deliveryMethod') updateDeliveryNote();
});
cashAmount.addEventListener('input', updateCashChange);

document.querySelector('#closeOrderDialog')
  .addEventListener('click', () => {
    orderDialog.close();
    renderCart();
    dialog.showModal();
  });

document.querySelector('#backToCart')
  .addEventListener('click', () => {
    orderDialog.close();
    renderCart();
    dialog.showModal();
  });

checkoutButton.addEventListener('click', openOrderForm);
orderForm.addEventListener('submit', checkout);

function updateConnectionNotice() {
  if (!navigator.onLine) {
    if (networkNotice) {
      networkNotice.hidden = false;
      networkNotice.textContent =
        'Estás sin internet. Puedes explorar el catálogo guardado y preparar el carrito; WhatsApp se habilitará al reconectarte.';
    }

    renderCart();
    return;
  }

  if (networkNotice) {
    networkNotice.hidden = false;
    networkNotice.textContent =
      'Conexión recuperada. Actualizando catálogo y stock…';
  }

  loadProducts({ loading: false })
    .then(loaded => {
      if (networkNotice) {
        networkNotice.hidden = false;
        networkNotice.textContent = loaded
          ? 'Catálogo actualizado. Ya puedes continuar tu pedido por WhatsApp.'
          : 'No pudimos conectar con el catálogo todavía. Conservamos tu carrito; intenta de nuevo en un momento.';
      }

      renderCart();
    })
    .catch(error => {
      console.error('Error al actualizar la conexión:', error);

      if (networkNotice) {
        networkNotice.hidden = false;
        networkNotice.textContent =
          'No pudimos actualizar el catálogo. Conservamos tu carrito; intenta nuevamente.';
      }

      renderCart();
    });
}

window.addEventListener('offline', updateConnectionNotice);
window.addEventListener('online', updateConnectionNotice);

async function startPublicStore() {
  try {
    if (
      'serviceWorker' in navigator &&
      window.location.protocol === 'https:'
    ) {
      const registerWorker = () =>
        navigator.serviceWorker.register('/service-worker.js', {
          updateViaCache: 'none'
        })
          .catch(error =>
            console.warn('No se pudo registrar el service worker:', error)
          );

      if ('requestIdleCallback' in window) {
        window.requestIdleCallback(registerWorker, { timeout: 3000 });
      } else {
        window.setTimeout(registerWorker, 1500);
      }
    }
  } catch (error) {
    // Si falla el service worker, la tienda debe seguir cargando.
    console.warn('No se pudo registrar el service worker:', error);
  }

  const cached = loadCachedCatalog();
  if (cached) syncProductPreviewToLocation();
  await loadProducts({ loading: !cached });
}

window.addEventListener('load', startPublicStore, { once: true });
