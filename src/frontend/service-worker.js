"use strict";

const CACHE_NAME = "smartstock-frontend-v8";

self.addEventListener("install", event => {
    event.waitUntil(self.skipWaiting());
});


self.addEventListener("activate", event => {

    event.waitUntil((async () => {

        const keys = await caches.keys();

        await Promise.all(
            keys.map(key => {

                if (
                    key.startsWith("smartstock-frontend-") &&
                    key !== CACHE_NAME
                ) {
                    return caches.delete(key);
                }

            })
        );

        await self.clients.claim();

    })());
});


function isExcluded(url) {

    return (
        url.pathname.startsWith("/api/") ||
        url.pathname.startsWith("/actuator/") ||
        url.pathname === "/service-worker.js"
    );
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


function createCacheKey(url) {

    return new Request(
        url.origin + url.pathname + url.search
    );
}


async function updateCache(request, cacheKey) {

    const response = await fetch(request);

    if (!response.ok || response.type !== "basic") {
        return response;
    }

    const cacheControl =
        response.headers.get("Cache-Control") || "";

    if (/no-store/i.test(cacheControl)) {
        return response;
    }

    if (response.redirected) {

        const finalUrl = new URL(response.url);

        if (finalUrl.pathname.endsWith("/login.html")) {
            return response;
        }
    }

    const cache = await caches.open(CACHE_NAME);

    await cache.put(
        cacheKey,
        response.clone()
    );

    return response;
}


self.addEventListener("fetch", event => {

    const request = event.request;

    if (request.method !== "GET") return;

    const url = new URL(request.url);

    if (url.origin !== self.location.origin) return;

    if (isExcluded(url)) return;

    if (!isCacheableFrontend(request, url)) return;


    const cacheKey = createCacheKey(url);

    const updatePromise = updateCache(
        request,
        cacheKey
    );


    event.waitUntil(
        updatePromise.catch(error => {

            console.debug(
                "SmartStock cache refresh failed:",
                error
            );

        })
    );


    event.respondWith(
        (async () => {

            const cache = await caches.open(CACHE_NAME);

            const cached = await cache.match(cacheKey);

            if (cached) {
                return cached;
            }


            try {

                return await updatePromise;

            } catch (error) {

                if (
                    request.mode === "navigate" ||
                    request.destination === "document"
                ) {

                    return new Response(
                        "SmartStock is currently unavailable. Please retry.",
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

        })()
    );
});