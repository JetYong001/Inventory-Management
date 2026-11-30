
(() => {
    "use strict";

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

    const user = getUser();
    const role = String(user?.role || "")
        .replace(/^ROLE_/i, "")
        .toUpperCase();

    const isAdmin = role === "ADMIN";
    const canCustomer = isAdmin || role === "SALES_STAFF";
    const canSupplier = isAdmin || role === "PURCHASE_STAFF";

    let activeType = canCustomer ? "CUSTOMER" : "SUPPLIER";

    let customers = [];
    let suppliers = [];
    let selectedAccount = null;
    let selectedBalance = null;
    let salesInvoices = [];
    let purchaseInvoices = [];
    let currentInvoices = [];

    const accountBody = $("account-table-body");
    const details = $("account-details");
    const message = $("page-message");
    const applyModal = $("apply-modal");
    const reverseModal = $("reverse-modal");

    function money(value) {
        return new Intl.NumberFormat("en-MY", {
            style: "currency",
            currency: "MYR",
            minimumFractionDigits: 2
        }).format(Number(value || 0));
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

        return Number.isNaN(date.getTime())
            ? "-"
            : date.toLocaleString("en-MY", {
                day: "2-digit",
                month: "short",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit"
            });
    }

    async function request(url, options = {}) {
        const response = await fetch(url, {
            ...options,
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
            throw new Error(
                typeof data === "string"
                    ? data
                    : data?.message
                    || data?.detail
                    || data?.error
                    || `Request failed (${response.status})`
            );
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

    function getAccounts() {
        return activeType === "CUSTOMER"
            ? customers
            : suppliers;
    }

    function accountCode(account) {
        return activeType === "CUSTOMER"
            ? account.customerCode
            : account.supplierCode;
    }

    function accountName(account) {
        return activeType === "CUSTOMER"
            ? account.customerName
            : account.supplierName;
    }

    function creditEndpoint(id) {
        return activeType === "CUSTOMER"
            ? `${API.customerCredits}/${id}`
            : `${API.supplierCredits}/${id}`;
    }

    function getInvoiceOutstanding(invoice) {
        return number(invoice.outstandingAmount);
    }

    function getInvoiceOwner(invoice) {
        return activeType === "CUSTOMER"
            ? {
                code: invoice.customerCode,
                name: invoice.customerName
            }
            : {
                code: invoice.supplierCode,
                name: invoice.supplierName
            };
    }

    function calculateTotal(accounts, field) {
        return accounts.reduce(
            (sum, account) =>
                sum + number(account._credit?.[field]),
            0
        );
    }

    function updateSummary() {
        const customerFailed =
            canCustomer && customers.some(x => !x._credit);

        const supplierFailed =
            canSupplier && suppliers.some(x => !x._credit);

        const customerAvailable = canCustomer && !customerFailed
            ? calculateTotal(customers, "availableCreditBalance")
            : null;

        const supplierAvailable = canSupplier && !supplierFailed
            ? calculateTotal(suppliers, "availableCreditBalance")
            : null;

        const accounts = [
            ...(canCustomer ? customers : []),
            ...(canSupplier ? suppliers : [])
        ];

        const allFailed = accounts.some(x => !x._credit);

        const issued = allFailed
            ? null
            : calculateTotal(accounts, "totalCreditIssued");

        const applied = allFailed
            ? null
            : calculateTotal(accounts, "totalCreditApplied");

        const refunded = allFailed
            ? null
            : calculateTotal(accounts, "totalRefunded");

        const totalAvailable =
            (customerAvailable === null && canCustomer)
            || (supplierAvailable === null && canSupplier)
                ? null
                : (customerAvailable || 0) + (supplierAvailable || 0);

        $("summary-customer-available").textContent =
            customerAvailable === null
                ? (canCustomer ? "Unavailable" : "—")
                : money(customerAvailable);

        $("summary-supplier-available").textContent =
            supplierAvailable === null
                ? (canSupplier ? "Unavailable" : "—")
                : money(supplierAvailable);

        $("summary-issued").textContent =
            issued === null ? "Unavailable" : money(issued);

        $("summary-applied").textContent =
            applied === null ? "Unavailable" : money(applied);

        $("summary-refunded").textContent =
            refunded === null ? "Unavailable" : money(refunded);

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
                tab.style.display = "none";
            });

            return false;
        }

        document.querySelectorAll(".credit-tab").forEach(tab => {
            const allowed = tab.dataset.type === "CUSTOMER"
                ? canCustomer
                : canSupplier;

            tab.hidden = !allowed;
            tab.style.display = allowed ? "" : "none";
        });

        return true;
    }

    async function loadAll() {
        $("refresh-button").disabled = true;
        hideMessage();

        accountBody.innerHTML = `
            <tr>
                <td colspan="3" class="table-empty">
                    Loading accounts...
                </td>
            </tr>
        `;

        try {
            const tasks = [];

            if (canCustomer) {
                tasks.push(
                    request(API.customers).then(data => {
                        customers = data.filter(
                            item => item.active !== false
                        );
                    })
                );

                tasks.push(
                    request(API.salesInvoices).then(data => {
                        salesInvoices = data;
                    })
                );
            } else {
                customers = [];
                salesInvoices = [];
            }

            if (canSupplier) {
                tasks.push(
                    request(API.suppliers).then(data => {
                        suppliers = data.filter(
                            item => item.active !== false
                        );
                    })
                );

                tasks.push(
                    request(API.purchaseInvoices).then(data => {
                        purchaseInvoices = data;
                    })
                );
            } else {
                suppliers = [];
                purchaseInvoices = [];
            }

            await Promise.all(tasks);

            await loadAllBalances();

            renderAccounts();

            if (selectedAccount) {
                const refreshed = getAccounts().find(
                    item =>
                        Number(item.id) === Number(selectedAccount.id)
                );

                if (refreshed) {
                    selectedAccount = refreshed;
                    await loadSelectedAccount();
                } else {
                    selectedAccount = null;
                    selectedBalance = null;
                    renderEmptySelection();
                }
            } else {
                renderEmptySelection();
            }

            const failed = getAccounts().some(
                account => !account._credit
            );

            if (failed) {
                showMessage(
                    "Some credit balances could not be loaded. Summary totals may be unavailable."
                );
            }

        } catch (error) {
            console.error(error);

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
            $("refresh-button").disabled = false;
        }
    }

    async function loadAllBalances() {
        const accounts = getAccounts();

        await Promise.all(accounts.map(async account => {
            try {
                account._credit = await request(
                    activeType === "CUSTOMER"
                        ? `${API.customerCredits}/${account.id}`
                        : `${API.supplierCredits}/${account.id}`
                );
            } catch (error) {
                console.error(error);
                account._credit = null;
            }
        }));

        updateSummary();
    }

    async function loadBalancesForAllPermittedAccounts() {
        const tasks = [];

        if (canCustomer) {
            tasks.push(...customers.map(async account => {
                try {
                    account._credit = await request(
                        `${API.customerCredits}/${account.id}`
                    );
                } catch {
                    account._credit = null;
                }
            }));
        }

        if (canSupplier) {
            tasks.push(...suppliers.map(async account => {
                try {
                    account._credit = await request(
                        `${API.supplierCredits}/${account.id}`
                    );
                } catch {
                    account._credit = null;
                }
            }));
        }

        await Promise.all(tasks);
        updateSummary();
    }

    function renderAccounts() {
        const keyword = $("account-search")
            .value.trim().toLowerCase();

        const filtered = getAccounts().filter(account => {
            const code = accountCode(account) || "";
            const name = accountName(account) || "";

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
            const balance = account._credit
                ? money(account._credit.availableCreditBalance)
                : "Unavailable";

            const selected = selectedAccount
                && Number(selectedAccount.id) === Number(account.id);

            return `
                <tr class="${selected ? "selected-row" : ""}">
                    <td>
                        <div class="account-name-cell">
                            <strong>${safe(accountName(account))}</strong>
                            <small>${safe(accountCode(account))}</small>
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

    async function loadSelectedAccount() {
        if (!selectedAccount) {
            renderEmptySelection();
            return;
        }

        details.innerHTML = `
            <div class="details-loading">
                Loading credit account...
            </div>
        `;

        try {
            selectedBalance = await request(
                creditEndpoint(selectedAccount.id)
            );

            renderDetails();

        } catch (error) {
            details.innerHTML = `
                <div class="details-error">
                    ${safe(error.message)}
                </div>
            `;
        }
    }

    function renderDetails() {
        if (!selectedBalance) {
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
                        ${safe(balance[nameField] || accountName(account))}
                    </h3>

                    <p>
                        ${safe(balance[codeField] || accountCode(account))}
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
                const type =
                    transaction.transactionType || "";

                const amount = number(transaction.amount);
                const canReverse =
                    type === "CREDIT_APPLIED";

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
                                                <strong>
                                                    ${safe(
                    transaction.referenceNumber
                    || transaction.creditNoteNumber
                    || "-"
                )}
                                                </strong>

                                                <small>
                                                    ${safe(
                    transaction.invoiceNumber
                    || transaction.creditNoteNumber
                    || transaction.remarks
                    || ""
                )}
                                                </small>
                                            </div>
                                        </td>

                                        <td class="${amount < 0 ? "negative-amount" : "positive-amount"}">
                                            ${amount < 0 ? "-" : "+"}${money(Math.abs(amount))}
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

        activeType = type;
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

        const owner = getInvoiceOwner(invoice);
        const selectedCode = accountCode(selectedAccount);
        const selectedName = accountName(selectedAccount);

        return (
            (owner.code && selectedCode && owner.code === selectedCode)
            || (owner.name && selectedName && owner.name === selectedName)
        );
    }

    function getAvailableInvoices() {
        const invoices = activeType === "CUSTOMER"
            ? salesInvoices
            : purchaseInvoices;

        return invoices.filter(invoice =>
            invoiceMatchesAccount(invoice)
            && getInvoiceOutstanding(invoice) > 0
        );
    }

    function openApplyModal() {
        if (!selectedAccount || !selectedBalance) return;

        currentInvoices = getAvailableInvoices();

        $("invoice-select").innerHTML = `
            <option value="">
                Select an outstanding invoice
            </option>

            ${currentInvoices.map(invoice => `
                <option value="${safe(invoice.id)}">
                    ${safe(invoice.invoiceNumber)}
                    — Outstanding: ${money(invoice.outstandingAmount)}
                </option>
            `).join("")}
        `;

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

        $("invoice-balance-hint").textContent =
            currentInvoices.length
                ? "Select an invoice to view its outstanding balance."
                : "No outstanding invoices found for this account.";

        $("apply-submit").disabled =
            currentInvoices.length === 0
            || number(selectedBalance.availableCreditBalance) <= 0;

        applyModal.hidden = false;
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
        await loadBalancesForAllPermittedAccounts();

        if (selectedAccount) {
            const refreshed = getAccounts().find(
                account =>
                    Number(account.id) === Number(selectedAccount.id)
            );

            if (refreshed) {
                selectedAccount = refreshed;
                await loadSelectedAccount();
            }
        }

        renderAccounts();
    }

    function closeModal(modal) {
        modal.hidden = true;
    }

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

        selectedBalance = null;

        renderAccounts();
        await loadSelectedAccount();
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

    if (configurePermissions()) {
        loadAll();
    }
})();
