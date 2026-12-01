
"use strict";

/*
 * SmartStock Static Cache v6
 *
 * Strategy:
 * - Cache First + Background Revalidation.
 * - HTML, CSS and JavaScript return cached files immediately.
 * - Images, icons and fonts use the same cache strategy.
 * - API responses are NEVER cached.
 * - Authentication is NEVER cached.
 */

const CACHE_NAME = "smartstock-static-v6";

/* =========================================================
   INSTALL
========================================================= */

self.addEventListener("install", event => {
    event.waitUntil(
        self.skipWaiting()
    );
});

/* =========================================================
   ACTIVATE
========================================================= */

self.addEventListener("activate", event => {
    event.waitUntil(
        (async () => {
            const cacheNames = await caches.keys();

            await Promise.all(
                cacheNames.map(async name => {
                    const isOldSmartStockCache =
                        name.startsWith("smartstock-static-") ||
                        name.startsWith("smartstock-shell-");

                    if (
                        isOldSmartStockCache &&
                        name !== CACHE_NAME
                    ) {
                        await caches.delete(name);
                    }
                })
            );

            await self.clients.claim();
        })()
    );
});

/* =========================================================
   REQUEST FILTERS
========================================================= */

function isSameOriginGet(request, url) {
    return (
        request.method === "GET" &&
        url.origin === self.location.origin
    );
}

function isExcluded(url) {
    return (
        url.pathname.startsWith("/api/") ||
        url.pathname.startsWith("/actuator/") ||
        url.pathname === "/service-worker.js"
    );
}

function isDocumentOrCode(request, url) {
    return (
        request.mode === "navigate" ||
        request.destination === "document" ||
        /\.(?:html|css|js|mjs)$/i.test(url.pathname) ||
        url.pathname.startsWith("/components/")
    );
}

function isStaticAsset(request, url) {
    return (
        request.destination === "image" ||
        request.destination === "font" ||

        url.pathname.startsWith("/images/") ||
        url.pathname.startsWith("/assets/") ||

        /\.(?:svg|png|jpg|jpeg|webp|gif|ico|woff2?|ttf|otf)$/i
            .test(url.pathname)
    );
}

/* =========================================================
   CACHE KEY
========================================================= */

function createCacheKey(url) {
    return new Request(
        url.origin + url.pathname + url.search,
        {
            method: "GET"
        }
    );
}

/* =========================================================
   RESPONSE VALIDATION
========================================================= */

function canCacheResponse(response) {
    if (!response) return false;
    if (!response.ok) return false;

    if (response.type !== "basic") {
        return false;
    }

    const cacheControl =
        response.headers.get("Cache-Control") || "";

    if (/no-store/i.test(cacheControl)) {
        return false;
    }

    /*
     * Do not save redirected login pages as application pages.
     */
    if (response.redirected) {
        try {
            const finalUrl = new URL(response.url);

            if (
                finalUrl.pathname.endsWith("/login.html")
            ) {
                return false;
            }

        } catch {
            return false;
        }
    }

    return true;
}

/* =========================================================
   BACKGROUND NETWORK UPDATE
========================================================= */

async function updateCache(request, cacheKey) {
    const cache = await caches.open(CACHE_NAME);

    const response = await fetch(request);

    if (canCacheResponse(response)) {
        try {
            await cache.put(
                cacheKey,
                response.clone()
            );
        } catch (error) {
            console.warn(
                "SmartStock cache write failed:",
                error
            );
        }
    }

    return response;
}

/* =========================================================
   OFFLINE FALLBACK
========================================================= */

function createOfflinePage() {
    return new Response(
        `<!doctype html>
        <html lang="en">
        <head>
            <meta charset="utf-8">
            <meta name="viewport"
                  content="width=device-width, initial-scale=1">

            <title>SmartStock</title>

            <style>
                body {
                    margin: 0;
                    min-height: 100vh;
                    display: grid;
                    place-items: center;
                    background: #f5f6f8;
                    color: #24364b;
                    font-family: Arial, sans-serif;
                }

                main {
                    max-width: 420px;
                    padding: 30px;
                    text-align: center;
                }

                button {
                    padding: 10px 20px;
                    border: 0;
                    border-radius: 7px;
                    color: white;
                    background: #2864dc;
                    cursor: pointer;
                }
            </style>
        </head>

        <body>
            <main>
                <h2>SmartStock is unavailable</h2>

                <p>
                    Please check your internet connection
                    and try again.
                </p>

                <button onclick="location.reload()">
                    Retry
                </button>
            </main>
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

/* =========================================================
   FETCH HANDLER
========================================================= */

self.addEventListener("fetch", event => {
    const request = event.request;

    let url;

    try {
        url = new URL(request.url);
    } catch {
        return;
    }

    /*
     * Only same-origin GET requests.
     */
    if (!isSameOriginGet(request, url)) {
        return;
    }

    /*
     * Never cache APIs or authentication.
     */
    if (isExcluded(url)) {
        return;
    }

    /*
     * Ignore resources that are not static application files.
     */
    const isStaticResource =
        isDocumentOrCode(request, url) ||
        isStaticAsset(request, url);

    if (!isStaticResource) {
        return;
    }

    const cacheKey = createCacheKey(url);

    /*
     * Start refreshing the resource immediately.
     * This task does not block a cached response.
     */
    const refreshPromise = updateCache(
        request,
        cacheKey
    );

    event.waitUntil(
        refreshPromise
            .then(() => undefined)
            .catch(error => {
                console.warn(
                    "SmartStock background refresh failed:",
                    error
                );
            })
    );

    /*
     * Return cached content first.
     * Only the first uncached visit has to wait for the network.
     */
    event.respondWith(
        (async () => {
            const cache = await caches.open(CACHE_NAME);

            const cachedResponse =
                await cache.match(cacheKey);

            if (cachedResponse) {
                return cachedResponse;
            }

            try {
                const networkResponse =
                    await refreshPromise;

                if (networkResponse) {
                    return networkResponse;
                }

            } catch (error) {
                console.warn(
                    "SmartStock network request failed:",
                    error
                );
            }

            if (
                request.mode === "navigate" ||
                request.destination === "document"
            ) {
                return createOfflinePage();
            }

            return new Response("", {
                status: 504,
                headers: {
                    "Cache-Control": "no-store"
                }
            });
        })()
    );
});
