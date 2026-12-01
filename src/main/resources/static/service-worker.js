"use strict";

/*
 * SmartStock shell cache v4.
 *
 * Cache-first for same-origin HTML/CSS/JS/components/images.
 * API calls are never cached by the Service Worker.
 *
 * Deploy a new cache version when frontend files change.
 */
const CACHE_NAME = "smartstock-shell-v4";

self.addEventListener("install", event => {
    event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", event => {
    event.waitUntil((async () => {
        const names = await caches.keys();

        await Promise.all(
            names.map(name => {
                if (
                    name.startsWith("smartstock-shell-") &&
                    name !== CACHE_NAME
                ) {
                    return caches.delete(name);
                }

                return Promise.resolve(false);
            })
        );

        await self.clients.claim();
    })());
});

function shouldCache(request, url) {
    if (request.method !== "GET") return false;
    if (url.origin !== self.location.origin) return false;

    if (
        url.pathname.startsWith("/api/") ||
        url.pathname.startsWith("/actuator/") ||
        url.pathname === "/service-worker.js"
    ) {
        return false;
    }

    return (
        request.mode === "navigate" ||
        request.destination === "document" ||
        url.pathname.endsWith(".html") ||
        url.pathname.startsWith("/css/") ||
        url.pathname.startsWith("/js/") ||
        url.pathname.startsWith("/components/") ||
        url.pathname.startsWith("/images/") ||
        url.pathname.startsWith("/assets/") ||
        /\.(?:css|js|mjs|svg|png|jpg|jpeg|webp|ico|woff2?|ttf)$/i.test(
            url.pathname
        )
    );
}

function isDocument(request, url) {
    return (
        request.mode === "navigate" ||
        request.destination === "document" ||
        url.pathname.endsWith(".html") ||
        url.pathname === "/"
    );
}

function offlineResponse() {
    return new Response(
        `<!doctype html>
        <html lang="en">
        <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1">
            <title>SmartStock Offline</title>
        </head>
        <body>
            <p>SmartStock cannot reach the server. Check your connection and retry.</p>
        </body>
        </html>`,
        {
            status: 503,
            headers: {
                "Content-Type": "text/html; charset=utf-8",
                "Cache-Control": "no-store"
            }
        }
    );
}

self.addEventListener("fetch", event => {
    const request = event.request;
    const url = new URL(request.url);

    if (!shouldCache(request, url)) {
        return;
    }

    const cacheKey = new Request(
        url.origin + url.pathname + url.search,
        { method: "GET" }
    );

    event.respondWith((async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(cacheKey);

        // No network request is started when the resource is already cached.
        if (cached) {
            return cached;
        }

        // First visit only: fetch from Render and store a successful response.
        try {
            const response = await fetch(request);

            if (
                response &&
                response.ok &&
                response.type === "basic"
            ) {
                try {
                    await cache.put(cacheKey, response.clone());
                } catch (error) {
                    console.warn("SmartStock cache write failed:", error);
                }
            }

            return response;
        } catch (error) {
            if (isDocument(request, url)) {
                return offlineResponse();
            }

            return new Response("", {
                status: 504,
                headers: { "Cache-Control": "no-store" }
            });
        }
    })());
});
