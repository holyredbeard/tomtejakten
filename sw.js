/* Tomtejakten service worker: offline-cache och PWA-installation */
const CACHE = 'tomtejakten-v2';
const ASSETS = [
  "index.html",
  "Background.jpeg",
  "assets/MachineGun_Shot.wav",
  "assets/aj.mp3",
  "assets/antligen.mp3",
  "assets/bjallror.mp3",
  "assets/controls/dpad.png",
  "assets/controls/grenade_off.png",
  "assets/controls/grenade_on.png",
  "assets/controls/reload_off.png",
  "assets/controls/reload_on.png",
  "assets/controls/rifle_off.png",
  "assets/controls/rifle_on.png",
  "assets/deer1.png",
  "assets/deer2.png",
  "assets/gevar.png",
  "assets/hohoho.mp3",
  "assets/intro.mp4",
  "assets/intro.png",
  "assets/jingle_bells_nes.mp3",
  "assets/machinegun.png",
  "assets/machinegun_icon.png",
  "assets/man_pose1.png",
  "assets/man_pose2.png",
  "assets/man_pose3.png",
  "assets/man_pose4.png",
  "assets/nu_skadufa.mp3",
  "assets/omladdning.mp3",
  "assets/outro.mp4",
  "assets/pressstart2p.ttf",
  "assets/ren.mp3",
  "assets/rost1.mp3",
  "assets/rost2.mp3",
  "assets/rost3.mp3",
  "assets/rost4.mp3",
  "assets/rost5.mp3",
  "assets/rost6.mp3",
  "assets/rost7.mp3",
  "assets/rost8.mp3",
  "assets/rost9.mp3",
  "assets/santa_run1.png",
  "assets/santa_run2.png",
  "assets/santa_run3.png",
  "assets/santa_run4.png",
  "assets/skott.mp3",
  "assets/sleigh1.png",
  "assets/sleigh1_nohat.png",
  "assets/sleigh2.png",
  "assets/sleigh2_nohat.png",
  "assets/snowman.png",
  "icons/apple-touch-icon.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
  "manifest.webmanifest"
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Lägg till en i taget så en misslyckad fil inte stoppar hela installationen
    await Promise.all(ASSETS.map(async (url) => {
      try { await cache.add(new Request(url, { cache: 'reload' })); } catch (e) { /* ignorera */ }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

async function cachedResponse(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request, { ignoreSearch: true });
  if (!cached) return null;
  const range = request.headers.get('range');
  if (!range) return cached;
  // Videospelaren begär byte-intervall: skicka rätt del ur den cachade filen
  const m = /bytes=(\d+)-(\d*)/.exec(range);
  if (!m) return cached;
  const buf = await cached.arrayBuffer();
  const start = Number(m[1]);
  const end = m[2] ? Math.min(Number(m[2]), buf.byteLength - 1) : buf.byteLength - 1;
  if (start >= buf.byteLength || end < start) return cached;
  const chunk = buf.slice(start, end + 1);
  const type = cached.headers.get('content-type') || 'application/octet-stream';
  return new Response(chunk, {
    status: 206,
    statusText: 'Partial Content',
    headers: {
      'Content-Type': type,
      'Content-Range': `bytes ${start}-${end}/${buf.byteLength}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': String(chunk.byteLength)
    }
  });
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith((async () => {
    const isNavigation = request.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html');
    if (isNavigation) {
      // Sidan hämtas alltid färsk när nätet finns, så nya versioner syns direkt
      try {
        const response = await fetch(request);
        if (response && response.ok && response.status === 200 && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
        }
        return response;
      } catch (e) {
        const cache = await caches.open(CACHE);
        const fallback = await cache.match('index.html', { ignoreSearch: true });
        if (fallback) return fallback;
        throw e;
      }
    }
    try {
      const cached = await cachedResponse(request);
      if (cached) return cached;
    } catch (e) { /* fortsätt mot nätet */ }
    try {
      const response = await fetch(request);
      if (response && response.ok && response.status === 200 && response.type === 'basic') {
        const copy = response.clone();
        caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
      }
      return response;
    } catch (e) {
      throw e;
    }
  })());
});
