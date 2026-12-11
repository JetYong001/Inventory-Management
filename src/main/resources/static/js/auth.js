
"use strict";

(() => {
    if (window.__SMARTSTOCK_AUTH_STARTED__) {
        return;
    }

    window.__SMARTSTOCK_AUTH_STARTED__ = true;

   let BACKEND_BASE_URL;
    if (
        window.location.hostname === "localhost" ||
        window.location.hostname === "127.0.0.1"
    ) {
        // Localhost → Local Spring Boot + Local MySQL
        BACKEND_BASE_URL = "http://localhost:8080";
    } else {
        // Online → Hostless Backend + TiDB Cloud
        BACKEND_BASE_URL = "https://smartstockweb.hostless.app";
    }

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
       PUBLIC ENDPOINTS
    ======================================== */

    function isPublicAuthEndpoint(pathname) {
        return [
            "/api/auth/login",
            "/api/auth/forgot-password",
            "/api/auth/reset-password"
        ].includes(pathname);
    }

    /* ========================================
       RESOLVE BACKEND URL
    ======================================== */

    function resolveBackendUrl(input) {
        let originalUrl;

        if (input instanceof Request) {
            originalUrl = input.url;
        } else if (input instanceof URL) {
            originalUrl = input.href;
        } else {
            originalUrl = String(input);
        }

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

        if (!backendUrl) {
            return originalFetch(input, init);
        }

        const isPublicEndpoint =
            isPublicAuthEndpoint(backendUrl.pathname);

        let request;

        try {
            if (input instanceof Request) {
                request = new Request(
                    backendUrl.href,
                    input
                );

                if (init && Object.keys(init).length > 0) {
                    request = new Request(request, init);
                }
            } else {
                request = new Request(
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
           SET AUTHORIZATION HEADER
        ======================================== */

        const headers = new Headers(request.headers);

        if (isPublicEndpoint) {
            headers.delete("Authorization");
        } else {
            const token = getToken();

            if (token) {
                headers.set(
                    "Authorization",
                    `Bearer ${token}`
                );
            } else {
                headers.delete("Authorization");
            }
        }

        const authenticatedRequest = new Request(
            request,
            {
                headers,
                mode: "cors",
                credentials: "omit"
            }
        );

        /* ========================================
           SEND REQUEST
        ======================================== */

        const response = await originalFetch(
            authenticatedRequest
        );

        /* ========================================
           HANDLE UNAUTHORIZED
        ======================================== */

        if (
            response.status === 401 &&
            !isPublicEndpoint
        ) {
            handleUnauthorized();
        }

        if (response.status === 403) {
            console.error(
                "SmartStock permission denied:",
                authenticatedRequest.method,
                backendUrl.pathname
            );
        }

        return response;
    };

    /* ========================================
       GLOBAL AUTH HELPER
    ======================================== */

    window.SmartStockAuth = Object.freeze({

        isAuthenticated() {
            return Boolean(getToken());
        },

        getToken() {
            return getToken();
        },

        getBackendOrigin() {
            return BACKEND_ORIGIN;
        },

        getTokenRole() {
            const token = getToken();

            if (!token) {
                return [];
            }

            try {
                const payloadPart = token.split(".")[1];

                const decoded = atob(
                    payloadPart
                        .replace(/-/g, "+")
                        .replace(/_/g, "/")
                        .padEnd(
                            Math.ceil(payloadPart.length / 4) * 4,
                            "="
                        )
                );

                const payload = JSON.parse(decoded);

                return payload.roles || [];

            } catch (error) {
                console.error(
                    "Unable to read JWT roles:",
                    error
                );

                return [];
            }
        },

        logout() {
            clearAuth();
            window.location.replace("/login.html");
        }
    });

    console.info("SmartStock authentication initialized.");

})();
