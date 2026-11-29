
"use strict";

document.addEventListener("DOMContentLoaded", async () => {
    const sidebarContainer = document.querySelector("#sidebar-container");

    if (!sidebarContainer) return;

    const STORAGE_KEY = "smartstock-sidebar-collapsed";
    const MOBILE_BREAKPOINT = 760;

    function getLoggedInUser() {
        const userData = localStorage.getItem("user")
            || sessionStorage.getItem("user");

        if (!userData) return null;

        try {
            return JSON.parse(userData);
        } catch {
            return null;
        }
    }

    function getUserRole() {
        const user = getLoggedInUser();

        if (!user || !user.role) return null;

        const role = typeof user.role === "object"
            ? user.role.name || user.role.authority || ""
            : user.role;

        return String(role)
            .replace(/^ROLE_/, "")
            .toUpperCase()
            .trim();
    }

    function clearAuthentication() {
        localStorage.removeItem("accessToken");
        localStorage.removeItem("user");

        sessionStorage.removeItem("accessToken");
        sessionStorage.removeItem("user");
    }

    const role = getUserRole();

    if (!role) {
        clearAuthentication();
        window.location.replace("/login.html");
        return;
    }

    const permissions = {
        "dashboard.html": ["ADMIN"],

        "users.html": ["ADMIN"],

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

        "invoices.html": [
            "ADMIN",
            "SALES_STAFF",
            "PURCHASE_STAFF"
        ],

        "stock.html": [
            "ADMIN",
            "WAREHOUSE_STAFF"
        ],

        "reports.html": ["ADMIN"]
    };

    try {
        const response = await fetch("/components/sidebar/sidebar.html");

        if (!response.ok) {
            throw new Error(
                `Sidebar loading failed: ${response.status}`
            );
        }

        const html = await response.text();

        sidebarContainer.outerHTML = html.trim();

        const sidebar = document.querySelector("#sidebar");
        const collapseButton = document.querySelector(
            "#sidebar-collapse-button"
        );
        const menuButton = document.querySelector("#menu-button");

        if (!sidebar || !collapseButton) return;

        const brandLink = sidebar.querySelector(".sidebar-brand");
        const logoutLink = sidebar.querySelector(".sidebar-logout");

        if (brandLink && role !== "ADMIN") {
            brandLink.href = "/products.html";
        }

        sidebar.querySelectorAll(".side-nav__item").forEach(link => {
            const href = link.getAttribute("href");

            if (!href) {
                link.hidden = true;
                return;
            }

            // ADMIN can access every sidebar item.
            if (role === "ADMIN") {
                link.hidden = false;
                return;
            }

            // Company & Users is ADMIN only.
            if (href === "#company" || href.startsWith("#")) {
                link.hidden = true;
                return;
            }

            const page = href.split("/").pop();
            const allowedRoles = permissions[page] || [];

            link.hidden = !allowedRoles.includes(role);
        });

        if (logoutLink) {
            logoutLink.addEventListener("click", event => {
                event.preventDefault();

                clearAuthentication();

                window.location.replace("/login.html");
            });
        }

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
                collapsed ? "Expand sidebar" : "Collapse sidebar"
            );

            collapseButton.setAttribute(
                "title",
                collapsed ? "Expand sidebar" : "Collapse sidebar"
            );

            if (save) {
                localStorage.setItem(
                    STORAGE_KEY,
                    String(collapsed)
                );
            }
        }

        setCollapsed(
            localStorage.getItem(STORAGE_KEY) === "true",
            false
        );

        collapseButton.addEventListener("click", () => {
            if (isMobile()) return;

            const collapsed = document.body.classList.contains(
                "sidebar-collapsed"
            );

            setCollapsed(!collapsed);
        });

        const currentPage =
            window.location.pathname.split("/").pop()
            || "dashboard.html";

        sidebar.querySelectorAll(".side-nav__item").forEach(link => {
            link.classList.remove("is-active");
            link.removeAttribute("aria-current");

            if (link.hidden) return;

            const href = link.getAttribute("href");

            if (!href || href.startsWith("#")) return;

            if (href.split("/").pop() === currentPage) {
                link.classList.add("is-active");
                link.setAttribute("aria-current", "page");
            }
        });

        if (menuButton) {
            menuButton.addEventListener("click", () => {
                const isOpen = sidebar.classList.toggle("is-open");

                menuButton.setAttribute(
                    "aria-expanded",
                    String(isOpen)
                );

                menuButton.setAttribute(
                    "aria-label",
                    isOpen ? "Close navigation" : "Open navigation"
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

            menuButton?.setAttribute("aria-expanded", "false");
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
        console.error("Sidebar initialization failed:", error);
    }
});
