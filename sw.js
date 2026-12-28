// Guarda só os arquivos do app (nunca os dados) para abrir rápido como aplicativo.
const V = 'minhas-contas-v19', BASE = ['./', 'index.html', 'app.css', 'app.js', 'logica.js', 'nuvem.js', 'config.js', 'vendor/supabase.js', 'manifest.webmanifest', 'icones/icone-192.png', 'icones/favicon.svg', 'fontes/fredoka.woff2', 'favicon.ico'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(BASE)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('minhas-contas-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const guarda = r => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(V).then(x => x.put(e.request, c))); } return r; };
  // bibliotecas: do aparelho; o resto: da internet, com o aparelho de reserva
  if (u.pathname.includes('/vendor/')) e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(guarda)));
  else e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(guarda).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error())))); });
