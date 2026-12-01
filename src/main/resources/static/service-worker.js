"use strict";

/* SmartStock static cache v5.
 * HTML/CSS/JS use network-first so deployments are not hidden behind stale files.
 * Images and fonts use cache-first. Authenticated /api responses are never cached.
 */
const CACHE_NAME = "smartstock-static-v5";

self.addEventListener("install", event => {
    event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", event => {
    event.waitUntil((async () => {
        const names = await caches.keys();
        await Promise.all(names.map(name => {
            if (
                (name.startsWith("smartstock-shell-") || name.startsWith("smartstock-static-")) &&
                name !== CACHE_NAME
            ) {
                return caches.delete(name);
            }
            return Promise.resolve(false);
        }));
        await self.clients.claim();
    })());
});

function isSameOriginGet(request, url) {
    return request.method === "GET" && url.origin === self.location.origin;
}

function isExcluded(url) {
    return url.pathname.startsWith("/api/") ||
        url.pathname.startsWith("/actuator/") ||
        url.pathname === "/service-worker.js";
}

function isDocumentOrCode(request, url) {
    return request.mode === "navigate" ||
        request.destination === "document" ||
        /\.(?:html|css|js|mjs)$/i.test(url.pathname) ||
        url.pathname.startsWith("/components/");
}

function isStaticAsset(request, url) {
    return request.destination === "image" ||
        request.destination === "font" ||
        url.pathname.startsWith("/images/") ||
        url.pathname.startsWith("/assets/") ||
        /\.(?:svg|png|jpg|jpeg|webp|gif|ico|woff2?|ttf)$/i.test(url.pathname);
}

function cacheKeyFor(request, url) {
    return new Request(url.origin + url.pathname + url.search, { method: "GET" });
}

async function networkFirst(request, cache, cacheKey) {
    try {
        const response = await fetch(request);
        if (response && response.ok && response.type === "basic") {
            const cacheControl = response.headers.get("Cache-Control") || "";
            if (!/no-store/i.test(cacheControl)) {
                try { await cache.put(cacheKey, response.clone()); }
                catch (error) { console.warn("SmartStock cache write failed:", error); }
            }
            return response;
        }

        // Prefer the last known good static file during a temporary server error.
        const cached = await cache.match(cacheKey);
        return cached || response;
    } catch (error) {
        const cached = await cache.match(cacheKey);
        if (cached) return cached;
        throw error;
    }
}

async function cacheFirst(request, cache, cacheKey) {
    const cached = await cache.match(cacheKey);
    if (cached) return cached;

    const response = await fetch(request);
    if (response && response.ok && response.type === "basic") {
        try { await cache.put(cacheKey, response.clone()); }
        catch (error) { console.warn("SmartStock asset cache write failed:", error); }
    }
    return response;
}

self.addEventListener("fetch", event => {
    const request = event.request;
    const url = new URL(request.url);

    if (!isSameOriginGet(request, url) || isExcluded(url)) return;
    if (!isDocumentOrCode(request, url) && !isStaticAsset(request, url)) return;

    event.respondWith((async () => {
        const cache = await caches.open(CACHE_NAME);
        const cacheKey = cacheKeyFor(request, url);

        try {
            if (isDocumentOrCode(request, url)) {
                return await networkFirst(request, cache, cacheKey);
            }
            return await cacheFirst(request, cache, cacheKey);
        } catch (error) {
            console.warn("SmartStock resource request failed:", error);
            if (request.mode === "navigate" || request.destination === "document") {
                return new Response(
                    "<!doctype html><html><head><meta charset=\"utf-8\"><title>SmartStock Offline</title></head><body><p>SmartStock cannot reach the server. Check your connection and retry.</p></body></html>",
                    { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }
                );
            }
            return new Response("", { status: 504, headers: { "Cache-Control": "no-store" } });
        }
    })());
});
