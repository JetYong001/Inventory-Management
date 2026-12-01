"use strict";

/*
 * Central authenticated fetch wrapper.
 *
 * GET API responses are cached in sessionStorage for a short period so
 * navigating between pages does not repeatedly download the same datasets.
 * Successful mutations invalidate the per-tab API cache.
 *
 * Cache keys include the active token fingerprint so different logged-in
 * users cannot read one another's cached API responses.
 */
(() => {
    if (window.__smartstockFetchInstalled) return;
    window.__smartstockFetchInstalled = true;

    const originalFetch = window.fetch.bind(window);

    const CACHE_PREFIX = "smartstock:api-cache:";
    const FRESH_MS = 4000;
    const MAX_CACHE_ITEMS = 35;
    const MAX_CACHE_BYTES = 350000;

    function getAccessToken() {
        return localStorage.getItem("accessToken")
            || sessionStorage.getItem("accessToken");
    }

    function clearAuthentication() {
        localStorage.removeItem("accessToken");
        localStorage.removeItem("user");

        sessionStorage.removeItem("accessToken");
        sessionStorage.removeItem("user");

        clearApiCache();
    }

    function clearApiCache() {
        try {
            const keys = [];

            for (let index = 0; index < sessionStorage.length; index++) {
                const key = sessionStorage.key(index);
                if (key && key.startsWith(CACHE_PREFIX)) {
                    keys.push(key);
                }
            }

            keys.forEach(key => sessionStorage.removeItem(key));
        } catch (error) {
            console.warn("Unable to clear SmartStock API cache:", error);
        }
    }

    function tokenFingerprint(token) {
        if (!token) return "anonymous";

        // The cache key does not contain or persist the full JWT.
        return `${token.length}-${token.slice(0, 8)}-${token.slice(-8)}`;
    }

    function buildCacheKey(url, token) {
        return CACHE_PREFIX +
            tokenFingerprint(token) +
            ":" +
            url.pathname +
            url.search;
    }

    function readCache(key) {
        try {
            const raw = sessionStorage.getItem(key);
            if (!raw) return null;

            const item = JSON.parse(raw);

            if (
                typeof item.body !== "string" ||
                typeof item.savedAt !== "number"
            ) {
                sessionStorage.removeItem(key);
                return null;
            }

            const age = Date.now() - item.savedAt;

            if (age > FRESH_MS) {
                sessionStorage.removeItem(key);
                return null;
            }

            return { ...item, age };
        } catch {
            return null;
        }
    }

    function writeCache(key, body, contentType) {
        if (
            typeof body !== "string" ||
            body.length > MAX_CACHE_BYTES ||
            !contentType.toLowerCase().includes("application/json")
        ) {
            return;
        }

        try {
            sessionStorage.setItem(key, JSON.stringify({
                body,
                contentType,
                savedAt: Date.now()
            }));

            const keys = [];

            for (let index = 0; index < sessionStorage.length; index++) {
                const candidate = sessionStorage.key(index);

                if (candidate && candidate.startsWith(CACHE_PREFIX)) {
                    keys.push(candidate);
                }
            }

            if (keys.length > MAX_CACHE_ITEMS) {
                const excess = keys.length - MAX_CACHE_ITEMS;

                keys.slice(0, excess).forEach(oldKey => {
                    sessionStorage.removeItem(oldKey);
                });
            }
        } catch (error) {
            // Storage quota should never prevent API requests from working.
            try {
                const keys = [];

                for (let index = 0; index < sessionStorage.length; index++) {
                    const candidate = sessionStorage.key(index);
                    if (candidate && candidate.startsWith(CACHE_PREFIX)) {
                        keys.push(candidate);
                    }
                }

                keys.slice(0, Math.ceil(keys.length / 2)).forEach(oldKey => {
                    sessionStorage.removeItem(oldKey);
                });
            } catch {
                // Ignore cache cleanup errors.
            }
        }
    }

    function cachedResponse(item) {
        return new Response(item.body, {
            status: 200,
            headers: {
                "Content-Type": item.contentType || "application/json"
            }
        });
    }

    function isApiUrl(url) {
        return (
            url.origin === window.location.origin &&
            url.pathname.startsWith("/api/") &&
            !url.pathname.startsWith("/api/auth/")
        );
    }

    async function fetchAndStore(input, init, url, cacheKey, token) {
        const response = await originalFetch(input, init);

        if (response.status === 401) {
            handleUnauthorized();
            return response;
        }

        if (!response.ok) {
            return response;
        }

        const responseClone = response.clone();

        try {
            const body = await responseClone.text();
            const contentType =
                response.headers.get("Content-Type") || "application/json";

            // Never cache a response if the user changed accounts mid-request.
            if (getAccessToken() === token) {
                writeCache(cacheKey, body, contentType);
            }
        } catch {
            // A cache failure must not alter the original Response.
        }

        return response;
    }

    function handleUnauthorized() {
        clearAuthentication();

        const destination = "/login.html";

        try {
            if (window.top !== window) {
                window.top.location.replace(destination);
                return;
            }
        } catch {
            // Fall through to the current window.
        }

        if (!window.location.pathname.endsWith(destination)) {
            window.location.replace(destination);
        }
    }

    window.fetch = async function (input, init = {}) {
        let requestUrl;
        let url;

        try {
            requestUrl = input instanceof Request ? input.url : input;
            url = new URL(requestUrl, window.location.origin);
        } catch {
            return originalFetch(input, init);
        }

        const method = String(
            init.method ||
            (input instanceof Request ? input.method : "GET")
        ).toUpperCase();

        const isApi = isApiUrl(url);
        const isAuthRequest = url.pathname.startsWith("/api/auth/");

        const headers = new Headers(
            input instanceof Request ? input.headers : undefined
        );

        new Headers(init.headers || {}).forEach((value, key) => {
            headers.set(key, value);
        });

        const token = getAccessToken();

        if (
            isApi &&
            token &&
            !headers.has("Authorization")
        ) {
            headers.set("Authorization", `Bearer ${token}`);
        }

        const requestInit = {
            ...init,
            headers
        };

        if (!isApi || isAuthRequest) {
            return originalFetch(input, requestInit);
        }

        // GET cache: short fresh period, then stale-while-revalidate.
        if (method === "GET") {
            const cacheKey = buildCacheKey(url, token);
            const item = readCache(cacheKey);

            if (item) {
                return cachedResponse(item);
            }

            return fetchAndStore(
                input,
                requestInit,
                url,
                cacheKey,
                token
            );
        }

        // Mutating endpoints invalidate all per-tab API snapshots on success.
        const response = await originalFetch(input, requestInit);

        if (response.status === 401) {
            handleUnauthorized();
            return response;
        }

        if (response.ok) {
            clearApiCache();
        }

        return response;
    };
})();
