"use strict";

// ========================================
// CONFIGURATION
// ========================================

const chartColours = {
    sales: "#1466d8",
    purchases: "#8352e8",
    grid: "#dfe6ef",
    tick: "#62758a",
    inStock: "#169b7c",
    lowStock: "#f5a524",
    outOfStock: "#e65663"
};

let salesChart = null;
let stockChart = null;
let dashboardSummary = null;
let dashboardRequestId = 0;

// ========================================
// INITIALIZATION
// ========================================

document.addEventListener(
    "DOMContentLoaded",
    initializeDashboard,
    { once: true }
);

function initializeDashboard() {
    const rangeSelect = document.getElementById("range-select");

    if (rangeSelect) {
        rangeSelect.addEventListener("change", loadDashboard);
    }

    loadDashboard();
}

// ========================================
// DATE RANGE
// ========================================

function getSelectedMonths() {
    const select = document.getElementById("range-select");
    const months = Number(select?.value || 6);

    return [1, 3, 6, 12].includes(months) ? months : 6;
}

function getDateRange(months) {
    const now = new Date();

    const start = new Date(
        now.getFullYear(),
        now.getMonth() - months + 1,
        1,
        0,
        0,
        0,
        0
    );

    const end = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
        23,
        59,
        59,
        999
    );

    return { start, end };
}

function padNumber(value) {
    return String(value).padStart(2, "0");
}

// Keep the browser's local date/time. Do not convert it to UTC.
function formatLocalDateTime(date) {
    return [
        date.getFullYear(),
        "-",
        padNumber(date.getMonth() + 1),
        "-",
        padNumber(date.getDate()),
        "T",
        padNumber(date.getHours()),
        ":",
        padNumber(date.getMinutes()),
        ":",
        padNumber(date.getSeconds()),
        ".",
        String(date.getMilliseconds()).padStart(3, "0")
    ].join("");
}

// ========================================
// API
// ========================================

async function apiGet(endpoint, options = {}) {
    const response = await fetch(endpoint, {
        method: "GET",
        headers: {
            Accept: "application/json"
        },
        credentials: "same-origin",
        ...options
    });

    const responseText = await response.text();
    let data = null;

    if (responseText) {
        try {
            data = JSON.parse(responseText);
        } catch {
            throw new Error(`Invalid JSON response: ${endpoint}`);
        }
    }

    if (!response.ok) {
        throw new Error(
            data?.message ||
            data?.error ||
            `HTTP ${response.status}: ${endpoint}`
        );
    }

    return data;
}

async function fetchDashboardSummary(months) {
    const range = getDateRange(months);

    const params = new URLSearchParams({
        months: String(months),
        start: formatLocalDateTime(range.start),
        end: formatLocalDateTime(range.end)
    });

    return apiGet(`/api/dashboard/summary?${params.toString()}`);
}

// ========================================
// LOAD DASHBOARD
// ========================================

async function loadDashboard() {
    const requestId = ++dashboardRequestId;
    const months = getSelectedMonths();

    setLoadingState();

    try {
        const summary = await fetchDashboardSummary(months);

        // Ignore an older response if the user changed the date range again.
        if (requestId !== dashboardRequestId) {
            return;
        }

        dashboardSummary = summary;

        renderDashboardMetrics(summary, months);
        renderStockStatus(summary);
        renderSalesPurchaseChart(summary, months);

    } catch (error) {
        if (requestId !== dashboardRequestId) {
            return;
        }

        console.error("Dashboard loading failed:", error);
        showDashboardError();
    }
}

// ========================================
// LOADING / ERROR
// ========================================

function setLoadingState() {
    document.querySelectorAll(".metric-card").forEach(card => {
        const value = card.querySelector(".metric-value");
        const trend = card.querySelector(".trend");

        if (value) {
            value.textContent = "Loading...";
        }

        if (trend) {
            trend.textContent = "Loading data...";
        }
    });
}

function showDashboardError() {
    document.querySelectorAll(".metric-card").forEach(card => {
        const value = card.querySelector(".metric-value");
        const trend = card.querySelector(".trend");

        if (value) {
            value.textContent = "—";
        }

        if (trend) {
            trend.textContent = "Unable to load data";
        }
    });

    destroyCharts();

    const centre = document.querySelector(".doughnut-centre strong");
    if (centre) {
        centre.textContent = "—";
    }

    document.querySelectorAll(".stock-legend li strong").forEach(element => {
        element.textContent = "—";
    });

    const heading = document.querySelector(
        ".chart-card--stock .chart-heading p"
    );

    if (heading) {
        heading.textContent = "Inventory data unavailable";
    }
}

// ========================================
// FORMAT
// ========================================

function formatCurrency(value) {
    return new Intl.NumberFormat("en-MY", {
        style: "currency",
        currency: "MYR",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    }).format(Number(value) || 0);
}

function formatNumber(value) {
    return new Intl.NumberFormat("en-MY").format(Number(value) || 0);
}

function getPeriodLabel(months) {
    return months === 1 ? "Current Month" : `Last ${months} Months`;
}

// ========================================
// METRICS
// ========================================

function renderDashboardMetrics(summary, months) {
    if (!summary) {
        return;
    }

    const cards = document.querySelectorAll(".metric-card");

    if (cards.length < 4) {
        console.error("Dashboard metric cards not found.");
        return;
    }

    const [stockCard, salesCard, purchaseCard, inventoryValueCard] = cards;

    setMetric(
        stockCard,
        formatNumber(summary.totalStockQuantity),
        "Current inventory quantity"
    );

    setMetric(
        salesCard,
        formatCurrency(summary.salesTotal),
        getPeriodLabel(months)
    );

    setMetric(
        purchaseCard,
        formatCurrency(summary.purchaseTotal),
        getPeriodLabel(months)
    );

    setMetric(
        inventoryValueCard,
        formatCurrency(summary.totalInventoryValue),
        "Current stock value at cost"
    );
}

function setMetric(card, value, caption) {
    if (!card) {
        return;
    }

    const valueElement = card.querySelector(".metric-value");
    const trendElement = card.querySelector(".trend");

    if (valueElement) {
        valueElement.textContent = value;
    }

    if (trendElement) {
        trendElement.textContent = caption;
        trendElement.classList.remove("trend--up");
    }
}

// ========================================
// STOCK STATUS CHART
// ========================================

function renderStockStatus(summary) {
    const canvas = document.getElementById("stock-status-chart");

    if (!canvas || !summary) {
        return;
    }

    if (stockChart) {
        stockChart.destroy();
        stockChart = null;
    }

    const inStock = Number(summary.inStockCount || 0);
    const lowStock = Number(summary.lowStockCount || 0);
    const outOfStock = Number(summary.outOfStockCount || 0);
    const total = Number(summary.totalProducts || 0);

    const percentage = total > 0
        ? Math.round((inStock / total) * 100)
        : 0;

    const centreValue = document.querySelector(".doughnut-centre strong");
    const legendItems = document.querySelectorAll(".stock-legend li strong");
    const heading = document.querySelector(
        ".chart-card--stock .chart-heading p"
    );

    if (centreValue) {
        centreValue.textContent = `${percentage}%`;
    }

    if (legendItems.length >= 3) {
        legendItems[0].textContent = formatNumber(inStock);
        legendItems[1].textContent = formatNumber(lowStock);
        legendItems[2].textContent = formatNumber(outOfStock);
    }

    if (heading) {
        heading.textContent = `${formatNumber(total)} products monitored`;
    }

    if (typeof Chart === "undefined") {
        console.error("Chart.js is unavailable.");
        return;
    }

    const reduceMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
    ).matches;

    stockChart = new Chart(canvas, {
        type: "doughnut",
        data: {
            labels: ["In stock", "Low stock", "Out of stock"],
            datasets: [{
                data: [inStock, lowStock, outOfStock],
                backgroundColor: [
                    chartColours.inStock,
                    chartColours.lowStock,
                    chartColours.outOfStock
                ],
                borderWidth: 0,
                hoverOffset: 5
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: "72%",
            animation: reduceMotion ? false : { duration: 450 },
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label(context) {
                            return `${context.label}: ${context.parsed} products`;
                        }
                    }
                }
            }
        }
    });
}

// ========================================
// BUILD CHART SERIES
// ========================================

function getTrendMap(trend) {
    const map = new Map();

    (Array.isArray(trend) ? trend : []).forEach(item => {
        if (!item?.period) {
            return;
        }

        map.set(item.period, Number(item.total || 0));
    });

    return map;
}

function buildDailySeries(trend) {
    const map = getTrendMap(trend);
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();

    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const labels = [];
    const values = [];

    for (let day = 1; day <= daysInMonth; day++) {
        const key = [year, padNumber(month + 1), padNumber(day)].join("-");
        const date = new Date(year, month, day);

        labels.push(date.toLocaleDateString("en-MY", {
            day: "numeric",
            month: "short"
        }));

        values.push(map.get(key) || 0);
    }

    return { labels, values };
}

function buildMonthlySeries(trend, months) {
    const dailyMap = getTrendMap(trend);
    const monthlyMap = new Map();

    dailyMap.forEach((amount, dayKey) => {
        const monthKey = dayKey.substring(0, 7);
        monthlyMap.set(
            monthKey,
            (monthlyMap.get(monthKey) || 0) + amount
        );
    });

    const now = new Date();
    const labels = [];
    const values = [];

    for (let i = months - 1; i >= 0; i--) {
        const date = new Date(
            now.getFullYear(),
            now.getMonth() - i,
            1
        );

        const key = [
            date.getFullYear(),
            padNumber(date.getMonth() + 1)
        ].join("-");

        labels.push(date.toLocaleDateString("en-MY", {
            month: "long",
            year: "numeric"
        }));

        values.push(monthlyMap.get(key) || 0);
    }

    return { labels, values };
}

// ========================================
// SALES AND PURCHASES CHART
// ========================================

function renderSalesPurchaseChart(summary, months) {
    const canvas = document.getElementById("sales-purchases-chart");

    if (!canvas || !summary || typeof Chart === "undefined") {
        return;
    }

    if (salesChart) {
        salesChart.destroy();
        salesChart = null;
    }

    const sales = months === 1
        ? buildDailySeries(summary.salesTrend)
        : buildMonthlySeries(summary.salesTrend, months);

    const purchases = months === 1
        ? buildDailySeries(summary.purchaseTrend)
        : buildMonthlySeries(summary.purchaseTrend, months);

    const reduceMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
    ).matches;

    salesChart = new Chart(canvas, {
        type: "line",
        data: {
            labels: sales.labels,
            datasets: [
                {
                    label: "Sales",
                    data: sales.values,
                    borderColor: chartColours.sales,
                    backgroundColor: "rgba(20, 102, 216, 0.08)",
                    borderWidth: 2,
                    pointRadius: months === 1 ? 2 : 3,
                    pointHoverRadius: 5,
                    pointBackgroundColor: chartColours.sales,
                    fill: true,
                    tension: 0.32
                },
                {
                    label: "Purchases",
                    data: purchases.values,
                    borderColor: chartColours.purchases,
                    backgroundColor: "transparent",
                    borderWidth: 2,
                    pointRadius: months === 1 ? 2 : 3,
                    pointHoverRadius: 5,
                    pointBackgroundColor: chartColours.purchases,
                    fill: false,
                    tension: 0.32
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: reduceMotion ? false : { duration: 450 },
            interaction: {
                mode: "index",
                intersect: false
            },
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label(context) {
                            return `${context.dataset.label}: ${formatCurrency(context.parsed.y)}`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    grid: { display: false },
                    border: { display: false },
                    ticks: {
                        color: chartColours.tick,
                        font: {
                            size: months === 1 ? 9 : 10,
                            weight: "600"
                        },
                        autoSkip: true,
                        maxTicksLimit: months === 1 ? 12 : months,
                        maxRotation: months === 1 ? 60 : 45,
                        minRotation: 0
                    }
                },
                y: {
                    beginAtZero: true,
                    ticks: {
                        color: chartColours.tick,
                        font: {
                            size: 10,
                            weight: "600"
                        },
                        callback(value) {
                            if (value === 0) {
                                return "0";
                            }

                            if (Math.abs(value) >= 1000) {
                                return `${value / 1000}k`;
                            }

                            return value;
                        }
                    },
                    grid: { color: chartColours.grid },
                    border: { display: false }
                }
            }
        }
    });
}

// ========================================
// CHART CLEANUP
// ========================================

function destroyCharts() {
    if (salesChart) {
        salesChart.destroy();
        salesChart = null;
    }

    if (stockChart) {
        stockChart.destroy();
        stockChart = null;
    }
}
