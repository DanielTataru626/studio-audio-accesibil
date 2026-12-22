// Lucrătorul din fundal (service worker) al Studio Audio Accesibil: face aplicația să meargă și fără internet.
// - Pagina: întâi de pe internet (ca să vină versiunea nouă), iar fără internet, copia ținută minte.
// - Sunetele și programele (dosarul „resurse” și site-urile de unde vin): se țin minte la prima folosire, apoi se iau din telefon.
// - Modelul de separare a vocii (model-voce, 86 MB) nu trece pe aici: pagina îl păstrează singură, pe bucăți (vezi MOD în pagină).
// - Lista instrumentelor (resurse/instrumente/index.json): întâi de pe internet, ca instrumentele noi să apară singure; fără internet, copia ținută minte.
// - UITA: sunete înlocuite pe site în același loc; la versiunea nouă a lucrătorului se șterg o dată din telefon și se iau din nou.
// - Nu ține minte: serverul laptopului (/api/), tobele „tobe-noi” și mostrele tale din „samples”.
const V = 'sa-5';
const UITA = ['/resurse/instrumente/saxofon-tenor/'];
const PAGINA = 'sa-pagina-' + V, SUNETE = 'sa-sunete-1';
const SITURI = /^(gleitz\.github\.io|smpldsnds\.github\.io|cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|storage\.googleapis\.com)$/;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(PAGINA).then(c => Promise.all(
    ['./', 'index.html', 'studio-audio.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png']
      .map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('sa-pagina-') && n !== PAGINA).map(n => caches.delete(n))))
    .then(() => caches.open(SUNETE)).then(c => c.keys().then(ks => Promise.all(ks.filter(r => UITA.some(u => new URL(r.url).pathname.includes(u))).map(r => c.delete(r)))))
    .catch(() => {}).then(() => self.clients.claim()));
});

// Pagina primește antetele COOP și COEP: așa browserul dă voie la mai multe nuclee ale procesorului deodată (separarea vocii merge de câteva ori mai repede).
// GitHub Pages nu le poate trimite singur, deci le pune lucrătorul. „credentialless” lasă în continuare sunetele de pe alte site-uri să se încarce.
function izolat(r) {
  if (!r || r.type === 'error' || r.type === 'opaqueredirect') return r;
  const h = new Headers(r.headers);
  h.set('Cross-Origin-Opener-Policy', 'same-origin');
  h.set('Cross-Origin-Embedder-Policy', 'credentialless');
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
}

async function pagina(req) {
  const c = await caches.open(PAGINA);
  try {
    const ct = new AbortController(), tm = setTimeout(() => ct.abort(), 6000);
    const r = await fetch(req, { signal: ct.signal, cache: 'no-cache' });
    clearTimeout(tm);
    if (r.ok) c.put(req, r.clone());
    return req.mode === 'navigate' ? izolat(r) : r;
  } catch (e) {
    const m = (await c.match(req, { ignoreSearch: true })) || (await c.match('./')) || (await c.match('index.html')) || (await c.match('studio-audio.html'));
    return m ? (req.mode === 'navigate' ? izolat(m) : m) : Response.error();
  }
}

// Lista instrumentelor: întâi de pe internet (6 secunde cel mult), apoi copia din telefon.
async function lista(req) {
  const c = await caches.open(SUNETE);
  try {
    const ct = new AbortController(), tm = setTimeout(() => ct.abort(), 6000);
    const r = await fetch(req, { signal: ct.signal, cache: 'no-cache' });
    clearTimeout(tm);
    if (r.ok && r.status === 200) c.put(req, r.clone()).catch(() => {});
    return r;
  } catch (e) {
    return (await c.match(req, { ignoreSearch: true })) || Response.error();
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
    if (p.includes('/api/') || p.includes('/tobe-noi/') || p.includes('/model-voce/') || p.includes('/samples/')) return;
    if (p.endsWith('/resurse/instrumente/index.json')) return e.respondWith(lista(req));
    if (req.mode === 'navigate' || /\.(html|webmanifest)$/.test(p) || p.endsWith('/')) return e.respondWith(pagina(req));
    // Ajutoarele (workers) care rulează pe celelalte nuclee au nevoie și ele de aceleași antete, altfel nu pornesc.
    if (req.destination === 'worker' || req.destination === 'sharedworker') return e.respondWith(sunet(req).then(izolat));
    if (p.includes('/resurse/') || /\.(png|js|mjs|wasm|onnx)$/.test(p)) return e.respondWith(sunet(req));
    return;
  }
  if (SITURI.test(u.hostname)) e.respondWith(sunet(req));
});
