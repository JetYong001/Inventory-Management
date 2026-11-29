
"use strict";

/* =====================================================
   SMARTSTOCK REPORTS
===================================================== */

const REPORT_API = "/api/reports";
const CONFIGURATION_API = "/api/report-configurations";

const reportState = {
    current: "overview",
    startDate: null,
    endDate: null,
    topN: 5,
    data: {},
    charts: {},
    loading: false,
    saveAfterLoad: false
};

const REPORT_CONFIG = {
    overview: {
        title: "Overview",
        subtitle: "Summary of your business performance.",
        type: "DASHBOARD_STATISTICS"
    },
    sales: {
        title: "Sales Report",
        subtitle: "Completed sales transactions within the selected period.",
        type: "SALES_REPORT"
    },
    purchases: {
        title: "Purchase Report",
        subtitle: "Received and partially received purchases within the selected period.",
        type: "PURCHASE_REPORT"
    },
    profit: {
        title: "Profit Report",
        subtitle: "Revenue, cost and gross profit from completed sales.",
        type: "PROFIT_REPORT"
    },
    inventory: {
        title: "Inventory Report",
        subtitle: "Current stock quantities and inventory value.",
        type: "INVENTORY_REPORT"
    },
    "top-products": {
        title: "Top Selling Products",
        subtitle: "Products ranked by total quantity sold.",
        type: "TOP_SELLING_PRODUCTS"
    },
    "monthly-sales": {
        title: "Monthly Sales",
        subtitle: "Monthly sales totals from completed sales transactions.",
        type: "MONTHLY_SALES_CHART"
    }
};

/* =====================================================
   INITIALIZATION
===================================================== */

document.addEventListener("DOMContentLoaded", initializeReports);

function initializeReports() {
    const today = new Date();
    const firstDay = new Date(
        today.getFullYear(),
        today.getMonth(),
        1
    );

    reportState.startDate = toDateInputValue(firstDay);
    reportState.endDate = toDateInputValue(today);

    document.getElementById("start-date").value =
        reportState.startDate;

    document.getElementById("end-date").value =
        reportState.endDate;

    document.getElementById("top-n").value = "5";

    bindReportEvents();
    updateGeneratedTime();

    // Initial loading never saves a configuration.
    loadCurrentReport(false);
}

function bindReportEvents() {
    document.querySelectorAll(".report-tab").forEach(button => {
        button.addEventListener("click", () => {
            switchReport(button.dataset.report);
        });
    });

    document.getElementById("apply-filter-button")
        .addEventListener("click", applyFilters);

    document.getElementById("refresh-report-button")
        .addEventListener("click", () => loadCurrentReport(false));

    document.getElementById("export-pdf-button")
        .addEventListener("click", exportCurrentReportPDF);
}

/* =====================================================
   DATE HELPERS
===================================================== */

function toDateInputValue(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

function getDateQuery() {
    const params = new URLSearchParams();

    params.set("startDate", reportState.startDate);
    params.set("endDate", reportState.endDate);

    return params.toString();
}

function formatDate(value) {
    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return String(value);
    }

    return new Intl.DateTimeFormat("en-MY", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    }).format(date);
}

function formatDateRange() {
    return `${formatDate(reportState.startDate)} - ${formatDate(reportState.endDate)}`;
}

function formatMonth(value) {
    if (!value) return "—";

    const match = /^(\d{4})-(\d{2})$/.exec(String(value));

    if (!match) return String(value);

    const date = new Date(
        Number(match[1]),
        Number(match[2]) - 1,
        1
    );

    return date.toLocaleDateString("en-MY", {
        month: "long",
        year: "numeric"
    });
}

/* =====================================================
   FORMAT HELPERS
===================================================== */

function formatCurrency(value) {
    const amount = Number(value ?? 0);

    return new Intl.NumberFormat("en-MY", {
        style: "currency",
        currency: "MYR",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    }).format(Number.isFinite(amount) ? amount : 0);
}

function formatNumber(value) {
    const number = Number(value ?? 0);

    return new Intl.NumberFormat("en-MY", {
        maximumFractionDigits: 2
    }).format(Number.isFinite(number) ? number : 0);
}

function formatStatus(value) {
    if (!value) return "—";

    return String(value)
        .toLowerCase()
        .replaceAll("_", " ")
        .replace(/\b\w/g, character => character.toUpperCase());
}

function escapeHTML(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}

function safeNumber(value) {
    const number = Number(value ?? 0);

    return Number.isFinite(number) ? number : 0;
}

/* =====================================================
   API
===================================================== */

async function apiRequest(endpoint, options = {}) {
    const response = await fetch(endpoint, {
        credentials: "same-origin",
        ...options,
        headers: {
            Accept: "application/json",
            ...(options.body ? { "Content-Type": "application/json" } : {}),
            ...(options.headers || {})
        }
    });

    const responseText = await response.text();

    let data = null;

    if (responseText) {
        try {
            data = JSON.parse(responseText);
        } catch {
            throw new Error(
                `The server returned invalid JSON for ${endpoint}.`
            );
        }
    }

    if (!response.ok) {
        throw new Error(
            data?.message ||
            data?.error ||
            `Request failed with HTTP ${response.status}.`
        );
    }

    return data;
}

async function apiGet(endpoint) {
    return apiRequest(endpoint, {
        method: "GET"
    });
}

async function apiPost(endpoint, body) {
    return apiRequest(endpoint, {
        method: "POST",
        body: JSON.stringify(body)
    });
}

function buildReportURL(path, includeDates = true) {
    const url = new URL(
        `${REPORT_API}/${path}`,
        window.location.origin
    );

    if (includeDates) {
        url.search = getDateQuery();
    }

    return url.pathname + url.search;
}

/* =====================================================
   STATUS
===================================================== */

function setStatus(message, isError = false) {
    const element = document.getElementById("report-status");

    if (!element) return;

    element.textContent = message;
    element.classList.add("is-visible");
    element.classList.toggle("is-error", isError);
}

function clearStatus() {
    const element = document.getElementById("report-status");

    if (!element) return;

    element.textContent = "";
    element.classList.remove("is-visible", "is-error");
}

function setLoading(message = "Loading report data...") {
    document.getElementById("report-view").innerHTML = `
        <div class="report-loading">
            ${escapeHTML(message)}
        </div>
    `;
}

/* =====================================================
   NAVIGATION
===================================================== */

function switchReport(reportName) {
    if (!REPORT_CONFIG[reportName]) return;
    if (reportState.loading) return;

    reportState.current = reportName;

    document.querySelectorAll(".report-tab").forEach(button => {
        const active = button.dataset.report === reportName;

        button.classList.toggle("is-active", active);
        button.setAttribute(
            "aria-current",
            active ? "page" : "false"
        );
    });

    // Switching tabs never saves configuration.
    loadCurrentReport(false);
}

function updateReportHeading() {
    const config = REPORT_CONFIG[reportState.current];

    document.getElementById("report-title").textContent =
        config.title;

    document.getElementById("report-subtitle").textContent =
        config.subtitle;

    document.getElementById("report-date-label").textContent =
        reportState.current === "inventory"
            ? "Current Stock"
            : formatDateRange();
}

/* =====================================================
   FILTERS
===================================================== */

function applyFilters() {
    if (reportState.loading) return;

    const startDate =
        document.getElementById("start-date").value;

    const endDate =
        document.getElementById("end-date").value;

    const topN =
        Number(document.getElementById("top-n").value);

    if (!startDate || !endDate) {
        setStatus(
            "Please select both start date and end date.",
            true
        );
        return;
    }

    if (startDate > endDate) {
        setStatus(
            "Start date cannot be after end date.",
            true
        );
        return;
    }

    if (![5, 10, 15, 20].includes(topN)) {
        setStatus(
            "Invalid Top Products selection.",
            true
        );
        return;
    }

    reportState.startDate = startDate;
    reportState.endDate = endDate;
    reportState.topN = topN;

    // Only Apply Filters enables configuration saving.
    loadCurrentReport(true);
}

/* =====================================================
   REPORT CONFIGURATION
===================================================== */

function buildConfigurationPayload() {
    const config = REPORT_CONFIG[reportState.current];

    if (!config) {
        throw new Error("Invalid report type.");
    }

    const isInventory =
        reportState.current === "inventory";

    const isTopProducts =
        reportState.current === "top-products";

    const isMonthlySales =
        reportState.current === "monthly-sales";

    const filterOptions = {
        report: reportState.current,
        startDate: isInventory ? null : reportState.startDate,
        endDate: isInventory ? null : reportState.endDate,
        topN: isTopProducts ? reportState.topN : null
    };

    return {
        reportName: config.title,
        reportType: config.type,

        dateRangeType: isInventory
            ? "ALL_TIME"
            : "CUSTOM",

        startDate: isInventory
            ? null
            : reportState.startDate,

        endDate: isInventory
            ? null
            : reportState.endDate,

        filterOptions: JSON.stringify(filterOptions),

        groupBy: isMonthlySales
            ? "MONTH"
            : null,

        sortBy: isTopProducts
            ? "totalQuantity"
            : null,

        sortDirection: isTopProducts
            ? "DESC"
            : null,

        chartType: isMonthlySales
            ? "BAR"
            : null,

        topN: isTopProducts
            ? reportState.topN
            : null
    };
}

async function saveReportConfiguration() {
    const payload = buildConfigurationPayload();

    return apiPost(CONFIGURATION_API, payload);
}

/* =====================================================
   LOAD REPORT
===================================================== */

async function loadCurrentReport(shouldSave = false) {
    if (reportState.loading) return;

    reportState.loading = true;

    clearStatus();
    updateReportHeading();
    setLoading();

    const refreshButton =
        document.getElementById("refresh-report-button");

    refreshButton.disabled = true;

    try {
        switch (reportState.current) {
            case "overview":
                await loadOverview();
                break;

            case "sales":
                await loadSalesReport();
                break;

            case "purchases":
                await loadPurchaseReport();
                break;

            case "profit":
                await loadProfitReport();
                break;

            case "inventory":
                await loadInventoryReport();
                break;

            case "top-products":
                await loadTopProductsReport();
                break;

            case "monthly-sales":
                await loadMonthlySalesReport();
                break;

            default:
                throw new Error("Unknown report type.");
        }

        updateGeneratedTime();

        // Save only after the report has loaded successfully.
        if (shouldSave) {
            try {
                await saveReportConfiguration();

            } catch (saveError) {
                console.error(
                    "Configuration saving failed:",
                    saveError
                );

                setStatus(
                    `Report loaded, but configuration saving failed: ${saveError.message}`,
                    true
                );
            }
        }

    } catch (error) {
        console.error("Report loading failed:", error);

        document.getElementById("report-view").innerHTML = `
            <div class="report-error">
                <div>
                    <strong>Unable to load report</strong>
                    <p>${escapeHTML(error.message)}</p>
                </div>
            </div>
        `;

        setStatus(error.message, true);

    } finally {
        reportState.loading = false;
        refreshButton.disabled = false;
    }
}

/* =====================================================
   OVERVIEW
===================================================== */

async function loadOverview() {
    const requests = await Promise.allSettled([
        apiGet(buildReportURL("dashboard")),
        apiGet(buildReportURL("monthly-sales")),
        apiGet(buildReportURL("inventory", false)),
        apiGet(
            buildReportURL("top-selling-products") +
            "&topN=5"
        )
    ]);

    const [
        dashboardResult,
        monthlyResult,
        inventoryResult,
        topResult
    ] = requests;

    const failed = [];

    if (dashboardResult.status === "fulfilled") {
        reportState.data.dashboard = dashboardResult.value;
    } else {
        failed.push("Dashboard");
    }

    if (monthlyResult.status === "fulfilled") {
        reportState.data.monthly = monthlyResult.value;
    } else {
        failed.push("Monthly Sales");
    }

    if (inventoryResult.status === "fulfilled") {
        reportState.data.inventory = inventoryResult.value;
    } else {
        failed.push("Inventory");
    }

    if (topResult.status === "fulfilled") {
        reportState.data.topProducts = topResult.value;
    } else {
        failed.push("Top Products");
    }

    renderOverview();

    if (failed.length) {
        setStatus(
            `Some overview data could not be loaded: ${failed.join(", ")}.`,
            true
        );

        // A partial overview is not considered a successful report.
        throw new Error(
            `Unable to load: ${failed.join(", ")}.`
        );
    }
}

function renderOverview() {
    const dashboard = reportState.data.dashboard;
    const inventory = reportState.data.inventory;
    const monthly = reportState.data.monthly;
    const top = reportState.data.topProducts;

    const metrics = dashboard ? [
        {
            label: "Total Sales",
            value: formatCurrency(dashboard.totalSales),
            description: `${formatNumber(dashboard.totalSalesTransactions)} completed transactions`
        },
        {
            label: "Total Purchases",
            value: formatCurrency(dashboard.totalPurchases),
            description: `${formatNumber(dashboard.totalPurchaseTransactions)} valid transactions`
        },
        {
            label: "Total Products",
            value: formatNumber(dashboard.totalProducts),
            description: "Active products"
        },
        {
            label: "Low Stock",
            value: formatNumber(dashboard.lowStockCount),
            description: `${formatNumber(dashboard.outOfStockCount)} out of stock`
        }
    ] : [];

    let html = metrics.length
        ? renderMetricCards(metrics)
        : renderInlineError("Dashboard statistics are unavailable.");

    html += `
        <div class="report-grid-two">
            <section class="report-card">
                <div class="report-card-heading">
                    <div>
                        <h3>Monthly Sales</h3>
                        <p>Completed sales by month</p>
                    </div>
                </div>

                ${
        monthly
            ? `<div class="report-chart-wrap">
                               <canvas id="overview-monthly-chart"></canvas>
                           </div>`
            : renderInlineError("Monthly sales data unavailable.")
    }
            </section>

            <section class="report-card">
                <div class="report-card-heading">
                    <div>
                        <h3>Current Stock Status</h3>
                        <p>Active product stock levels</p>
                    </div>
                </div>

                ${
        inventory
            ? `<div class="report-chart-wrap report-chart-wrap--small">
                               <canvas id="overview-stock-chart"></canvas>
                           </div>

                           <div class="inventory-summary-list">
                               <div class="inventory-summary-row">
                                   <span>Total Products</span>
                                   <strong>${formatNumber(inventory.totalProducts)}</strong>
                               </div>

                               <div class="inventory-summary-row">
                                   <span>Total Quantity</span>
                                   <strong>${formatNumber(inventory.totalQuantity)}</strong>
                               </div>

                               <div class="inventory-summary-row">
                                   <span>Inventory Value</span>
                                   <strong>${formatCurrency(inventory.totalInventoryValue)}</strong>
                               </div>

                               <div class="inventory-summary-row">
                                   <span>Low Stock</span>
                                   <strong>${formatNumber(inventory.lowStockCount)}</strong>
                               </div>

                               <div class="inventory-summary-row">
                                   <span>Out of Stock</span>
                                   <strong>${formatNumber(inventory.outOfStockCount)}</strong>
                               </div>
                           </div>`
            : renderInlineError("Inventory data unavailable.")
    }
            </section>
        </div>
    `;

    html += top
        ? renderTopProductsTable(
            top.products || [],
            "Top 5 Selling Products"
        )
        : renderInlineError("Top selling products are unavailable.");

    document.getElementById("report-view").innerHTML = html;

    if (monthly) {
        renderMonthlyChart(
            "overview-monthly-chart",
            monthly.chartData || []
        );
    }

    if (inventory) {
        renderStockChart(
            "overview-stock-chart",
            inventory
        );
    }
}

/* =====================================================
   SALES REPORT
===================================================== */

async function loadSalesReport() {
    const data = await apiGet(
        buildReportURL("sales")
    );

    reportState.data.sales = data;

    renderSalesReport(data);
}

function renderSalesReport(data) {
    const sales = Array.isArray(data.sales)
        ? data.sales
        : [];

    const metrics = [
        {
            label: "Total Sales",
            value: formatCurrency(data.totalSales),
            description: "Completed sales amount"
        },
        {
            label: "Total Transactions",
            value: formatNumber(data.totalTransactions),
            description: "Completed sales transactions"
        }
    ];

    document.getElementById("report-view").innerHTML = `
        ${renderMetricCards(metrics)}

        ${renderTransactionTable({
        title: "Sales Transactions",
        records: sales,
        numberKey: "salesNumber",
        dateKey: "salesDate",
        amountKey: "totalAmount",
        statusKey: "status"
    })}
    `;
}

/* =====================================================
   PURCHASE REPORT
===================================================== */

async function loadPurchaseReport() {
    const data = await apiGet(
        buildReportURL("purchases")
    );

    reportState.data.purchases = data;

    renderPurchaseReport(data);
}

function renderPurchaseReport(data) {
    const purchases = Array.isArray(data.purchases)
        ? data.purchases
        : [];

    const metrics = [
        {
            label: "Total Purchases",
            value: formatCurrency(data.totalPurchases),
            description: "Received and partially received purchase amount"
        },
        {
            label: "Total Transactions",
            value: formatNumber(data.totalTransactions),
            description: "Valid purchase transactions"
        }
    ];

    document.getElementById("report-view").innerHTML = `
        ${renderMetricCards(metrics)}

        ${renderTransactionTable({
        title: "Purchase Transactions",
        records: purchases,
        numberKey: "purchaseNumber",
        dateKey: "purchaseDate",
        amountKey: "totalAmount",
        statusKey: "status"
    })}
    `;
}

/* =====================================================
   PROFIT REPORT
===================================================== */

async function loadProfitReport() {
    const data = await apiGet(
        buildReportURL("profit")
    );

    reportState.data.profit = data;

    renderProfitReport(data);
}

function renderProfitReport(data) {
    const metrics = [
        {
            label: "Total Revenue",
            value: formatCurrency(data.totalRevenue),
            description: "Revenue from completed sales"
        },
        {
            label: "Total Cost",
            value: formatCurrency(data.totalCost),
            description: "Calculated product cost"
        },
        {
            label: "Gross Profit",
            value: formatCurrency(data.grossProfit),
            description: "Revenue minus cost"
        }
    ];

    document.getElementById("report-view").innerHTML = `
        ${renderMetricCards(metrics)}

        <section class="report-card">
            <div class="report-card-heading">
                <div>
                    <h3>Profit Breakdown</h3>
                    <p>Based on the selected date range</p>
                </div>
            </div>

            <div class="report-chart-wrap report-chart-wrap--small">
                <canvas id="profit-chart"></canvas>
            </div>
        </section>
    `;

    renderProfitChart("profit-chart", data);
}

/* =====================================================
   INVENTORY REPORT
===================================================== */

async function loadInventoryReport() {
    const data = await apiGet(
        buildReportURL("inventory", false)
    );

    reportState.data.inventory = data;

    renderInventoryReport(data);
}

function renderInventoryReport(data) {
    const products = Array.isArray(data.products)
        ? data.products
        : [];

    const metrics = [
        {
            label: "Total Products",
            value: formatNumber(data.totalProducts),
            description: "Active products"
        },
        {
            label: "Total Quantity",
            value: formatNumber(data.totalQuantity),
            description: "Current inventory quantity"
        },
        {
            label: "Inventory Value",
            value: formatCurrency(data.totalInventoryValue),
            description: "Quantity multiplied by cost price"
        },
        {
            label: "Low Stock",
            value: formatNumber(data.lowStockCount),
            description: `${formatNumber(data.outOfStockCount)} out of stock`
        }
    ];

    document.getElementById("report-view").innerHTML = `
        ${renderMetricCards(metrics)}

        <div class="report-grid-two">
            <section class="report-card">
                <div class="report-card-heading">
                    <div>
                        <h3>Stock Status</h3>
                        <p>Product count by stock status</p>
                    </div>
                </div>

                <div class="report-chart-wrap report-chart-wrap--small">
                    <canvas id="inventory-stock-chart"></canvas>
                </div>
            </section>

            <section class="report-card">
                <div class="report-card-heading">
                    <div>
                        <h3>Inventory Summary</h3>
                        <p>Current stock overview</p>
                    </div>
                </div>

                <div class="inventory-summary-list">
                    <div class="inventory-summary-row">
                        <span>Total Products</span>
                        <strong>${formatNumber(data.totalProducts)}</strong>
                    </div>

                    <div class="inventory-summary-row">
                        <span>Total Quantity</span>
                        <strong>${formatNumber(data.totalQuantity)}</strong>
                    </div>

                    <div class="inventory-summary-row">
                        <span>Total Inventory Value</span>
                        <strong>${formatCurrency(data.totalInventoryValue)}</strong>
                    </div>

                    <div class="inventory-summary-row">
                        <span>Low Stock</span>
                        <strong>${formatNumber(data.lowStockCount)}</strong>
                    </div>

                    <div class="inventory-summary-row">
                        <span>Out of Stock</span>
                        <strong>${formatNumber(data.outOfStockCount)}</strong>
                    </div>
                </div>
            </section>
        </div>

        ${renderInventoryTable(products)}
    `;

    renderStockChart("inventory-stock-chart", data);
}

/* =====================================================
   TOP SELLING PRODUCTS
===================================================== */

async function loadTopProductsReport() {
    const url =
        `${buildReportURL("top-selling-products")}&topN=${reportState.topN}`;

    const data = await apiGet(url);

    reportState.data.topProducts = data;

    renderTopProductsReport(data);
}

function renderTopProductsReport(data) {
    const products = Array.isArray(data.products)
        ? data.products
        : [];

    const totalQuantity = products.reduce(
        (total, product) =>
            total + safeNumber(product.totalQuantity),
        0
    );

    const totalSales = products.reduce(
        (total, product) =>
            total + safeNumber(product.totalSales),
        0
    );

    const metrics = [
        {
            label: "Products Displayed",
            value: formatNumber(products.length),
            description: `Top ${formatNumber(data.topN)} products`
        },
        {
            label: "Total Quantity Sold",
            value: formatNumber(totalQuantity),
            description: "Quantity sold by listed products"
        },
        {
            label: "Total Sales",
            value: formatCurrency(totalSales),
            description: "Sales amount of listed products"
        }
    ];

    document.getElementById("report-view").innerHTML = `
        ${renderMetricCards(metrics)}

        ${renderTopProductsTable(
        products,
        "Top Selling Products"
    )}
    `;
}

/* =====================================================
   MONTHLY SALES
===================================================== */

async function loadMonthlySalesReport() {
    const data = await apiGet(
        buildReportURL("monthly-sales")
    );

    reportState.data.monthly = data;

    renderMonthlySalesReport(data);
}

function renderMonthlySalesReport(data) {
    const chartData = Array.isArray(data.chartData)
        ? data.chartData
        : [];

    const totalSales = chartData.reduce(
        (total, item) =>
            total + safeNumber(item.totalSales),
        0
    );

    const metrics = [
        {
            label: "Total Sales",
            value: formatCurrency(totalSales),
            description: "Total of returned monthly sales data"
        },
        {
            label: "Months With Sales",
            value: formatNumber(chartData.length),
            description: "Months returned by Backend"
        }
    ];

    document.getElementById("report-view").innerHTML = `
        ${renderMetricCards(metrics)}

        <section class="report-card">
            <div class="report-card-heading">
                <div>
                    <h3>Monthly Sales Performance</h3>
                    <p>Completed sales grouped by month</p>
                </div>
            </div>

            <div class="report-chart-wrap">
                <canvas id="monthly-sales-chart"></canvas>
            </div>
        </section>

        ${renderMonthlySalesTable(chartData)}
    `;

    renderMonthlyChart(
        "monthly-sales-chart",
        chartData
    );
}

/* =====================================================
   HTML RENDER HELPERS
===================================================== */

function renderMetricCards(metrics) {
    if (!metrics.length) return "";

    return `
        <div class="report-metric-grid">
            ${metrics.map(metric => `
                <article class="report-metric-card">
                    <span class="report-metric-label">
                        ${escapeHTML(metric.label)}
                    </span>

                    <strong class="report-metric-value">
                        ${escapeHTML(metric.value)}
                    </strong>

                    <span class="report-metric-description">
                        ${escapeHTML(metric.description)}
                    </span>
                </article>
            `).join("")}
        </div>
    `;
}

function renderInlineError(message) {
    return `
        <div class="report-empty">
            ${escapeHTML(message)}
        </div>
    `;
}

function renderEmptyTableRow(columnCount) {
    return `
        <tr>
            <td colspan="${columnCount}" class="report-table-empty">
                No records found for this report.
            </td>
        </tr>
    `;
}

/* =====================================================
   TRANSACTION TABLE
===================================================== */

function renderTransactionTable(config) {
    const records = Array.isArray(config.records)
        ? config.records
        : [];

    const rows = records.length
        ? records.map(record => `
            <tr>
                <td class="primary-cell">
                    ${escapeHTML(record[config.numberKey] ?? "—")}
                </td>

                <td>
                    ${escapeHTML(formatDate(record[config.dateKey]))}
                </td>

                <td class="text-right">
                    ${escapeHTML(formatCurrency(record[config.amountKey]))}
                </td>

                <td>
                    ${renderStatusBadge(record[config.statusKey])}
                </td>
            </tr>
        `).join("")
        : renderEmptyTableRow(4);

    return `
        <section class="report-table-card">
            <div class="report-table-heading">
                <h3>${escapeHTML(config.title)}</h3>
                <span>${formatNumber(records.length)} records</span>
            </div>

            <div class="report-table-scroll">
                <table class="report-table">
                    <thead>
                        <tr>
                            <th>Document Number</th>
                            <th>Date</th>
                            <th class="text-right">Amount</th>
                            <th>Status</th>
                        </tr>
                    </thead>

                    <tbody>${rows}</tbody>
                </table>
            </div>
        </section>
    `;
}

/* =====================================================
   INVENTORY TABLE
===================================================== */

function renderInventoryTable(products) {
    const rows = products.length
        ? products.map(product => `
            <tr>
                <td>
                    ${escapeHTML(product.productCode ?? "—")}
                </td>

                <td class="primary-cell">
                    ${escapeHTML(product.productName ?? "—")}
                </td>

                <td class="text-right">
                    ${formatNumber(product.quantity)}
                </td>

                <td class="text-right">
                    ${formatNumber(product.minimumStock)}
                </td>

                <td class="text-right">
                    ${formatCurrency(product.costPrice)}
                </td>

                <td class="text-right">
                    ${formatCurrency(product.stockValue)}
                </td>

                <td>
                    ${renderStatusBadge(product.stockStatus)}
                </td>
            </tr>
        `).join("")
        : renderEmptyTableRow(7);

    return `
        <section class="report-table-card">
            <div class="report-table-heading">
                <h3>Inventory Products</h3>
                <span>${formatNumber(products.length)} products</span>
            </div>

            <div class="report-table-scroll">
                <table class="report-table">
                    <thead>
                        <tr>
                            <th>Product Code</th>
                            <th>Product Name</th>
                            <th class="text-right">Quantity</th>
                            <th class="text-right">Minimum Stock</th>
                            <th class="text-right">Cost Price</th>
                            <th class="text-right">Stock Value</th>
                            <th>Stock Status</th>
                        </tr>
                    </thead>

                    <tbody>${rows}</tbody>
                </table>
            </div>
        </section>
    `;
}

/* =====================================================
   TOP PRODUCTS TABLE
===================================================== */

function renderTopProductsTable(products, title) {
    const rows = products.length
        ? products.map((product, index) => `
            <tr>
                <td class="text-center">
                    ${index + 1}
                </td>

                <td class="primary-cell">
                    ${escapeHTML(product.productName ?? "—")}
                </td>

                <td class="text-right">
                    ${formatNumber(product.totalQuantity)}
                </td>

                <td class="text-right">
                    ${formatCurrency(product.totalSales)}
                </td>
            </tr>
        `).join("")
        : renderEmptyTableRow(4);

    return `
        <section class="report-table-card">
            <div class="report-table-heading">
                <h3>${escapeHTML(title)}</h3>
                <span>${formatNumber(products.length)} products</span>
            </div>

            <div class="report-table-scroll">
                <table class="report-table">
                    <thead>
                        <tr>
                            <th class="text-center">Rank</th>
                            <th>Product Name</th>
                            <th class="text-right">Quantity Sold</th>
                            <th class="text-right">Total Sales</th>
                        </tr>
                    </thead>

                    <tbody>${rows}</tbody>
                </table>
            </div>
        </section>
    `;
}

/* =====================================================
   MONTHLY SALES TABLE
===================================================== */

function renderMonthlySalesTable(chartData) {
    const rows = chartData.length
        ? chartData.map(item => `
            <tr>
                <td class="primary-cell">
                    ${escapeHTML(formatMonth(item.month))}
                </td>

                <td class="text-right">
                    ${formatCurrency(item.totalSales)}
                </td>
            </tr>
        `).join("")
        : renderEmptyTableRow(2);

    return `
        <section class="report-table-card">
            <div class="report-table-heading">
                <h3>Monthly Sales Records</h3>
                <span>${formatNumber(chartData.length)} months</span>
            </div>

            <div class="report-table-scroll">
                <table class="report-table">
                    <thead>
                        <tr>
                            <th>Month</th>
                            <th class="text-right">Total Sales</th>
                        </tr>
                    </thead>

                    <tbody>${rows}</tbody>
                </table>
            </div>
        </section>
    `;
}

/* =====================================================
   STATUS BADGE
===================================================== */

function renderStatusBadge(status) {
    const raw = String(status ?? "").toUpperCase();

    const classMap = {
        COMPLETED: "completed",
        RECEIVED: "received",
        PARTIALLY_RECEIVED: "partially-received",
        NORMAL: "normal",
        LOW_STOCK: "low-stock",
        OUT_OF_STOCK: "out-of-stock"
    };

    const badgeClass = classMap[raw] || "";

    return `
        <span class="report-status-badge report-status-badge--${badgeClass}">
            ${escapeHTML(formatStatus(raw))}
        </span>
    `;
}

/* =====================================================
   CHART HELPERS
===================================================== */

function destroyChart(canvasId) {
    if (reportState.charts[canvasId]) {
        reportState.charts[canvasId].destroy();
        delete reportState.charts[canvasId];
    }
}

function chartBaseOptions() {
    return {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: {
                position: "bottom",
                labels: {
                    color: "#647587",
                    boxWidth: 10,
                    boxHeight: 10,
                    padding: 17,
                    font: {
                        size: 11
                    }
                }
            },
            tooltip: {
                callbacks: {
                    label(context) {
                        const value =
                            context.parsed?.y ?? context.parsed;

                        return `${context.dataset.label || context.label}: ${formatCurrency(value)}`;
                    }
                }
            }
        }
    };
}

function renderMonthlyChart(canvasId, chartData) {
    const canvas = document.getElementById(canvasId);

    if (!canvas || typeof Chart === "undefined") return;

    destroyChart(canvasId);

    const labels = chartData.map(
        item => formatMonth(item.month)
    );

    const values = chartData.map(
        item => safeNumber(item.totalSales)
    );

    reportState.charts[canvasId] = new Chart(canvas, {
        type: "bar",
        data: {
            labels,
            datasets: [{
                label: "Sales",
                data: values,
                backgroundColor: "rgba(28, 103, 206, 0.78)",
                borderColor: "#1c67ce",
                borderWidth: 1,
                borderRadius: 5,
                maxBarThickness: 42
            }]
        },
        options: {
            ...chartBaseOptions(),
            plugins: {
                ...chartBaseOptions().plugins,
                legend: {
                    display: false
                },
                tooltip: {
                    callbacks: {
                        label(context) {
                            return `Sales: ${formatCurrency(context.parsed.y)}`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    grid: {
                        display: false
                    },
                    ticks: {
                        color: "#718296",
                        font: {
                            size: 10
                        }
                    }
                },
                y: {
                    beginAtZero: true,
                    grid: {
                        color: "#e8edf3"
                    },
                    ticks: {
                        color: "#718296",
                        callback(value) {
                            return formatCurrency(value);
                        }
                    }
                }
            }
        }
    });
}

function renderStockChart(canvasId, inventory) {
    const canvas = document.getElementById(canvasId);

    if (!canvas || typeof Chart === "undefined") return;

    destroyChart(canvasId);

    const products = Array.isArray(inventory.products)
        ? inventory.products
        : [];

    const normalCount = products.filter(
        item => item.stockStatus === "NORMAL"
    ).length;

    const lowStockCount =
        safeNumber(inventory.lowStockCount);

    const outOfStockCount =
        safeNumber(inventory.outOfStockCount);

    reportState.charts[canvasId] = new Chart(canvas, {
        type: "doughnut",
        data: {
            labels: [
                "Normal",
                "Low Stock",
                "Out of Stock"
            ],
            datasets: [{
                data: [
                    normalCount,
                    lowStockCount,
                    outOfStockCount
                ],
                backgroundColor: [
                    "#169b7c",
                    "#f5a524",
                    "#e65663"
                ],
                borderWidth: 0,
                hoverOffset: 5
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: "68%",
            plugins: {
                legend: {
                    position: "bottom",
                    labels: {
                        color: "#647587",
                        padding: 16,
                        boxWidth: 10,
                        font: {
                            size: 10
                        }
                    }
                },
                tooltip: {
                    callbacks: {
                        label(context) {
                            return `${context.label}: ${formatNumber(context.parsed)} products`;
                        }
                    }
                }
            }
        }
    });
}

function renderProfitChart(canvasId, profit) {
    const canvas = document.getElementById(canvasId);

    if (!canvas || typeof Chart === "undefined") return;

    destroyChart(canvasId);

    reportState.charts[canvasId] = new Chart(canvas, {
        type: "bar",
        data: {
            labels: [
                "Revenue",
                "Cost",
                "Gross Profit"
            ],
            datasets: [{
                label: "Amount",
                data: [
                    safeNumber(profit.totalRevenue),
                    safeNumber(profit.totalCost),
                    safeNumber(profit.grossProfit)
                ],
                backgroundColor: [
                    "#1c67ce",
                    "#8352e8",
                    "#169b7c"
                ],
                borderRadius: 5,
                maxBarThickness: 75
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    callbacks: {
                        label(context) {
                            return formatCurrency(context.parsed.y);
                        }
                    }
                }
            },
            scales: {
                x: {
                    grid: {
                        display: false
                    }
                },
                y: {
                    beginAtZero: true,
                    grid: {
                        color: "#e8edf3"
                    },
                    ticks: {
                        callback(value) {
                            return formatCurrency(value);
                        }
                    }
                }
            }
        }
    });
}

/* =====================================================
   PDF EXPORT
===================================================== */

async function exportCurrentReportPDF() {
    const exportButton =
        document.getElementById("export-pdf-button");

    if (reportState.loading) {
        setStatus(
            "Please wait until the report finishes loading.",
            true
        );
        return;
    }

    if (!window.jspdf?.jsPDF) {
        setStatus(
            "PDF library is unavailable. Check your internet connection.",
            true
        );
        return;
    }

    if (!document.querySelector(
        "#report-view .report-card, " +
        "#report-view .report-table-card, " +
        "#report-view .report-metric-card"
    )) {
        setStatus(
            "There is no report data to export.",
            true
        );
        return;
    }

    exportButton.disabled = true;
    exportButton.textContent = "Generating PDF...";

    try {
        const { jsPDF } = window.jspdf;

        const doc = new jsPDF({
            orientation: "landscape",
            unit: "mm",
            format: "a4"
        });

        const pageWidth =
            doc.internal.pageSize.getWidth();

        const pageHeight =
            doc.internal.pageSize.getHeight();

        const margin = 14;

        const title =
            REPORT_CONFIG[reportState.current].title;

        doc.setFont("helvetica", "bold");
        doc.setFontSize(20);
        doc.setTextColor(19, 46, 75);
        doc.text("SmartStock", margin, 17);

        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        doc.setTextColor(105, 122, 140);
        doc.text(
            "INVENTORY MANAGEMENT SYSTEM",
            margin,
            23
        );

        doc.setFont("helvetica", "bold");
        doc.setFontSize(16);
        doc.setTextColor(28, 65, 101);
        doc.text(title, margin, 34);

        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        doc.setTextColor(95, 110, 128);

        const dateText =
            reportState.current === "inventory"
                ? "Date Range: Current Stock"
                : `Date Range: ${formatDateRange()}`;

        doc.text(dateText, margin, 41);

        doc.text(
            `Generated: ${new Date().toLocaleString("en-MY")}`,
            pageWidth - margin,
            41,
            { align: "right" }
        );

        doc.setDrawColor(220, 228, 237);
        doc.line(
            margin,
            46,
            pageWidth - margin,
            46
        );

        let y = 53;

        addPDFMetrics(doc, margin, y);

        y = doc.lastAutoTable
            ? doc.lastAutoTable.finalY + 9
            : y;

        const chartCanvases = Array.from(
            document.querySelectorAll(
                "#report-view .report-chart-wrap canvas"
            )
        );

        for (const canvas of chartCanvases) {
            if (canvas.width <= 0 || canvas.height <= 0) {
                continue;
            }

            const image =
                canvas.toDataURL("image/png", 1);

            const maxWidth = pageWidth - margin * 2;
            const maxHeight = 65;

            const ratio = Math.min(
                maxWidth / canvas.width,
                maxHeight / canvas.height
            );

            const imageWidth = canvas.width * ratio;
            const imageHeight = canvas.height * ratio;

            if (
                y + imageHeight >
                pageHeight - 18
            ) {
                doc.addPage();
                y = 18;
            }

            doc.addImage(
                image,
                "PNG",
                margin,
                y,
                imageWidth,
                imageHeight
            );

            y += imageHeight + 8;
        }

        const tables = Array.from(
            document.querySelectorAll(
                "#report-view table.report-table"
            )
        );

        for (const table of tables) {
            const heading = table
                .closest(".report-table-card")
                ?.querySelector(".report-table-heading h3")
                ?.textContent || "Report Data";

            const head = Array.from(
                table.querySelectorAll("thead tr")
            ).map(row =>
                Array.from(
                    row.querySelectorAll("th")
                ).map(cell =>
                    cell.innerText.trim()
                )
            );

            const body = Array.from(
                table.querySelectorAll("tbody tr")
            )
                .filter(row =>
                    !row.querySelector(".report-table-empty")
                )
                .map(row =>
                    Array.from(
                        row.querySelectorAll("td")
                    ).map(cell =>
                        cell.innerText.trim()
                    )
                );

            if (!head.length) continue;

            if (y > pageHeight - 35) {
                doc.addPage();
                y = 18;
            }

            doc.setFont("helvetica", "bold");
            doc.setFontSize(11);
            doc.setTextColor(32, 57, 84);
            doc.text(heading, margin, y);

            doc.autoTable({
                startY: y + 4,
                head,
                body,
                theme: "grid",
                margin: {
                    left: margin,
                    right: margin
                },
                styles: {
                    font: "helvetica",
                    fontSize: 8,
                    cellPadding: 3,
                    textColor: [64, 86, 109],
                    lineColor: [230, 236, 243],
                    lineWidth: 0.15
                },
                headStyles: {
                    fillColor: [242, 246, 251],
                    textColor: [75, 97, 120],
                    fontStyle: "bold"
                },
                alternateRowStyles: {
                    fillColor: [250, 252, 254]
                }
            });

            y = doc.lastAutoTable.finalY + 10;
        }

        const pageCount = doc.getNumberOfPages();

        for (let page = 1; page <= pageCount; page++) {
            doc.setPage(page);

            doc.setFont("helvetica", "normal");
            doc.setFontSize(8);
            doc.setTextColor(140, 151, 164);

            doc.text(
                "SmartStock Inventory Management System",
                margin,
                pageHeight - 8
            );

            doc.text(
                `Page ${page} of ${pageCount}`,
                pageWidth - margin,
                pageHeight - 8,
                { align: "right" }
            );
        }

        const fileDate =
            new Date().toISOString().slice(0, 10);

        const fileName =
            `SmartStock-${reportState.current}-${fileDate}.pdf`;

        doc.save(fileName);

        setStatus("PDF exported successfully.");

    } catch (error) {
        console.error("PDF export failed:", error);

        setStatus(
            `PDF export failed: ${error.message}`,
            true
        );

    } finally {
        exportButton.disabled = false;
        exportButton.innerHTML = "<span>↓</span> Export PDF";
    }
}

function addPDFMetrics(doc, margin, startY) {
    const metricCards = Array.from(
        document.querySelectorAll(
            "#report-view .report-metric-card"
        )
    );

    if (!metricCards.length) return;

    const labels = metricCards.map(card =>
        card.querySelector(".report-metric-label")
            ?.innerText.trim() || ""
    );

    const values = metricCards.map(card =>
        card.querySelector(".report-metric-value")
            ?.innerText.trim() || ""
    );

    const descriptions = metricCards.map(card =>
        card.querySelector(".report-metric-description")
            ?.innerText.trim() || ""
    );

    const body = labels.map((label, index) => [
        label,
        values[index],
        descriptions[index]
    ]);

    doc.autoTable({
        startY,
        head: [["Metric", "Value", "Description"]],
        body,
        theme: "grid",
        margin: {
            left: margin,
            right: margin
        },
        styles: {
            font: "helvetica",
            fontSize: 8,
            cellPadding: 3,
            textColor: [64, 86, 109],
            lineColor: [230, 236, 243],
            lineWidth: 0.15
        },
        headStyles: {
            fillColor: [242, 246, 251],
            textColor: [75, 97, 120],
            fontStyle: "bold"
        }
    });
}

/* =====================================================
   GENERATED TIME
===================================================== */

function updateGeneratedTime() {
    const element =
        document.getElementById("report-generated-time");

    if (!element) return;

    element.textContent =
        `Last generated: ${new Date().toLocaleString("en-MY")}`;
}
