import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * Service worker généré au build, même stratégie que Nebila Prépa :
 * coquille précachée, données (index + éditions JSON) en cache avec
 * warm-up, navigation réseau d'abord avec repli hors ligne.
 * Version = empreinte du contenu : chaque nouvelle édition du dimanche
 * produit un nouveau service worker, l'app propose la mise à jour,
 * la progression locale n'est jamais touchée.
 */
function serviceWorkerPlugin(): Plugin {
  return {
    name: 'actualite-service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      const publicDir = join(process.cwd(), 'public');
      const walk = (dir: string): string[] =>
        readdirSync(dir).flatMap((name) => {
          const full = join(dir, name);
          return statSync(full).isDirectory() ? walk(full) : [full];
        });
      const publicFiles = walk(publicDir).map(
        (f) => '/' + relative(publicDir, f).split('\\').join('/'),
      );
      const dataFiles = publicFiles.filter((f) => f.startsWith('/data/')).sort();
      // Les modèles 3D des coachs ne sont pas précachés : seul le
      // personnage choisi se charge en ligne la première fois, puis le
      // service worker le sert depuis son cache, hors ligne compris.
      const shellFiles = [
        '/',
        '/index.html',
        ...Object.keys(bundle).map((f) => '/' + f),
        ...publicFiles.filter((f) => !f.startsWith('/data/') && !f.startsWith('/models/')),
      ].filter((f, i, a) => a.indexOf(f) === i).sort();

      const hash = createHash('sha256');
      for (const f of [...shellFiles, ...dataFiles]) {
        hash.update(f);
        if (!f.startsWith('/assets/') && f !== '/' && f !== '/index.html') {
          try { hash.update(readFileSync(join(publicDir, f))); } catch { /* fichier généré */ }
        }
      }
      const version = hash.digest('hex').slice(0, 12);

      const source = `// Actualité — service worker généré au build. Ne pas éditer à la main.
const VERSION = ${JSON.stringify(version)};
const SHELL_CACHE = 'actualite-shell-' + VERSION;
const DATA_CACHE = 'actualite-data-' + VERSION;
const SHELL = ${JSON.stringify(shellFiles)};
const DATA = ${JSON.stringify(dataFiles)};

async function cacheAll(cacheName, urls, reload) {
  const cache = await caches.open(cacheName);
  let ok = 0;
  await Promise.all(urls.map(async (url) => {
    try {
      const res = await fetch(url, reload ? { cache: 'no-cache' } : undefined);
      if (res.ok) { await cache.put(url, res); ok++; }
    } catch { /* hors ligne pendant le warm-up */ }
  }));
  return ok;
}

self.addEventListener('install', (event) => {
  event.waitUntil(cacheAll(SHELL_CACHE, SHELL, false));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter((k) => k.startsWith('actualite-') && k !== SHELL_CACHE && k !== DATA_CACHE)
      .map((k) => caches.delete(k)));
    await self.clients.claim();
    cacheAll(DATA_CACHE, DATA, true);
  })());
});

self.addEventListener('message', (event) => {
  const msg = event.data || {};
  if (msg.type === 'SKIP_WAITING') self.skipWaiting();
  if (msg.type === 'WARM_DATA') {
    event.waitUntil(cacheAll(DATA_CACHE, DATA, false).then((ok) => {
      if (event.ports && event.ports[0]) {
        event.ports[0].postMessage({ type: 'WARM_DATA_DONE', cached: ok, total: DATA.length });
      }
    }));
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of clients) {
      if (new URL(client.url).origin === self.location.origin) {
        await client.focus();
        if ('navigate' in client) await client.navigate(url);
        return;
      }
    }
    await self.clients.openWindow(url);
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        return await fetch(req);
      } catch {
        const cache = await caches.open(SHELL_CACHE);
        return (await cache.match('/index.html')) || (await cache.match('/')) ||
          new Response('Actualité est hors ligne et pas encore en cache. Reconnecte-toi une première fois.', {
            status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          });
      }
    })());
    return;
  }

  const isData = url.pathname.startsWith('/data/');
  const cacheName = isData ? DATA_CACHE : SHELL_CACHE;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const key = url.pathname;
    const hit = await cache.match(key);
    const network = fetch(req).then(async (res) => {
      if (res.ok) await cache.put(key, res.clone());
      return res;
    }).catch(() => null);
    if (hit) {
      event.waitUntil(network);
      return hit;
    }
    const fresh = await network;
    if (fresh) return fresh;
    return new Response('Hors ligne : ressource pas encore en cache.', {
      status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  })());
});
`;
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig({
  plugins: [react(), serviceWorkerPlugin()],
});
