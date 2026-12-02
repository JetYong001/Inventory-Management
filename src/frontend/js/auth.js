
"use strict";

(() => {
    if (window.__SMARTSTOCK_AUTH_STARTED__) {
        return;
    }

    window.__SMARTSTOCK_AUTH_STARTED__ = true;

    const BACKEND_BASE_URL = "https://smartstock.hostless.app";
    const BACKEND_ORIGIN = new URL(BACKEND_BASE_URL).origin;

    const originalFetch = window.fetch.bind(window);

    /* ========================================
       TOKEN MANAGEMENT
    ======================================== */

    function getToken() {
        return (
            localStorage.getItem("accessToken") ||
            sessionStorage.getItem("accessToken") ||
            null
        );
    }

    function clearAuth() {
        ["accessToken", "user"].forEach(key => {
            localStorage.removeItem(key);
            sessionStorage.removeItem(key);
        });
    }

    function handleUnauthorized() {
        clearAuth();

        if (window.top !== window) {
            window.parent.postMessage(
                { type: "smartstock:unauthorized" },
                window.location.origin
            );
            return;
        }

        if (!window.location.pathname.endsWith("/login.html")) {
            window.location.replace("/login.html");
        }
    }

    /* ========================================
       PUBLIC AUTH ENDPOINTS
    ======================================== */

    function isPublicAuthEndpoint(pathname) {
        return [
            "/api/auth/login",
            "/api/auth/forgot-password",
            "/api/auth/reset-password"
        ].includes(pathname);
    }

    /* ========================================
       BACKEND URL
    ======================================== */

    function resolveBackendUrl(input) {
        const originalUrl =
            input instanceof Request
                ? input.url
                : input instanceof URL
                    ? input.href
                    : String(input);

        let url;

        try {
            url = new URL(originalUrl, window.location.origin);
        } catch {
            return null;
        }

        const isFrontendApi =
            url.origin === window.location.origin &&
            url.pathname.startsWith("/api/");

        const isBackendApi =
            url.origin === BACKEND_ORIGIN &&
            url.pathname.startsWith("/api/");

        if (!isFrontendApi && !isBackendApi) {
            return null;
        }

        if (isFrontendApi) {
            return new URL(
                url.pathname + url.search,
                BACKEND_BASE_URL
            );
        }

        return url;
    }

    /* ========================================
       FETCH INTERCEPTOR
    ======================================== */

    window.fetch = async function(input, init = {}) {
        const backendUrl = resolveBackendUrl(input);

        // Leave normal frontend requests unchanged.
        if (!backendUrl) {
            return originalFetch(input, init);
        }

        const request = input instanceof Request
            ? input
            : null;

        let outgoingRequest;

        try {
            if (request) {
                outgoingRequest = new Request(
                    backendUrl.href,
                    request
                );

                if (Object.keys(init || {}).length > 0) {
                    outgoingRequest = new Request(
                        outgoingRequest,
                        init
                    );
                }
            } else {
                outgoingRequest = new Request(
                    backendUrl.href,
                    init || {}
                );
            }

        } catch (error) {
            console.error(
                "SmartStock request preparation failed:",
                error
            );

            throw error;
        }

        /* ========================================
           AUTHORIZATION HEADER
        ======================================== */

        const headers = new Headers(
            outgoingRequest.headers
        );

        const isPublicEndpoint =
            isPublicAuthEndpoint(backendUrl.pathname);

        if (isPublicEndpoint) {
            // Public endpoints NEVER receive an old JWT.
            headers.delete("Authorization");

        } else {
            const token = getToken();

            if (token) {
                // Always override any previous Authorization header.
                headers.set(
                    "Authorization",
                    `Bearer ${token}`
                );

            } else {
                headers.delete("Authorization");
            }
        }

        /* ========================================
           FINAL REQUEST
        ======================================== */

        const authenticatedRequest = new Request(
            outgoingRequest,
            {
                headers,
                mode: "cors",
                credentials: "omit"
            }
        );

        const response = await originalFetch(
            authenticatedRequest
        );

        /* ========================================
           HANDLE EXPIRED LOGIN
        ======================================== */

        if (
            response.status === 401 &&
            !isPublicEndpoint
        ) {
            handleUnauthorized();
        }

        // A 403 is a permission error, not an automatic logout.
        return response;
    };

    /* ========================================
       DEBUG HELPERS
    ======================================== */

    window.SmartStockAuth = Object.freeze({

        isAuthenticated() {
            return Boolean(getToken());
        },

        getBackendOrigin() {
            return BACKEND_ORIGIN;
        },

        getTokenRole() {
            const token = getToken();

            if (!token) {
                return null;
            }

            try {
                const payload = JSON.parse(
                    atob(
                        token.split(".")[1]
                            .replace(/-/g, "+")
                            .replace(/_/g, "/")
                            .padEnd(
                                Math.ceil(
                                    token.split(".")[1].length / 4
                                ) * 4,
                                "="
                            )
                    )
                );

                return payload.roles || [];

            } catch {
                return null;
            }
        }
    });

})();
