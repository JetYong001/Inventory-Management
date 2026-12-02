
(() => {
    "use strict";

    let salesInvoicesLoaded = false;
    let purchaseInvoicesLoaded = false;

    const API = {
        customers: "/api/customers",
        suppliers: "/api/suppliers",
        customerCredits: "/api/customer-credits",
        supplierCredits: "/api/supplier-credits",
        salesInvoices: "/api/sales-invoices",
        purchaseInvoices: "/api/purchase-invoices"
    };



    const $ = id => document.getElementById(id);

    function getUser() {
        const raw = localStorage.getItem("user")
            || sessionStorage.getItem("user");

        try {
            return raw ? JSON.parse(raw) : null;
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

    const user = getUser();
    const role = normalizeRole(user?.role);

    const isAdmin = role === "ADMIN";
    const canCustomer = isAdmin || role === "SALES_STAFF";
    const canSupplier = isAdmin || role === "PURCHASE_STAFF";

    let activeType = canCustomer ? "CUSTOMER" : "SUPPLIER";

    let customers = [];
    let suppliers = [];
    let salesInvoices = [];
    let purchaseInvoices = [];

    let selectedAccount = null;
    let selectedBalance = null;
    let currentInvoices = [];

    let detailRequestVersion = 0;

    const accountBody = $("account-table-body");
    const details = $("account-details");
    const message = $("page-message");
    const applyModal = $("apply-modal");
    const reverseModal = $("reverse-modal");

    function money(value) {
        return new Intl.NumberFormat("en-MY", {
            style: "currency",
            currency: "MYR",
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }).format(number(value));
    }

    function number(value) {
        const result = Number(value);
        return Number.isFinite(result) ? result : 0;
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

    function dateTime(value) {
        if (!value) return "-";

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return "-";
        }

        return date.toLocaleString("en-MY", {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit"
        });
    }

    function getRequestMethod(options) {
        return String(options.method || "GET").toUpperCase();
    }

    function checkPagePermission(url, method) {
        const path = new URL(url, window.location.origin).pathname;

        const customerPaths = [
            API.customers,
            API.customerCredits
        ];

        const supplierPaths = [
            API.suppliers,
            API.supplierCredits
        ];

        if (
            customerPaths.some(prefix =>
                path === prefix || path.startsWith(prefix + "/")
            )
        ) {
            if (!canCustomer) {
                throw new Error(
                    "Your role does not have permission to access customer credits."
                );
            }
        }

        if (
            supplierPaths.some(prefix =>
                path === prefix || path.startsWith(prefix + "/")
            )
        ) {
            if (!canSupplier) {
                throw new Error(
                    "Your role does not have permission to access supplier credits."
                );
            }
        }

        if (
            path === API.salesInvoices
            || path.startsWith(API.salesInvoices + "/")
        ) {
            if (method !== "GET" || !canCustomer) {
                throw new Error(
                    "Your role cannot perform this sales invoice operation from Credits."
                );
            }
        }

        if (
            path === API.purchaseInvoices
            || path.startsWith(API.purchaseInvoices + "/")
        ) {
            if (method !== "GET" || !canSupplier) {
                throw new Error(
                    "Your role cannot perform this purchase invoice operation from Credits."
                );
            }
        }
    }

    async function request(url, options = {}) {
        const method = getRequestMethod(options);

        checkPagePermission(url, method);

        const response = await fetch(url, {
            ...options,
            method,
            headers: {
                Accept: "application/json",
                ...(options.body
                    ? { "Content-Type": "application/json" }
                    : {}),
                ...(options.headers || {})
            }
        });

        const raw = await response.text();

        let data = null;

        if (raw) {
            try {
                data = JSON.parse(raw);
            } catch {
                data = raw;
            }
        }

        if (!response.ok) {
            const errorMessage = typeof data === "string"
                ? data
                : data?.message
                || data?.detail
                || data?.error
                || `Request failed (${response.status})`;

            throw new Error(errorMessage);
        }

        return data;
    }

    function showMessage(text, success = false) {
        message.textContent = text;
        message.className =
            `page-message show${success ? " success" : ""}`;
    }

    function hideMessage() {
        message.textContent = "";
        message.className = "page-message";
    }

    function getAccounts(type = activeType) {
        return type === "CUSTOMER"
            ? customers
            : suppliers;
    }

    function getAccountCode(account, type = activeType) {
        return type === "CUSTOMER"
            ? account.customerCode
            : account.supplierCode;
    }

    function getAccountName(account, type = activeType) {
        return type === "CUSTOMER"
            ? account.customerName
            : account.supplierName;
    }

    function getCreditEndpoint(id, type = activeType) {
        return type === "CUSTOMER"
            ? `${API.customerCredits}/${id}`
            : `${API.supplierCredits}/${id}`;
    }

    function getAccountId(balance, type) {
        return type === "CUSTOMER"
            ? balance.customerId
            : balance.supplierId;
    }

    function calculateTotal(accounts, field) {
        return accounts.reduce((total, account) => {
            const summary = account._creditSummary
                || account._credit
                || {};

            return total + number(summary[field]);
        }, 0);
    }

    function hasBalanceFailure(accounts) {
        return accounts.some(account => !account._creditSummary);
    }

    function updateSummary() {
        const customerAvailable = canCustomer
            ? hasBalanceFailure(customers)
                ? null
                : calculateTotal(
                    customers,
                    "availableCreditBalance"
                )
            : null;

        const supplierAvailable = canSupplier
            ? hasBalanceFailure(suppliers)
                ? null
                : calculateTotal(
                    suppliers,
                    "availableCreditBalance"
                )
            : null;

        const permittedAccounts = [
            ...(canCustomer ? customers : []),
            ...(canSupplier ? suppliers : [])
        ];

        const totalsFailed = hasBalanceFailure(permittedAccounts);

        const issued = totalsFailed
            ? null
            : calculateTotal(
                permittedAccounts,
                "totalCreditIssued"
            );

        const applied = totalsFailed
            ? null
            : calculateTotal(
                permittedAccounts,
                "totalCreditApplied"
            );

        const refunded = totalsFailed
            ? null
            : calculateTotal(
                permittedAccounts,
                "totalRefunded"
            );

        const totalAvailable =
            (customerAvailable === null && canCustomer)
            || (supplierAvailable === null && canSupplier)
                ? null
                : (customerAvailable || 0)
                + (supplierAvailable || 0);

        $("summary-customer-available").textContent =
            !canCustomer
                ? "—"
                : customerAvailable === null
                    ? "Unavailable"
                    : money(customerAvailable);

        $("summary-supplier-available").textContent =
            !canSupplier
                ? "—"
                : supplierAvailable === null
                    ? "Unavailable"
                    : money(supplierAvailable);

        $("summary-issued").textContent =
            issued === null
                ? "Unavailable"
                : money(issued);

        $("summary-applied").textContent =
            applied === null
                ? "Unavailable"
                : money(applied);

        $("summary-refunded").textContent =
            refunded === null
                ? "Unavailable"
                : money(refunded);

        $("summary-total-available").textContent =
            totalAvailable === null
                ? "Unavailable"
                : money(totalAvailable);
    }

    function configurePermissions() {
        if (!user || (!canCustomer && !canSupplier)) {
            $("refresh-button").disabled = true;

            accountBody.innerHTML = `
                <tr>
                    <td colspan="3" class="table-empty">
                        You do not have permission to access Credits.
                    </td>
                </tr>
            `;

            showMessage(
                "You do not have permission to access this page."
            );

            document.querySelectorAll(".credit-tab").forEach(tab => {
                tab.hidden = true;
            });

            return false;
        }

        document.querySelectorAll(".credit-tab").forEach(tab => {
            const allowed = tab.dataset.type === "CUSTOMER"
                ? canCustomer
                : canSupplier;

            tab.hidden = !allowed;
            tab.classList.toggle(
                "active",
                tab.dataset.type === activeType
            );
        });

        return true;
    }

    async function loadAccountsAndInvoices() {
        const tasks = [];

        if (canCustomer) {
            tasks.push(
                request(API.customers).then(data => {
                    customers = Array.isArray(data)
                        ? data.filter(item => item.active !== false)
                        : [];
                })
            );
        } else {
            customers = [];
            salesInvoices = [];
            salesInvoicesLoaded = false;
        }

        if (canSupplier) {
            tasks.push(
                request(API.suppliers).then(data => {
                    suppliers = Array.isArray(data)
                        ? data.filter(item => item.active !== false)
                        : [];
                })
            );
        } else {
            suppliers = [];
            purchaseInvoices = [];
            purchaseInvoicesLoaded = false;
        }

        await Promise.all(tasks);
    }

    async function loadBalancesForType(type) {
        const accounts = getAccounts(type);
        const endpoint = type === "CUSTOMER"
            ? API.customerCredits
            : API.supplierCredits;

        await Promise.all(accounts.map(async account => {
            try {
                account._credit = await request(
                    `${endpoint}/${account.id}`
                );
            } catch (error) {
                console.error(
                    `Unable to load ${type.toLowerCase()} credit balance:`,
                    account.id,
                    error
                );

                account._credit = null;
            }
        }));
    }

    async function loadAllBalances() {
        const tasks = [];

        if (canCustomer) {
            tasks.push(
                request(`${API.customerCredits}/summary`)
                    .then(data => {
                        const summaries = Array.isArray(data)
                            ? data
                            : [];

                        const summaryMap = new Map(
                            summaries.map(item => [
                                Number(item.accountId),
                                item
                            ])
                        );

                        customers.forEach(account => {
                            account._creditSummary =
                                summaryMap.get(Number(account.id))
                                || {
                                    accountId: account.id,
                                    totalCreditIssued: 0,
                                    totalCreditApplied: 0,
                                    totalRefunded: 0,
                                    availableCreditBalance: 0
                                };
                        });
                    })
            );
        }

        if (canSupplier) {
            tasks.push(
                request(`${API.supplierCredits}/summary`)
                    .then(data => {
                        const summaries = Array.isArray(data)
                            ? data
                            : [];

                        const summaryMap = new Map(
                            summaries.map(item => [
                                Number(item.accountId),
                                item
                            ])
                        );

                        suppliers.forEach(account => {
                            account._creditSummary =
                                summaryMap.get(Number(account.id))
                                || {
                                    accountId: account.id,
                                    totalCreditIssued: 0,
                                    totalCreditApplied: 0,
                                    totalRefunded: 0,
                                    availableCreditBalance: 0
                                };
                        });
                    })
            );
        }

        await Promise.all(tasks);

        updateSummary();
    }

    async function loadAll() {
        const refreshButton = $("refresh-button");

        refreshButton.disabled = true;
        hideMessage();

        accountBody.innerHTML = `
            <tr>
                <td colspan="3" class="table-empty">
                    Loading accounts...
                </td>
            </tr>
        `;

        try {
            await loadAccountsAndInvoices();
            await loadAllBalances();

            if (
                selectedAccount
                && !getAccounts().some(
                    account =>
                        Number(account.id) === Number(selectedAccount.id)
                )
            ) {
                selectedAccount = null;
                selectedBalance = null;
            }

            renderAccounts();

            if (selectedAccount) {
                const refreshedAccount = getAccounts().find(
                    account =>
                        Number(account.id) === Number(selectedAccount.id)
                );

                selectedAccount = refreshedAccount || null;

                if (selectedAccount) {
                    await loadSelectedAccount();
                } else {
                    renderEmptySelection();
                }
            } else {
                renderEmptySelection();
            }

            const permittedAccounts = [
                ...(canCustomer ? customers : []),
                ...(canSupplier ? suppliers : [])
            ];

            if (hasBalanceFailure(permittedAccounts)) {
                showMessage(
                    "Some credit balances could not be loaded. Summary totals may be unavailable."
                );
            }

        } catch (error) {
            console.error("Credits page loading failed:", error);

            accountBody.innerHTML = `
                <tr>
                    <td colspan="3" class="table-empty">
                        Unable to load accounts.
                    </td>
                </tr>
            `;

            showMessage(
                error.message || "Unable to load credit information."
            );

        } finally {
            refreshButton.disabled = false;
        }
    }

    function renderAccounts() {
        const keyword = $("account-search")
            .value
            .trim()
            .toLowerCase();

        const accounts = getAccounts();

        const filtered = accounts.filter(account => {
            const code = getAccountCode(account) || "";
            const name = getAccountName(account) || "";

            return `${code} ${name}`
                .toLowerCase()
                .includes(keyword);
        });

        $("account-list-title").textContent =
            activeType === "CUSTOMER"
                ? "Customers"
                : "Suppliers";

        $("account-count").textContent =
            `${filtered.length} records`;

        if (!filtered.length) {
            accountBody.innerHTML = `
            <tr>
                <td colspan="3" class="table-empty">
                    No accounts found.
                </td>
            </tr>
        `;
            return;
        }

        accountBody.innerHTML = filtered.map(account => {
            const summary = account._creditSummary
                || account._credit;

            const balance = summary
                ? money(summary.availableCreditBalance)
                : "Unavailable";

            const selected = selectedAccount
                && Number(selectedAccount.id) === Number(account.id);

            return `
            <tr class="${selected ? "selected-row" : ""}">
                <td>
                    <div class="account-name-cell">
                        <strong>${safe(getAccountName(account))}</strong>
                        <small>${safe(getAccountCode(account))}</small>
                    </div>
                </td>

                <td>
                    <span class="account-balance">
                        ${safe(balance)}
                    </span>
                </td>

                <td>
                    <button
                        class="view-account-button"
                        type="button"
                        data-account-id="${safe(account.id)}">
                        View
                    </button>
                </td>
            </tr>
        `;
        }).join("");
    }

    function renderEmptySelection() {
        details.innerHTML = `
            <div class="empty-selection">
                <div class="empty-icon">↗</div>
                <h3>Select an Account</h3>
                <p>
                    Select a ${activeType.toLowerCase()} account
                    from the list to view credit information.
                </p>
            </div>
        `;
    }

    async function ensureCreditInvoicesLoaded() {
        if (activeType === "CUSTOMER" && canCustomer) {
            if (!salesInvoicesLoaded) {
                const data = await request(API.salesInvoices);

                salesInvoices = Array.isArray(data) ? data : [];
                salesInvoicesLoaded = true;
            }

            return;
        }

        if (activeType === "SUPPLIER" && canSupplier) {
            if (!purchaseInvoicesLoaded) {
                const data = await request(API.purchaseInvoices);

                purchaseInvoices = Array.isArray(data) ? data : [];
                purchaseInvoicesLoaded = true;
            }
        }
    }

    async function loadSelectedAccount() {
        if (!selectedAccount) {
            selectedBalance = null;
            renderEmptySelection();
            return;
        }

        const requestVersion = ++detailRequestVersion;
        const accountId = selectedAccount.id;
        const accountType = activeType;

        details.innerHTML = `
            <div class="details-loading">
                Loading credit account...
            </div>
        `;

        try {
            const balance = await request(
                getCreditEndpoint(accountId, accountType)
            );

            if (
                requestVersion !== detailRequestVersion
                || accountType !== activeType
                || !selectedAccount
                || Number(selectedAccount.id) !== Number(accountId)
            ) {
                return;
            }

            selectedBalance = balance;

            const account = getAccounts(accountType).find(
                item => Number(item.id) === Number(accountId)
            );

            if (account) {
                account._credit = balance;
            }

            renderDetails();

            updateSummary();
            renderAccounts();

        } catch (error) {
            if (requestVersion !== detailRequestVersion) {
                return;
            }

            selectedBalance = null;

            details.innerHTML = `
                <div class="details-error">
                    ${safe(error.message)}
                </div>
            `;
        }
    }

    function renderDetails() {
        if (!selectedAccount || !selectedBalance) {
            renderEmptySelection();
            return;
        }

        const account = selectedAccount;
        const balance = selectedBalance;

        const transactions = Array.isArray(balance.transactions)
            ? balance.transactions
            : [];

        const available = number(balance.availableCreditBalance);

        const nameField = activeType === "CUSTOMER"
            ? "customerName"
            : "supplierName";

        const codeField = activeType === "CUSTOMER"
            ? "customerCode"
            : "supplierCode";

        details.innerHTML = `
            <div class="details-heading">
                <div>
                    <span class="section-eyebrow">
                        ${activeType === "CUSTOMER"
            ? "CUSTOMER CREDIT ACCOUNT"
            : "SUPPLIER CREDIT ACCOUNT"}
                    </span>

                    <h3>
                        ${safe(balance[nameField] || getAccountName(account))}
                    </h3>

                    <p>
                        ${safe(balance[codeField] || getAccountCode(account))}
                    </p>
                </div>

                <button
                    class="primary-button"
                    id="open-apply-button"
                    type="button"
                    ${available <= 0 ? "disabled" : ""}>
                    + Apply Credit
                </button>
            </div>

            <div class="balance-highlight">
                <div>
                    <span>Available Credit Balance</span>
                    <small>
                        ${activeType === "CUSTOMER"
            ? "Customer credit available for sales invoices"
            : "Supplier credit available for purchase invoices"}
                    </small>
                </div>

                <strong>${money(available)}</strong>
            </div>

            <div class="credit-metrics">
                <div>
                    <span>Total Issued</span>
                    <strong>${money(balance.totalCreditIssued)}</strong>
                </div>

                <div>
                    <span>Total Applied</span>
                    <strong>${money(balance.totalCreditApplied)}</strong>
                </div>

                <div>
                    <span>Total Refunded</span>
                    <strong>${money(balance.totalRefunded)}</strong>
                </div>
            </div>

            <div class="transaction-heading">
                <div>
                    <h4>Credit Transactions</h4>
                    <span>${transactions.length} transactions</span>
                </div>
            </div>

            <div class="transaction-table-wrap">
                <table class="transaction-table">
                    <thead>
                    <tr>
                        <th>DATE</th>
                        <th>TYPE</th>
                        <th>REFERENCE</th>
                        <th>AMOUNT</th>
                        <th>ACTION</th>
                    </tr>
                    </thead>

                    <tbody>
                        ${transactions.length
            ? transactions.map(transaction => {
                const type = String(
                    transaction.transactionType || ""
                );

                const amount = number(transaction.amount);
                const canReverse = type === "CREDIT_APPLIED";

                const reference =
                    transaction.referenceNumber
                    || transaction.creditNoteNumber
                    || transaction.invoiceNumber
                    || "-";

                const remarks = transaction.remarks || "";

                return `
                                    <tr>
                                        <td>${dateTime(transaction.createdAt)}</td>

                                        <td>
                                            <span class="transaction-type ${safe(type.toLowerCase())}">
                                                ${safe(type.replaceAll("_", " "))}
                                            </span>
                                        </td>

                                        <td>
                                            <div class="reference-cell">
                                                <strong>${safe(reference)}</strong>
                                                <small>${safe(remarks)}</small>
                                            </div>
                                        </td>

                                        <td class="${amount < 0 ? "negative-amount" : "positive-amount"}">
                                            ${money(amount)}
                                        </td>

                                        <td>
                                            ${canReverse
                    ? `
                                                    <button
                                                        class="reverse-button"
                                                        type="button"
                                                        data-reverse-id="${safe(transaction.id)}">
                                                        Reverse
                                                    </button>
                                                `
                    : `<span class="no-action">—</span>`
                }
                                        </td>
                                    </tr>
                                `;
            }).join("")
            : `
                                <tr>
                                    <td colspan="5" class="table-empty">
                                        No credit transactions found.
                                    </td>
                                </tr>
                            `
        }
                    </tbody>
                </table>
            </div>
        `;

        $("open-apply-button").addEventListener(
            "click",
            openApplyModal
        );
    }

    function switchType(type) {
        if (type === "CUSTOMER" && !canCustomer) return;
        if (type === "SUPPLIER" && !canSupplier) return;
        if (type !== "CUSTOMER" && type !== "SUPPLIER") return;

        activeType = type;

        detailRequestVersion++;
        selectedAccount = null;
        selectedBalance = null;

        document.querySelectorAll(".credit-tab").forEach(button => {
            button.classList.toggle(
                "active",
                button.dataset.type === type
            );
        });

        $("account-search").value = "";

        renderAccounts();
        renderEmptySelection();
    }

    function invoiceMatchesAccount(invoice) {
        if (!selectedAccount) return false;

        const codeField = activeType === "CUSTOMER"
            ? "customerCode"
            : "supplierCode";

        const nameField = activeType === "CUSTOMER"
            ? "customerName"
            : "supplierName";

        const invoiceCode = String(invoice[codeField] || "")
            .trim()
            .toLowerCase();

        const invoiceName = String(invoice[nameField] || "")
            .trim()
            .toLowerCase();

        const selectedCode = String(getAccountCode(selectedAccount) || "")
            .trim()
            .toLowerCase();

        const selectedName = String(getAccountName(selectedAccount) || "")
            .trim()
            .toLowerCase();

        return (
            (invoiceCode && selectedCode && invoiceCode === selectedCode)
            || (invoiceName && selectedName && invoiceName === selectedName)
        );
    }

    function getInvoiceOutstanding(invoice) {
        return number(invoice.outstandingAmount);
    }

    function getAvailableInvoices() {
        const invoices = activeType === "CUSTOMER"
            ? salesInvoices
            : purchaseInvoices;

        return invoices.filter(invoice => {
            return invoiceMatchesAccount(invoice)
                && getInvoiceOutstanding(invoice) > 0;
        });
    }

    async function openApplyModal() {
        if (!selectedAccount || !selectedBalance) {
            return;
        }

        const invoiceSelect = $("invoice-select");
        const submitButton = $("apply-submit");

        applyModal.hidden = false;

        invoiceSelect.innerHTML = `
        <option value="">Loading outstanding invoices...</option>
    `;

        invoiceSelect.disabled = true;
        submitButton.disabled = true;

        $("apply-title").textContent =
            activeType === "CUSTOMER"
                ? "Apply Customer Credit"
                : "Apply Supplier Credit";

        $("apply-subtitle").textContent =
            `Available credit: ${money(selectedBalance.availableCreditBalance)}`;

        $("available-credit-hint").textContent =
            `Available credit: ${money(selectedBalance.availableCreditBalance)}`;

        $("apply-amount").value = "";
        $("apply-amount").max = "";
        $("apply-remarks").value = "";
        $("apply-error").textContent = "";

        try {
            await ensureCreditInvoicesLoaded();

            currentInvoices = getAvailableInvoices();

            invoiceSelect.innerHTML = `
            <option value="">Select an outstanding invoice</option>

            ${currentInvoices.map(invoice => `
                <option value="${safe(invoice.id)}">
                    ${safe(invoice.invoiceNumber)}
                    — Outstanding: ${money(invoice.outstandingAmount)}
                </option>
            `).join("")}
        `;

            $("invoice-balance-hint").textContent =
                currentInvoices.length
                    ? "Select an invoice to view its outstanding balance."
                    : "No outstanding invoices found for this account.";

            submitButton.disabled =
                currentInvoices.length === 0
                || number(selectedBalance.availableCreditBalance) <= 0;

        } catch (error) {
            invoiceSelect.innerHTML = `
            <option value="">Unable to load invoices</option>
        `;

            $("apply-error").textContent = error.message;

        } finally {
            invoiceSelect.disabled = false;
        }
    }

    function selectedInvoice() {
        const id = Number($("invoice-select").value);

        return currentInvoices.find(
            invoice => Number(invoice.id) === id
        );
    }

    function updateApplyAmountLimit() {
        const invoice = selectedInvoice();
        const amountInput = $("apply-amount");

        if (!invoice) {
            amountInput.max = "";

            $("invoice-balance-hint").textContent =
                "Select an invoice to view its outstanding balance.";

            return;
        }

        const outstanding = getInvoiceOutstanding(invoice);
        const available = number(
            selectedBalance?.availableCreditBalance
        );

        const maximum = Math.min(outstanding, available);

        amountInput.max = maximum.toFixed(2);

        $("invoice-balance-hint").textContent =
            `Invoice outstanding: ${money(outstanding)} | Maximum apply: ${money(maximum)}`;

        amountInput.placeholder =
            `Maximum ${maximum.toFixed(2)}`;
    }

    function createIdempotencyKey() {
        return window.crypto?.randomUUID
            ? `CREDIT-${window.crypto.randomUUID()}`
            : `CREDIT-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
    }

    async function submitApply(event) {
        event.preventDefault();

        $("apply-error").textContent = "";

        const invoice = selectedInvoice();
        const amount = Number($("apply-amount").value);
        const available = number(
            selectedBalance?.availableCreditBalance
        );

        if (!selectedAccount || !selectedBalance) {
            $("apply-error").textContent =
                "Please select a credit account first.";
            return;
        }

        if (!invoice) {
            $("apply-error").textContent =
                "Please select an invoice.";
            return;
        }

        if (!Number.isFinite(amount) || amount <= 0) {
            $("apply-error").textContent =
                "Enter an amount greater than zero.";
            return;
        }

        if (
            Math.round(amount * 100) > Math.round(available * 100)
        ) {
            $("apply-error").textContent =
                "Amount exceeds the available credit balance.";
            return;
        }

        if (
            Math.round(amount * 100)
            > Math.round(getInvoiceOutstanding(invoice) * 100)
        ) {
            $("apply-error").textContent =
                "Amount exceeds the invoice outstanding balance.";
            return;
        }

        const payload = activeType === "CUSTOMER"
            ? {
                customerId: selectedAccount.id,
                salesInvoiceId: invoice.id,
                amount,
                remarks: $("apply-remarks").value.trim()
            }
            : {
                supplierId: selectedAccount.id,
                purchaseInvoiceId: invoice.id,
                amount,
                remarks: $("apply-remarks").value.trim()
            };

        const endpoint = activeType === "CUSTOMER"
            ? `${API.customerCredits}/apply`
            : `${API.supplierCredits}/apply`;

        const button = $("apply-submit");

        button.disabled = true;
        button.textContent = "Applying...";

        try {
            await request(endpoint, {
                method: "POST",
                headers: {
                    "Idempotency-Key": createIdempotencyKey()
                },
                body: JSON.stringify(payload)
            });

            applyModal.hidden = true;

            showMessage(
                "Credit has been applied successfully.",
                true
            );

            await refreshSelectedAndSummary();

        } catch (error) {
            $("apply-error").textContent =
                error.message || "Unable to apply credit.";

        } finally {
            button.disabled = false;
            button.textContent = "Apply Credit";
        }
    }

    function openReverseModal(transactionId) {
        $("reverse-transaction-id").value = transactionId;
        $("reverse-remarks").value = "";
        $("reverse-error").textContent = "";

        reverseModal.hidden = false;
    }

    async function submitReverse(event) {
        event.preventDefault();

        const transactionId =
            $("reverse-transaction-id").value;

        const remarks =
            $("reverse-remarks").value.trim();

        if (!remarks) {
            $("reverse-error").textContent =
                "Please enter the reason for reversal.";
            return;
        }

        const endpoint = activeType === "CUSTOMER"
            ? `${API.customerCredits}/reverse/${transactionId}`
            : `${API.supplierCredits}/reverse/${transactionId}`;

        const button = $("reverse-submit");

        button.disabled = true;
        button.textContent = "Reversing...";

        try {
            await request(endpoint, {
                method: "POST",
                body: JSON.stringify({ remarks })
            });

            reverseModal.hidden = true;

            showMessage(
                "Credit application reversed successfully.",
                true
            );

            await refreshSelectedAndSummary();

        } catch (error) {
            $("reverse-error").textContent =
                error.message || "Unable to reverse credit application.";

        } finally {
            button.disabled = false;
            button.textContent = "Confirm Reversal";
        }
    }

    async function refreshSelectedAndSummary() {
        await loadAllBalances();

        if (selectedAccount) {
            const accountId = Number(selectedAccount.id);

            const refreshedAccount = getAccounts().find(
                account => Number(account.id) === accountId
            );

            if (refreshedAccount) {
                selectedAccount = refreshedAccount;

                // Reload the selected account's transaction details only.
                await loadSelectedAccount();
            } else {
                selectedAccount = null;
                selectedBalance = null;
                renderEmptySelection();
            }
        }

        renderAccounts();
    }

    function closeModal(modal) {
        modal.hidden = true;
    }

    function bindEvents() {
        document.querySelectorAll(".credit-tab").forEach(button => {
            button.addEventListener("click", () => {
                switchType(button.dataset.type);
            });
        });

        accountBody.addEventListener("click", async event => {
            const button = event.target.closest("[data-account-id]");

            if (!button) return;

            const id = Number(button.dataset.accountId);

            selectedAccount = getAccounts().find(
                account => Number(account.id) === id
            );

            selectedBalance = selectedAccount?._credit || null;

            renderAccounts();

            if (selectedBalance) {
                renderDetails();
            } else {
                await loadSelectedAccount();
            }
        });

        details.addEventListener("click", event => {
            const button = event.target.closest("[data-reverse-id]");

            if (button) {
                openReverseModal(button.dataset.reverseId);
            }
        });

        $("account-search").addEventListener(
            "input",
            renderAccounts
        );

        $("refresh-button").addEventListener(
            "click",
            loadAll
        );

        $("invoice-select").addEventListener(
            "change",
            updateApplyAmountLimit
        );

        $("apply-form").addEventListener(
            "submit",
            submitApply
        );

        $("reverse-form").addEventListener(
            "submit",
            submitReverse
        );

        document.querySelectorAll("[data-close='true']").forEach(button => {
            button.addEventListener("click", () => {
                closeModal(button.closest(".credits-modal"));
            });
        });

        [applyModal, reverseModal].forEach(modal => {
            modal.addEventListener("click", event => {
                if (event.target.classList.contains("modal-backdrop")) {
                    closeModal(modal);
                }
            });
        });

        document.addEventListener("keydown", event => {
            if (event.key === "Escape") {
                closeModal(applyModal);
                closeModal(reverseModal);
            }
        });
    }

    function initialize() {
        if (!configurePermissions()) {
            return;
        }

        bindEvents();

        console.log("Credits page role:", role);
        console.log("Customer access:", canCustomer);
        console.log("Supplier access:", canSupplier);

        loadAll();
    }

    initialize();
})();
