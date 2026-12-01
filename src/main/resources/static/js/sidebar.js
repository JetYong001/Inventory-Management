"use strict";

/*
 * SmartStock persistent-shell navigation.
 *
 * The parent document owns the sidebar and keeps it mounted.
 * The selected page is rendered in a same-origin iframe using srcdoc.
 * Each page therefore gets a clean JavaScript context while the sidebar
 * remains untouched. This avoids global const/function collisions and
 * avoids rebuilding the sidebar on every navigation.
 */
(() => {
    if (window.top !== window) {
        // Embedded page: the parent owns navigation and the sidebar.
        return;
    }

    const COLLAPSE_KEY = "smartstock-sidebar-collapsed";
    const SCROLL_KEY = "smartstock-sidebar-scroll";
    const MOBILE_BREAKPOINT = 760;

    const PUBLIC_PAGES = new Set([
        "login.html",
        "forgot_password.html",
        "index.html"
    ]);

    const DEFAULT_PAGE = {
        ADMIN: "/dashboard.html",
        WAREHOUSE_STAFF: "/stock.html",
        SALES_STAFF: "/sales-orders.html",
        PURCHASE_STAFF: "/purchases.html"
    };

    const PAGE_PERMISSIONS = {
        "dashboard.html": ["ADMIN", "WAREHOUSE_STAFF", "SALES_STAFF", "PURCHASE_STAFF"],
        "users.html": ["ADMIN"],
        "reports.html": ["ADMIN"],

        "products.html": ["ADMIN", "WAREHOUSE_STAFF", "SALES_STAFF", "PURCHASE_STAFF"],
        "categories.html": ["ADMIN", "WAREHOUSE_STAFF", "SALES_STAFF", "PURCHASE_STAFF"],
        "business-partners.html": ["ADMIN", "WAREHOUSE_STAFF", "SALES_STAFF", "PURCHASE_STAFF"],

        "sales-orders.html": ["ADMIN", "SALES_STAFF"],
        "sales-returns.html": ["ADMIN", "SALES_STAFF"],

        "purchases.html": ["ADMIN", "WAREHOUSE_STAFF", "PURCHASE_STAFF"],
        "purchase-returns.html": ["ADMIN", "PURCHASE_STAFF"],

        "stock.html": ["ADMIN", "WAREHOUSE_STAFF"],

        "invoices.html": ["ADMIN", "SALES_STAFF", "PURCHASE_STAFF"],
        "payments.html": ["ADMIN", "SALES_STAFF", "PURCHASE_STAFF"],
        "outstanding.html": ["ADMIN", "SALES_STAFF", "PURCHASE_STAFF"],
        "credits.html": ["ADMIN", "SALES_STAFF", "PURCHASE_STAFF"],
        "credit-notes.html": ["ADMIN", "SALES_STAFF", "PURCHASE_STAFF"],
        "refunds.html": ["ADMIN", "SALES_STAFF", "PURCHASE_STAFF"],

        "change-password.html": ["ADMIN", "WAREHOUSE_STAFF", "SALES_STAFF", "PURCHASE_STAFF"]
    };

    const NAV_ITEMS = [
        ["Dashboard", "dashboard.html"],
        ["Products", "products.html"],
        ["Categories", "categories.html"],
        ["Business Partners", "business-partners.html"],
        ["Sales Orders", "sales-orders.html"],
        ["Sales Returns", "sales-returns.html"],
        ["Purchases", "purchases.html"],
        ["Purchase Returns", "purchase-returns.html"],
        ["Stock", "stock.html"],
        ["Invoices", "invoices.html"],
        ["Payments", "payments.html"],
        ["Outstanding", "outstanding.html"],
        ["Credits", "credits.html"],
        ["Credit Notes", "credit-notes.html"],
        ["Refunds", "refunds.html"],
        ["Reports & Analytics", "reports.html"],
        ["User Management", "users.html"]
    ];

    const EMBED_STYLE = `
        html, body {
            width: 100% !important;
            min-height: 100% !important;
            margin: 0 !important;
            overflow-x: hidden !important;
        }

        body.smartstock-embedded .app-shell {
            display: block !important;
            width: 100% !important;
            min-height: 100vh !important;
            height: auto !important;
            overflow: visible !important;
            transition: none !important;
        }

        body.smartstock-embedded .app-shell > #sidebar-container,
        body.smartstock-embedded .app-shell > .sidebar,
        body.smartstock-embedded .sidebar {
            display: none !important;
        }

        body.smartstock-embedded .app-shell > main {
            display: block !important;
            width: 100% !important;
            max-width: none !important;
            min-width: 0 !important;
            height: auto !important;
            min-height: 100vh !important;
            margin: 0 !important;
            overflow-x: hidden !important;
            overflow-y: visible !important;
            grid-column: 1 / -1 !important;
        }

        body.smartstock-embedded .menu-button,
        body.smartstock-embedded #menu-button {
            display: none !important;
        }

        body.smartstock-embedded .sidebar {
            display: none !important;
        }
    `;

    const state = {
        role: null,
        currentPath: window.location.pathname,
        initialPath: window.location.pathname,
        initialTitle: document.title,
        main: null,
        initialNodes: [],
        iframe: null,
        nav: null,
        sidebar: null,
        prefetches: new Map(),
        isNavigating: false,
        mobileMenuButton: null
    };

    function getStoredValue(key) {
        return localStorage.getItem(key) || sessionStorage.getItem(key);
    }

    function getLoggedInUser() {
        const raw = getStoredValue("user");
        if (!raw) return null;

        try {
            return JSON.parse(raw);
        } catch {
            return null;
        }
    }

    function normalizeRole(value) {
        if (value && typeof value === "object") {
            value = value.name || value.authority || value.role || "";
        }

        return String(value || "")
            .replace(/^ROLE_/i, "")
            .trim()
            .toUpperCase();
    }

    function clearAuthentication() {
        ["accessToken", "user"].forEach(key => {
            localStorage.removeItem(key);
            sessionStorage.removeItem(key);
        });
    }

    function isAllowed(page) {
        return PAGE_PERMISSIONS[page]?.includes(state.role) === true;
    }

    function getPageName(pathname) {
        return pathname.split("/").filter(Boolean).pop() || "dashboard.html";
    }

    function isAppPage(url) {
        return (
            url.origin === window.location.origin &&
            PAGE_PERMISSIONS[getPageName(url.pathname)] !== undefined
        );
    }

    function isModifiedClick(event) {
        return (
            event.defaultPrevented ||
            event.button !== 0 ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey
        );
    }

    function normalizeDestination(rawUrl) {
        const url = new URL(rawUrl, window.location.href);

        if (url.origin !== window.location.origin) return null;
        if (!/\.html$/i.test(url.pathname)) return null;

        return url;
    }

    async function fetchSidebarMarkup() {
        const response = await fetch("/components/sidebar/sidebar.html", {
            method: "GET",
            credentials: "same-origin",
            headers: { Accept: "text/html" }
        });

        if (!response.ok) {
            throw new Error(`Unable to load sidebar (${response.status}).`);
        }

        return response.text();
    }

    async function fetchPageHtml(url) {
        const key = url.pathname + url.search;

        if (state.prefetches.has(key)) {
            return state.prefetches.get(key);
        }

        const promise = (async () => {
            const response = await fetch(key, {
                method: "GET",
                credentials: "same-origin",
                headers: { Accept: "text/html" }
            });

            if (!response.ok) {
                throw new Error(`Page request failed (${response.status}): ${key}`);
            }

            const html = await response.text();
            warmPageAssets(html, url.href);
            return html;
        })();

        state.prefetches.set(key, promise);

        try {
            return await promise;
        } catch (error) {
            state.prefetches.delete(key);
            throw error;
        }
    }

    function warmPageAssets(html, pageUrl) {
        try {
            const parsed = new DOMParser().parseFromString(html, "text/html");
            const resources = new Set();

            parsed
                .querySelectorAll('link[rel="stylesheet"][href], script[src]')
                .forEach(element => {
                    const source = element.getAttribute("href")
                        || element.getAttribute("src");

                    if (!source) return;

                    const resourceUrl = new URL(source, pageUrl);

                    if (
                        resourceUrl.origin === window.location.origin &&
                        /\.(?:css|js)$/i.test(resourceUrl.pathname)
                    ) {
                        resources.add(resourceUrl.href);
                    }
                });

            // Asset warming is intentionally non-blocking.
            resources.forEach(resourceUrl => {
                fetch(resourceUrl, {
                    method: "GET",
                    credentials: "same-origin"
                }).catch(() => {});
            });
        } catch (error) {
            console.debug("SmartStock page prefetch skipped:", error);
        }
    }

    function prepareEmbeddedHtml(html) {
        const parsed = new DOMParser().parseFromString(html, "text/html");

        if (!parsed.head || !parsed.body) {
            throw new Error("The requested page has invalid HTML.");
        }

        const base = parsed.createElement("base");
        base.href = window.location.origin + "/";
        parsed.head.prepend(base);

        const embedStyle = parsed.createElement("style");
        embedStyle.setAttribute("data-smartstock-embedded", "true");
        embedStyle.textContent = EMBED_STYLE;
        parsed.head.appendChild(embedStyle);

        parsed.body.classList.add("smartstock-embedded");

        // The parent shell handles links that navigate to another SmartStock page.
        const routeBridge = parsed.createElement("script");
        routeBridge.textContent = `
            (() => {
                document.addEventListener("click", event => {
                    const anchor = event.target.closest("a[href]");
                    if (!anchor || anchor.target === "_blank" || event.defaultPrevented) {
                        return;
                    }

                    const url = new URL(anchor.href, document.baseURI);
                    if (url.origin !== location.origin || !/\\.html$/i.test(url.pathname)) {
                        return;
                    }

                    event.preventDefault();
                    parent.postMessage({
                        type: "smartstock:navigate",
                        href: url.pathname + url.search + url.hash
                    }, location.origin);
                });
            })();
        `;
        parsed.body.appendChild(routeBridge);

        return "<!DOCTYPE html>\n" + parsed.documentElement.outerHTML;
    }

    function updateActiveNavigation(pathname) {
        const page = getPageName(pathname);

        state.nav?.querySelectorAll(".side-nav__item").forEach(link => {
            const linkPage = link.getAttribute("href")?.split("/").pop();
            const active = linkPage === page;

            link.classList.toggle("is-active", active);

            if (active) {
                link.setAttribute("aria-current", "page");
            } else {
                link.removeAttribute("aria-current");
            }
        });
    }

    function updateAddressBar(url, addHistory) {
        const target = url.pathname + url.search + url.hash;

        if (addHistory) {
            history.pushState({ smartstock: true }, "", target);
        } else if (
            window.location.pathname + window.location.search + window.location.hash
            !== target
        ) {
            history.replaceState({ smartstock: true }, "", target);
        }

        state.currentPath = url.pathname;
        updateActiveNavigation(url.pathname);
    }

    function showNavigationError(error) {
        console.error("SmartStock navigation failed:", error);

        if (!state.main) return;

        const panel = document.createElement("div");
        panel.className = "smartstock-navigation-error";
        panel.innerHTML = `
            <div>
                <strong>Unable to open this page.</strong>
                <p>${escapeHtml(error.message || "Please try again.")}</p>
                <button type="button">Retry</button>
            </div>
        `;

        panel.querySelector("button").addEventListener("click", () => {
            navigate(window.location.href, false);
        });

        state.main.replaceChildren(panel);
    }

    function escapeHtml(value) {
        return String(value).replace(/[&<>"']/g, character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[character]);
    }

    function ensureFrame() {
        if (state.iframe) return state.iframe;

        const frame = document.createElement("iframe");
        frame.className = "smartstock-page-frame";
        frame.title = "SmartStock page";
        frame.setAttribute("loading", "eager");
        frame.setAttribute("referrerpolicy", "same-origin");
        frame.style.cssText = [
            "display:block",
            "width:100%",
            "height:100%",
            "min-height:100vh",
            "border:0",
            "background:#f5f6f8"
        ].join(";");

        state.iframe = frame;
        return frame;
    }

    function enablePersistentShellLayout() {
        state.main.classList.add("smartstock-spa-main");

        if (!document.getElementById("smartstock-shell-style")) {
            const style = document.createElement("style");
            style.id = "smartstock-shell-style";
            style.textContent = `
                body .app-shell > main.smartstock-spa-main {
                    padding: 0 !important;
                    margin: 0 !important;
                    height: 100vh !important;
                    min-height: 100vh !important;
                    overflow: hidden !important;
                }

                .smartstock-page-frame {
                    display: block;
                    width: 100%;
                    height: 100vh;
                    border: 0;
                    background: #f5f6f8;
                }

                .smartstock-navigation-loading,
                .smartstock-navigation-error {
                    display: grid;
                    place-items: center;
                    width: 100%;
                    min-height: 100vh;
                    padding: 24px;
                    color: #24364b;
                    background: #f5f6f8;
                    font: 500 14px/1.6 "DM Sans", Inter, "Segoe UI", sans-serif;
                    text-align: center;
                }

                .smartstock-navigation-loading .spinner {
                    width: 30px;
                    height: 30px;
                    margin: 0 auto 14px;
                    border: 3px solid #dce5ef;
                    border-top-color: #2864dc;
                    border-radius: 50%;
                    animation: smartstock-spin .8s linear infinite;
                }

                .smartstock-navigation-error button {
                    margin-top: 10px;
                    padding: 9px 16px;
                    border: 0;
                    border-radius: 7px;
                    color: #fff;
                    background: #2864dc;
                    cursor: pointer;
                }

                @keyframes smartstock-spin {
                    to { transform: rotate(360deg); }
                }

                .smartstock-mobile-menu {
                    display: none;
                }

                @media (max-width: 760px) {
                    .smartstock-mobile-menu {
                        position: fixed;
                        display: grid;
                        place-items: center;
                        top: 12px;
                        left: 12px;
                        z-index: 1101;
                        width: 40px;
                        height: 40px;
                        border: 1px solid rgba(18, 45, 75, .14);
                        border-radius: 9px;
                        color: #173b61;
                        background: rgba(255,255,255,.96);
                        box-shadow: 0 3px 12px rgba(10,35,60,.12);
                        font-size: 19px;
                        cursor: pointer;
                    }
                }
            `;
            document.head.appendChild(style);
        }
    }

    function ensureMobileMenuButton() {
        if (state.mobileMenuButton) return;

        const button = document.createElement("button");
        button.type = "button";
        button.className = "smartstock-mobile-menu";
        button.setAttribute("aria-label", "Open navigation");
        button.setAttribute("aria-controls", "sidebar");
        button.setAttribute("aria-expanded", "false");
        button.textContent = "☰";

        button.addEventListener("click", () => {
            if (!state.sidebar) return;

            const opened = state.sidebar.classList.toggle("is-open");
            button.setAttribute("aria-expanded", String(opened));
            button.setAttribute(
                "aria-label",
                opened ? "Close navigation" : "Open navigation"
            );
        });

        document.body.appendChild(button);
        state.mobileMenuButton = button;
    }

    function showInitialPage() {
        if (state.iframe) {
            state.iframe.remove();
            state.iframe = null;
        }

        state.main.classList.remove("smartstock-spa-main");
        state.main.replaceChildren(...state.initialNodes);

        if (state.mobileMenuButton) {
            state.mobileMenuButton.remove();
            state.mobileMenuButton = null;
        }

        document.title = state.initialTitle;
        state.currentPath = state.initialPath;
        updateActiveNavigation(state.initialPath);
    }

    async function navigate(rawUrl, addHistory = true) {
        const url = normalizeDestination(rawUrl);

        if (!url) {
            window.location.assign(rawUrl);
            return;
        }

        const page = getPageName(url.pathname);

        if (PUBLIC_PAGES.has(page)) {
            window.location.assign(url.href);
            return;
        }

        if (!isAllowed(page)) {
            const fallback = DEFAULT_PAGE[state.role] || "/login.html";
            window.location.assign(fallback);
            return;
        }

        if (
            url.pathname === state.initialPath &&
            !url.search &&
            !url.hash
        ) {
            if (addHistory) {
                history.pushState({ smartstock: true }, "", url.pathname);
            }
            showInitialPage();
            return;
        }

        if (addHistory) {
            updateAddressBar(url, true);
        } else {
            updateActiveNavigation(url.pathname);
            state.currentPath = url.pathname;
        }

        enablePersistentShellLayout();
        ensureMobileMenuButton();

        state.sidebar?.classList.remove("is-open");
        state.mobileMenuButton?.setAttribute("aria-expanded", "false");

        const frame = ensureFrame();

        if (!frame.isConnected) {
            const loading = document.createElement("div");
            loading.className = "smartstock-navigation-loading";
            loading.innerHTML = `
                <div>
                    <div class="spinner"></div>
                    <strong>Opening SmartStock...</strong>
                </div>
            `;
            state.main.replaceChildren(loading);
            state.main.appendChild(frame);
        }

        frame.removeAttribute("srcdoc");
        frame.srcdoc = "";

        try {
            const html = await fetchPageHtml(url);
            const embeddedHtml = prepareEmbeddedHtml(html);

            frame.srcdoc = embeddedHtml;

            // Set the title from the fetched page without replacing the outer shell.
            const parsed = new DOMParser().parseFromString(html, "text/html");
            if (parsed.title) {
                document.title = parsed.title;
            }

            updateActiveNavigation(url.pathname);
        } catch (error) {
            showNavigationError(error);
        }
    }

    function bindNavigationEvents() {
        state.nav.addEventListener("click", event => {
            const anchor = event.target.closest("a[href]");
            if (!anchor || isModifiedClick(event)) return;

            if (anchor.classList.contains("sidebar-logout")) {
                event.preventDefault();
                clearAuthentication();
                sessionStorage.removeItem(SCROLL_KEY);
                localStorage.removeItem(COLLAPSE_KEY);
                window.location.replace("/login.html");
                return;
            }

            const url = normalizeDestination(anchor.href);
            if (!url || !isAppPage(url)) return;

            event.preventDefault();
            navigate(url.href, true);
        });

        const brand = state.sidebar.querySelector(".sidebar-brand");
        brand?.addEventListener("click", event => {
            if (isModifiedClick(event)) return;

            const url = normalizeDestination(brand.href);
            if (!url || !isAppPage(url)) return;

            event.preventDefault();
            navigate(url.href, true);
        });

        state.nav.querySelectorAll(".side-nav__item").forEach(link => {
            let timer;

            const warm = () => {
                const url = normalizeDestination(link.href);
                if (!url || !isAppPage(url) || !isAllowed(getPageName(url.pathname))) {
                    return;
                }

                const key = url.pathname + url.search;
                if (state.prefetches.has(key)) return;

                timer = window.setTimeout(() => {
                    fetchPageHtml(url).catch(() => {});
                }, 35);
            };

            link.addEventListener("pointerenter", warm);
            link.addEventListener("focus", warm);
            link.addEventListener("pointerleave", () => clearTimeout(timer));
        });

        state.sidebar
            .querySelector("#sidebar-collapse-button")
            ?.addEventListener("click", () => {
                if (window.innerWidth <= MOBILE_BREAKPOINT) return;

                const collapsed = document.body.classList.toggle(
                    "sidebar-collapsed"
                );

                localStorage.setItem(COLLAPSE_KEY, String(collapsed));
            });

        const originalMenuButton = document.querySelector("#menu-button");
        originalMenuButton?.addEventListener("click", () => {
            const opened = state.sidebar.classList.toggle("is-open");
            originalMenuButton.setAttribute("aria-expanded", String(opened));
        });

        state.nav.addEventListener("scroll", () => {
            sessionStorage.setItem(SCROLL_KEY, String(state.nav.scrollTop));
        }, { passive: true });

        const savedScroll = Number(sessionStorage.getItem(SCROLL_KEY));
        if (Number.isFinite(savedScroll)) {
            requestAnimationFrame(() => {
                state.nav.scrollTop = savedScroll;
            });
        }

        window.addEventListener("resize", () => {
            if (window.innerWidth > MOBILE_BREAKPOINT) {
                state.sidebar.classList.remove("is-open");
                state.mobileMenuButton?.setAttribute("aria-expanded", "false");
            }
        });

        document.addEventListener("click", event => {
            if (window.innerWidth > MOBILE_BREAKPOINT) return;
            if (!state.sidebar.classList.contains("is-open")) return;
            if (state.sidebar.contains(event.target)) return;
            if (state.mobileMenuButton?.contains(event.target)) return;

            state.sidebar.classList.remove("is-open");
            state.mobileMenuButton?.setAttribute("aria-expanded", "false");
        });

        window.addEventListener("popstate", () => {
            const url = new URL(window.location.href);

            if (
                url.pathname === state.initialPath &&
                !url.search &&
                !url.hash
            ) {
                showInitialPage();
                return;
            }

            navigate(url.href, false);
        });

        window.addEventListener("message", event => {
            if (event.origin !== window.location.origin) return;
            if (!state.iframe || event.source !== state.iframe.contentWindow) return;
            if (event.data?.type !== "smartstock:navigate") return;

            navigate(event.data.href, true);
        });
    }

    async function initializeSidebar() {
        const sidebarContainer = document.querySelector("#sidebar-container");
        if (!sidebarContainer) return;

        const user = getLoggedInUser();
        const token = getStoredValue("accessToken");
        state.role = normalizeRole(user?.role);

        const currentPage = getPageName(window.location.pathname);

        if (PUBLIC_PAGES.has(currentPage)) return;

        if (!token || !user || !DEFAULT_PAGE[state.role]) {
            clearAuthentication();
            window.location.replace("/login.html");
            return;
        }

        if (user.mustChangePassword === true) {
            if (currentPage !== "change-password.html") {
                window.location.replace("/change-password.html");
            }
            return;
        }

        if (currentPage === "change-password.html") return;

        if (!isAllowed(currentPage)) {
            window.location.replace(DEFAULT_PAGE[state.role]);
            return;
        }

        const storedCollapsed = localStorage.getItem(COLLAPSE_KEY) === "true";
        document.body.classList.toggle("sidebar-collapsed", storedCollapsed);

        try {
            const markup = await fetchSidebarMarkup();
            sidebarContainer.outerHTML = markup.trim();

            state.sidebar = document.querySelector("#sidebar");
            state.nav = document.querySelector("#sidebar-navigation");
            state.main = document.querySelector(".app-shell > main");

            if (!state.sidebar || !state.nav || !state.main) {
                throw new Error("Required SmartStock shell elements were not found.");
            }

            state.initialPath = window.location.pathname;
            state.currentPath = state.initialPath;
            state.initialTitle = document.title;
            state.initialNodes = Array.from(state.main.childNodes);

            const existingLinks = new Map();

            state.nav.querySelectorAll(".side-nav__item").forEach(link => {
                const page = link.getAttribute("href")?.split("/").pop();
                if (page) existingLinks.set(page, link);
            });

            const fragment = document.createDocumentFragment();

            NAV_ITEMS.forEach(([label, page]) => {
                if (!isAllowed(page)) return;

                const link = existingLinks.get(page);
                if (!link) return;

                link.href = `/${page}`;
                link.title = label;
                link.hidden = false;
                fragment.appendChild(link);
            });

            state.nav.replaceChildren(fragment);

            const brand = state.sidebar.querySelector(".sidebar-brand");
            if (brand) {
                brand.href = DEFAULT_PAGE[state.role];
            }

            bindNavigationEvents();
            updateActiveNavigation(state.initialPath);
        } catch (error) {
            console.error("SmartStock sidebar initialization failed:", error);
        }
    }

    // Register the Service Worker only in the top-level shell.
    const isLocalDevelopment = [
        "localhost",
        "127.0.0.1"
    ].includes(window.location.hostname);

    if (
        "serviceWorker" in navigator &&
        window.isSecureContext &&
        !isLocalDevelopment
    ) {
        navigator.serviceWorker.register("/service-worker.js", {
            scope: "/",
            updateViaCache: "none"
        }).catch(error => {
            console.warn("SmartStock Service Worker registration failed:", error);
        });
    }

    document.addEventListener(
        "DOMContentLoaded",
        initializeSidebar,
        { once: true }
    );
})();
