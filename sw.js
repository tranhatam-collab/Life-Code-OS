/* Life Code OS privacy-safe service worker.
 * Default behavior: cache only the static UI shell. API traffic is always network-only.
 * Consented report snapshots are written by lc-v2.js into a separate cache only after
 * explicit user consent; all caches are wiped when consent is revoked/data is deleted.
 */
"use strict";

const SHELL_CACHE = "lc-shell-v2";
const REPORT_CACHE_PREFIX = "lc-consented-reports";
const SHELL_URLS = [
  "/",
  "/index.html",
  "/bat-dau.html",
  "/bao-cao-life-code.html",
  "/dashboard.html",
  "/account.html",
  "/timeline-cuoc-doi.html",
  "/style.css",
  "/lc-home.css",
  "/app.js",
  "/site.js",
  "/lc-v2.js",
  "/armillary.jpg",
  "/manifest.webmanifest",
];

function sanitizedShellResponse(response, body) {
  // Cloudflare Pages redirects /page.html to /page. A response object with
  // redirected=true is not reliable as an offline navigation substitute, so cache
  // a clean same-origin response carrying the decoded body and content type.
  const headers = new Headers();
  const contentType = response.headers.get("content-type");
  if (contentType) headers.set("content-type", contentType);
  return new Response(body, { status: response.status, statusText: response.statusText, headers });
}

async function cacheShellResponse(cache, key, response) {
  if (!response || !response.ok) throw new Error(`shell fetch failed: ${key}`);
  await cache.put(key, sanitizedShellResponse(response, await response.arrayBuffer()));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      await Promise.allSettled(
        SHELL_URLS.map(async (url) => {
          const response = await fetch(url, { cache: "no-cache" });
          await cacheShellResponse(cache, url, response);
        })
      );
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith("lc-shell-") && key !== SHELL_CACHE)
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

function shellCacheAlias(pathname) {
  const path = pathname === "" ? "/" : pathname;
  if (path === "/") return "/index.html";
  // Cloudflare Pages serves extensionless clean URLs while the static shell is
  // versioned/cached by filename. Map clean page URLs back to their file key so
  // an offline reload of /bat-dau restores the intake shell rather than only home.
  if (!/\.[^/]+$/.test(path) && SHELL_URLS.includes(`${path}.html`)) return `${path}.html`;
  return path;
}

function isShellRequest(url) {
  if (url.origin !== self.location.origin) return false;
  const path = url.pathname === "" ? "/" : url.pathname;
  return SHELL_URLS.includes(path) || SHELL_URLS.includes(shellCacheAlias(path));
}

async function networkAndUpdateShell(request) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      await cacheShellResponse(cache, request, response.clone()).catch(() => {});
    }
    return response;
  } catch (error) {
    const url = new URL(request.url);
    const cached = (await cache.match(request)) || (await cache.match(shellCacheAlias(url.pathname)));
    if (cached) return cached;
    throw error;
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  // Privacy invariant: never cache or synthesize API responses here.
  if (url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate" && url.origin === self.location.origin) {
    event.respondWith(
      (async () => {
        try {
          return await fetch(request);
        } catch {
          const alias = shellCacheAlias(url.pathname);
          const cachedPage =
            (await caches.match(request)) ||
            (await caches.match(alias)) ||
            (await caches.match("/index.html"));
          if (cachedPage) return cachedPage;
          throw new Error("offline");
        }
      })()
    );
    return;
  }

  if (isShellRequest(url)) {
    event.respondWith(networkAndUpdateShell(request));
  }
});

self.addEventListener("message", (event) => {
  if (!event.data || event.data.type !== "LC_CLEAR_PRIVATE_DATA") return;
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
      const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of clients) {
        client.postMessage({ type: "LC_PRIVATE_DATA_CLEARED" });
      }
    })()
  );
});
