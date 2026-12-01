"use strict";

const CACHE_NAME = "smartstock-shell-v3";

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

    // Never cache APIs, authentication endpoints, or server-side endpoints.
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

function createOfflinePage() {
    return new Response(
        `<!doctype html>
        <html lang="en">
        <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1">
            <title>SmartStock</title>
        </head>
        <body>
            <p>Unable to load this page. Please check your connection and try again.</p>
        </body>
        </html>`,
        {
            status: 503,
            headers: {
                "Content-Type": "text/html; charset=utf-8"
            }
        }
    );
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

    const cachePromise = caches.open(CACHE_NAME);

    // Revalidate in the background while an existing cached resource is shown.
    const networkPromise = cachePromise
        .then(async cache => {
            const response = await fetch(request);

            if (
                response &&
                response.ok &&
                response.type === "basic"
            ) {
                try {
                    await cache.put(cacheKey, response.clone());
                } catch (error) {
                    console.warn(
                        "SmartStock cache update failed:",
                        error
                    );
                }
            }

            return response;
        })
        .catch(error => {
            console.warn(
                "SmartStock network request failed:",
                error
            );

            return null;
        });

    event.waitUntil(networkPromise.then(() => undefined));

    event.respondWith((async () => {
        const cache = await cachePromise;
        const cachedResponse = await cache.match(cacheKey);

        // Existing HTML and assets are returned immediately from cache.
        if (cachedResponse) {
            return cachedResponse;
        }

        // First visit: no cache exists, so wait for the network.
        const networkResponse = await networkPromise;

        if (networkResponse) {
            return networkResponse;
        }

        if (isHtmlRequest(request, url)) {
            return createOfflinePage();
        }

        return new Response("", { status: 504 });
    })());
});
