
"use strict";

const PAGE_SIZE = 10;

let products = [];
let categories = [];
let currentPage = 0;
let totalPages = 0;
let totalElements = 0;
let inventorySummary = null;

let editingProductId = null;
let isSaving = false;
let productRequestId = 0;
let searchTimer = null;

const elements = {
    totalProducts: document.getElementById("total-products"),
    activeProducts: document.getElementById("active-products"),
    lowStockProducts: document.getElementById("low-stock-products"),

    pageMessage: document.getElementById("page-message"),

    search: document.getElementById("search-products"),
    categoryFilter: document.getElementById("category-filter"),
    statusFilter: document.getElementById("status-filter"),

    tableBody: document.getElementById("products-table-body"),
    paginationInfo: document.getElementById("pagination-info"),
    currentPage: document.getElementById("current-page"),
    previousPage: document.getElementById("previous-page"),
    nextPage: document.getElementById("next-page"),

    addButton: document.getElementById("add-product-button"),

    modal: document.getElementById("product-modal"),
    modalTitle: document.getElementById("modal-title"),
    modalDescription: document.getElementById("modal-description"),
    form: document.getElementById("product-form"),
    formMessage: document.getElementById("form-message"),
    saveButton: document.getElementById("save-product-button"),

    closeModal: document.getElementById("close-modal"),
    cancelModal: document.getElementById("cancel-modal"),

    productName: document.getElementById("product-name"),
    productCategory: document.getElementById("product-category"),
    productDescription: document.getElementById("product-description"),
    costPrice: document.getElementById("cost-price"),
    sellingPrice: document.getElementById("selling-price"),
    minimumStock: document.getElementById("minimum-stock"),
    openingStock: document.getElementById("opening-stock"),
    openingStockRemarks: document.getElementById("opening-stock-remarks")
};

// ========================================
// API
// ========================================

async function apiRequest(endpoint, options = {}) {
    const response = await fetch(endpoint, {
        ...options,
        headers: {
            Accept: "application/json",
            ...(options.body ? {
                "Content-Type": "application/json"
            } : {}),
            ...(options.headers || {})
        }
    });

    const responseText = await response.text();

    let data = null;

    if (responseText) {
        try {
            data = JSON.parse(responseText);
        } catch {
            data = responseText;
        }
    }

    if (!response.ok) {
        const message =
            data?.message ||
            data?.error ||
            (typeof data === "string" ? data : null) ||
            response.statusText ||
            `HTTP ${response.status}`;

        throw new Error(`${response.status}: ${message}`);
    }

    return data;
}

async function getAllCategories() {
    const result = await apiRequest("/api/categories");

    return Array.isArray(result)
        ? result
        : Array.isArray(result?.content)
            ? result.content
            : [];
}

// ========================================
// SERVER-SIDE PRODUCT PAGINATION
// ========================================

async function loadProducts(resetPage = false) {
    if (resetPage) {
        currentPage = 0;
    }

    const requestId = ++productRequestId;

    const params = new URLSearchParams({
        keyword: elements.search.value.trim(),
        page: String(currentPage),
        size: String(PAGE_SIZE),
        sortBy: "productName",
        direction: "asc"
    });

    const status = elements.statusFilter.value;
    const categoryId = elements.categoryFilter.value;

    if (status === "active") {
        params.set("active", "true");
    } else if (status === "inactive") {
        params.set("active", "false");
    }

    if (categoryId) {
        params.set("categoryId", categoryId);
    }

    showTableLoading();

    try {
        const result = await apiRequest(
            `/api/products/search?${params.toString()}`
        );

        // Ignore an older response if a newer search has started.
        if (requestId !== productRequestId) {
            return;
        }

        if (!result || !Array.isArray(result.content)) {
            throw new Error("Invalid product pagination response.");
        }

        totalElements = Number(result.totalElements || 0);
        totalPages = Number(result.totalPages || 0);

        // Handle a page that no longer exists after deleting a product.
        if (totalPages > 0 && currentPage >= totalPages) {
            currentPage = totalPages - 1;
            return loadProducts(false);
        }

        if (totalPages === 0) {
            currentPage = 0;
        } else {
            currentPage = Number(result.number ?? currentPage);
        }

        products = result.content;

        renderProducts();
        clearPageMessage();

    } catch (error) {
        if (requestId !== productRequestId) {
            return;
        }

        products = [];
        totalElements = 0;
        totalPages = 0;

        renderProducts();

        showPageMessage(
            `Unable to load products: ${error.message}`
        );

        throw error;
    }
}

// ========================================
// INVENTORY SUMMARY
// ========================================

async function loadInventorySummary() {
    try {
        inventorySummary = await apiRequest(
            "/api/inventory/summary"
        );

        updateSummary();

    } catch (error) {
        console.error("Inventory summary failed:", error);

        elements.totalProducts.textContent = "—";
        elements.activeProducts.textContent = "—";
        elements.lowStockProducts.textContent = "—";
    }
}

function updateSummary() {
    if (!inventorySummary) {
        return;
    }

    elements.totalProducts.textContent =
        formatNumber(inventorySummary.totalProducts);

    elements.activeProducts.textContent =
        formatNumber(inventorySummary.activeProducts);

    elements.lowStockProducts.textContent =
        formatNumber(inventorySummary.lowStockCount);
}

// ========================================
// INITIALIZATION
// ========================================

document.addEventListener(
    "DOMContentLoaded",
    initializeProducts,
    { once: true }
);

async function initializeProducts() {
    bindEvents();

    showTableLoading();

    const results = await Promise.allSettled([
        getAllCategories(),
        loadProducts(true),
        loadInventorySummary()
    ]);

    if (results[0].status === "fulfilled") {
        categories = results[0].value;
        populateCategoryFilters();
    } else {
        showPageMessage(
            `Unable to load categories: ${results[0].reason.message}`
        );
    }

    if (results[1].status === "rejected") {
        console.error(results[1].reason);
    }

    if (results[2].status === "rejected") {
        console.error(results[2].reason);
    }
}

// ========================================
// EVENTS
// ========================================

function bindEvents() {
    elements.addButton.addEventListener("click", () => {
        openProductModal();
    });

    elements.closeModal.addEventListener(
        "click",
        closeProductModal
    );

    elements.cancelModal.addEventListener(
        "click",
        closeProductModal
    );

    elements.modal.addEventListener("click", event => {
        if (event.target.matches("[data-close-modal]")) {
            closeProductModal();
        }
    });

    elements.form.addEventListener("submit", saveProduct);

    // Debounce search to avoid one API request per keystroke.
    elements.search.addEventListener("input", () => {
        clearTimeout(searchTimer);

        searchTimer = setTimeout(() => {
            loadProducts(true);
        }, 300);
    });

    elements.categoryFilter.addEventListener("change", () => {
        loadProducts(true);
    });

    elements.statusFilter.addEventListener("change", () => {
        loadProducts(true);
    });

    elements.previousPage.addEventListener("click", () => {
        if (currentPage > 0) {
            currentPage--;
            loadProducts();
        }
    });

    elements.nextPage.addEventListener("click", () => {
        if (currentPage < totalPages - 1) {
            currentPage++;
            loadProducts();
        }
    });

    elements.tableBody.addEventListener(
        "click",
        handleTableAction
    );

    document.addEventListener("keydown", event => {
        if (
            event.key === "Escape"
            && !elements.modal.hidden
        ) {
            closeProductModal();
        }
    });
}

// ========================================
// CATEGORY FILTERS
// ========================================

function populateCategoryFilters() {
    const selectedCategory = elements.categoryFilter.value;

    const categoryOptions = categories
        .map(category => `
            <option value="${escapeHtml(category.id)}">
                ${escapeHtml(category.categoryName)}
            </option>
        `)
        .join("");

    elements.categoryFilter.innerHTML = `
        <option value="">All Categories</option>
        ${categoryOptions}
    `;

    elements.productCategory.innerHTML = `
        <option value="">Select category</option>
        ${categoryOptions}
    `;

    if (
        selectedCategory
        && categories.some(
            category => String(category.id) === selectedCategory
        )
    ) {
        elements.categoryFilter.value = selectedCategory;
    }
}

// ========================================
// TABLE LOADING
// ========================================

function showTableLoading() {
    elements.tableBody.innerHTML = `
        <tr>
            <td colspan="7" class="table-loading">
                <span class="loading-spinner"></span>
                Loading products...
            </td>
        </tr>
    `;

    elements.previousPage.disabled = true;
    elements.nextPage.disabled = true;
}

// ========================================
// RENDER PRODUCTS
// ========================================

function renderProducts() {
    if (products.length === 0) {
        elements.tableBody.innerHTML = `
            <tr>
                <td colspan="7" class="table-empty">
                    No products found.
                </td>
            </tr>
        `;
    } else {
        elements.tableBody.innerHTML = products
            .map(renderProductRow)
            .join("");
    }

    const firstItem = totalElements === 0
        ? 0
        : currentPage * PAGE_SIZE + 1;

    const lastItem = Math.min(
        (currentPage + 1) * PAGE_SIZE,
        totalElements
    );

    elements.paginationInfo.textContent =
        `Showing ${firstItem}-${lastItem} of ${totalElements} products`;

    elements.currentPage.textContent =
        totalPages === 0
            ? "0"
            : `${currentPage + 1} / ${totalPages}`;

    elements.previousPage.disabled =
        currentPage <= 0;

    elements.nextPage.disabled =
        totalPages === 0 || currentPage >= totalPages - 1;
}

function renderProductRow(product) {
    const quantity = Number(product.quantity || 0);
    const minimumStock = Number(product.minimumStock || 0);

    const isActive = product.active === true;

    let stockStatus = "In Stock";
    let stockClass = "stock-normal";

    if (quantity <= 0) {
        stockStatus = "Out of Stock";
        stockClass = "stock-out";
    } else if (quantity <= minimumStock) {
        stockStatus = "Low Stock";
        stockClass = "stock-low";
    }

    const statusClass = isActive
        ? "status-active"
        : "status-inactive";

    const statusText = isActive
        ? "Active"
        : "Inactive";

    const actions = isActive
        ? `
            <button
                type="button"
                class="action-button"
                data-action="edit"
                data-id="${product.id}">
                Edit
            </button>

            <button
                type="button"
                class="action-button action-button--danger"
                data-action="deactivate"
                data-id="${product.id}">
                Deactivate
            </button>
        `
        : `
            <button
                type="button"
                class="action-button"
                data-action="reactivate"
                data-id="${product.id}">
                Reactivate
            </button>
        `;

    return `
        <tr>
            <td>
                <div class="product-name-cell">
                    <strong>
                        ${escapeHtml(product.productName)}
                    </strong>
                    <span>
                        ${escapeHtml(product.productCode || "-")}
                    </span>
                </div>
            </td>

            <td>
                ${escapeHtml(product.categoryName || "Uncategorised")}
            </td>

            <td class="price-cell">
                ${formatCurrency(product.costPrice)}
            </td>

            <td class="price-cell">
                ${formatCurrency(product.sellingPrice)}
            </td>

            <td>
                <div class="product-name-cell">
                    <strong class="stock-value">
                        ${formatNumber(quantity)}
                    </strong>

                    <span>Min: ${minimumStock}</span>

                    <span class="stock-pill ${stockClass}">
                        ${stockStatus}
                    </span>
                </div>
            </td>

            <td>
                <span class="status-pill ${statusClass}">
                    ${statusText}
                </span>
            </td>

            <td>
                <div class="action-buttons">
                    ${actions}
                </div>
            </td>
        </tr>
    `;
}

// ========================================
// TABLE ACTIONS
// ========================================

async function handleTableAction(event) {
    const button = event.target.closest("[data-action]");

    if (!button) return;

    const productId = Number(button.dataset.id);
    const action = button.dataset.action;

    const product = products.find(
        item => Number(item.id) === productId
    );

    if (!product) return;

    if (action === "edit") {
        openProductModal(product);
        return;
    }

    if (action === "deactivate") {
        const confirmed = confirm(
            `Deactivate "${product.productName}"?`
        );

        if (!confirmed) return;

        button.disabled = true;

        try {
            await apiRequest(
                `/api/products/${productId}`,
                { method: "DELETE" }
            );

            await reloadProducts();

            showPageMessage(
                "Product deactivated successfully."
            );

        } catch (error) {
            showPageMessage(
                `Unable to deactivate product: ${error.message}`
            );
        } finally {
            button.disabled = false;
        }

        return;
    }

    if (action === "reactivate") {
        const confirmed = confirm(
            `Reactivate "${product.productName}"?`
        );

        if (!confirmed) return;

        button.disabled = true;

        try {
            await apiRequest(
                `/api/products/${productId}/reactivate`,
                { method: "PATCH" }
            );

            await reloadProducts();

            showPageMessage(
                "Product reactivated successfully."
            );

        } catch (error) {
            showPageMessage(
                `Unable to reactivate product: ${error.message}`
            );
        } finally {
            button.disabled = false;
        }
    }
}

// ========================================
// PRODUCT MODAL
// ========================================

function openProductModal(product = null) {
    editingProductId = product ? product.id : null;

    elements.form.reset();

    elements.formMessage.classList.remove("show");
    elements.formMessage.textContent = "";

    elements.minimumStock.value = 5;
    elements.openingStock.value = 0;

    elements.modalTitle.textContent = product
        ? "Edit Product"
        : "Add Product";

    elements.modalDescription.textContent = product
        ? "Update your product information."
        : "Enter the information for your new product.";

    elements.saveButton.textContent = product
        ? "Update Product"
        : "Save Product";

    document.querySelectorAll(".opening-stock-field")
        .forEach(field => {
            field.hidden = Boolean(product);
        });

    if (product) {
        elements.productName.value =
            product.productName || "";

        elements.productCategory.value =
            String(product.categoryId || "");

        elements.productDescription.value =
            product.description || "";

        elements.costPrice.value =
            product.costPrice ?? "";

        elements.sellingPrice.value =
            product.sellingPrice ?? "";

        elements.minimumStock.value =
            product.minimumStock ?? 5;
    }

    elements.modal.hidden = false;
    elements.productName.focus();
}

function closeProductModal() {
    if (isSaving) return;

    elements.modal.hidden = true;
    elements.form.reset();

    editingProductId = null;
}

function closeModalAfterSave() {
    elements.modal.hidden = true;
    elements.form.reset();

    editingProductId = null;
}

// ========================================
// SAVE PRODUCT
// ========================================

async function saveProduct(event) {
    event.preventDefault();

    if (isSaving) return;

    const wasEditing = editingProductId !== null;

    const payload = {
        productName: elements.productName.value.trim(),
        description: elements.productDescription.value.trim(),
        costPrice: Number(elements.costPrice.value),
        sellingPrice: Number(elements.sellingPrice.value),
        minimumStock: Number(elements.minimumStock.value),
        categoryId: Number(elements.productCategory.value)
    };

    if (
        !payload.productName
        || !payload.categoryId
        || !Number.isFinite(payload.costPrice)
        || !Number.isFinite(payload.sellingPrice)
        || !Number.isInteger(payload.minimumStock)
        || payload.minimumStock < 0
    ) {
        showFormMessage("Please check all required fields.");
        return;
    }

    if (
        payload.costPrice < 0
        || payload.sellingPrice < 0
    ) {
        showFormMessage("Prices cannot be negative.");
        return;
    }

    const openingStock = Number(
        elements.openingStock.value || 0
    );

    if (
        !wasEditing
        && (
            !Number.isInteger(openingStock)
            || openingStock < 0
        )
    ) {
        showFormMessage(
            "Opening stock must be a non-negative whole number."
        );
        return;
    }

    isSaving = true;

    elements.saveButton.disabled = true;
    elements.saveButton.textContent = "Saving...";

    try {
        if (wasEditing) {
            await apiRequest(
                `/api/products/${editingProductId}`,
                {
                    method: "PUT",
                    body: JSON.stringify(payload)
                }
            );

            closeModalAfterSave();

            await reloadProducts();

            showPageMessage(
                "Product updated successfully."
            );

        } else {
            const createdProduct = await apiRequest(
                "/api/products",
                {
                    method: "POST",
                    body: JSON.stringify(payload)
                }
            );

            let openingStockError = null;

            if (openingStock > 0) {
                try {
                    await apiRequest(
                        "/api/inventory/opening-stock",
                        {
                            method: "POST",
                            body: JSON.stringify({
                                productId: createdProduct.id,
                                quantity: openingStock,
                                remarks:
                                    elements.openingStockRemarks.value.trim()
                                    || "Opening stock"
                            })
                        }
                    );
                } catch (error) {
                    openingStockError = error.message;
                }
            }

            closeModalAfterSave();

            await reloadProducts(true);

            if (openingStockError) {
                showPageMessage(
                    "Product created, but opening stock could not be recorded: "
                    + openingStockError
                );
            } else {
                showPageMessage(
                    "Product created successfully."
                );
            }
        }

    } catch (error) {
        showFormMessage(error.message);

    } finally {
        isSaving = false;
        elements.saveButton.disabled = false;
        elements.saveButton.textContent = wasEditing
            ? "Update Product"
            : "Save Product";
    }
}

// ========================================
// RELOAD
// ========================================

async function reloadProducts(resetPage = false) {
    await Promise.all([
        loadProducts(resetPage),
        loadInventorySummary()
    ]);
}

// ========================================
// HELPERS
// ========================================

function formatCurrency(value) {
    const amount = Number(value || 0);

    return `RM ${amount.toLocaleString("en-MY", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    })}`;
}

function formatNumber(value) {
    const number = Number(value ?? 0);

    return Number.isFinite(number)
        ? number.toLocaleString("en-MY")
        : "0";
}

function escapeHtml(value) {
    return String(value ?? "").replace(
        /[&<>"']/g,
        character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[character]
    );
}

function showPageMessage(message) {
    elements.pageMessage.textContent = message;
    elements.pageMessage.classList.add("show");
}

function clearPageMessage() {
    elements.pageMessage.textContent = "";
    elements.pageMessage.classList.remove("show");
}

function showFormMessage(message) {
    elements.formMessage.textContent = message;
    elements.formMessage.classList.add("show");
}
