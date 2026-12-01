// Si publicas una versión nueva, cambia la versión de la caché.
const scope = self.registration.scope;
const cachePrefix = "mi-libreta@" + scope + ":";
const cacheName = cachePrefix + "v11";
const files = ["index.html", "libreta.js", "estilo.css", "manifest.webmanifest",
  "icono-180.png?v=3", "icono-192.png?v=3", "icono-512.png?v=3"];
const resources = new Set(files.map(file => new URL(file, scope).href));
self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll([...resources].map(url => new Request(url, {cache:"reload"})));
    await self.skipWaiting();
  })());
});
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith(cachePrefix) && k !== cacheName).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  const isHome = request.mode === "navigate" &&
    (url.origin+url.pathname === scope || url.origin+url.pathname === new URL("index.html",scope).href);
  if (!isHome && !resources.has(url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const match = await cache.match(isHome ? new URL("index.html",scope).href : request);
    return match || fetch(request);
  })());
});

self.addEventListener("push", event => {
  event.waitUntil(self.registration.showNotification("Cambios Daniel", {
    body:"Tienes un pendiente en Cambios Daniel", tag:"agenda", icon:new URL("icono-192.png?v=3",scope).href
  }));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil((async()=>{
    const dest=new URL("./#agenda",scope).href;
    const windows=await self.clients.matchAll({type:"window",includeUncontrolled:true});
    const current=windows.find(c=>new URL(c.url).origin===new URL(scope).origin && c.url.startsWith(scope));
    if(current){const moved=await current.navigate(dest);if(moved)return moved.focus();}
    return self.clients.openWindow(dest);
  })());
});
