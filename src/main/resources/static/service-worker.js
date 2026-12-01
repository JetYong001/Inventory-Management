
"use strict";

const CACHE_NAME = "smartstock-shell-v2";

self.addEventListener("install", event => {
    event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", event => {
    event.waitUntil((async () => {
        const cacheNames = await caches.keys();

        await Promise.all(
            cacheNames.map(cacheName => {
                if (
                    cacheName.startsWith("smartstock-shell-") &&
                    cacheName !== CACHE_NAME
                ) {
                    return caches.delete(cacheName);
                }

                return Promise.resolve(false);
            })
        );

        await self.clients.claim();
    })());
});

function isCacheableRequest(request, url) {
    if (
        request.method !== "GET" ||
        url.origin !== self.location.origin
    ) {
        return false;
    }

    // Never cache API, authentication, or server-side endpoints.
    if (
        url.pathname.startsWith("/api/") ||
        url.pathname.startsWith("/actuator/") ||
        url.pathname === "/service-worker.js"
    ) {
        return false;
    }

    return (
        request.mode === "navigate" ||
        url.pathname.endsWith(".html") ||
        url.pathname.startsWith("/css/") ||
        url.pathname.startsWith("/js/") ||
        url.pathname.startsWith("/components/") ||
        /\.(?:css|js|svg|png|jpg|jpeg|webp|ico|woff2?)$/i.test(url.pathname)
    );
}

function isHtmlRequest(request, url) {
    return (
        request.mode === "navigate" ||
        url.pathname.endsWith(".html") ||
        url.pathname === "/"
    );
}

async function networkFirst(request, cache, cacheKey) {
    try {
        const response = await fetch(request);

        if (
            response &&
            response.ok &&
            response.type === "basic"
        ) {
            await cache.put(cacheKey, response.clone());
        }

        return response;

    } catch (error) {
        const cached = await cache.match(cacheKey);

        if (cached) {
            return cached;
        }

        return new Response(
            "<!doctype html><html lang=\"en\"><meta charset=\"utf-8\"><title>SmartStock</title><body><p>Unable to load this page. Please check your connection and try again.</p></body></html>",
            {
                status: 503,
                headers: {
                    "Content-Type": "text/html; charset=utf-8"
                }
            }
        );
    }
}

async function staleWhileRevalidate(request, cache, cacheKey) {
    const cached = await cache.match(cacheKey);

    const networkUpdate = fetch(request)
        .then(async response => {
            if (
                response &&
                response.ok &&
                response.type === "basic"
            ) {
                await cache.put(cacheKey, response.clone());
            }

            return response;
        })
        .catch(() => null);

    // Return cached frontend resources immediately when available.
    if (cached) {
        return cached;
    }

    const response = await networkUpdate;

    if (response) {
        return response;
    }

    return new Response("", { status: 504 });
}

self.addEventListener("fetch", event => {
    const request = event.request;
    const url = new URL(request.url);

    if (!isCacheableRequest(request, url)) {
        return;
    }

    const cacheKey = new Request(
        url.origin + url.pathname + url.search,
        { method: "GET" }
    );

    event.respondWith((async () => {
        const cache = await caches.open(CACHE_NAME);

        if (isHtmlRequest(request, url)) {
            return networkFirst(request, cache, cacheKey);
        }

        return staleWhileRevalidate(request, cache, cacheKey);
    })());
});
