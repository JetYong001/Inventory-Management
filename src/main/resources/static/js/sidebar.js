
"use strict";

document.addEventListener("DOMContentLoaded", async () => {
    const sidebarContainer = document.querySelector("#sidebar-container");

    if (!sidebarContainer) return;

    const COLLAPSE_KEY = "smartstock-sidebar-collapsed";
    const SCROLL_KEY = "smartstock-sidebar-scroll";
    const MOBILE_BREAKPOINT = 760;

    const PUBLIC_PAGES = [
        "login.html",
        "forgot_password.html",
        "index.html"
    ];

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

        "purchases.html": [
            "ADMIN", "WAREHOUSE_STAFF", "PURCHASE_STAFF"
        ],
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

    function getToken() {
        return getStoredValue("accessToken");
    }

    function normalizeRole(value) {
        if (value && typeof value === "object") {
            value =
                value.name ||
                value.authority ||
                value.role ||
                "";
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

    function redirectToDefault(role) {
        window.location.replace(DEFAULT_PAGE[role] || "/login.html");
    }

    function isAllowed(page, role) {
        return PAGE_PERMISSIONS[page]?.includes(role) === true;
    }

    const user = getLoggedInUser();
    const token = getToken();
    const role = normalizeRole(user?.role);

    const currentPage =
        window.location.pathname.split("/").pop() || "dashboard.html";

    if (PUBLIC_PAGES.includes(currentPage)) return;

    if (!token || !user || !role || !DEFAULT_PAGE[role]) {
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
        redirectToDefault(role);
        return;
    }

    if (!isAllowed(currentPage, role)) {
        redirectToDefault(role);
        return;
    }

    try {
        const response = await fetch("/components/sidebar/sidebar.html", {
            method: "GET",
            cache: "no-cache"
        });

        if (!response.ok) {
            throw new Error("Unable to load sidebar.");
        }

        sidebarContainer.outerHTML = (await response.text()).trim();

        const sidebar = document.querySelector("#sidebar");
        const nav = document.querySelector("#sidebar-navigation");
        const collapseButton = document.querySelector("#sidebar-collapse-button");
        const menuButton = document.querySelector("#menu-button");
        const logoutLink = sidebar?.querySelector(".sidebar-logout");

        if (!sidebar || !nav || !collapseButton) {
            throw new Error("Sidebar elements not found.");
        }

        const isMobile = () => window.innerWidth <= MOBILE_BREAKPOINT;

        /*
         * ROLE-BASED NAVIGATION
         */

        const existingLinks = new Map();

        nav.querySelectorAll(".side-nav__item").forEach(link => {
            const page = link.getAttribute("href")?.split("/").pop();

            if (page) {
                existingLinks.set(page, link);
            }
        });

        const fragment = document.createDocumentFragment();

        NAV_ITEMS.forEach(([label, page]) => {
            if (!isAllowed(page, role)) return;

            const link = existingLinks.get(page);

            if (!link) return;

            link.href = "/" + page;
            link.title = label;
            link.hidden = false;

            fragment.appendChild(link);
        });

        nav.replaceChildren(fragment);

        /*
         * ACTIVE PAGE
         */

        nav.querySelectorAll(".side-nav__item").forEach(link => {
            const page = link.getAttribute("href").split("/").pop();
            const active = page === currentPage;

            link.classList.toggle("is-active", active);

            if (active) {
                link.setAttribute("aria-current", "page");
            } else {
                link.removeAttribute("aria-current");
            }
        });

        /*
         * BRAND HOME
         */

        const brandLink = sidebar.querySelector(".sidebar-brand");

        if (brandLink) {
            brandLink.href = DEFAULT_PAGE[role];
        }

        /*
         * SIDEBAR SCROLL POSITION
         */

        function saveSidebarScroll() {
            sessionStorage.setItem(SCROLL_KEY, String(nav.scrollTop));
        }

        function restoreSidebarScroll() {
            const saved = sessionStorage.getItem(SCROLL_KEY);

            if (saved === null) return;

            const position = Number(saved);

            if (!Number.isFinite(position)) return;

            requestAnimationFrame(() => {
                nav.scrollTop = position;
            });
        }

        nav.addEventListener("scroll", saveSidebarScroll, {
            passive: true
        });

        window.addEventListener("pagehide", saveSidebarScroll);

        nav.addEventListener("click", event => {
            if (event.target.closest(".side-nav__item")) {
                saveSidebarScroll();
            }
        });

        restoreSidebarScroll();

        /*
         * COLLAPSE / EXPAND
         * Only the button click changes the collapsed state.
         * No mouseenter or mouseleave state changes.
         */

        function setCollapsed(collapsed, save = true) {
            document.body.classList.toggle("sidebar-collapsed", collapsed);

            collapseButton.setAttribute(
                "aria-expanded",
                String(!collapsed)
            );

            collapseButton.setAttribute(
                "aria-label",
                collapsed ? "Expand sidebar" : "Collapse sidebar"
            );

            collapseButton.title = collapsed
                ? "Expand sidebar"
                : "Collapse sidebar";

            if (save) {
                localStorage.setItem(COLLAPSE_KEY, String(collapsed));
            }
        }

        const savedCollapsed =
            localStorage.getItem(COLLAPSE_KEY) === "true";

        setCollapsed(savedCollapsed, false);

        collapseButton.addEventListener("click", () => {
            if (isMobile()) return;

            const currentlyCollapsed =
                document.body.classList.contains("sidebar-collapsed");

            setCollapsed(!currentlyCollapsed);
        });

        /*
         * LOGOUT
         */

        logoutLink?.addEventListener("click", event => {
            event.preventDefault();

            sessionStorage.removeItem(SCROLL_KEY);
            localStorage.removeItem(COLLAPSE_KEY);

            clearAuthentication();

            window.location.replace("/login.html");
        });

        /*
         * MOBILE NAVIGATION
         */

        if (menuButton) {
            menuButton.addEventListener("click", () => {
                const isOpen = sidebar.classList.toggle("is-open");

                menuButton.setAttribute("aria-expanded", String(isOpen));

                menuButton.setAttribute(
                    "aria-label",
                    isOpen ? "Close navigation" : "Open navigation"
                );
            });
        }

        document.addEventListener("click", event => {
            if (!isMobile() || !sidebar.classList.contains("is-open")) {
                return;
            }

            if (
                sidebar.contains(event.target) ||
                menuButton?.contains(event.target)
            ) {
                return;
            }

            sidebar.classList.remove("is-open");
            menuButton?.setAttribute("aria-expanded", "false");
        });

        window.addEventListener("resize", () => {
            if (!isMobile()) {
                sidebar.classList.remove("is-open");
                menuButton?.setAttribute("aria-expanded", "false");
            }
        });

    } catch (error) {
        console.error("Sidebar initialization failed:", error);
    }
});
