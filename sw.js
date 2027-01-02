/* SAPSONG HUB — Service Worker (PWA v14)
 * - Intercepts manifest.json & dynamic-shop-icon.png so EVERY shop (front, admin, rider)
 *   installs with its OWN real shop name, shop logo icon, and exact start_url (?shop=...)!
 * - superadmin.html uses manifest-superadmin.json (keeps SAPSONG HUB logo & start_url)
 * - Network-First for HTML & JS so updates always apply immediately
 */
const CACHE_NAME = 'sapsong-hub-pwa-v148';
const PUSH_META_CACHE = 'sapsong-push-meta-v1';
const DB_BASE = 'https://sapsonghub-default-rtdb.asia-southeast1.firebasedatabase.app';

const STATIC_ASSETS = [
  './manifest.json',
  './manifest-hub.json',
  './manifest-superadmin.json',
  './pwa-register.js',
  './sidebar-layout.js',
  './accounting-tax.js',
  './franchise-core.js',
  './franchise-erp.js',
  './superadmin-gdrive.js',
  './qr-poster.js',
  './ip-ban.js',
  './demo-sandbox.js',
  './egg-modules/egg-stock.js',
  './egg-modules/egg-depreciation.js',
  './egg-modules/egg-stats.js',
  './sapsong-fx.js',
  './food-effect.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];

const SHOP_ROUTE_MAP = {
  'index.html':        { root: 'shops_data',   node: 'paymentConfig', suffix: '' },
  'admin.html':        { root: 'shops_data',   node: 'paymentConfig', suffix: 'แอดมิน' },
  'rider.html':        { root: 'shops_data',   node: 'paymentConfig', suffix: 'ไรเดอร์' },
  'receipt.html':      { root: 'shops_data',   node: 'paymentConfig', suffix: 'ใบเสร็จ' },
  'course.html':       { root: 'courses_data', node: 'config',        suffix: '' },
  'course-admin.html': { root: 'courses_data', node: 'config',        suffix: 'แอดมิน' },
  'dorm.html':         { root: 'dorms_data',   node: 'config',        suffix: '' },
  'dorm-admin.html':   { root: 'dorms_data',   node: 'config',        suffix: 'แอดมิน' },
  'court.html':        { root: 'courts_data',  node: 'config',        suffix: '' },
  'court-admin.html':  { root: 'courts_data',  node: 'config',        suffix: 'แอดมิน' },
  'tailor.html':       { root: 'tailors_data', node: 'config',        suffix: '' },
  'tailor-admin.html': { root: 'tailors_data', node: 'config',        suffix: 'แอดมิน' },
  'lotto.html':        { root: 'lottos_data',  node: 'config',        suffix: '' },
  'lotto-admin.html':  { root: 'lottos_data',  node: 'config',        suffix: 'แอดมิน' },
  'dimsum.html':       { root: 'dimsums_data', node: 'config',        suffix: '' },
  'dimsum-admin.html': { root: 'dimsums_data', node: 'config',        suffix: 'แอดมิน' },
  'retail.html':       { root: 'retails_data', node: 'config',        suffix: '' },
  'retail-admin.html':   { root: 'retails_data',   node: 'config',        suffix: 'POS ค้าปลีก' },
  'retail-rider.html':   { root: 'retails_data',   node: 'config',        suffix: 'ไรเดอร์' },
  'pharmacy.html':       { root: 'pharmacys_data', node: 'config',        suffix: '' },
  'pharmacy-admin.html': { root: 'pharmacys_data', node: 'config',        suffix: 'POS ร้านขายยา' },
  'pharmacy-rider.html': { root: 'pharmacys_data', node: 'config',        suffix: 'ไรเดอร์ส่งยา' },
  'egg.html':            { root: 'eggs_data',      node: 'config',        suffix: '' },
  'egg-admin.html':      { root: 'eggs_data',      node: 'config',        suffix: 'หลังบ้านฟาร์มไข่' },
  'egg-rider.html':      { root: 'eggs_data',      node: 'config',        suffix: 'สายส่งไข่' },
  'egg-staff.html':      { root: 'eggs_data',      node: 'config',        suffix: 'ลงเวลาลูกจ้าง' },
  'egg-receipt.html':    { root: 'eggs_data',      node: 'config',        suffix: 'ใบเสร็จ' },
  'franchise.html':       { root: 'franchises_data', node: 'config',      suffix: 'สั่งของแฟรนไชส์' },
  'franchise-admin.html': { root: 'franchises_data', node: 'config',      suffix: 'คลังกลาง' },
  'franchise-rider.html': { root: 'franchises_data', node: 'config',      suffix: 'ไรเดอร์คลัง' },
  'salon.html':           { root: 'salons_data',     node: 'config',      suffix: 'จองคิวเสริมสวย' },
  'salon-admin.html':     { root: 'salons_data',     node: 'config',      suffix: 'หลังบ้านเสริมสวย' },
  'laundry.html':         { root: 'laundrys_data',   node: 'config',      suffix: 'ซักอบรีด' },
  'laundry-admin.html':   { root: 'laundrys_data',   node: 'config',      suffix: 'หลังบ้านซักอบรีด' },
  'laundry-rider.html':   { root: 'laundrys_data',   node: 'config',      suffix: 'ไรเดอร์รับส่งผ้า' },
  'carcare.html':         { root: 'carcares_data',   node: 'config',      suffix: 'คาร์แคร์' },
  'carcare-admin.html':   { root: 'carcares_data',   node: 'config',      suffix: 'หลังบ้านคาร์แคร์' },
  'pet.html':             { root: 'pets_data',       node: 'config',      suffix: 'Pet Spa' },
  'pet-admin.html':       { root: 'pets_data',       node: 'config',      suffix: 'หลังบ้าน Pet Spa' },
  'resort.html':          { root: 'resorts_data',    node: 'config',      suffix: 'จองรีสอร์ต' },
  'resort-admin.html':    { root: 'resorts_data',    node: 'config',      suffix: 'หลังบ้านรีสอร์ต' },
  'repair.html':          { root: 'repairs_data',    node: 'config',      suffix: 'แจ้งซ่อม' },
  'repair-admin.html':    { root: 'repairs_data',    node: 'config',      suffix: 'หลังบ้านศูนย์ซ่อม' },
  'gift.html':            { root: 'gifts_data',      node: 'config',      suffix: 'ร้านดอกไม้ของขวัญ' },
  'gift-admin.html':      { root: 'gifts_data',      node: 'config',      suffix: 'หลังบ้านของขวัญ' },
  'gift-rider.html':      { root: 'gifts_data',      node: 'config',      suffix: 'ไรเดอร์ส่งของขวัญ' },
  'fitness.html':         { root: 'fitness_data',    node: 'config',      suffix: 'ฟิตเนส & โยคะ' },
  'fitness-admin.html':   { root: 'fitness_data',    node: 'config',      suffix: 'หลังบ้านฟิตเนส' }
};

function decodeDataUrlToResponse(dataUrl) {
  const m = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(String(dataUrl || ''));
  if (!m) return null;
  const mime = m[1];
  const binStr = atob(m[2]);
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
  return new Response(bytes, {
    status: 200,
    headers: { 'Content-Type': mime, 'Cache-Control': 'public, max-age=300' }
  });
}

async function fetchShopCfg(root, shopId, node) {
  try {
    const res = await fetch(`${DB_BASE}/${root}/${encodeURIComponent(shopId)}/${node}.json`);
    if (!res.ok) return null;
    const data = await res.json();
    return (data && typeof data === 'object') ? data : null;
  } catch (e) {
    return null;
  }
}

async function buildDynamicShopManifestResponse(req) {
  try {
    const refUrlStr = req.referrer || '';
    if (!refUrlStr) return fetch(req);
    const refUrl = new URL(refUrlStr);
    const file = (refUrl.pathname.split('/').pop() || 'index.html').toLowerCase();
    if (file === 'superadmin.html') return fetch(req);

    const route = SHOP_ROUTE_MAP[file];
    if (!route) return fetch(req);

    const params = refUrl.searchParams;
    const shopId = (params.get('shop') || params.get('id') || (route.root === 'shops_data' ? 'pangnawat' : '')).trim().toLowerCase();
    if (!shopId) return fetch(req);

    const [cfg, hubShop] = await Promise.race([
      Promise.all([
        fetchShopCfg(route.root, shopId, route.node),
        fetch(`${DB_BASE}/sapsong_hub_shops/${encodeURIComponent(shopId)}.json`).then(r => r.ok ? r.json() : null).catch(() => null)
      ]),
      new Promise(resolve => setTimeout(() => resolve([null, null]), 1500))
    ]);
    const cfgName = cfg && (cfg.shopName || cfg.farmName || cfg.academyName || cfg.dormName || cfg.arenaName);
    const realName = String((cfgName && cfgName.toLowerCase() !== shopId ? cfgName : '') || (hubShop && hubShop.name) || cfgName || shopId).trim();
    const appName = route.suffix ? `${realName} (${route.suffix})` : realName;
    const shortName = appName.length > 18 ? appName.slice(0, 18).trim() : appName;

    // Always use real HTTPS static PNG icons so Android Chrome WebAPK minting NEVER hits 404 or MIME mismatch
    const baseScope = new URL('./', refUrl.href).href;
    const icon192 = new URL('./icons/icon-192.png', refUrl.href).href;
    const icon512 = new URL('./icons/icon-512.png', refUrl.href).href;
    const icons = [
      { src: icon192, sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: icon192, sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: icon512, sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: icon512, sizes: '512x512', type: 'image/png', purpose: 'maskable' }
    ];

    const manifestObj = {
      id: refUrl.origin + refUrl.pathname + refUrl.search,
      name: appName,
      short_name: shortName,
      start_url: refUrl.href,
      scope: baseScope,
      display: 'standalone',
      orientation: 'any',
      background_color: '#ffffff',
      theme_color: '#0f172a',
      lang: 'th',
      icons
    };

    return new Response(JSON.stringify(manifestObj), {
      status: 200,
      headers: { 'Content-Type': 'application/manifest+json; charset=utf-8', 'Cache-Control': 'no-cache' }
    });
  } catch (e) {
    return fetch(req);
  }
}

async function buildDynamicShopIconResponse(url) {
  try {
    const root = url.searchParams.get('root') || 'shops_data';
    const shop = url.searchParams.get('shop') || '';
    const node = url.searchParams.get('node') || 'paymentConfig';
    if (shop) {
      const cfg = await fetchShopCfg(root, shop, node);
      if (cfg && cfg.shopLogo) {
        const logoStr = String(cfg.shopLogo);
        if (logoStr.startsWith('data:image/')) {
          const decoded = decodeDataUrlToResponse(logoStr);
          if (decoded) return decoded;
        } else if (logoStr.startsWith('http')) {
          const r = await fetch(logoStr);
          if (r.ok) return r;
        }
      }
    }
  } catch (e) {}
  return caches.match('./icons/icon-512.png').then(c => c || fetch('./icons/icon-512.png'));
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME && k !== PUSH_META_CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.hostname.includes('firebase') || url.hostname.includes('googleapis')) {
    return;
  }

  // 1. Dynamic shop icon proxy (serves the shop's real uploaded logo as a real HTTPS image)
  if (url.pathname.endsWith('dynamic-shop-icon.png')) {
    event.respondWith(buildDynamicShopIconResponse(url));
    return;
  }

  // 2. Dynamic per-shop manifest.json (keeps manifest-superadmin.json static!)
  if (url.pathname.endsWith('/manifest.json') || url.pathname === '/manifest.json') {
    event.respondWith(buildDynamicShopManifestResponse(req));
    return;
  }

  // 3. Static icons: Cache-First
  if (url.pathname.includes('/icons/')) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy));
          }
          return res;
        });
      })
    );
    return;
  }

  // 4. HTML pages & scripts: Network-First
  if (
    req.mode === 'navigate' ||
    url.pathname.endsWith('.html') ||
    url.pathname.endsWith('manifest-superadmin.json') ||
    url.pathname.endsWith('pwa-register.js') ||
    url.pathname.endsWith('sapsong-fx.js')
  ) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
    );
  }
});

self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    let data = { title: '🔔 SAPSONG HUB', body: 'มีออเดอร์หรือรายการใหม่เข้ามาในระบบ!', url: './admin.html' };
    if (event.data) {
      try { data = Object.assign(data, event.data.json()); } catch (e) { data.body = event.data.text() || data.body; }
    } else {
      // Fetch latest alert text saved for this device's subscribed shop
      try {
        const cache = await caches.open(PUSH_META_CACHE);
        const metaRes = await cache.match('./_push_meta.json');
        if (metaRes) {
          const meta = await metaRes.json();
          if (meta && meta.shopId) {
            const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
            const timer = ctrl ? setTimeout(() => ctrl.abort(), 4000) : null;
            const alertRes = await fetch(`${DB_BASE}/push_alerts/${encodeURIComponent(meta.shopId)}.json`, ctrl ? { signal: ctrl.signal } : undefined);
            if (timer) clearTimeout(timer);
            if (alertRes.ok) {
              const alertData = await alertRes.json();
              if (alertData && alertData.title) {
                data.title = alertData.title;
                data.body = alertData.body || data.body;
                data.url = alertData.url || meta.url || data.url;
              }
            }
          }
        }
      } catch (e) {}
    }
    return self.registration.showNotification(data.title, {
      body: data.body,
      icon: './icons/icon-192.png',
      badge: './icons/icon-192.png',
      vibrate: [250, 100, 250, 100, 250],
      requireInteraction: true,
      data: { url: data.url || './admin.html' }
    });
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SET_PUSH_SHOP') {
    caches.open(PUSH_META_CACHE).then((cache) => {
      cache.put('./_push_meta.json', new Response(JSON.stringify({
        shopId: event.data.shopId,
        url: event.data.url || './admin.html'
      }), { headers: { 'Content-Type': 'application/json' } }));
    });
    return;
  }
  if (event.data && event.data.type === 'SHOW_NOTIFICATION') {
    const { title, body, url } = event.data;
    self.registration.showNotification(title || 'SAPSONG HUB', {
      body: body || '',
      icon: './icons/icon-192.png',
      badge: './icons/icon-192.png',
      vibrate: [200, 100, 200],
      data: { url: url || './index.html' }
    });
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || './index.html';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (client.url.includes(targetUrl.replace('./', '')) && 'focus' in client) return client.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
    })
  );
});
