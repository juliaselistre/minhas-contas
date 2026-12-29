// Guarda só os arquivos do app (nunca os dados) para abrir rápido como aplicativo.
const V = 'minhas-contas-v36', BASE = ['./', 'index.html', 'app.css', 'app.js', 'logica.js', 'nuvem.js', 'config.js', 'vendor/supabase.js', 'manifest.webmanifest', 'icones/icone-192.png', 'icones/favicon.svg', 'fontes/baloo.woff2', 'fontes/nunito.woff2', 'favicon.ico'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(BASE)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('minhas-contas-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/baixar/')) return;
  const guarda = r => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(V).then(x => x.put(e.request, c))); } return r; };
  // bibliotecas: do aparelho; o resto: da internet, com o aparelho de reserva
  if (u.pathname.includes('/vendor/')) e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(guarda)));
  else e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(guarda).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error())))); });
// avisos: chegam mesmo com o app fechado
self.addEventListener('push', e => { let m = {}; try { m = e.data.json(); } catch {} e.waitUntil(self.registration.showNotification(m.titulo || 'Nosso Mundo', { body: m.corpo || '', tag: m.tag, renotify: !!m.tag, icon: 'icones/icone-192.png', badge: 'icones/selo.png', data: m.url || '#hoje', lang: 'pt-BR' })); });
self.addEventListener('notificationclick', e => { e.notification.close(); const u = new URL(String(e.notification.data).startsWith('#') ? './' + e.notification.data : './', self.registration.scope).href; e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(L => { const c = L.find(x => x.url.startsWith(self.registration.scope)); return c ? c.focus().then(w => (w || c).navigate(u)) : clients.openWindow(u); })); });
