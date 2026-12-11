
"use strict";

(() => {
    let salesInvoicesLoaded = false;
    let purchaseInvoicesLoaded = false;

    const PAGE_SIZE = 10;

    const API = {
        payments: "/api/payments",
        salesInvoices: "/api/sales-invoices",
        purchaseInvoices: "/api/purchase-invoices"
    };

    const currentUser = getCurrentUser();

    const role = String(currentUser?.role || "")
        .replace(/^ROLE_/i, "")
        .toUpperCase();

    const isAdmin = role === "ADMIN";
    const isSales = role === "SALES_STAFF";
    const isPurchase = role === "PURCHASE_STAFF";

    const canViewSales = isAdmin || isSales;
    const canViewPurchase = isAdmin || isPurchase;

    const allowedType = isSales
        ? "CUSTOMER_RECEIPT"
        : isPurchase
            ? "SUPPLIER_PAYMENT"
            : "ALL";

    let payments = [];
    let salesInvoices = [];
    let purchaseInvoices = [];

    let activeType = allowedType;
    let currentPage = 0;
    let selectedInvoice = null;
    let isSubmitting = false;

    const $ = id => document.getElementById(id);

    const el = {
        total: $("total-payments"),
        customerReceipts: $("customer-receipts"),
        supplierPayments: $("supplier-payments"),
        netCashFlow: $("net-cash-flow"),

        allCount: $("all-count"),
        customerCount: $("customer-count"),
        supplierCount: $("supplier-count"),

        message: $("page-message"),
        search: $("payment-search"),
        methodFilter: $("method-filter"),
        table: $("payment-table-body"),

        previous: $("previous-page"),
        next: $("next-page"),
        page: $("current-page"),
        pagination: $("pagination-info"),

        tabs: document.querySelectorAll(".payment-tab"),

        paymentModal: $("payment-modal"),
        detailsModal: $("details-modal"),
        paymentForm: $("payment-form"),

        paymentType: $("payment-type"),
        invoiceSelect: $("invoice-select"),
        paymentAmount: $("payment-amount"),
        paymentDate: $("payment-date"),
        paymentMethod: $("payment-method"),
        referenceNumber: $("reference-number"),
        remarks: $("payment-remarks"),

        invoiceBalance: $("invoice-balance"),
        invoiceTotal: $("selected-invoice-total"),
        invoiceOutstanding: $("selected-invoice-outstanding"),

        formMessage: $("form-message"),
        submitButton: $("submit-payment-button"),
        addButton: $("add-payment-button")
    };

    function getCurrentUser() {
        try {
            return JSON.parse(
                localStorage.getItem("user") ||
                sessionStorage.getItem("user") ||
                "null"
            );
        } catch {
            return null;
        }
    }

    document.addEventListener("DOMContentLoaded", initialize);

    async function apiRequest(url, options = {}) {
        const response = await fetch(url, {
            ...options,
            headers: {
                Accept: "application/json",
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
            throw new Error(
                data?.message ||
                data?.error ||
                (typeof data === "string" ? data : null) ||
                `Request failed: ${response.status}`
            );
        }

        return data;
    }

    function normalizeArray(data) {
        if (Array.isArray(data)) return data;
        if (Array.isArray(data?.content)) return data.content;
        if (Array.isArray(data?.data)) return data.data;
        return [];
    }

    function money(value) {
        const amount = Number(value || 0);

        return new Intl.NumberFormat("en-MY", {
            style: "currency",
            currency: "MYR",
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }).format(Number.isFinite(amount) ? amount : 0);
    }

    function safe(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[char]);
    }

    function formatDate(value) {
        if (!value) return "-";

        const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);

        let date;

        if (match) {
            date = new Date(
                Number(match[1]),
                Number(match[2]) - 1,
                Number(match[3])
            );
        } else {
            date = new Date(value);
        }

        if (Number.isNaN(date.getTime())) return "-";

        return date.toLocaleDateString("en-MY", {
            day: "2-digit",
            month: "short",
            year: "numeric"
        });
    }

    function formatDateTime(value) {
        if (!value) return "-";

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) return value;

        return date.toLocaleString("en-MY");
    }

    function today() {
        const now = new Date();

        return [
            now.getFullYear(),
            String(now.getMonth() + 1).padStart(2, "0"),
            String(now.getDate()).padStart(2, "0")
        ].join("-");
    }

    function paymentTypeLabel(type) {
        return type === "CUSTOMER_RECEIPT"
            ? "Customer Receipt"
            : "Supplier Payment";
    }

    function paymentMethodLabel(method) {
        const labels = {
            CASH: "Cash",
            BANK_TRANSFER: "Bank Transfer",
            CARD: "Card",
            E_WALLET: "E-Wallet"
        };

        return labels[method] || method || "-";
    }

    function showMessage(message, success = false) {
        el.message.textContent = message;
        el.message.className = success
            ? "page-message show success"
            : "page-message show";
    }

    function clearMessage() {
        el.message.textContent = "";
        el.message.className = "page-message";
    }

    function showFormMessage(message) {
        el.formMessage.textContent = message;
        el.formMessage.classList.add("show");
    }

    function clearFormMessage() {
        el.formMessage.textContent = "";
        el.formMessage.classList.remove("show");
    }

    async function initialize() {
        bindEvents();
        configurePermissions();

        el.paymentDate.value = today();

        try {
            await loadAll();
            render();
        } catch (error) {
            showMessage(
                `Unable to load payment records: ${error.message}`
            );

            el.table.innerHTML = `
                <tr>
                    <td colspan="8" class="table-empty">
                        Unable to load payment records.
                    </td>
                </tr>`;
        }
    }

    function configurePermissions() {
        el.tabs.forEach(tab => {
            const type = tab.dataset.type;

            const allowed =
                type === "ALL"
                    ? isAdmin
                    : type === "CUSTOMER_RECEIPT"
                        ? canViewSales
                        : type === "SUPPLIER_PAYMENT"
                            ? canViewPurchase
                            : false;

            tab.hidden = !allowed;

            tab.classList.toggle(
                "active",
                type === activeType
            );
        });

        el.addButton.hidden = !(
            isAdmin || isSales || isPurchase
        );

        Array.from(el.paymentType.options).forEach(option => {
            if (option.value === "CUSTOMER_RECEIPT") {
                option.hidden = !canViewSales;
            }

            if (option.value === "SUPPLIER_PAYMENT") {
                option.hidden = !canViewPurchase;
            }
        });

        if (isSales) {
            el.paymentType.value = "CUSTOMER_RECEIPT";
        } else if (isPurchase) {
            el.paymentType.value = "SUPPLIER_PAYMENT";
        }
    }

    async function loadAll() {
        const result = await apiRequest(API.payments);

        payments = normalizeArray(result);

        if (isSales) {
            payments = payments.filter(
                payment =>
                    payment.paymentType === "CUSTOMER_RECEIPT"
            );
        }

        if (isPurchase) {
            payments = payments.filter(
                payment =>
                    payment.paymentType === "SUPPLIER_PAYMENT"
            );
        }
    }

    async function ensurePaymentInvoicesLoaded(type) {
        if (type === "CUSTOMER_RECEIPT") {
            if (!canViewSales) {
                throw new Error(
                    "You do not have permission to view sales invoices."
                );
            }

            if (!salesInvoicesLoaded) {
                const result = await apiRequest(API.salesInvoices);

                salesInvoices = normalizeArray(result);
                salesInvoicesLoaded = true;
            }

            return;
        }

        if (type === "SUPPLIER_PAYMENT") {
            if (!canViewPurchase) {
                throw new Error(
                    "You do not have permission to view purchase invoices."
                );
            }

            if (!purchaseInvoicesLoaded) {
                const result = await apiRequest(API.purchaseInvoices);

                purchaseInvoices = normalizeArray(result);
                purchaseInvoicesLoaded = true;
            }

            return;
        }

        throw new Error("Invalid payment type.");
    }

    function bindEvents() {
        el.tabs.forEach(tab => {
            tab.addEventListener("click", () => {
                const type = tab.dataset.type;

                if (tab.hidden) return;

                activeType = type;
                currentPage = 0;

                el.tabs.forEach(item => {
                    item.classList.toggle(
                        "active",
                        item === tab
                    );
                });

                renderTable();
            });
        });

        el.search.addEventListener("input", () => {
            currentPage = 0;
            renderTable();
        });

        el.methodFilter.addEventListener("change", () => {
            currentPage = 0;
            renderTable();
        });

        el.previous.addEventListener("click", () => {
            if (currentPage > 0) {
                currentPage--;
                renderTable();
            }
        });

        el.next.addEventListener("click", () => {
            const totalPages = Math.ceil(
                getFilteredPayments().length / PAGE_SIZE
            );

            if (currentPage < totalPages - 1) {
                currentPage++;
                renderTable();
            }
        });

        el.table.addEventListener("click", handleTableAction);

        el.addButton.addEventListener(
            "click",
            openPaymentModal
        );

        $("close-payment-modal").addEventListener(
            "click",
            closePaymentModal
        );

        $("cancel-payment-button").addEventListener(
            "click",
            closePaymentModal
        );

        el.paymentModal.addEventListener("click", event => {
            if (event.target.matches("[data-close-payment]")) {
                closePaymentModal();
            }
        });

        el.paymentType.addEventListener("change", () => {
            if (
                isSales &&
                el.paymentType.value !== "CUSTOMER_RECEIPT"
            ) {
                el.paymentType.value = "CUSTOMER_RECEIPT";
            }

            if (
                isPurchase &&
                el.paymentType.value !== "SUPPLIER_PAYMENT"
            ) {
                el.paymentType.value = "SUPPLIER_PAYMENT";
            }

            selectedInvoice = null;
            el.paymentAmount.value = "";
            loadInvoiceOptions();
        });

        el.invoiceSelect.addEventListener(
            "change",
            handleInvoiceSelection
        );

        el.paymentAmount.addEventListener(
            "input",
            validatePaymentAmount
        );

        el.paymentForm.addEventListener(
            "submit",
            submitPayment
        );

        $("close-details-modal").addEventListener(
            "click",
            closeDetails
        );

        $("close-details-button").addEventListener(
            "click",
            closeDetails
        );

        el.detailsModal.addEventListener("click", event => {
            if (event.target.matches("[data-close-details]")) {
                closeDetails();
            }
        });
    }

    function render() {
        renderSummary();
        renderCounts();
        renderTable();
    }

    function renderSummary() {
        const customerTotal = payments
            .filter(payment =>
                payment.paymentType === "CUSTOMER_RECEIPT"
            )
            .reduce(
                (sum, payment) =>
                    sum + Number(payment.amount || 0),
                0
            );

        const supplierTotal = payments
            .filter(payment =>
                payment.paymentType === "SUPPLIER_PAYMENT"
            )
            .reduce(
                (sum, payment) =>
                    sum + Number(payment.amount || 0),
                0
            );

        el.total.textContent = payments.length;

        el.customerReceipts.textContent =
            canViewSales ? money(customerTotal) : "-";

        el.supplierPayments.textContent =
            canViewPurchase ? money(supplierTotal) : "-";

        el.netCashFlow.textContent =
            isAdmin
                ? money(customerTotal - supplierTotal)
                : "-";
    }

    function renderCounts() {
        el.allCount.textContent =
            isAdmin ? payments.length : "-";

        el.customerCount.textContent =
            canViewSales
                ? payments.filter(
                    payment =>
                        payment.paymentType === "CUSTOMER_RECEIPT"
                ).length
                : "-";

        el.supplierCount.textContent =
            canViewPurchase
                ? payments.filter(
                    payment =>
                        payment.paymentType === "SUPPLIER_PAYMENT"
                ).length
                : "-";
    }

    function getFilteredPayments() {
        const keyword = el.search.value.trim().toLowerCase();
        const method = el.methodFilter.value;

        return payments.filter(payment => {
            const invoiceNumber =
                payment.salesInvoiceNumber ||
                payment.purchaseInvoiceNumber ||
                "";

            const matchesType =
                activeType === "ALL" ||
                payment.paymentType === activeType;

            const matchesMethod =
                method === "ALL" ||
                payment.paymentMethod === method;

            const searchable = [
                payment.paymentNumber,
                payment.paymentType,
                payment.paymentMethod,
                payment.referenceNumber,
                payment.remarks,
                invoiceNumber
            ];

            const matchesSearch = searchable.some(value =>
                String(value || "")
                    .toLowerCase()
                    .includes(keyword)
            );

            return matchesType &&
                matchesMethod &&
                matchesSearch;
        });
    }

    function renderTable() {
        const filtered = getFilteredPayments();

        const totalPages = Math.max(
            1,
            Math.ceil(filtered.length / PAGE_SIZE)
        );

        if (currentPage >= totalPages) {
            currentPage = totalPages - 1;
        }

        const start = currentPage * PAGE_SIZE;

        const pageItems = filtered.slice(
            start,
            start + PAGE_SIZE
        );

        if (pageItems.length === 0) {
            el.table.innerHTML = `
                <tr>
                    <td colspan="8" class="table-empty">
                        No payment records found.
                    </td>
                </tr>`;
        } else {
            el.table.innerHTML = pageItems.map(payment => {
                const invoiceNumber =
                    payment.salesInvoiceNumber ||
                    payment.purchaseInvoiceNumber ||
                    "-";

                const typeClass =
                    payment.paymentType === "CUSTOMER_RECEIPT"
                        ? "customer"
                        : "supplier";

                return `
                    <tr>
                        <td>
                            <div class="payment-number">
                                <strong>${safe(payment.paymentNumber)}</strong>
                                <small>ID: ${safe(payment.id)}</small>
                            </div>
                        </td>

                        <td>
                            <span class="type-badge ${typeClass}">
                                ${safe(paymentTypeLabel(payment.paymentType))}
                            </span>
                        </td>

                        <td>
                            <div class="invoice-cell">
                                <strong>${safe(invoiceNumber)}</strong>
                            </div>
                        </td>

                        <td>${safe(formatDate(payment.paymentDate))}</td>

                        <td>${safe(paymentMethodLabel(payment.paymentMethod))}</td>

                        <td>${safe(payment.referenceNumber || "-")}</td>

                        <td class="amount-cell">
                            ${money(payment.amount)}
                        </td>

                        <td>
                            <div class="row-actions">
                                <button
                                    class="table-action"
                                    data-action="view"
                                    data-id="${safe(payment.id)}">
                                    View
                                </button>
                            </div>
                        </td>
                    </tr>`;
            }).join("");
        }

        el.pagination.textContent = filtered.length === 0
            ? "Showing 0 payments"
            : `Showing ${start + 1}-${Math.min(start + PAGE_SIZE, filtered.length)} of ${filtered.length} payments`;

        el.page.textContent = currentPage + 1;
        el.previous.disabled = currentPage === 0;
        el.next.disabled = currentPage >= totalPages - 1;
    }

    async function handleTableAction(event) {
        const button = event.target.closest(
            "[data-action='view']"
        );

        if (!button) return;

        const paymentId = button.dataset.id;

        try {
            const payment = await apiRequest(
                `${API.payments}/${encodeURIComponent(paymentId)}`
            );

            if (
                isSales &&
                payment.paymentType !== "CUSTOMER_RECEIPT"
            ) {
                throw new Error("You cannot view this payment.");
            }

            if (
                isPurchase &&
                payment.paymentType !== "SUPPLIER_PAYMENT"
            ) {
                throw new Error("You cannot view this payment.");
            }

            renderDetails(payment);
            el.detailsModal.hidden = false;

        } catch (error) {
            showMessage(
                `Unable to load payment details: ${error.message}`
            );
        }
    }

    function renderDetails(payment) {
        const invoiceNumber =
            payment.salesInvoiceNumber ||
            payment.purchaseInvoiceNumber ||
            "-";

        $("details-payment-number").textContent =
            payment.paymentNumber || "Payment";

        $("details-type").textContent =
            paymentTypeLabel(payment.paymentType);

        $("details-method").textContent =
            paymentMethodLabel(payment.paymentMethod);

        $("details-date").textContent =
            formatDate(payment.paymentDate);

        $("details-amount").textContent =
            money(payment.amount);

        $("details-invoice").textContent =
            invoiceNumber;

        $("details-reference").textContent =
            payment.referenceNumber || "-";

        $("details-remarks").textContent =
            payment.remarks || "-";

        $("details-created-at").textContent =
            formatDateTime(payment.createdAt);
    }

    async function openPaymentModal() {
        clearFormMessage();
        clearMessage();

        if (!isAdmin && !isSales && !isPurchase) {
            return;
        }

        el.paymentForm.reset();
        el.paymentDate.value = today();

        if (isSales) {
            el.paymentType.value = "CUSTOMER_RECEIPT";
        } else if (isPurchase) {
            el.paymentType.value = "SUPPLIER_PAYMENT";
        }

        selectedInvoice = null;

        el.invoiceBalance.hidden = true;
        el.paymentAmount.removeAttribute("max");

        el.paymentModal.hidden = false;

        await loadInvoiceOptions();
    }

    function closePaymentModal() {
        if (isSubmitting) return;

        el.paymentModal.hidden = true;
        selectedInvoice = null;
    }

    function closeDetails() {
        el.detailsModal.hidden = true;
    }

    function getAvailableInvoices() {
        const type = el.paymentType.value;

        const source = type === "CUSTOMER_RECEIPT"
            ? salesInvoices
            : purchaseInvoices;

        return source.filter(invoice =>
            Number(invoice.outstandingAmount || 0) > 0.009
        );
    }

    async function loadInvoiceOptions() {
        const type = el.paymentType.value;

        el.invoiceSelect.disabled = true;

        el.invoiceSelect.innerHTML = `
        <option value="">Loading invoices...</option>
    `;

        el.invoiceBalance.hidden = true;
        el.paymentAmount.value = "";
        el.paymentAmount.removeAttribute("max");

        selectedInvoice = null;

        try {
            await ensurePaymentInvoicesLoaded(type);

            const invoices = getAvailableInvoices();

            const partyLabel = type === "CUSTOMER_RECEIPT"
                ? "Customer"
                : "Supplier";

            el.invoiceSelect.innerHTML = `
            <option value="">Select an invoice</option>

            ${invoices.map(invoice => {
                const partyName = type === "CUSTOMER_RECEIPT"
                    ? invoice.customerName
                    : invoice.supplierName;

                return `
                    <option value="${safe(invoice.id)}">
                        ${safe(invoice.invoiceNumber || "-")} -
                        ${safe(partyName || "Unknown")} -
                        Outstanding ${money(invoice.outstandingAmount)}
                    </option>
                `;
            }).join("")}
        `;

            $("invoice-hint").textContent =
                invoices.length > 0
                    ? `${invoices.length} invoice(s) with outstanding balance.`
                    : `No invoices with outstanding balance for this ${partyLabel.toLowerCase()}.`;

        } catch (error) {
            el.invoiceSelect.innerHTML = `
            <option value="">Unable to load invoices</option>
        `;

            showFormMessage(error.message);

        } finally {
            el.invoiceSelect.disabled = false;
        }
    }


    function handleInvoiceSelection() {
        const invoiceId = Number(el.invoiceSelect.value);

        if (!invoiceId) {
            selectedInvoice = null;
            el.invoiceBalance.hidden = true;
            el.paymentAmount.value = "";
            el.paymentAmount.removeAttribute("max");
            el.paymentAmount.setCustomValidity("");
            return;
        }

        const invoices = getAvailableInvoices();

        selectedInvoice = invoices.find(
            invoice => Number(invoice.id) === invoiceId
        );

        if (!selectedInvoice) {
            el.invoiceBalance.hidden = true;
            el.paymentAmount.setCustomValidity("");
            return;
        }

        const total = Number(selectedInvoice.totalAmount || 0);
        const outstanding = Number(
            selectedInvoice.outstandingAmount || 0
        );

        el.invoiceBalance.hidden = false;
        el.invoiceTotal.textContent = money(total);
        el.invoiceOutstanding.textContent = money(outstanding);

        // Keep the outstanding balance as the maximum.
        // Do NOT automatically overwrite the user's payment amount.
        el.paymentAmount.max = outstanding.toFixed(2);

        validatePaymentAmount();
    }


    function validatePaymentAmount() {
        const amountText = el.paymentAmount.value.trim();
        const amount = Number(amountText);

        const outstanding = Number(
            selectedInvoice?.outstandingAmount || 0
        );

        if (!selectedInvoice) {
            el.paymentAmount.setCustomValidity("");
            return false;
        }

        if (
            amountText === "" ||
            !Number.isFinite(amount) ||
            amount <= 0
        ) {
            el.paymentAmount.setCustomValidity(
                "Payment amount must be greater than zero."
            );
            return false;
        }

        if (amount > outstanding) {
            el.paymentAmount.setCustomValidity(
                `Payment cannot exceed ${money(outstanding)}.`
            );
            return false;
        }

        const decimalPart = amountText.split(".")[1] || "";

        if (decimalPart.length > 2) {
            el.paymentAmount.setCustomValidity(
                "Payment amount can only have two decimal places."
            );
            return false;
        }

        el.paymentAmount.setCustomValidity("");
        return true;
    }


    async function submitPayment(event) {
        event.preventDefault();

        if (isSubmitting) return;

        clearFormMessage();

        if (!el.paymentForm.reportValidity()) return;

        if (!selectedInvoice) {
            showFormMessage("Please select an invoice.");
            return;
        }

        if (!validatePaymentAmount()) {
            el.paymentAmount.reportValidity();
            return;
        }

        const type = el.paymentType.value;

        if (
            (isSales && type !== "CUSTOMER_RECEIPT")
            || (isPurchase && type !== "SUPPLIER_PAYMENT")
        ) {
            showFormMessage(
                "You do not have permission to record this payment."
            );
            return;
        }

        const amount = Number(el.paymentAmount.value);

        const request = {
            amount: amount,
            paymentMethod: el.paymentMethod.value,
            paymentDate: el.paymentDate.value,
            referenceNumber:
                el.referenceNumber.value.trim() || null,
            remarks:
                el.remarks.value.trim() || null
        };

        const endpoint = type === "CUSTOMER_RECEIPT"
            ? `${API.payments}/sales-invoice/${selectedInvoice.id}`
            : `${API.payments}/purchase-invoice/${selectedInvoice.id}`;

        isSubmitting = true;

        el.submitButton.disabled = true;
        el.submitButton.textContent = "Saving...";

        try {
            await apiRequest(endpoint, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Idempotency-Key": createIdempotencyKey()
                },
                body: JSON.stringify(request)
            });

            // Invalidate the affected invoice cache.
            if (type === "CUSTOMER_RECEIPT") {
                salesInvoices = [];
                salesInvoicesLoaded = false;
            } else {
                purchaseInvoices = [];
                purchaseInvoicesLoaded = false;
            }

            el.paymentModal.hidden = true;

            await loadAll();

            currentPage = 0;

            render();

            showMessage(
                "Payment recorded successfully.",
                true
            );

        } catch (error) {
            showFormMessage(error.message);

        } finally {
            isSubmitting = false;
            el.submitButton.disabled = false;
            el.submitButton.textContent = "Save Payment";
        }
    }

    function createIdempotencyKey() {
        if (window.crypto?.randomUUID) {
            return `PAY-${window.crypto.randomUUID()}`;
        }

        return `PAY-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
    }

})();
