
"use strict";

const CACHE_NAME = "smartstock-frontend-v9";


/* ========================================
   INSTALL
======================================== */

self.addEventListener("install", event => {

    event.waitUntil(
        self.skipWaiting()
    );

});


/* ========================================
   ACTIVATE
======================================== */

self.addEventListener("activate", event => {

    event.waitUntil((async () => {

        const cacheNames = await caches.keys();

        await Promise.all(
            cacheNames.map(cacheName => {

                if (
                    cacheName.startsWith("smartstock-frontend-") &&
                    cacheName !== CACHE_NAME
                ) {
                    return caches.delete(cacheName);
                }

                return Promise.resolve();
            })
        );

        await self.clients.claim();

    })());

});


/* ========================================
   REQUEST FILTER
======================================== */

function isExcluded(url) {

    return (
        url.pathname.startsWith("/api/") ||
        url.pathname.startsWith("/actuator/") ||
        url.pathname === "/service-worker.js"
    );

}


function isAuthScript(url) {

    return url.pathname === "/js/auth.js";

}


function isCacheableFrontend(request, url) {

    if (
        request.mode === "navigate" ||
        request.destination === "document"
    ) {
        return true;
    }

    return (
        /\.(?:html|css|js|mjs|svg|png|jpg|jpeg|webp|gif|ico|woff2?|ttf|otf)$/i
            .test(url.pathname) ||
        url.pathname.startsWith("/components/") ||
        url.pathname.startsWith("/images/") ||
        url.pathname.startsWith("/assets/")
    );

}


/* ========================================
   CACHE RESPONSE
======================================== */

async function saveToCache(cache, cacheKey, response) {

    if (!response.ok || response.type !== "basic") {
        return;
    }

    const cacheControl =
        response.headers.get("Cache-Control") || "";

    if (
        /no-store|private/i.test(cacheControl)
    ) {
        return;
    }

    try {
        await cache.put(
            cacheKey,
            response.clone()
        );

    } catch (error) {
        console.warn(
            "SmartStock cache update failed:",
            error
        );
    }

}


/* ========================================
   NETWORK FIRST
======================================== */

async function networkFirst(request, cacheKey) {

    const cache = await caches.open(CACHE_NAME);

    try {

        const freshRequest = new Request(
            request,
            {
                cache: "no-cache"
            }
        );

        const response = await fetch(freshRequest);

        await saveToCache(
            cache,
            cacheKey,
            response
        );

        return response;

    } catch (error) {

        const cachedResponse = await cache.match(cacheKey);

        if (cachedResponse) {
            return cachedResponse;
        }

        if (
            request.mode === "navigate" ||
            request.destination === "document"
        ) {

            return new Response(
                "SmartStock is currently unavailable. Please check your connection and retry.",
                {
                    status: 503,
                    headers: {
                        "Content-Type": "text/plain; charset=utf-8",
                        "Cache-Control": "no-store"
                    }
                }
            );
        }

        return new Response("", {
            status: 504
        });

    }

}


/* ========================================
   FETCH
======================================== */

self.addEventListener("fetch", event => {

    const request = event.request;

    // Never intercept POST, PUT, PATCH or DELETE.
    if (request.method !== "GET") {
        return;
    }

    const url = new URL(request.url);

    // Only handle same-origin frontend requests.
    if (url.origin !== self.location.origin) {
        return;
    }

    /* ========================================
       AUTH SCRIPT: ALWAYS NETWORK
    ======================================== */

    if (isAuthScript(url)) {

        event.respondWith(
            fetch(
                new Request(request, {
                    cache: "no-store"
                })
            )
        );

        return;
    }

    /* ========================================
       API AND SERVICE WORKER EXCLUSION
    ======================================== */

    if (isExcluded(url)) {
        return;
    }

    if (!isCacheableFrontend(request, url)) {
        return;
    }

    /* ========================================
       NETWORK FIRST FOR FRONTEND ASSETS
    ======================================== */

    const cacheKey = new Request(
        url.origin + url.pathname + url.search
    );

    event.respondWith(
        networkFirst(
            request,
            cacheKey
        )
    );

});
