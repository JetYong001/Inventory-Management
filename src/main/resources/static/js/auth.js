
"use strict";

(() => {
    if (window.__SMARTSTOCK_AUTH_STARTED__) return;
    window.__SMARTSTOCK_AUTH_STARTED__ = true;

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
            window.parent.postMessage({
                type: "smartstock:unauthorized"
            }, window.location.origin);
            return;
        }

        clearAuth();

        if (!window.location.pathname.endsWith("/login.html")) {
            window.location.replace("/login.html");
        }
    }

    window.fetch = async function (input, init = {}) {
        const requestUrl = input instanceof Request
            ? input.url
            : input;

        let url;

        try {
            url = new URL(requestUrl, window.location.origin);
        } catch {
            return originalFetch(input, init);
        }

        const isApi = url.origin === window.location.origin
            && url.pathname.startsWith("/api/");

        const isAuthEndpoint = url.pathname.startsWith("/api/auth/");

        if (!isApi || isAuthEndpoint) {
            return originalFetch(input, init);
        }

        const headers = new Headers(
            input instanceof Request ? input.headers : undefined
        );

        new Headers(init.headers || {}).forEach((value, key) => {
            headers.set(key, value);
        });

        const token = getToken();

        if (token && !headers.has("Authorization")) {
            headers.set("Authorization", "Bearer " + token);
        }

        const response = await originalFetch(input, {
            ...init,
            headers
        });

        if (response.status === 401) {
            handleUnauthorized();
        }

        return response;
    };
})();
