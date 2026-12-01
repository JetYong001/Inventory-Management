
"use strict";

document.addEventListener("DOMContentLoaded", () => {

    const PAGE_SIZE = 10;

    const elements = {
        totalUsers: document.getElementById("total-users"),
        activeUsers: document.getElementById("active-users"),
        inactiveUsers: document.getElementById("inactive-users"),

        currentUserName: document.getElementById("current-user-name"),
        currentUserRole: document.getElementById("current-user-role"),
        currentUserAvatar: document.getElementById("current-user-avatar"),

        pageMessage: document.getElementById("page-message"),

        search: document.getElementById("search-users"),
        statusFilter: document.getElementById("status-filter"),

        tableBody: document.getElementById("users-table-body"),

        paginationInfo: document.getElementById("pagination-info"),
        previousPage: document.getElementById("previous-page"),
        nextPage: document.getElementById("next-page"),
        currentPage: document.getElementById("current-page"),

        addButton: document.getElementById("add-user-button"),

        modal: document.getElementById("user-modal"),
        modalTitle: document.getElementById("modal-title"),
        modalDescription: document.getElementById("modal-description"),
        closeModal: document.getElementById("close-modal"),
        cancelModal: document.getElementById("cancel-modal"),

        form: document.getElementById("user-form"),
        formMessage: document.getElementById("form-message"),
        saveButton: document.getElementById("save-user-button"),

        fullName: document.getElementById("full-name"),
        email: document.getElementById("email"),
        role: document.getElementById("user-role"),
        password: document.getElementById("password"),
        confirmPassword: document.getElementById("confirm-password"),
        passwordHelp: document.getElementById("password-help")
    };

    let currentPage = 0;
    let totalPages = 0;
    let editingUser = null;
    let isSaving = false;
    let isLoading = false;
    let searchTimer = null;

    let users = [];

    const storedUser =
        localStorage.getItem("user")
        || sessionStorage.getItem("user");

    let loggedInUser = null;

    try {
        loggedInUser = storedUser ? JSON.parse(storedUser) : null;
    } catch {
        loggedInUser = null;
    }

    if (!loggedInUser || loggedInUser.role !== "ADMIN") {
        window.location.replace("/login.html");
        return;
    }

    initialize();


    function initialize() {

        elements.currentUserName.textContent =
            loggedInUser.fullName || "Administrator";

        elements.currentUserRole.textContent =
            loggedInUser.role || "ADMIN";

        elements.currentUserAvatar.textContent =
            getInitial(loggedInUser.fullName);

        elements.addButton.addEventListener("click", () => {
            openUserModal();
        });

        elements.closeModal.addEventListener("click", closeUserModal);
        elements.cancelModal.addEventListener("click", closeUserModal);

        elements.modal.addEventListener("click", event => {
            if (event.target.matches("[data-close-modal]")) {
                closeUserModal();
            }
        });

        elements.form.addEventListener("submit", saveUser);

        elements.search.addEventListener("input", () => {
            clearTimeout(searchTimer);

            searchTimer = setTimeout(() => {
                currentPage = 0;
                loadUsers();
            }, 350);
        });

        elements.statusFilter.addEventListener("change", () => {
            currentPage = 0;
            loadUsers();
        });

        elements.previousPage.addEventListener("click", () => {
            if (currentPage > 0) {
                currentPage--;
                loadUsers();
            }
        });

        elements.nextPage.addEventListener("click", () => {
            if (currentPage < totalPages - 1) {
                currentPage++;
                loadUsers();
            }
        });

        document.addEventListener("keydown", event => {
            if (event.key === "Escape" && !elements.modal.hidden) {
                closeUserModal();
            }
        });

        elements.tableBody.addEventListener("click", handleTableAction);

        loadDashboardSummary();
        loadUsers();
    }


    /* ========================================
       DASHBOARD SUMMARY
    ======================================== */

    async function loadDashboardSummary() {

        try {

            const [allResult, activeResult, inactiveResult] =
                await Promise.all([
                    apiRequest("/api/users?page=0&size=1"),
                    apiRequest("/api/users?active=true&page=0&size=1"),
                    apiRequest("/api/users?active=false&page=0&size=1")
                ]);

            const total = Number(allResult.totalElements ?? 0);
            const active = Number(activeResult.totalElements ?? 0);
            const inactive = Number(inactiveResult.totalElements ?? 0);

            elements.totalUsers.textContent = total.toLocaleString();
            elements.activeUsers.textContent = active.toLocaleString();
            elements.inactiveUsers.textContent = inactive.toLocaleString();

        } catch (error) {

            elements.totalUsers.textContent = "—";
            elements.activeUsers.textContent = "—";
            elements.inactiveUsers.textContent = "—";

            showPageMessage(error.message, true);
        }
    }


    /* ========================================
       LOAD USERS
    ======================================== */

    async function loadUsers() {

        if (isLoading) return;

        isLoading = true;

        elements.tableBody.innerHTML = `
            <tr>
                <td colspan="6" class="table-loading">
                    <span class="loading-spinner"></span>
                    Loading users...
                </td>
            </tr>
        `;

        elements.previousPage.disabled = true;
        elements.nextPage.disabled = true;

        try {

            const params = new URLSearchParams();

            const keyword = elements.search.value.trim();
            const active = elements.statusFilter.value;

            if (keyword) {
                params.set("keyword", keyword);
            }

            if (active !== "") {
                params.set("active", active);
            }

            params.set("page", String(currentPage));
            params.set("size", String(PAGE_SIZE));

            const result = await apiRequest(
                `/api/users?${params.toString()}`
            );

            users = Array.isArray(result.content)
                ? result.content
                : [];

            totalPages = Number(result.totalPages ?? 0);

            if (totalPages > 0 && currentPage >= totalPages) {
                currentPage = totalPages - 1;
                isLoading = false;
                return loadUsers();
            }

            renderUsers(result);

        } catch (error) {

            users = [];
            totalPages = 0;

            elements.tableBody.innerHTML = `
                <tr>
                    <td colspan="6" class="table-empty">
                        ${escapeHTML(error.message)}
                    </td>
                </tr>
            `;

            elements.paginationInfo.textContent =
                "Unable to load users";

            showPageMessage(error.message, true);

        } finally {

            isLoading = false;
        }
    }


    /* ========================================
       RENDER USERS
    ======================================== */

    function renderUsers(result) {

        if (users.length === 0) {

            elements.tableBody.innerHTML = `
                <tr>
                    <td colspan="6" class="table-empty">
                        No users found.
                    </td>
                </tr>
            `;

        } else {

            elements.tableBody.innerHTML =
                users.map(renderUserRow).join("");
        }

        const totalElements = Number(result.totalElements ?? 0);

        const start = totalElements === 0
            ? 0
            : currentPage * PAGE_SIZE + 1;

        const end = Math.min(
            (currentPage + 1) * PAGE_SIZE,
            totalElements
        );

        elements.paginationInfo.textContent =
            `Showing ${start}-${end} of ${totalElements} users`;

        elements.currentPage.textContent =
            totalPages === 0
                ? "0"
                : `${currentPage + 1} / ${totalPages}`;

        elements.previousPage.disabled = currentPage <= 0;

        elements.nextPage.disabled =
            totalPages === 0 || currentPage >= totalPages - 1;
    }


    function renderUserRow(user) {

        const isActive = user.active === true;

        const roleLabels = {
            ADMIN: "Administrator",
            WAREHOUSE_STAFF: "Warehouse Staff",
            SALES_STAFF: "Sales Staff",
            PURCHASE_STAFF: "Purchase Staff"
        };

        const statusLabel = isActive ? "Active" : "Inactive";

        const actionLabel = isActive ? "Deactivate" : "Reactivate";

        const actionClass = isActive ? "danger" : "";

        return `
            <tr>

                <td>
                    <div class="user-name-cell">

                        <div class="user-avatar">
                            ${escapeHTML(getInitial(user.fullName))}
                        </div>

                        <div class="user-name-info">
                            <strong>${escapeHTML(user.fullName)}</strong>
                            <span>ID: ${escapeHTML(user.id)}</span>
                        </div>

                    </div>
                </td>

                <td>${escapeHTML(user.email)}</td>

                <td>
                    <span class="role-badge">
                        ${escapeHTML(roleLabels[user.role] || user.role)}
                    </span>
                </td>

                <td>
                    <span class="status-badge ${isActive ? "active" : "inactive"}">
                        ${statusLabel}
                    </span>
                </td>

                <td>${escapeHTML(formatDate(user.createdAt))}</td>

                <td>
                    <div class="action-buttons">

                        <button type="button"
                                class="table-action"
                                data-action="edit"
                                data-id="${escapeHTML(user.id)}">
                            Edit
                        </button>

                        <button type="button"
                                class="table-action ${actionClass}"
                                data-action="${isActive ? "deactivate" : "reactivate"}"
                                data-id="${escapeHTML(user.id)}">
                            ${actionLabel}
                        </button>

                    </div>
                </td>

            </tr>
        `;
    }


    /* ========================================
       TABLE ACTIONS
    ======================================== */

    function handleTableAction(event) {

        const button = event.target.closest("[data-action]");

        if (!button) return;

        const id = Number(button.dataset.id);
        const action = button.dataset.action;

        const user = users.find(item =>
            Number(item.id) === id
        );

        if (!user) return;

        if (action === "edit") {
            openUserModal(user);
            return;
        }

        if (action === "deactivate") {
            changeUserStatus(user, false, button);
            return;
        }

        if (action === "reactivate") {
            changeUserStatus(user, true, button);
        }
    }


    /* ========================================
       CREATE / EDIT MODAL
    ======================================== */

    function openUserModal(user = null) {

        editingUser = user;

        elements.form.reset();

        elements.formMessage.textContent = "";
        elements.formMessage.classList.remove("show");

        elements.modal.hidden = false;

        if (user) {

            elements.modalTitle.textContent = "Edit User";

            elements.modalDescription.textContent =
                "Update the user's information and system role.";

            elements.fullName.value = user.fullName || "";
            elements.email.value = user.email || "";
            elements.role.value = user.role || "";

            elements.password.required = false;
            elements.confirmPassword.required = false;

            elements.password.value = "";
            elements.confirmPassword.value = "";

            elements.passwordField;

            document.querySelectorAll(".password-field").forEach(field => {
                field.hidden = true;
            });

            elements.passwordHelp.textContent =
                "Password cannot be changed from this form.";

            elements.saveButton.textContent = "Update User";

        } else {

            elements.modalTitle.textContent = "Create User";

            elements.modalDescription.textContent =
                "Create a new account for your system.";

            document.querySelectorAll(".password-field").forEach(field => {
                field.hidden = false;
            });

            elements.password.required = true;
            elements.confirmPassword.required = true;

            elements.passwordHelp.textContent =
                "The new user will be required to change their password after the first login.";

            elements.saveButton.textContent = "Create User";
        }

        elements.fullName.focus();
    }


    function closeUserModal() {

        if (isSaving) return;

        elements.modal.hidden = true;
        elements.form.reset();

        elements.password.required = true;
        elements.confirmPassword.required = true;

        document.querySelectorAll(".password-field").forEach(field => {
            field.hidden = false;
        });

        elements.formMessage.textContent = "";
        elements.formMessage.classList.remove("show");

        editingUser = null;
    }


    /* ========================================
       SAVE USER
    ======================================== */

    async function saveUser(event) {

        event.preventDefault();

        if (isSaving) return;

        const fullName = elements.fullName.value.trim();
        const email = elements.email.value.trim();
        const role = elements.role.value;

        if (!fullName || !email || !role) {
            showFormMessage("Please complete all required fields.");
            return;
        }

        if (fullName.length > 150 || email.length > 150) {
            showFormMessage("Name or email exceeds the maximum length.");
            return;
        }

        const isEditing = Boolean(editingUser);

        let payload;

        if (isEditing) {

            payload = {
                fullName,
                email,
                role
            };

        } else {

            const password = elements.password.value;
            const confirmPassword = elements.confirmPassword.value;

            if (password.length < 8 || password.length > 72) {
                showFormMessage(
                    "Password must contain between 8 and 72 characters."
                );
                return;
            }

            if (password !== confirmPassword) {
                showFormMessage(
                    "Password and confirm password do not match."
                );
                return;
            }

            payload = {
                fullName,
                email,
                role,
                password,
                confirmPassword
            };
        }

        isSaving = true;

        elements.saveButton.disabled = true;
        elements.saveButton.textContent = "Saving...";

        try {

            if (isEditing) {

                await apiRequest(`/api/users/${editingUser.id}`, {
                    method: "PUT",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify(payload)
                });

            } else {

                await apiRequest("/api/users", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify(payload)
                });
            }

            elements.modal.hidden = true;
            elements.form.reset();

            editingUser = null;

            document.querySelectorAll(".password-field").forEach(field => {
                field.hidden = false;
            });

            elements.password.required = true;
            elements.confirmPassword.required = true;

            currentPage = 0;

            await Promise.all([
                loadUsers(),
                loadDashboardSummary()
            ]);

            showPageMessage(
                isEditing
                    ? "User updated successfully."
                    : "User created successfully."
            );

        } catch (error) {

            showFormMessage(error.message);

        } finally {

            isSaving = false;
            elements.saveButton.disabled = false;

            elements.saveButton.textContent =
                editingUser ? "Update User" : "Create User";
        }
    }


    /* ========================================
       ACTIVATE / DEACTIVATE
    ======================================== */

    async function changeUserStatus(user, activate, button) {

        const action = activate ? "reactivate" : "deactivate";

        const actionText = activate ? "reactivate" : "deactivate";

        const confirmed = window.confirm(
            `Are you sure you want to ${actionText} "${user.fullName}"?`
        );

        if (!confirmed) return;

        button.disabled = true;

        try {

            if (activate) {

                await apiRequest(`/api/users/${user.id}/reactivate`, {
                    method: "PATCH"
                });

            } else {

                await apiRequest(`/api/users/${user.id}`, {
                    method: "DELETE"
                });
            }

            await Promise.all([
                loadUsers(),
                loadDashboardSummary()
            ]);

            showPageMessage(
                activate
                    ? "User reactivated successfully."
                    : "User deactivated successfully."
            );

        } catch (error) {

            button.disabled = false;
            showPageMessage(error.message, true);
        }
    }


    /* ========================================
       HELPERS
    ======================================== */

    function getInitial(value) {

        const name = String(value || "").trim();

        return name ? name.charAt(0).toUpperCase() : "U";
    }


    function formatDate(value) {

        if (!value) return "—";

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return "—";
        }

        return date.toLocaleDateString("en-MY", {
            day: "2-digit",
            month: "short",
            year: "numeric"
        });
    }


    function escapeHTML(value) {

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


    function showPageMessage(message, isError = false) {

        elements.pageMessage.textContent = message;

        elements.pageMessage.classList.add("show");
        elements.pageMessage.classList.toggle("error", isError);
    }


    function showFormMessage(message) {

        elements.formMessage.textContent = message;
        elements.formMessage.classList.add("show");
    }

});
