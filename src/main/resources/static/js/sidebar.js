
"use strict";

(() => {
    // Only the outer document controls the persistent sidebar.
    if (window.top !== window) return;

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
        "dashboard.html": [
            "ADMIN", "WAREHOUSE_STAFF", "SALES_STAFF", "PURCHASE_STAFF"
        ],
        "users.html": ["ADMIN"],
        "reports.html": ["ADMIN"],

        "products.html": [
            "ADMIN", "WAREHOUSE_STAFF", "SALES_STAFF", "PURCHASE_STAFF"
        ],
        "categories.html": [
            "ADMIN", "WAREHOUSE_STAFF", "SALES_STAFF", "PURCHASE_STAFF"
        ],
        "business-partners.html": [
            "ADMIN", "WAREHOUSE_STAFF", "SALES_STAFF", "PURCHASE_STAFF"
        ],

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

        "change-password.html": [
            "ADMIN", "WAREHOUSE_STAFF", "SALES_STAFF", "PURCHASE_STAFF"
        ]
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
    `;

    const state = {
        role: null,

        initialPath: window.location.pathname,
        initialRouteKey: "",
        initialTitle: document.title,
        initialMainDisplay: "",

        currentPath: window.location.pathname,
        activeViewKey: null,

        main: null,
        sidebar: null,
        nav: null,

        frameContainer: null,

        // Each page gets its own iframe.
        // A visited page is never recreated during this tab session.
        views: new Map(),

        // Cache HTML fetches and prefetch requests.
        prefetches: new Map(),

        mobileMenuButton: null
    };

    /* =========================================================
       BASIC HELPERS
    ========================================================= */

    function getStoredValue(key) {
        return localStorage.getItem(key)
            || sessionStorage.getItem(key);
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
            value = value.name
                || value.authority
                || value.role
                || "";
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

    function getPageName(pathname) {
        return pathname.split("/").filter(Boolean).pop()
            || "dashboard.html";
    }

    function routeKey(url) {
        return url.pathname + url.search;
    }

    function isAllowed(page) {
        return PAGE_PERMISSIONS[page]?.includes(state.role) === true;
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
        try {
            const url = new URL(rawUrl, window.location.href);

            if (url.origin !== window.location.origin) return null;
            if (!/\.html$/i.test(url.pathname)) return null;

            return url;
        } catch {
            return null;
        }
    }

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[character]);
    }

    /* =========================================================
       SIDEBAR
    ========================================================= */

    async function fetchSidebarMarkup() {
        const response = await fetch(
            "/components/sidebar/sidebar.html",
            {
                method: "GET",
                credentials: "same-origin",
                headers: {
                    Accept: "text/html"
                }
            }
        );

        if (!response.ok) {
            throw new Error(
                `Unable to load sidebar (${response.status}).`
            );
        }

        return response.text();
    }

    function updateActiveNavigation(pathname) {
        const page = getPageName(pathname);

        state.nav?.querySelectorAll(".side-nav__item")
            .forEach(link => {
                const linkPage = link.getAttribute("href")
                    ?.split("/")
                    .pop();

                const active = linkPage === page;

                link.classList.toggle("is-active", active);

                if (active) {
                    link.setAttribute("aria-current", "page");
                } else {
                    link.removeAttribute("aria-current");
                }
            });
    }

    function closeMobileSidebar() {
        state.sidebar?.classList.remove("is-open");

        state.mobileMenuButton?.setAttribute(
            "aria-expanded",
            "false"
        );

        state.mobileMenuButton?.setAttribute(
            "aria-label",
            "Open navigation"
        );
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

            button.setAttribute(
                "aria-expanded",
                String(opened)
            );

            button.setAttribute(
                "aria-label",
                opened ? "Close navigation" : "Open navigation"
            );
        });

        document.body.appendChild(button);

        state.mobileMenuButton = button;
    }

    /* =========================================================
       PARENT APP SHELL
    ========================================================= */

    function ensureParentStyles() {
        if (document.getElementById("smartstock-spa-styles")) {
            return;
        }

        const style = document.createElement("style");

        style.id = "smartstock-spa-styles";

        style.textContent = `
            .smartstock-frame-container {
                position: relative;
                grid-column: 2;
                grid-row: 1;
                width: 100%;
                height: 100vh;
                min-width: 0;
                min-height: 100vh;
                overflow: hidden;
                background: #f5f6f8;
            }

            .smartstock-page-view {
                position: absolute;
                inset: 0;
                display: none;
                width: 100%;
                height: 100%;
                overflow: hidden;
                background: #f5f6f8;
            }

            .smartstock-page-frame {
                display: block;
                width: 100%;
                height: 100%;
                min-height: 100vh;
                border: 0;
                background: #f5f6f8;
            }

            .smartstock-page-status {
                position: absolute;
                inset: 0;
                z-index: 5;
                display: grid;
                place-items: center;
                padding: 24px;
                color: #24364b;
                background: #f5f6f8;
                font: 500 14px/1.6 "DM Sans", Inter, "Segoe UI", sans-serif;
                text-align: center;
            }

            .smartstock-page-status[hidden] {
                display: none !important;
            }

            .smartstock-page-spinner {
                width: 30px;
                height: 30px;
                margin: 0 auto 14px;
                border: 3px solid #dce5ef;
                border-top-color: #2864dc;
                border-radius: 50%;
                animation: smartstock-page-spin .8s linear infinite;
            }

            .smartstock-page-error button {
                margin-top: 12px;
                padding: 9px 16px;
                border: 0;
                border-radius: 7px;
                color: #fff;
                background: #2864dc;
                cursor: pointer;
            }

            @keyframes smartstock-page-spin {
                to {
                    transform: rotate(360deg);
                }
            }

            .smartstock-mobile-menu {
                display: none;
            }

            @media (max-width: 760px) {
                .smartstock-frame-container {
                    grid-column: auto;
                    grid-row: auto;
                    width: 100%;
                    height: 100vh;
                    min-height: 100vh;
                }

                .smartstock-page-view,
                .smartstock-page-frame {
                    width: 100%;
                    height: 100vh;
                    min-height: 100vh;
                }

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

    function ensureFrameContainer() {
        if (state.frameContainer) {
            return state.frameContainer;
        }

        ensureParentStyles();

        const container = document.createElement("div");

        container.className = "smartstock-frame-container";
        container.style.display = "none";

        state.main.insertAdjacentElement("afterend", container);

        state.frameContainer = container;

        return container;
    }

    /* =========================================================
       PAGE HTML FETCHING
    ========================================================= */

    async function fetchPageHtml(url) {
        const key = routeKey(url);

        if (state.prefetches.has(key)) {
            return state.prefetches.get(key);
        }

        const promise = (async () => {
            const response = await fetch(key, {
                method: "GET",
                credentials: "same-origin",
                headers: {
                    Accept: "text/html"
                }
            });

            if (!response.ok) {
                throw new Error(
                    `Page request failed (${response.status}): ${key}`
                );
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
            const parsed = new DOMParser()
                .parseFromString(html, "text/html");

            const resources = new Set();

            parsed.querySelectorAll(
                'link[rel="stylesheet"][href], script[src]'
            ).forEach(element => {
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

            // Warm CSS and JS without blocking the current page.
            resources.forEach(resourceUrl => {
                fetch(resourceUrl, {
                    method: "GET",
                    credentials: "same-origin"
                }).catch(() => {});
            });

        } catch (error) {
            console.debug(
                "SmartStock asset prefetch skipped:",
                error
            );
        }
    }

    /* =========================================================
       EMBEDDED PAGE PREPARATION
    ========================================================= */

    function prepareEmbeddedHtml(html) {
        const parsed = new DOMParser()
            .parseFromString(html, "text/html");

        if (!parsed.head || !parsed.body) {
            throw new Error("The requested page has invalid HTML.");
        }

        const oldBase = parsed.head.querySelector("base");
        oldBase?.remove();

        const base = parsed.createElement("base");

        base.href = window.location.origin + "/";

        parsed.head.prepend(base);

        const embedStyle = parsed.createElement("style");

        embedStyle.setAttribute(
            "data-smartstock-embedded",
            "true"
        );

        embedStyle.textContent = EMBED_STYLE;

        parsed.head.appendChild(embedStyle);

        parsed.body.classList.add("smartstock-embedded");

        /*
         * Links inside a page are handled by the outer shell.
         * This prevents an internal link from replacing the iframe.
         */
        const routeBridge = parsed.createElement("script");

        routeBridge.textContent = `
            (() => {
                document.addEventListener("click", event => {
                    if (event.defaultPrevented || event.button !== 0) {
                        return;
                    }

                    const target = event.target instanceof Element
                        ? event.target
                        : event.target?.parentElement;

                    const anchor = target?.closest("a[href]");

                    if (!anchor || anchor.target === "_blank") {
                        return;
                    }

                    const url = new URL(
                        anchor.href,
                        document.baseURI
                    );

                    if (
                        url.origin !== location.origin ||
                        !/\\\\.html$/i.test(url.pathname)
                    ) {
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

        return "<!DOCTYPE html>\\n"
            + parsed.documentElement.outerHTML;
    }

    /* =========================================================
       PAGE VIEW CACHE
    ========================================================= */

    function createPageView(url) {
        const key = routeKey(url);

        let view = state.views.get(key);

        if (view) {
            return view;
        }

        ensureFrameContainer();

        const wrapper = document.createElement("div");

        wrapper.className = "smartstock-page-view";
        wrapper.dataset.pageKey = key;

        const frame = document.createElement("iframe");

        frame.className = "smartstock-page-frame";
        frame.title = `SmartStock ${getPageName(url.pathname)}`;
        frame.setAttribute("loading", "eager");
        frame.setAttribute("referrerpolicy", "same-origin");

        const status = document.createElement("div");

        status.className = "smartstock-page-status";
        status.hidden = true;

        wrapper.appendChild(frame);
        wrapper.appendChild(status);

        state.frameContainer.appendChild(wrapper);

        view = {
            key,
            url: new URL(url.href),
            wrapper,
            frame,
            status,
            title: "",
            loaded: false,
            loadingPromise: null
        };

        state.views.set(key, view);

        return view;
    }

    function showPageLoading(view) {
        view.status.hidden = false;

        view.status.innerHTML = `
            <div>
                <div class="smartstock-page-spinner"></div>
                <strong>Opening SmartStock...</strong>
            </div>
        `;
    }

    function showPageError(view, error) {
        view.status.hidden = false;
        view.status.replaceChildren();

        const panel = document.createElement("div");

        panel.className = "smartstock-page-error";

        const heading = document.createElement("strong");

        heading.textContent = "Unable to open this page.";

        const message = document.createElement("p");

        message.textContent = error?.message
            || "Please check your connection and try again.";

        const retry = document.createElement("button");

        retry.type = "button";
        retry.textContent = "Retry";

        retry.addEventListener("click", () => {
            loadPageView(view.url, view);
        });

        panel.append(heading, message, retry);

        view.status.appendChild(panel);
    }

    async function loadPageView(url, view) {
        // A loaded page must NEVER receive srcdoc again.
        if (view.loaded) {
            return;
        }

        // Prevent duplicate requests when the user clicks quickly.
        if (view.loadingPromise) {
            return view.loadingPromise;
        }

        showPageLoading(view);

        const task = (async () => {
            try {
                const html = await fetchPageHtml(url);

                const parsed = new DOMParser()
                    .parseFromString(html, "text/html");

                view.title = parsed.title || "SmartStock";

                // Listen before assigning srcdoc.
                view.frame.addEventListener("load", () => {
                    view.status.hidden = true;

                    if (state.activeViewKey === view.key) {
                        document.title = view.title;
                    }
                }, { once: true });

                /*
                 * IMPORTANT:
                 * This assignment happens only when a page is first opened.
                 * We never clear or reassign srcdoc on subsequent visits.
                 */
                view.frame.srcdoc = prepareEmbeddedHtml(html);

                view.loaded = true;

                if (state.activeViewKey === view.key) {
                    document.title = view.title;
                }

            } catch (error) {
                view.loaded = false;
                showPageError(view, error);
                console.error("SmartStock page loading failed:", error);
            }
        })();

        view.loadingPromise = task;

        try {
            await task;
        } finally {
            if (view.loadingPromise === task) {
                view.loadingPromise = null;
            }
        }
    }

    function activatePageView(view) {
        ensureMobileMenuButton();

        // Preserve the original HTML page and its JavaScript context.
        state.main.style.display = "none";

        state.frameContainer.style.display = "block";

        // Hide other cached views without destroying them.
        state.views.forEach(cachedView => {
            cachedView.wrapper.style.display =
                cachedView === view ? "block" : "none";
        });

        state.activeViewKey = view.key;

        state.sidebar?.classList.remove("is-open");

        closeMobileSidebar();

        if (view.title) {
            document.title = view.title;
        }

        updateActiveNavigation(view.url.pathname);
    }

    function activateInitialPage() {
        // Hide cached frames but DO NOT remove them.
        if (state.frameContainer) {
            state.frameContainer.style.display = "none";
        }

        state.views.forEach(view => {
            view.wrapper.style.display = "none";
        });

        state.main.style.display = state.initialMainDisplay;

        state.activeViewKey = null;
        state.currentPath = state.initialPath;

        if (state.mobileMenuButton) {
            state.mobileMenuButton.remove();
            state.mobileMenuButton = null;
        }

        document.title = state.initialTitle;

        updateActiveNavigation(state.initialPath);
    }

    /* =========================================================
       URL AND HISTORY
    ========================================================= */

    function updateAddressBar(url, addHistory) {
        const target = url.pathname + url.search + url.hash;

        const current =
            window.location.pathname
            + window.location.search
            + window.location.hash;

        if (target !== current) {
            if (addHistory) {
                history.pushState(
                    { smartstock: true },
                    "",
                    target
                );
            } else {
                history.replaceState(
                    { smartstock: true },
                    "",
                    target
                );
            }
        }

        state.currentPath = url.pathname;

        updateActiveNavigation(url.pathname);
    }

    function scrollInitialPageToHash(hash) {
        if (!hash) return;

        requestAnimationFrame(() => {
            try {
                const id = decodeURIComponent(hash.slice(1));
                const target = document.getElementById(id);

                target?.scrollIntoView({
                    behavior: "auto",
                    block: "start"
                });
            } catch {
                // Ignore invalid fragment identifiers.
            }
        });
    }

    function scrollPageViewToHash(view, hash) {
        if (!hash) return;

        requestAnimationFrame(() => {
            try {
                const id = decodeURIComponent(hash.slice(1));

                const target = view.frame.contentDocument
                    ?.getElementById(id);

                if (target) {
                    target.scrollIntoView({
                        behavior: "auto",
                        block: "start"
                    });
                } else {
                    view.frame.contentWindow.location.hash = hash;
                }

            } catch {
                // The page may still be loading.
            }
        });
    }

    /* =========================================================
       NAVIGATION
    ========================================================= */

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

        if (!PAGE_PERMISSIONS[page]) {
            window.location.assign(url.href);
            return;
        }

        if (!isAllowed(page)) {
            const fallback = DEFAULT_PAGE[state.role] || "/login.html";

            window.location.replace(fallback);
            return;
        }

        updateAddressBar(url, addHistory);

        // Restore the original page instead of creating another iframe.
        if (routeKey(url) === state.initialRouteKey) {
            activateInitialPage();
            scrollInitialPageToHash(url.hash);
            return;
        }

        // Retrieve an existing page or create it once.
        const view = createPageView(url);

        activatePageView(view);

        // This does nothing when the view has already loaded.
        await loadPageView(url, view);

        if (url.hash && view.loaded) {
            scrollPageViewToHash(view, url.hash);
        }
    }

    /* =========================================================
       SIDEBAR EVENTS
    ========================================================= */

    function bindNavigationEvents() {
        /*
         * Handle the entire sidebar, including the logo and logout link.
         */
        state.sidebar.addEventListener("click", event => {
            const target = event.target instanceof Element
                ? event.target
                : event.target?.parentElement;

            const anchor = target?.closest("a[href]");

            if (!anchor || !state.sidebar.contains(anchor)) {
                return;
            }

            if (isModifiedClick(event) || anchor.target === "_blank") {
                return;
            }

            // Logout must clear authentication.
            if (anchor.classList.contains("sidebar-logout")) {
                event.preventDefault();

                clearAuthentication();

                sessionStorage.removeItem(SCROLL_KEY);
                localStorage.removeItem(COLLAPSE_KEY);

                window.location.replace("/login.html");
                return;
            }

            const url = normalizeDestination(anchor.href);

            if (!url || !isAppPage(url)) {
                return;
            }

            event.preventDefault();

            navigate(url.href, true);
        });

        /*
         * Prefetch page HTML and its assets when hovering a menu item.
         */
        state.nav.querySelectorAll(".side-nav__item")
            .forEach(link => {
                let timer;

                const warm = () => {
                    const url = normalizeDestination(link.href);

                    if (
                        !url ||
                        !isAppPage(url) ||
                        !isAllowed(getPageName(url.pathname))
                    ) {
                        return;
                    }

                    const key = routeKey(url);

                    if (state.prefetches.has(key)) {
                        return;
                    }

                    timer = window.setTimeout(() => {
                        fetchPageHtml(url).catch(() => {});
                    }, 50);
                };

                link.addEventListener("pointerenter", warm);
                link.addEventListener("focus", warm);

                link.addEventListener("pointerleave", () => {
                    clearTimeout(timer);
                });
            });

        // Sidebar collapse.
        state.sidebar
            .querySelector("#sidebar-collapse-button")
            ?.addEventListener("click", () => {
                if (window.innerWidth <= MOBILE_BREAKPOINT) {
                    return;
                }

                const collapsed = document.body.classList.toggle(
                    "sidebar-collapsed"
                );

                localStorage.setItem(
                    COLLAPSE_KEY,
                    String(collapsed)
                );
            });

        // Original page mobile menu button.
        const originalMenuButton =
            state.main.querySelector("#menu-button");

        originalMenuButton?.addEventListener("click", () => {
            const opened = state.sidebar.classList.toggle("is-open");

            originalMenuButton.setAttribute(
                "aria-expanded",
                String(opened)
            );
        });

        // Preserve sidebar scroll position.
        state.nav.addEventListener("scroll", () => {
            sessionStorage.setItem(
                SCROLL_KEY,
                String(state.nav.scrollTop)
            );
        }, { passive: true });

        const savedScroll = Number(
            sessionStorage.getItem(SCROLL_KEY)
        );

        if (Number.isFinite(savedScroll)) {
            requestAnimationFrame(() => {
                state.nav.scrollTop = savedScroll;
            });
        }

        // Close mobile sidebar after clicking outside.
        document.addEventListener("click", event => {
            if (window.innerWidth > MOBILE_BREAKPOINT) {
                return;
            }

            if (!state.sidebar.classList.contains("is-open")) {
                return;
            }

            if (state.sidebar.contains(event.target)) {
                return;
            }

            if (state.mobileMenuButton?.contains(event.target)) {
                return;
            }

            closeMobileSidebar();
        });

        // Close mobile sidebar when resizing to desktop.
        window.addEventListener("resize", () => {
            if (window.innerWidth > MOBILE_BREAKPOINT) {
                closeMobileSidebar();
            }
        });

        // Browser Back and Forward.
        window.addEventListener("popstate", () => {
            navigate(window.location.href, false);
        });

        // Navigation requests from embedded pages.
        window.addEventListener("message", event => {
            if (event.origin !== window.location.origin) {
                return;
            }

            const sourceIsOurs = Array.from(state.views.values())
                .some(view =>
                    view.frame.contentWindow === event.source
                );

            if (!sourceIsOurs) {
                return;
            }

            if (event.data?.type !== "smartstock:navigate") {
                return;
            }

            navigate(event.data.href, true);
        });
    }

    /* =========================================================
       INITIALIZATION
    ========================================================= */

    async function initializeSidebar() {
        const sidebarContainer =
            document.querySelector("#sidebar-container");

        if (!sidebarContainer) return;

        const currentPage = getPageName(window.location.pathname);

        if (PUBLIC_PAGES.has(currentPage)) {
            return;
        }

        const user = getLoggedInUser();
        const token = getStoredValue("accessToken");

        state.role = normalizeRole(user?.role);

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

        if (currentPage === "change-password.html") {
            return;
        }

        if (!isAllowed(currentPage)) {
            window.location.replace(DEFAULT_PAGE[state.role]);
            return;
        }

        const storedCollapsed =
            localStorage.getItem(COLLAPSE_KEY) === "true";

        document.body.classList.toggle(
            "sidebar-collapsed",
            storedCollapsed
        );

        try {
            const markup = await fetchSidebarMarkup();

            sidebarContainer.outerHTML = markup.trim();

            state.sidebar = document.querySelector("#sidebar");
            state.nav = document.querySelector("#sidebar-navigation");
            state.main = document.querySelector(".app-shell > main");

            if (!state.sidebar || !state.nav || !state.main) {
                throw new Error(
                    "Required SmartStock shell elements were not found."
                );
            }

            // Preserve the original first page.
            state.initialPath = window.location.pathname;

            state.initialRouteKey =
                window.location.pathname + window.location.search;

            state.currentPath = state.initialPath;
            state.initialTitle = document.title;
            state.initialMainDisplay = state.main.style.display;

            // Keep only the links allowed for the current role.
            const existingLinks = new Map();

            state.nav.querySelectorAll(".side-nav__item")
                .forEach(link => {
                    const page = link.getAttribute("href")
                        ?.split("/")
                        .pop();

                    if (page) {
                        existingLinks.set(page, link);
                    }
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

            // Logo always returns to the current user's default page.
            const brand = state.sidebar.querySelector(
                ".sidebar-brand"
            );

            if (brand) {
                brand.href = DEFAULT_PAGE[state.role];
            }

            bindNavigationEvents();

            updateActiveNavigation(state.initialPath);

        } catch (error) {
            console.error(
                "SmartStock sidebar initialization failed:",
                error
            );
        }
    }

    /* =========================================================
       SERVICE WORKER
    ========================================================= */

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
            console.warn(
                "SmartStock Service Worker registration failed:",
                error
            );
        });
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            initializeSidebar,
            { once: true }
        );
    } else {
        initializeSidebar();
    }

})();
