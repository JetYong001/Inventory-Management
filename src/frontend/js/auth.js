
"use strict";

(() => {
    if (window.__SMARTSTOCK_AUTH_STARTED__) return;

    window.__SMARTSTOCK_AUTH_STARTED__ = true;

    const BACKEND_BASE_URL = "https://smartstock.hostless.app";
    const BACKEND_ORIGIN = new URL(BACKEND_BASE_URL).origin;

    const originalFetch = window.fetch.bind(window);

    function getToken() {
        return localStorage.getItem("accessToken")
            || sessionStorage.getItem("accessToken");
    }

    function clearAuth() {
        ["accessToken", "user"].forEach(key => {
            localStorage.removeItem(key);
            sessionStorage.removeItem(key);
        });
    }

    function handleUnauthorized() {
        if (window.top !== window) {
            window.parent.postMessage(
                { type: "smartstock:unauthorized" },
                window.location.origin
            );
            return;
        }

        clearAuth();

        if (!window.location.pathname.endsWith("/login.html")) {
            window.location.replace("/login.html");
        }
    }

    function isPublicAuthEndpoint(pathname) {
        return [
            "/api/auth/login",
            "/api/auth/forgot-password",
            "/api/auth/reset-password"
        ].includes(pathname);
    }

    window.fetch = async function(input, init = {}) {
        const request = input instanceof Request ? input : null;

        const originalUrl = request
            ? request.url
            : String(input);

        let url;

        try {
            url = new URL(originalUrl, window.location.origin);
        } catch {
            return originalFetch(input, init);
        }

        const isFrontendApi =
            url.origin === window.location.origin &&
            url.pathname.startsWith("/api/");

        const isBackendApi =
            url.origin === BACKEND_ORIGIN &&
            url.pathname.startsWith("/api/");

        if (!isFrontendApi && !isBackendApi) {
            return originalFetch(input, init);
        }

        const targetUrl = isFrontendApi
            ? new URL(url.pathname + url.search, BACKEND_BASE_URL)
            : url;

        const isPublicEndpoint =
            isPublicAuthEndpoint(targetUrl.pathname);

        const headers = new Headers(
            request ? request.headers : undefined
        );

        new Headers(init.headers || {}).forEach((value, key) => {
            headers.set(key, value);
        });

        // Public authentication endpoints must not receive an old JWT.
        if (isPublicEndpoint) {
            headers.delete("Authorization");
        } else {
            const token = getToken();

            if (token && !headers.has("Authorization")) {
                headers.set("Authorization", `Bearer ${token}`);
            }
        }

        const fetchInput = request
            ? new Request(targetUrl.href, request)
            : targetUrl.href;

        const response = await originalFetch(fetchInput, {
            ...init,
            headers
        });

        // Only protected API requests trigger automatic logout.
        if (
            response.status === 401 &&
            !isPublicEndpoint
        ) {
            handleUnauthorized();
        }

        return response;
    };
})();
