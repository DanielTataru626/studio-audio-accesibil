// Lucrătorul din fundal (service worker) al Studio Audio Accesibil: face aplicația să meargă și fără internet.
// - Pagina: întâi de pe internet (ca să vină versiunea nouă), iar fără internet, copia ținută minte.
// - Sunetele și programele (dosarul „resurse” și site-urile de unde vin): se țin minte la prima folosire, apoi se iau din telefon.
// - Nu ține minte: serverul laptopului (/api/), tobele „tobe-noi” și mostrele tale din „samples”.
const V = 'sa-1';
const PAGINA = 'sa-pagina-' + V, SUNETE = 'sa-sunete-1';
const SITURI = /^(gleitz\.github\.io|smpldsnds\.github\.io|cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|storage\.googleapis\.com)$/;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(PAGINA).then(c => Promise.all(
    ['./', 'index.html', 'studio-audio.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png']
      .map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('sa-pagina-') && n !== PAGINA).map(n => caches.delete(n))))
    .then(() => self.clients.claim()));
});

async function pagina(req) {
  const c = await caches.open(PAGINA);
  try {
    const ct = new AbortController(), tm = setTimeout(() => ct.abort(), 6000);
    const r = await fetch(req, { signal: ct.signal, cache: 'no-cache' });
    clearTimeout(tm);
    if (r.ok) c.put(req, r.clone());
    return r;
  } catch (e) {
    return (await c.match(req, { ignoreSearch: true })) || (await c.match('./')) || (await c.match('index.html')) || (await c.match('studio-audio.html')) || Response.error();
  }
}

async function sunet(req) {
  const c = await caches.open(SUNETE);
  const m = await c.match(req);
  if (m) return m;
  const r = await fetch(req);
  if (r.ok && r.status === 200) c.put(req, r.clone()).catch(() => {});
  return r;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const u = new URL(req.url);
  if (u.origin === self.location.origin) {
    const p = u.pathname;
    if (p.includes('/api/') || p.includes('/tobe-noi/') || p.includes('/samples/')) return;
    if (req.mode === 'navigate' || /\.(html|webmanifest)$/.test(p) || p.endsWith('/')) return e.respondWith(pagina(req));
    if (p.includes('/resurse/') || /\.(png|js)$/.test(p)) return e.respondWith(sunet(req));
    return;
  }
  if (SITURI.test(u.hostname)) e.respondWith(sunet(req));
});
