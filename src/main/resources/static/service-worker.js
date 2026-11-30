"use strict";

const CACHE_NAME = "smartstock-shell-v1";

const PRECACHE_URLS = [
    "/index.html",
    "/login.html",
    "/forgot_password.html",
    "/change-password.html",
    "/dashboard.html",
    "/products.html",
    "/categories.html",
    "/business-partners.html",
    "/sales-orders.html",
    "/sales-returns.html",
    "/purchases.html",
    "/purchase-returns.html",
    "/stock.html",
    "/invoices.html",
    "/payments.html",
    "/outstanding.html",
    "/credits.html",
    "/credit-notes.html",
    "/refunds.html",
    "/reports.html",
    "/users.html",
    "/components/sidebar/sidebar.html",
    "/css/style.css",
    "/css/sidebar.css",
    "/js/auth.js",
    "/js/sidebar.js"
];

self.addEventListener("install", event => {
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE_NAME);

        // Install in small batches so the first visit does not create a burst
        // of requests against the Render instance.
        for (let index = 0; index < PRECACHE_URLS.length; index += 4) {
            const batch = PRECACHE_URLS.slice(index, index + 4);

            await Promise.all(batch.map(async path => {
                try {
                    const response = await fetch(path, { cache: "reload" });

                    if (response.ok && response.type === "basic") {
                        await cache.put(path, response.clone());
                    }
                } catch (error) {
                    // A single unavailable file must not prevent installation.
                    console.warn("SmartStock precache skipped:", path, error);
                }
            }));
        }

        await self.skipWaiting();
    })());
});

self.addEventListener("activate", event => {
    event.waitUntil((async () => {
        const keys = await caches.keys();

        await Promise.all(keys.map(key => {
            if (key.startsWith("smartstock-shell-") && key !== CACHE_NAME) {
                return caches.delete(key);
            }
            return Promise.resolve(false);
        }));

        await self.clients.claim();
    })());
});

function shouldHandleRequest(request, url) {
    if (request.method !== "GET" || url.origin !== self.location.origin) {
        return false;
    }

    // Never cache API responses, authentication data, or server endpoints.
    if (
        url.pathname.startsWith("/api/") ||
        url.pathname.startsWith("/actuator/") ||
        url.pathname === "/service-worker.js"
    ) {
        return false;
    }

    const isHtml = request.mode === "navigate" || url.pathname.endsWith(".html");
    const isFrontendAsset =
        url.pathname.startsWith("/css/") ||
        url.pathname.startsWith("/js/") ||
        url.pathname.startsWith("/components/") ||
        /\.(?:css|js|svg|png|jpg|jpeg|webp|ico|woff2?)$/i.test(url.pathname);

    return isHtml || isFrontendAsset;
}

self.addEventListener("fetch", event => {
    const request = event.request;
    const url = new URL(request.url);

    if (!shouldHandleRequest(request, url)) {
        return;
    }

    const cacheKey = new Request(url.origin + url.pathname + url.search, {
        method: "GET"
    });

    // Cache-first for frontend documents and assets. This avoids another
    // Render round trip every time the user moves between pages.
    event.respondWith((async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(cacheKey);

        if (cached) {
            return cached;
        }

        try {
            const response = await fetch(request);

            if (response && response.ok && response.type === "basic") {
                await cache.put(cacheKey, response.clone());
            }

            return response;
        } catch (error) {
            if (request.mode === "navigate") {
                return new Response(
                    "<!doctype html><html lang=\"en\"><meta charset=\"utf-8\"><title>SmartStock</title><body><p>Unable to load this page. Please check your connection and try again.</p></body></html>",
                    {
                        status: 503,
                        headers: { "Content-Type": "text/html; charset=utf-8" }
                    }
                );
            }

            return new Response("", { status: 504 });
        }
    })());
});
