
"use strict";

(() => {
    const originalFetch = window.fetch.bind(window);

    function getAccessToken() {
        return localStorage.getItem("accessToken")
            || sessionStorage.getItem("accessToken");
    }

    function clearAuthentication() {
        localStorage.removeItem("accessToken");
        localStorage.removeItem("user");

        sessionStorage.removeItem("accessToken");
        sessionStorage.removeItem("user");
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

        const isSameOrigin = url.origin === window.location.origin;
        const isApiRequest = isSameOrigin
            && url.pathname.startsWith("/api/");

        const isAuthRequest = url.pathname.startsWith("/api/auth/");

        if (!isApiRequest || isAuthRequest) {
            return originalFetch(input, init);
        }

        const headers = new Headers(
            input instanceof Request ? input.headers : undefined
        );

        new Headers(init.headers || {}).forEach((value, key) => {
            headers.set(key, value);
        });

        const token = getAccessToken();

        if (token && !headers.has("Authorization")) {
            headers.set("Authorization", `Bearer ${token}`);
        }

        const response = await originalFetch(input, {
            ...init,
            headers
        });

        if (response.status === 401) {
            clearAuthentication();

            if (!window.location.pathname.endsWith("/login.html")) {
                window.location.replace("/login.html");
            }
        }

        return response;
    };
})();
