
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

    function getLoggedInUser() {
        const userData =
            localStorage.getItem("user") ||
            sessionStorage.getItem("user");

        if (!userData) return null;

        try {
            return JSON.parse(userData);
        } catch {
            return null;
        }
    }

    function getToken() {
        return (
            localStorage.getItem("accessToken") ||
            sessionStorage.getItem("accessToken")
        );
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

    const user = getLoggedInUser();
    const token = getToken();
    const role = normalizeRole(user?.role);

    const currentPage =
        window.location.pathname.split("/").pop() ||
        "dashboard.html";

    if (PUBLIC_PAGES.includes(currentPage)) return;

    if (!token || !user || !role) {
        clearAuthentication();
        window.location.replace("/login.html");
        return;
    }

    const DEFAULT_PAGE = {
        ADMIN: "/dashboard.html",
        WAREHOUSE_STAFF: "/stock.html",
        SALES_STAFF: "/sales-orders.html",
        PURCHASE_STAFF: "/purchases.html"
    };

    const PAGE_PERMISSIONS = {
        "dashboard.html": [
            "ADMIN",
            "WAREHOUSE_STAFF",
            "SALES_STAFF",
            "PURCHASE_STAFF"
        ],

        "users.html": ["ADMIN"],
        "reports.html": ["ADMIN"],

        "products.html": [
            "ADMIN",
            "WAREHOUSE_STAFF",
            "SALES_STAFF",
            "PURCHASE_STAFF"
        ],

        "categories.html": [
            "ADMIN",
            "WAREHOUSE_STAFF",
            "SALES_STAFF",
            "PURCHASE_STAFF"
        ],

        "business-partners.html": [
            "ADMIN",
            "SALES_STAFF",
            "PURCHASE_STAFF"
        ],

        "sales-orders.html": [
            "ADMIN",
            "SALES_STAFF"
        ],

        "sales-returns.html": [
            "ADMIN",
            "SALES_STAFF"
        ],

        "purchases.html": [
            "ADMIN",
            "WAREHOUSE_STAFF",
            "PURCHASE_STAFF"
        ],

        "purchase-returns.html": [
            "ADMIN",
            "PURCHASE_STAFF"
        ],

        "stock.html": [
            "ADMIN",
            "WAREHOUSE_STAFF"
        ],

        "invoices.html": [
            "ADMIN",
            "SALES_STAFF",
            "PURCHASE_STAFF"
        ],

        "payments.html": [
            "ADMIN",
            "SALES_STAFF",
            "PURCHASE_STAFF"
        ],

        "outstanding.html": [
            "ADMIN",
            "SALES_STAFF",
            "PURCHASE_STAFF"
        ],

        "credits.html": [
            "ADMIN",
            "SALES_STAFF",
            "PURCHASE_STAFF"
        ],

        "credit-notes.html": [
            "ADMIN",
            "SALES_STAFF",
            "PURCHASE_STAFF"
        ],

        "refunds.html": [
            "ADMIN",
            "SALES_STAFF"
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

    function isAllowed(page) {
        const allowedRoles = PAGE_PERMISSIONS[page];

        return Boolean(
            allowedRoles &&
            allowedRoles.includes(role)
        );
    }

    function redirectToDefault() {
        window.location.replace(
            DEFAULT_PAGE[role] || "/login.html"
        );
    }

    if (user.mustChangePassword === true) {
        if (currentPage !== "change-password.html") {
            window.location.replace("/change-password.html");
        }

        return;
    }

    if (currentPage === "change-password.html") {
        redirectToDefault();
        return;
    }

    if (!isAllowed(currentPage)) {
        redirectToDefault();
        return;
    }

    try {
        const response = await fetch(
            "/components/sidebar/sidebar.html"
        );

        if (!response.ok) {
            throw new Error("Unable to load sidebar.");
        }

        const html = await response.text();

        sidebarContainer.outerHTML = html.trim();

        const sidebar = document.querySelector("#sidebar");
        const nav = document.querySelector("#sidebar-navigation");

        const collapseButton = document.querySelector(
            "#sidebar-collapse-button"
        );

        const menuButton = document.querySelector("#menu-button");

        if (!sidebar || !nav || !collapseButton) {
            throw new Error("Sidebar elements not found.");
        }

        // Preserve existing navigation icons.

        const existingLinks = new Map();

        nav.querySelectorAll(".side-nav__item").forEach(link => {
            const href = link.getAttribute("href");

            if (href) {
                existingLinks.set(
                    href.split("/").pop(),
                    link
                );
            }
        });

        // Create a fallback navigation link.

        function createNavLink(label, page) {
            const link = document.createElement("a");

            link.className = "side-nav__item";
            link.href = "/" + page;
            link.title = label;

            const svg = document.createElementNS(
                "http://www.w3.org/2000/svg",
                "svg"
            );

            svg.setAttribute("viewBox", "0 0 24 24");
            svg.setAttribute("aria-hidden", "true");

            const path = document.createElementNS(
                "http://www.w3.org/2000/svg",
                "path"
            );

            path.setAttribute(
                "d",
                "M6 3h9l5 5v13H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z M14 3v6h6 M8 13h8 M8 17h8"
            );

            svg.appendChild(path);

            const span = document.createElement("span");

            span.className = "side-nav__label";
            span.textContent = label;

            link.append(svg, span);

            return link;
        }

        // Build role-based navigation.

        const fragment = document.createDocumentFragment();

        NAV_ITEMS.forEach(([label, page]) => {
            if (!isAllowed(page)) return;

            const link =
                existingLinks.get(page) ||
                createNavLink(label, page);

            link.hidden = false;

            fragment.appendChild(link);
        });

        nav.replaceChildren(fragment);

        // Preserve the Sidebar scroll position across page navigation.

        function saveSidebarScroll() {
            sessionStorage.setItem(
                SCROLL_KEY,
                String(nav.scrollTop)
            );
        }

        function restoreSidebarScroll() {
            const savedScroll = sessionStorage.getItem(SCROLL_KEY);

            if (savedScroll === null) return;

            const scrollPosition = Number(savedScroll);

            if (!Number.isFinite(scrollPosition)) return;

            requestAnimationFrame(() => {
                nav.scrollTop = scrollPosition;
            });
        }

        nav.addEventListener("scroll", saveSidebarScroll, {
            passive: true
        });

        // Save before navigating to another page.

        nav.addEventListener("click", event => {
            const link = event.target.closest("a.side-nav__item");

            if (!link) return;

            saveSidebarScroll();
        });

        window.addEventListener("pagehide", saveSidebarScroll);

        restoreSidebarScroll();

        // Set the brand landing page.

        const brandLink = sidebar.querySelector(".sidebar-brand");

        if (brandLink) {
            brandLink.href = DEFAULT_PAGE[role];
        }

        // Highlight current page.

        nav.querySelectorAll(".side-nav__item").forEach(link => {
            const page = link.getAttribute("href")
                .split("/")
                .pop();

            const active = page === currentPage;

            link.classList.toggle("is-active", active);

            if (active) {
                link.setAttribute("aria-current", "page");
            } else {
                link.removeAttribute("aria-current");
            }
        });

        // Logout.

        const logoutLink = sidebar.querySelector(".sidebar-logout");

        logoutLink?.addEventListener("click", event => {
            event.preventDefault();

            sessionStorage.removeItem(SCROLL_KEY);
            clearAuthentication();

            window.location.replace("/login.html");
        });

        // Collapse and expand.

        const isMobile = () =>
            window.innerWidth <= MOBILE_BREAKPOINT;

        function setCollapsed(collapsed, save = true) {
            document.body.classList.toggle(
                "sidebar-collapsed",
                collapsed
            );

            collapseButton.setAttribute(
                "aria-expanded",
                String(!collapsed)
            );

            collapseButton.setAttribute(
                "aria-label",
                collapsed
                    ? "Expand sidebar"
                    : "Collapse sidebar"
            );

            collapseButton.title = collapsed
                ? "Expand sidebar"
                : "Collapse sidebar";

            if (save) {
                localStorage.setItem(
                    COLLAPSE_KEY,
                    String(collapsed)
                );
            }
        }

        setCollapsed(
            localStorage.getItem(COLLAPSE_KEY) === "true",
            false
        );

        collapseButton.addEventListener("click", () => {
            if (isMobile()) return;

            const collapsed =
                document.body.classList.contains("sidebar-collapsed");

            setCollapsed(!collapsed);
        });

        // Mobile navigation.

        if (menuButton) {
            menuButton.addEventListener("click", () => {
                const isOpen = sidebar.classList.toggle("is-open");

                menuButton.setAttribute(
                    "aria-expanded",
                    String(isOpen)
                );

                menuButton.setAttribute(
                    "aria-label",
                    isOpen
                        ? "Close navigation"
                        : "Open navigation"
                );
            });
        }

        document.addEventListener("click", event => {
            if (
                !isMobile() ||
                !sidebar.classList.contains("is-open")
            ) {
                return;
            }

            if (
                sidebar.contains(event.target) ||
                menuButton?.contains(event.target)
            ) {
                return;
            }

            sidebar.classList.remove("is-open");

            menuButton?.setAttribute(
                "aria-expanded",
                "false"
            );
        });

        window.addEventListener("resize", () => {
            if (!isMobile()) {
                sidebar.classList.remove("is-open");

                menuButton?.setAttribute(
                    "aria-expanded",
                    "false"
                );
            }
        });

    } catch (error) {
        console.error(
            "Sidebar initialization failed:",
            error
        );
    }
});
