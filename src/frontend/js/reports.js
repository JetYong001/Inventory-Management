
const REPORT_CONFIG = {
    dashboard: {
        title: "Overview Report",
        subtitle: "Summary of business performance and operations.",
        endpoint: "/api/reports/dashboard",
        pdf: "/api/reports/dashboard/pdf"
    },
    sales: {
        title: "Sales Report",
        subtitle: "Sales transactions and revenue analysis.",
        endpoint: "/api/reports/sales",
        pdf: "/api/reports/sales/pdf"
    },
    purchases: {
        title: "Purchase Report",
        subtitle: "Purchase transactions and expenditure analysis.",
        endpoint: "/api/reports/purchases",
        pdf: "/api/reports/purchases/pdf"
    },
    profit: {
        title: "Profit Report",
        subtitle: "Revenue, cost and gross profit analysis.",
        endpoint: "/api/reports/profit",
        pdf: "/api/reports/profit/pdf"
    },
    inventory: {
        title: "Inventory Report",
        subtitle: "Current stock levels and inventory valuation.",
        endpoint: "/api/reports/inventory",
        pdf: "/api/reports/inventory/pdf"
    },
    "top-selling-products": {
        title: "Top Selling Products Report",
        subtitle: "Ranking of best-selling products.",
        endpoint: "/api/reports/top-selling-products",
        pdf: "/api/reports/top-selling-products/pdf"
    },
    "monthly-sales": {
        title: "Monthly Sales Report",
        subtitle: "Monthly sales performance analysis.",
        endpoint: "/api/reports/monthly-sales",
        pdf: "/api/reports/monthly-sales/pdf"
    }
};

const reportState = {
    current: "dashboard",
    data: null,
    generatedReportId: null,
    charts: {},
    loading: false
};

const elements = {
    startDate: document.getElementById("start-date"),
    endDate: document.getElementById("end-date"),
    topN: document.getElementById("top-n"),

    startDateField: document.getElementById("start-date-field"),
    endDateField: document.getElementById("end-date-field"),
    topNField: document.getElementById("top-n-field"),

    generateButton: document.getElementById("generate-button"),
    pdfButton: document.getElementById("pdf-button"),
    refreshButton: document.getElementById("refresh-button"),

    reportTitle: document.getElementById("report-title"),
    reportSubtitle: document.getElementById("report-subtitle"),
    reportPeriod: document.getElementById("report-period"),
    reportView: document.getElementById("report-view"),

    reportStatus: document.getElementById("report-status"),

    generatedBody: document.getElementById("generated-reports-body"),
    generatedCount: document.getElementById("generated-count")
};

/* =====================================================
   INITIALIZATION
===================================================== */

document.addEventListener("DOMContentLoaded", initializeReports);

async function initializeReports() {
    setDefaultDates();

    document.querySelectorAll(".report-type-card").forEach(button => {
        button.addEventListener("click", () => {
            selectReport(button.dataset.report);
        });
    });

    elements.generateButton.addEventListener(
        "click",
        generateReport
    );

    elements.pdfButton.addEventListener(
        "click",
        exportPDF
    );

    elements.refreshButton.addEventListener(
        "click",
        refreshReports
    );

    elements.generatedBody.addEventListener(
        "click",
        handleGeneratedReportAction
    );

    updateReportParameters();

    await loadGeneratedReports();
}

function setDefaultDates() {
    const now = new Date();

    const firstDay = new Date(
        now.getFullYear(),
        now.getMonth(),
        1
    );

    const lastDay = new Date(
        now.getFullYear(),
        now.getMonth() + 1,
        0
    );

    elements.startDate.value = formatInputDate(firstDay);
    elements.endDate.value = formatInputDate(lastDay);
}

function formatInputDate(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

/* =====================================================
   SELECT REPORT
===================================================== */

function selectReport(reportType) {
    if (!REPORT_CONFIG[reportType]) return;

    reportState.current = reportType;
    reportState.data = null;
    reportState.generatedReportId = null;

    destroyAllCharts();

    document.querySelectorAll(".report-type-card").forEach(button => {
        button.classList.toggle(
            "is-active",
            button.dataset.report === reportType
        );
    });

    updateReportParameters();

    const config = REPORT_CONFIG[reportType];

    elements.reportTitle.textContent = config.title;
    elements.reportSubtitle.textContent = config.subtitle;

    elements.reportPeriod.textContent = "";

    elements.reportView.innerHTML = `
        <div class="report-placeholder">
            <div class="placeholder-icon">▤</div>
            <h3>No Report Generated</h3>
            <p>Click Generate Report to retrieve the latest data.</p>
        </div>
    `;

    elements.pdfButton.disabled = true;

    hideStatus();
}

function updateReportParameters() {
    const inventory = reportState.current === "inventory";
    const topProducts = reportState.current === "top-selling-products";

    elements.startDateField.style.display =
        inventory ? "none" : "grid";

    elements.endDateField.style.display =
        inventory ? "none" : "grid";

    elements.topNField.style.display =
        topProducts ? "grid" : "none";
}

/* =====================================================
   API REQUEST
===================================================== */

async function requestJSON(url, options = {}) {
    const response = await fetch(url, {
        ...options,
        headers: {
            Accept: "application/json",
            ...(options.headers || {})
        }
    });

    const text = await response.text();

    let data = null;

    if (text) {
        try {
            data = JSON.parse(text);
        } catch {
            throw new Error("Invalid server response.");
        }
    }

    if (!response.ok) {
        throw new Error(
            data?.message ||
            data?.error ||
            `Request failed (${response.status})`
        );
    }

    return data;
}

function buildReportURL(reportType) {
    const config = REPORT_CONFIG[reportType];

    const params = new URLSearchParams();

    if (reportType !== "inventory") {
        params.set("startDate", elements.startDate.value);
        params.set("endDate", elements.endDate.value);
    }

    if (reportType === "top-selling-products") {
        params.set("topN", elements.topN.value);
    }

    const query = params.toString();

    return query
        ? `${config.endpoint}?${query}`
        : config.endpoint;
}

function validateReportParameters() {
    if (reportState.current === "inventory") {
        return true;
    }

    const startDate = elements.startDate.value;
    const endDate = elements.endDate.value;

    if (!startDate || !endDate) {
        throw new Error("Please select both start date and end date.");
    }

    if (startDate > endDate) {
        throw new Error("Start date cannot be after end date.");
    }

    return true;
}

/* =====================================================
   GENERATE REPORT
===================================================== */

async function generateReport() {
    if (reportState.loading) return;

    try {
        validateReportParameters();

        reportState.loading = true;

        setLoading(true);

        elements.reportView.innerHTML = `
            <div class="report-loading">
                Generating report...
            </div>
        `;

        hideStatus();

        const reportType = reportState.current;

        const data = await requestJSON(
            buildReportURL(reportType)
        );

        if (!data || typeof data !== "object") {
            throw new Error("No report data received.");
        }

        reportState.data = data;

        renderReport(reportType, data);

        updateReportPeriod(reportType, data);

        elements.pdfButton.disabled = false;

        await saveGeneratedReport(reportType, data);

        await loadGeneratedReports();

    } catch (error) {
        console.error("Generate report failed:", error);

        elements.reportView.innerHTML = `
            <div class="report-error">
                ${escapeHTML(error.message)}
            </div>
        `;

        elements.pdfButton.disabled = true;

        showStatus(error.message, "error");

    } finally {
        reportState.loading = false;
        setLoading(false);
    }
}

/* =====================================================
   SAVE GENERATED REPORT
===================================================== */

async function saveGeneratedReport(reportType, data) {
    const config = REPORT_CONFIG[reportType];

    const payload = {
        reportName: config.title,
        reportType: reportType.toUpperCase(),
        reportData: JSON.stringify(data),
        startDate: reportType === "inventory"
            ? null
            : elements.startDate.value,
        endDate: reportType === "inventory"
            ? null
            : elements.endDate.value
    };

    const saved = await requestJSON(
        "/api/generated-reports",
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(payload)
        }
    );

    reportState.generatedReportId = saved.id;
}

/* =====================================================
   LOAD GENERATED REPORTS
===================================================== */

async function loadGeneratedReports() {
    try {
        const reports = await requestJSON(
            "/api/generated-reports"
        );

        renderGeneratedReports(
            Array.isArray(reports) ? reports : []
        );

    } catch (error) {
        console.error("Load generated reports failed:", error);

        elements.generatedBody.innerHTML = `
            <tr>
                <td colspan="5" class="table-empty">
                    Unable to load generated reports.
                </td>
            </tr>
        `;
    }
}

function renderGeneratedReports(reports) {
    elements.generatedCount.textContent =
        `${reports.length} Reports`;

    if (!reports.length) {
        elements.generatedBody.innerHTML = `
            <tr>
                <td colspan="5" class="table-empty">
                    No generated reports found.
                </td>
            </tr>
        `;

        return;
    }

    elements.generatedBody.innerHTML = reports.map(report => {
        const reportType = String(
            report.reportType || ""
        ).replace(/_/g, " ");

        const period = report.startDate && report.endDate
            ? `${formatDate(report.startDate)} - ${formatDate(report.endDate)}`
            : "Current Stock";

        return `
            <tr>
                <td class="primary-cell">
                    ${escapeHTML(report.reportName)}
                </td>

                <td>
                    ${escapeHTML(reportType)}
                </td>

                <td>
                    ${escapeHTML(period)}
                </td>

                <td>
                    ${escapeHTML(formatDateTime(report.generatedAt))}
                </td>

                <td>
                    <div class="generated-actions">

                        <button
                            class="generated-action"
                            data-action="view"
                            data-id="${report.id}">
                            View
                        </button>

                        <button
                            class="generated-action"
                            data-action="edit"
                            data-id="${report.id}"
                            data-name="${escapeHTML(report.reportName)}">
                            Edit
                        </button>

                        <button
                            class="generated-action generated-action--delete"
                            data-action="delete"
                            data-id="${report.id}">
                            Delete
                        </button>

                    </div>
                </td>
            </tr>
        `;
    }).join("");
}

/* =====================================================
   VIEW / EDIT / DELETE GENERATED REPORT
===================================================== */

async function handleGeneratedReportAction(event) {
    const button = event.target.closest("button[data-action]");

    if (!button) return;

    const id = button.dataset.id;
    const action = button.dataset.action;

    if (!id) return;

    if (action === "view") {
        await viewGeneratedReport(id);
        return;
    }

    if (action === "edit") {
        await editGeneratedReport(
            id,
            button.dataset.name || ""
        );
        return;
    }

    if (action === "delete") {
        await deleteGeneratedReport(id);
    }
}

/* =====================================================
   EDIT GENERATED REPORT NAME
===================================================== */

async function editGeneratedReport(id, currentName) {
    const originalName = String(currentName || "").trim();

    const enteredName = prompt(
        "Enter a new report name:",
        originalName
    );

    // User clicked Cancel
    if (enteredName === null) {
        return;
    }

    const reportName = enteredName.trim();

    // Validate
    if (!reportName) {
        showStatus(
            "Report name cannot be empty.",
            "error"
        );
        return;
    }

    if (reportName.length > 150) {
        showStatus(
            "Report name must not exceed 150 characters.",
            "error"
        );
        return;
    }

    // No changes
    if (reportName === originalName) {
        return;
    }

    try {
        // Update backend
        await requestJSON(
            `/api/generated-reports/${encodeURIComponent(id)}/name`,
            {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    reportName: reportName
                })
            }
        );

        // Update currently displayed report title
        if (
            String(reportState.generatedReportId) === String(id)
        ) {
            elements.reportTitle.textContent = reportName;
        }

        // Refresh generated reports table
        await loadGeneratedReports();

        showStatus(
            "Report name updated successfully.",
            "success"
        );

    } catch (error) {
        console.error("Edit report name failed:", error);

        showStatus(
            error.message || "Unable to update report name.",
            "error"
        );
    }
}

/* =====================================================
   VIEW GENERATED REPORT
===================================================== */

async function viewGeneratedReport(id) {
    try {
        const report = await requestJSON(
            `/api/generated-reports/${id}`
        );

        const data = typeof report.reportData === "string"
            ? JSON.parse(report.reportData)
            : report.reportData;

        const reportType = String(
            report.reportType || ""
        ).toLowerCase().replace(/_/g, "-");

        if (!REPORT_CONFIG[reportType]) {
            throw new Error("Unsupported saved report type.");
        }

        reportState.current = reportType;
        reportState.data = data;
        reportState.generatedReportId = report.id;

        document.querySelectorAll(".report-type-card").forEach(button => {
            button.classList.toggle(
                "is-active",
                button.dataset.report === reportType
            );
        });

        updateReportParameters();

        if (report.startDate) {
            elements.startDate.value = report.startDate;
        }

        if (report.endDate) {
            elements.endDate.value = report.endDate;
        }

        elements.reportTitle.textContent = report.reportName;

        elements.reportSubtitle.textContent =
            "Viewing previously generated report.";

        updateReportPeriod(reportType, data);

        renderReport(reportType, data);

        elements.pdfButton.disabled = false;

        hideStatus();

        document.querySelector(".report-output-section")
            .scrollIntoView({
                behavior: "smooth",
                block: "start"
            });

    } catch (error) {
        console.error("View generated report failed:", error);
        showStatus(error.message, "error");
    }
}

/* =====================================================
   DELETE GENERATED REPORT
===================================================== */

async function deleteGeneratedReport(id) {
    if (!confirm("Are you sure you want to delete this generated report?")) {
        return;
    }

    try {
        const response = await fetch(
            `/api/generated-reports/${id}`,
            {
                method: "DELETE"
            }
        );

        if (!response.ok) {
            throw new Error("Unable to delete generated report.");
        }

        if (String(reportState.generatedReportId) === String(id)) {
            reportState.generatedReportId = null;
        }

        await loadGeneratedReports();

        showStatus("Report deleted successfully.", "success");

    } catch (error) {
        console.error("Delete report failed:", error);
        showStatus(error.message, "error");
    }
}

/* =====================================================
   REFRESH
===================================================== */

async function refreshReports() {
    await loadGeneratedReports();

    if (reportState.data) {
        await generateReport();
    }
}

/* =====================================================
   RENDER REPORT
===================================================== */

function renderReport(type, data) {
    destroyAllCharts();

    switch (type) {
        case "dashboard":
            renderDashboardReport(data);
            break;

        case "sales":
            renderSalesReport(data);
            break;

        case "purchases":
            renderPurchaseReport(data);
            break;

        case "profit":
            renderProfitReport(data);
            break;

        case "inventory":
            renderInventoryReport(data);
            break;

        case "top-selling-products":
            renderTopProductsReport(data);
            break;

        case "monthly-sales":
            renderMonthlySalesReport(data);
            break;

        default:
            throw new Error("Unknown report type.");
    }
}

/* =====================================================
   OVERVIEW REPORT
===================================================== */

function renderDashboardReport(data) {
    elements.reportView.innerHTML = `
        <div class="report-metric-grid">

            ${metricCard(
        "Total Sales",
        formatCurrency(data.totalSales),
        `${formatNumber(data.totalSalesTransactions)} transactions`
    )}

            ${metricCard(
        "Total Purchases",
        formatCurrency(data.totalPurchases),
        `${formatNumber(data.totalPurchaseTransactions)} transactions`
    )}

            ${metricCard(
        "Total Products",
        formatNumber(data.totalProducts),
        "Active products"
    )}

            ${metricCard(
        "Low Stock",
        formatNumber(data.lowStockCount),
        "Products requiring attention"
    )}

        </div>

        <div class="report-grid-two">

            <div class="report-card">
                <h3>Sales & Purchases</h3>

                <div class="report-chart-wrap">
                    <canvas id="overview-financial-chart"></canvas>
                </div>
            </div>

            <div class="report-card">
                <h3>Inventory Stock Status</h3>

                <div class="report-chart-wrap">
                    <canvas id="overview-stock-chart"></canvas>
                </div>
            </div>

        </div>
    `;

    createBarChart(
        "overview-financial-chart",
        ["Sales", "Purchases"],
        [
            safeNumber(data.totalSales),
            safeNumber(data.totalPurchases)
        ],
        "Amount"
    );

    createDoughnutChart(
        "overview-stock-chart",
        ["Normal", "Low Stock", "Out of Stock"],
        [
            Math.max(
                0,
                safeNumber(data.totalProducts) -
                safeNumber(data.lowStockCount) -
                safeNumber(data.outOfStockCount)
            ),
            safeNumber(data.lowStockCount),
            safeNumber(data.outOfStockCount)
        ]
    );
}

/* =====================================================
   SALES REPORT
===================================================== */

function renderSalesReport(data) {
    const sales = Array.isArray(data.sales)
        ? data.sales
        : [];

    elements.reportView.innerHTML = `

        <div class="report-metric-grid">

            ${metricCard(
        "Total Sales",
        formatCurrency(data.totalSales),
        "Total completed sales"
    )}

            ${metricCard(
        "Transactions",
        formatNumber(data.totalTransactions),
        "Completed transactions"
    )}

            ${metricCard(
        "Average Sale",
        formatCurrency(
            safeNumber(data.totalSales) /
            Math.max(1, safeNumber(data.totalTransactions))
        ),
        "Average transaction value"
    )}

        </div>

        ${renderTable(
        "Sales Transactions",
        sales.length,
        ["Sales Number", "Sales Date", "Total Amount", "Status"],
        sales.map(item => [
            escapeHTML(item.salesNumber),
            formatDateTime(item.salesDate),
            formatCurrency(item.totalAmount),
            statusBadge(item.status)
        ])
    )}

    `;
}

/* =====================================================
   PURCHASE REPORT
===================================================== */

function renderPurchaseReport(data) {
    const purchases = Array.isArray(data.purchases)
        ? data.purchases
        : [];

    elements.reportView.innerHTML = `

        <div class="report-metric-grid">

            ${metricCard(
        "Total Purchases",
        formatCurrency(data.totalPurchases),
        "Total received purchases"
    )}

            ${metricCard(
        "Transactions",
        formatNumber(data.totalTransactions),
        "Purchase transactions"
    )}

            ${metricCard(
        "Average Purchase",
        formatCurrency(
            safeNumber(data.totalPurchases) /
            Math.max(1, safeNumber(data.totalTransactions))
        ),
        "Average purchase value"
    )}

        </div>

        ${renderTable(
        "Purchase Transactions",
        purchases.length,
        ["Purchase Number", "Purchase Date", "Total Amount", "Status"],
        purchases.map(item => [
            escapeHTML(item.purchaseNumber),
            formatDateTime(item.purchaseDate),
            formatCurrency(item.totalAmount),
            statusBadge(item.status)
        ])
    )}

    `;
}

/* =====================================================
   PROFIT REPORT
===================================================== */

function renderProfitReport(data) {
    elements.reportView.innerHTML = `

        <div class="report-metric-grid">

            ${metricCard(
        "Total Revenue",
        formatCurrency(data.totalRevenue),
        "Revenue from completed sales"
    )}

            ${metricCard(
        "Total Cost",
        formatCurrency(data.totalCost),
        "Product cost"
    )}

            ${metricCard(
        "Gross Profit",
        formatCurrency(data.grossProfit),
        "Revenue minus cost"
    )}

            ${metricCard(
        "Gross Profit Margin",
        `${safeNumber(data.totalRevenue) > 0
            ? (
                safeNumber(data.grossProfit) /
                safeNumber(data.totalRevenue) * 100
            ).toFixed(2)
            : "0.00"}%`,
        "Gross profit percentage"
    )}

        </div>

        <div class="report-card">

            <h3>Financial Performance</h3>

            <div class="report-chart-wrap">
                <canvas id="profit-chart"></canvas>
            </div>

        </div>

    `;

    createBarChart(
        "profit-chart",
        ["Revenue", "Cost", "Gross Profit"],
        [
            safeNumber(data.totalRevenue),
            safeNumber(data.totalCost),
            safeNumber(data.grossProfit)
        ],
        "Amount"
    );
}

/* =====================================================
   INVENTORY REPORT
===================================================== */

function renderInventoryReport(data) {
    const products = Array.isArray(data.products)
        ? data.products
        : [];

    elements.reportView.innerHTML = `

        <div class="report-metric-grid">

            ${metricCard(
        "Total Products",
        formatNumber(data.totalProducts),
        "Active products"
    )}

            ${metricCard(
        "Total Quantity",
        formatNumber(data.totalQuantity),
        "Units in stock"
    )}

            ${metricCard(
        "Inventory Value",
        formatCurrency(data.totalInventoryValue),
        "Total cost valuation"
    )}

            ${metricCard(
        "Out of Stock",
        formatNumber(data.outOfStockCount),
        "Products unavailable"
    )}

        </div>

        <div class="report-card" style="margin-bottom:16px">

            <h3>Stock Status Distribution</h3>

            <div class="report-chart-wrap">
                <canvas id="inventory-chart"></canvas>
            </div>

        </div>

        ${renderTable(
        "Inventory Details",
        products.length,
        [
            "Product Code",
            "Product Name",
            "Quantity",
            "Minimum Stock",
            "Cost Price",
            "Stock Value",
            "Status"
        ],
        products.map(item => [
            escapeHTML(item.productCode),
            escapeHTML(item.productName),
            formatNumber(item.quantity),
            formatNumber(item.minimumStock),
            formatCurrency(item.costPrice),
            formatCurrency(item.stockValue),
            statusBadge(item.stockStatus)
        ])
    )}

    `;

    createDoughnutChart(
        "inventory-chart",
        ["Normal", "Low Stock", "Out of Stock"],
        [
            products.filter(p => p.stockStatus === "NORMAL").length,
            safeNumber(data.lowStockCount),
            safeNumber(data.outOfStockCount)
        ]
    );
}

/* =====================================================
   TOP SELLING PRODUCTS
===================================================== */

function renderTopProductsReport(data) {
    const products = Array.isArray(data.products)
        ? data.products
        : [];

    elements.reportView.innerHTML = `

        <div class="report-metric-grid">

            ${metricCard(
        "Products Ranked",
        formatNumber(products.length),
        `Top ${formatNumber(data.topN)} products`
    )}

            ${metricCard(
        "Total Quantity Sold",
        formatNumber(
            products.reduce(
                (total, item) =>
                    total + safeNumber(item.totalQuantity),
                0
            )
        ),
        "Combined quantity sold"
    )}

            ${metricCard(
        "Total Sales Value",
        formatCurrency(
            products.reduce(
                (total, item) =>
                    total + safeNumber(item.totalSales),
                0
            )
        ),
        "Sales value of ranked products"
    )}

        </div>

        ${renderTable(
        "Top Selling Products",
        products.length,
        ["Rank", "Product Name", "Quantity Sold", "Total Sales"],
        products.map((item, index) => [
            index + 1,
            escapeHTML(item.productName),
            formatNumber(item.totalQuantity),
            formatCurrency(item.totalSales)
        ])
    )}

    `;
}

/* =====================================================
   MONTHLY SALES
===================================================== */

function renderMonthlySalesReport(data) {
    const chartData = Array.isArray(data.chartData)
        ? data.chartData
        : [];

    elements.reportView.innerHTML = `

        <div class="report-metric-grid">

            ${metricCard(
        "Total Months",
        formatNumber(chartData.length),
        "Months with sales transactions"
    )}

            ${metricCard(
        "Total Sales",
        formatCurrency(
            chartData.reduce(
                (total, item) =>
                    total + safeNumber(item.totalSales),
                0
            )
        ),
        "Combined monthly sales"
    )}

        </div>

        <div class="report-card" style="margin-bottom:16px">

            <h3>Monthly Sales Performance</h3>

            <div class="report-chart-wrap">
                <canvas id="monthly-sales-chart"></canvas>
            </div>

        </div>

        ${renderTable(
        "Monthly Sales Records",
        chartData.length,
        ["Month", "Total Sales"],
        chartData.map(item => [
            formatMonth(item.month),
            formatCurrency(item.totalSales)
        ])
    )}

    `;

    createBarChart(
        "monthly-sales-chart",
        chartData.map(item => formatMonth(item.month)),
        chartData.map(item => safeNumber(item.totalSales)),
        "Monthly Sales"
    );
}

/* =====================================================
   HTML HELPERS
===================================================== */

function metricCard(label, value, description) {
    return `
        <div class="report-metric-card">

            <span class="report-metric-label">
                ${escapeHTML(label)}
            </span>

            <strong class="report-metric-value">
                ${escapeHTML(value)}
            </strong>

            <span class="report-metric-description">
                ${escapeHTML(description)}
            </span>

        </div>
    `;
}

function renderTable(title, count, headers, rows) {
    const headerHTML = headers.map(header => `
        <th>${escapeHTML(header)}</th>
    `).join("");

    const rowsHTML = rows.length
        ? rows.map(row => `
            <tr>
                ${row.map(cell => `
                    <td>${cell}</td>
                `).join("")}
            </tr>
        `).join("")
        : `
            <tr>
                <td colspan="${headers.length}" class="table-empty">
                    No records found.
                </td>
            </tr>
        `;

    return `
        <div class="report-table-card">

            <div class="report-table-heading">
                <h3>${escapeHTML(title)}</h3>
                <span>${formatNumber(count)} Records</span>
            </div>

            <div class="report-table-scroll">

                <table class="report-table">

                    <thead>
                        <tr>${headerHTML}</tr>
                    </thead>

                    <tbody>${rowsHTML}</tbody>

                </table>

            </div>

        </div>
    `;
}

function statusBadge(status) {
    const value = String(status ?? "")
        .toUpperCase();

    const classMap = {
        COMPLETED: "completed",
        RECEIVED: "received",
        PARTIALLY_RECEIVED: "partially-received",
        NORMAL: "normal",
        LOW_STOCK: "low-stock",
        OUT_OF_STOCK: "out-of-stock"
    };

    const badgeClass = classMap[value] || "";

    return `
        <span class="report-status-badge report-status-badge--${badgeClass}">
            ${escapeHTML(value.replace(/_/g, " "))}
        </span>
    `;
}

/* =====================================================
   CHARTS
===================================================== */

function destroyChart(id) {
    if (reportState.charts[id]) {
        reportState.charts[id].destroy();
        delete reportState.charts[id];
    }
}

function destroyAllCharts() {
    Object.keys(reportState.charts).forEach(destroyChart);
}

function createBarChart(id, labels, values, label) {
    const canvas = document.getElementById(id);

    if (!canvas || typeof Chart === "undefined") return;

    destroyChart(id);

    reportState.charts[id] = new Chart(canvas, {
        type: "bar",

        data: {
            labels,

            datasets: [{
                label,
                data: values,
                backgroundColor: "#3479d4",
                borderRadius: 5,
                maxBarThickness: 45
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

                    ticks: {
                        callback(value) {
                            return formatCurrency(value);
                        }
                    },

                    grid: {
                        color: "#e8edf3"
                    }
                }
            }
        }
    });
}

function createDoughnutChart(id, labels, values) {
    const canvas = document.getElementById(id);

    if (!canvas || typeof Chart === "undefined") return;

    destroyChart(id);

    reportState.charts[id] = new Chart(canvas, {
        type: "doughnut",

        data: {
            labels,

            datasets: [{
                data: values,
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
            cutout: "65%",

            plugins: {
                legend: {
                    position: "bottom",

                    labels: {
                        padding: 18,
                        boxWidth: 11,
                        color: "#647587",
                        font: {
                            size: 11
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

async function exportPDF() {
    if (!reportState.data || reportState.loading) {
        return;
    }

    try {
        validateReportParameters();

        elements.pdfButton.disabled = true;
        elements.pdfButton.textContent = "Generating PDF...";

        const config = REPORT_CONFIG[reportState.current];

        const params = new URLSearchParams();

        if (reportState.current !== "inventory") {
            params.set("startDate", elements.startDate.value);
            params.set("endDate", elements.endDate.value);
        }

        if (reportState.current === "top-selling-products") {
            params.set("topN", elements.topN.value);
        }

        const query = params.toString();

        const url = query
            ? `${config.pdf}?${query}`
            : config.pdf;

        const response = await fetch(url);

        if (!response.ok) {
            const text = await response.text();

            let message = "PDF generation failed.";

            try {
                const error = JSON.parse(text);
                message = error.message || error.error || message;
            } catch {
                if (text) message = text;
            }

            throw new Error(message);
        }

        const blob = await response.blob();

        const downloadURL = URL.createObjectURL(blob);

        const link = document.createElement("a");

        link.href = downloadURL;

        link.download =
            `SmartStock-${reportState.current}-${formatInputDate(new Date())}.pdf`;

        document.body.appendChild(link);

        link.click();

        link.remove();

        URL.revokeObjectURL(downloadURL);

        showStatus("PDF exported successfully.", "success");

    } catch (error) {
        console.error("PDF export failed:", error);
        showStatus(error.message, "error");

    } finally {
        elements.pdfButton.disabled = false;
        elements.pdfButton.textContent = "↓ Export PDF";
    }
}

/* =====================================================
   REPORT PERIOD
===================================================== */

function updateReportPeriod(type, data) {
    if (type === "inventory") {
        elements.reportPeriod.textContent = "Current Stock";
        return;
    }

    const start = data.startDate || elements.startDate.value;
    const end = data.endDate || elements.endDate.value;

    elements.reportPeriod.textContent =
        `${formatDate(start)} - ${formatDate(end)}`;
}

/* =====================================================
   FORMATTING
===================================================== */

function safeNumber(value) {
    const number = Number(value ?? 0);

    return Number.isFinite(number) ? number : 0;
}

function formatCurrency(value) {
    return new Intl.NumberFormat("en-MY", {
        style: "currency",
        currency: "MYR",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    }).format(safeNumber(value));
}

function formatNumber(value) {
    return new Intl.NumberFormat("en-MY")
        .format(safeNumber(value));
}

function formatDate(value) {
    if (!value) return "-";

    const parts = String(value).split("-");

    if (parts.length === 3) {
        const date = new Date(
            Number(parts[0]),
            Number(parts[1]) - 1,
            Number(parts[2])
        );

        return date.toLocaleDateString("en-MY", {
            day: "2-digit",
            month: "short",
            year: "numeric"
        });
    }

    return "-";
}

function formatDateTime(value) {
    if (!value) return "-";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "-";

    return date.toLocaleString("en-MY", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
}

function formatMonth(value) {
    if (!value) return "-";

    const parts = String(value).split("-");

    if (parts.length !== 2) return value;

    const date = new Date(
        Number(parts[0]),
        Number(parts[1]) - 1,
        1
    );

    return date.toLocaleDateString("en-MY", {
        month: "long",
        year: "numeric"
    });
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => {
        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        };

        return entities[character];
    });
}

/* =====================================================
   UI HELPERS
===================================================== */

function setLoading(loading) {
    elements.generateButton.disabled = loading;
    elements.refreshButton.disabled = loading;

    elements.generateButton.textContent = loading
        ? "Generating..."
        : "Generate Report";
}

function showStatus(message, type = "success") {
    elements.reportStatus.textContent = message;

    elements.reportStatus.className =
        `report-status is-visible is-${type}`;
}

function hideStatus() {
    elements.reportStatus.textContent = "";
    elements.reportStatus.className = "report-status";
}
