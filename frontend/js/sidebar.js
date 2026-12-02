"use strict";

// Register once on the common application pages.
const isLocalDevelopment = ["localhost", "127.0.0.1"].includes(window.location.hostname);

if ("serviceWorker" in navigator && window.isSecureContext && !isLocalDevelopment) {
    navigator.serviceWorker
        .register("/service-worker.js", {
            scope: "/",
            updateViaCache: "none"
        })
        .catch(error => {
            console.warn("SmartStock frontend cache registration failed:", error);
        });
}

document.addEventListener("DOMContentLoaded", installRoleActionGuards, { once: true });
document.addEventListener("DOMContentLoaded", initializeSidebar, { once: true });


/**
 * Hide page actions that are not permitted for the signed-in role.
 * Backend SecurityConfig remains the actual security boundary.
 */
function installRoleActionGuards() {
    const storedUser =
        localStorage.getItem("user") ||
        sessionStorage.getItem("user");

    let user = null;

    try {
        user = storedUser ? JSON.parse(storedUser) : null;
    } catch {
        user = null;
    }

    let roleValue = user?.role || "";

    if (roleValue && typeof roleValue === "object") {
        roleValue =
            roleValue.name ||
            roleValue.authority ||
            roleValue.role ||
            "";
    }

    const role = String(roleValue)
        .replace(/^ROLE_/i, "")
        .trim()
        .toUpperCase();

    const page = window.location.pathname.split("/").pop() || "";

    const isAdmin = role === "ADMIN";

    const canManagePurchases = [
        "ADMIN",
        "PURCHASE_STAFF"
    ].includes(role);

    const canReceiveGoods = [
        "ADMIN",
        "WAREHOUSE_STAFF"
    ].includes(role);

    const canAddProducts = [
        "ADMIN",
        "WAREHOUSE_STAFF"
    ].includes(role);

    if (!role) return;

    function hide(element, shouldHide) {
        if (element && element.hidden !== shouldHide) {
            element.hidden = shouldHide;
        }
    }

    function applyActionVisibility() {

        /* PRODUCTS */

        if (page === "products.html") {

            hide(
                document.getElementById("add-product-button"),
                !canAddProducts
            );

            document
                .querySelectorAll("#products-table-body [data-action]")
                .forEach(button => {
                    hide(button, !isAdmin);
                });
        }


        /* CATEGORIES */

        if (page === "categories.html") {

            hide(
                document.getElementById("add-category-button"),
                !isAdmin
            );

            hide(
                document.getElementById("save-category-button"),
                !isAdmin
            );

            document
                .querySelectorAll(
                    "#categories-table-body [data-edit-category], " +
                    "#categories-table-body [data-delete-category]"
                )
                .forEach(button => {
                    hide(button, !isAdmin);
                });
        }


        /* PURCHASES */

        if (page === "purchases.html") {

            hide(
                document.getElementById("add-purchase-button"),
                !canManagePurchases
            );

            hide(
                document.getElementById("save-purchase-button"),
                !canManagePurchases
            );

            hide(
                document.getElementById("submit-receive-button"),
                !canReceiveGoods
            );

            document
                .querySelectorAll("#purchases-table-body [data-action]")
                .forEach(button => {

                    const action = button.dataset.action;

                    if (action === "edit" || action === "cancel") {
                        hide(button, !canManagePurchases);
                    }

                    if (action === "receive") {
                        hide(button, !canReceiveGoods);
                    }
                });
        }
    }


    function block(event) {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
    }


    // Capture-phase guards prevent unauthorized page handlers from running.
    document.addEventListener("click", event => {

        const target = event.target instanceof Element
            ? event.target
            : event.target?.parentElement;

        if (!target) return;


        /* PRODUCTS */

        if (page === "products.html") {

            if (
                target.closest("#add-product-button") &&
                !canAddProducts
            ) {
                block(event);
                return;
            }

            if (
                target.closest("#products-table-body [data-action]") &&
                !isAdmin
            ) {
                block(event);
                return;
            }
        }


        /* CATEGORIES */

        if (page === "categories.html" && !isAdmin) {

            if (
                target.closest(
                    "#add-category-button, " +
                    "#save-category-button, " +
                    "[data-edit-category], " +
                    "[data-delete-category]"
                )
            ) {
                block(event);
                return;
            }
        }


        /* PURCHASES */

        if (page === "purchases.html") {

            if (
                target.closest(
                    "#add-purchase-button, #save-purchase-button"
                ) &&
                !canManagePurchases
            ) {
                block(event);
                return;
            }

            if (
                target.closest("#submit-receive-button") &&
                !canReceiveGoods
            ) {
                block(event);
                return;
            }

            const actionButton = target.closest(
                "#purchases-table-body [data-action]"
            );

            if (actionButton) {

                const action = actionButton.dataset.action;

                if (
                    (action === "edit" || action === "cancel") &&
                    !canManagePurchases
                ) {
                    block(event);
                    return;
                }

                if (
                    action === "receive" &&
                    !canReceiveGoods
                ) {
                    block(event);
                    return;
                }
            }
        }

    }, true);


    // Protect form submission as well, including submission via Enter.
    document.addEventListener("submit", event => {

        const form = event.target;


        if (
            page === "categories.html" &&
            form?.id === "category-form" &&
            !isAdmin
        ) {
            block(event);
            return;
        }


        if (page === "purchases.html") {

            if (
                form?.id === "purchase-form" &&
                !canManagePurchases
            ) {
                block(event);
                return;
            }

            if (
                form?.id === "receive-form" &&
                !canReceiveGoods
            ) {
                block(event);
                return;
            }
        }


        if (
            page === "products.html" &&
            form?.id === "product-form" &&
            !isAdmin
        ) {
            const title =
                document.getElementById("modal-title")?.textContent || "";

            // Warehouse Staff may create products, but cannot update existing ones.
            if (/edit product/i.test(title)) {
                block(event);
            }
        }

    }, true);


    // Apply immediately.
    applyActionVisibility();


    // Table rows are generated asynchronously, so monitor newly added buttons.
    const observer = new MutationObserver(() => {
        applyActionVisibility();
    });

    observer.observe(document.body, {
        childList: true,
        subtree: true
    });
}



async function initializeSidebar() {

    const sidebarContainer =
        document.querySelector("#sidebar-container");

    if (!sidebarContainer) return;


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
            "ADMIN",
            "WAREHOUSE_STAFF",
            "SALES_STAFF",
            "PURCHASE_STAFF"
        ],

        "users.html": [
            "ADMIN"
        ],

        "reports.html": [
            "ADMIN"
        ],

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
            "WAREHOUSE_STAFF",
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
            "SALES_STAFF",
            "PURCHASE_STAFF"
        ],

        "change-password.html": [
            "ADMIN",
            "WAREHOUSE_STAFF",
            "SALES_STAFF",
            "PURCHASE_STAFF"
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
        return localStorage.getItem(key) ||
            sessionStorage.getItem(key);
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
        window.location.replace(
            DEFAULT_PAGE[role] || "/login.html"
        );
    }


    function isAllowed(page, role) {
        return PAGE_PERMISSIONS[page]?.includes(role) === true;
    }


    const user = getLoggedInUser();
    const token = getToken();
    const role = normalizeRole(user?.role);

    const currentPage =
        window.location.pathname.split("/").pop() ||
        "dashboard.html";


    // Apply saved sidebar width before the sidebar HTML loads.
    if (localStorage.getItem(COLLAPSE_KEY) === "true") {
        document.body.classList.add("sidebar-collapsed");
    }


    if (PUBLIC_PAGES.has(currentPage)) return;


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

        const response = await fetch(
            "/components/sidebar/sidebar.html",
            {
                method: "GET",
                credentials: "same-origin",
                cache: "default"
            }
        );


        if (!response.ok) {
            throw new Error(
                `Unable to load sidebar (${response.status}).`
            );
        }


        sidebarContainer.outerHTML =
            (await response.text()).trim();


        const sidebar = document.querySelector("#sidebar");
        const nav = document.querySelector("#sidebar-navigation");
        const collapseButton =
            document.querySelector("#sidebar-collapse-button");

        const menuButton = document.querySelector("#menu-button");
        const logoutLink = sidebar?.querySelector(".sidebar-logout");


        if (!sidebar || !nav || !collapseButton) {
            throw new Error("Sidebar elements not found.");
        }


        const isMobile = () =>
            window.innerWidth <= MOBILE_BREAKPOINT;


        // Keep only links allowed for the current role.
        const existingLinks = new Map();

        nav.querySelectorAll(".side-nav__item").forEach(link => {

            const page =
                link.getAttribute("href")?.split("/").pop();

            if (page) {
                existingLinks.set(page, link);
            }
        });


        const fragment = document.createDocumentFragment();


        NAV_ITEMS.forEach(([label, page]) => {

            if (!isAllowed(page, role)) return;

            const link = existingLinks.get(page);

            if (!link) return;

            link.href = `/${page}`;
            link.title = label;
            link.hidden = false;

            fragment.appendChild(link);
        });


        nav.replaceChildren(fragment);


        // Prefetch page CSS and JS when the pointer rests on a menu item.
        const warmedLinks = new WeakSet();


        async function prefetchPageAssets(link) {

            try {

                const pageResponse = await fetch(
                    link.href,
                    {
                        method: "GET",
                        credentials: "same-origin",
                        cache: "default"
                    }
                );


                if (!pageResponse.ok) return;


                const pageHtml = await pageResponse.text();

                const pageDocument =
                    new DOMParser().parseFromString(
                        pageHtml,
                        "text/html"
                    );

                const assetUrls = new Set();


                pageDocument
                    .querySelectorAll(
                        'link[rel="stylesheet"][href], script[src]'
                    )
                    .forEach(element => {

                        const source =
                            element.getAttribute("href") ||
                            element.getAttribute("src");

                        if (!source) return;

                        const assetUrl = new URL(source, link.href);


                        if (
                            assetUrl.origin === window.location.origin &&
                            /\.(?:css|js)$/i.test(assetUrl.pathname)
                        ) {
                            assetUrls.add(assetUrl.href);
                        }
                    });


                await Promise.allSettled(
                    [...assetUrls].map(assetUrl =>
                        fetch(
                            assetUrl,
                            {
                                method: "GET",
                                credentials: "same-origin",
                                cache: "default"
                            }
                        )
                    )
                );

            } catch (error) {

                // Prefetch is optional; normal navigation remains available.
                console.debug(
                    "SmartStock page prefetch skipped:",
                    error
                );
            }
        }


        nav.querySelectorAll(".side-nav__item").forEach(link => {

            let hoverTimer;


            const warmPage = () => {

                if (warmedLinks.has(link)) return;

                warmedLinks.add(link);
                prefetchPageAssets(link);
            };


            link.addEventListener("pointerenter", () => {

                hoverTimer = window.setTimeout(
                    warmPage,
                    140
                );
            });


            link.addEventListener("pointerleave", () => {
                window.clearTimeout(hoverTimer);
            });


            link.addEventListener("focus", warmPage);
        });



        // Mark current page in the navigation.
        nav.querySelectorAll(".side-nav__item").forEach(link => {

            const page =
                link.getAttribute("href").split("/").pop();

            const active = page === currentPage;

            link.classList.toggle("is-active", active);


            if (active) {
                link.setAttribute("aria-current", "page");
            } else {
                link.removeAttribute("aria-current");
            }
        });


        const brandLink =
            sidebar.querySelector(".sidebar-brand");

        if (brandLink) {
            brandLink.href = DEFAULT_PAGE[role];
        }


        // Preserve sidebar scroll position when changing pages.
        function saveSidebarScroll() {
            sessionStorage.setItem(
                SCROLL_KEY,
                String(nav.scrollTop)
            );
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


        nav.addEventListener(
            "scroll",
            saveSidebarScroll,
            { passive: true }
        );

        window.addEventListener(
            "pagehide",
            saveSidebarScroll
        );


        nav.addEventListener("click", event => {

            if (event.target.closest(".side-nav__item")) {
                saveSidebarScroll();
            }
        });


        restoreSidebarScroll();


        // Sidebar collapse behavior remains unchanged.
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


        const savedCollapsed =
            localStorage.getItem(COLLAPSE_KEY) === "true";

        setCollapsed(savedCollapsed, false);


        collapseButton.addEventListener("click", () => {

            if (isMobile()) return;

            const currentlyCollapsed =
                document.body.classList.contains(
                    "sidebar-collapsed"
                );

            setCollapsed(!currentlyCollapsed);
        });


        // Sign out.
        logoutLink?.addEventListener("click", event => {

            event.preventDefault();

            sessionStorage.removeItem(SCROLL_KEY);
            localStorage.removeItem(COLLAPSE_KEY);

            clearAuthentication();

            window.location.replace("/login.html");
        });


        // Mobile navigation.
        if (menuButton) {

            menuButton.addEventListener("click", () => {

                const isOpen =
                    sidebar.classList.toggle("is-open");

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

            menuButton?.setAttribute(
                "aria-expanded",
                "false"
            );
        });


        window.addEventListener("resize", () => {

            if (isMobile()) return;

            sidebar.classList.remove("is-open");

            menuButton?.setAttribute(
                "aria-expanded",
                "false"
            );
        });

    } catch (error) {

        console.error(
            "Sidebar initialization failed:",
            error
        );
    }
}