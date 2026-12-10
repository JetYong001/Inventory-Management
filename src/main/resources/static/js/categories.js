
"use strict";

const CATEGORY_API = "/api/categories";

let categories = [];
let editingCategoryId = null;
let isSavingCategory = false;

const categoryElements = {
    total: document.getElementById("total-categories"),
    pageMessage: document.getElementById("page-message"),

    search: document.getElementById("search-categories"),
    refresh: document.getElementById("refresh-categories-button"),

    tableBody: document.getElementById("categories-table-body"),
    resultCount: document.getElementById("category-result-count"),

    addButton: document.getElementById("add-category-button"),

    modal: document.getElementById("category-modal"),
    modalTitle: document.getElementById("category-modal-title"),
    modalDescription: document.getElementById("category-modal-description"),

    form: document.getElementById("category-form"),
    formMessage: document.getElementById("category-form-message"),

    categoryName: document.getElementById("category-name"),
    categoryDescription: document.getElementById("category-description"),

    saveButton: document.getElementById("save-category-button"),
    closeButton: document.getElementById("close-category-modal"),
    cancelButton: document.getElementById("cancel-category-modal")
};


document.addEventListener("DOMContentLoaded", initializeCategories);


function initializeCategories() {

    bindCategoryEvents();

    loadCategories();
}


/* ========================================
   EVENTS
======================================== */

function bindCategoryEvents() {

    categoryElements.addButton.addEventListener("click", () => {
        openCategoryModal();
    });

    categoryElements.closeButton.addEventListener(
        "click",
        closeCategoryModal
    );

    categoryElements.cancelButton.addEventListener(
        "click",
        closeCategoryModal
    );

    categoryElements.modal.addEventListener("click", event => {

        if (event.target.matches("[data-close-category-modal]")) {
            closeCategoryModal();
        }

    });

    categoryElements.form.addEventListener(
        "submit",
        saveCategory
    );

    categoryElements.search.addEventListener("input", () => {
        renderCategories();
    });

    categoryElements.refresh.addEventListener("click", () => {
        loadCategories();
    });

    categoryElements.tableBody.addEventListener("click", event => {

        const editButton = event.target.closest("[data-edit-category]");
        const deleteButton = event.target.closest("[data-delete-category]");

        if (editButton) {

            const categoryId = Number(editButton.dataset.editCategory);

            editCategory(categoryId);
        }

        if (deleteButton) {

            const categoryId = Number(deleteButton.dataset.deleteCategory);

            deleteCategory(categoryId);
        }

    });

}


/* ========================================
   API
======================================== */

async function categoryRequest(endpoint, options = {}) {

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

        let message =
            data?.message ||
            data?.detail ||
            data?.error;

        if (!message && data?.errors) {
            message = Object.values(data.errors)
                .flat()
                .join(" ");
        }

        if (!message && typeof data === "string") {
            message = data;
        }

        throw new Error(
            message || `Request failed: ${response.status}`
        );
    }

    return data;
}


async function getCategories() {

    const result = await categoryRequest(CATEGORY_API);

    return Array.isArray(result) ? result : [];
}


/* ========================================
   LOAD CATEGORIES
======================================== */

async function loadCategories() {

    categoryElements.refresh.disabled = true;

    categoryElements.tableBody.innerHTML = `
        <tr>
            <td colspan="4" class="category-loading">
                Loading categories...
            </td>
        </tr>
    `;

    hideCategoryPageMessage();

    try {

        categories = await getCategories();

        updateCategorySummary();
        renderCategories();

    } catch (error) {

        categoryElements.tableBody.innerHTML = `
            <tr>
                <td colspan="4" class="category-empty">
                    Unable to load categories.
                </td>
            </tr>
        `;

        categoryElements.total.textContent = "—";
        categoryElements.resultCount.textContent = "Unable to load data";

        showCategoryPageMessage(error.message);

    } finally {

        categoryElements.refresh.disabled = false;

    }

}


/* ========================================
   SUMMARY
======================================== */

function updateCategorySummary() {

    categoryElements.total.textContent = categories.length;

}


/* ========================================
   RENDER
======================================== */

function renderCategories() {

    const keyword = categoryElements.search.value
        .trim()
        .toLowerCase();

    const filteredCategories = categories.filter(category => {

        const name = String(category.categoryName || "").toLowerCase();
        const description = String(category.description || "").toLowerCase();

        return name.includes(keyword) ||
            description.includes(keyword);

    });

    if (filteredCategories.length === 0) {

        categoryElements.tableBody.innerHTML = `
            <tr>
                <td colspan="4" class="category-empty">
                    ${categories.length === 0
            ? "No categories found. Create your first category."
            : "No matching categories found."}
                </td>
            </tr>
        `;

    } else {

        categoryElements.tableBody.innerHTML =
            filteredCategories.map(category => `

                <tr>

                    <td>
                        <div class="category-name-cell">
                            <span class="category-name-icon">▦</span>

                            <strong>
                                ${escapeCategoryHTML(category.categoryName)}
                            </strong>
                        </div>
                    </td>

                    <td class="category-description-cell">
                        ${escapeCategoryHTML(category.description || "-")}
                    </td>

                    <td class="category-date-cell">
                        ${formatCategoryDate(category.createdAt)}
                    </td>

                    <td>
                        <div class="category-action-buttons">

                            <button type="button"
                                    class="category-action-button"
                                    data-edit-category="${category.id}">
                                Edit
                            </button>

                            <button type="button"
                                    class="category-action-button category-delete-button"
                                    data-delete-category="${category.id}">
                                Delete
                            </button>

                        </div>
                    </td>

                </tr>

            `).join("");

    }

    categoryElements.resultCount.textContent =
        `Showing ${filteredCategories.length} of ${categories.length} categories`;

}


/* ========================================
   CREATE / UPDATE
======================================== */

function openCategoryModal(category = null) {

    editingCategoryId = category ? category.id : null;

    categoryElements.form.reset();

    categoryElements.formMessage.textContent = "";
    categoryElements.formMessage.classList.remove("show");

    if (category) {

        categoryElements.modalTitle.textContent = "Edit Category";

        categoryElements.modalDescription.textContent =
            "Update your category information.";

        categoryElements.categoryName.value =
            category.categoryName || "";

        categoryElements.categoryDescription.value =
            category.description || "";

        categoryElements.saveButton.textContent = "Update Category";

    } else {

        categoryElements.modalTitle.textContent = "Add Category";

        categoryElements.modalDescription.textContent =
            "Create a new product category.";

        categoryElements.saveButton.textContent = "Save Category";

    }

    categoryElements.modal.hidden = false;

    categoryElements.categoryName.focus();

}


function closeCategoryModal() {

    if (isSavingCategory) {
        return;
    }

    categoryElements.modal.hidden = true;

    categoryElements.form.reset();

    categoryElements.formMessage.textContent = "";
    categoryElements.formMessage.classList.remove("show");

    editingCategoryId = null;

}


async function editCategory(categoryId) {

    try {

        const category = await categoryRequest(
            `${CATEGORY_API}/${categoryId}`
        );

        openCategoryModal(category);

    } catch (error) {

        showCategoryPageMessage(error.message);

    }

}


async function saveCategory(event) {

    event.preventDefault();

    if (isSavingCategory) {
        return;
    }

    const categoryName =
        categoryElements.categoryName.value.trim();

    const description =
        categoryElements.categoryDescription.value.trim();

    if (!categoryName) {

        showCategoryFormMessage("Category name is required.");

        return;
    }

    if (categoryName.length > 100) {

        showCategoryFormMessage(
            "Category name cannot exceed 100 characters."
        );

        return;
    }

    if (description.length > 500) {

        showCategoryFormMessage(
            "Description cannot exceed 500 characters."
        );

        return;
    }

    const payload = {
        categoryName,
        description
    };

    isSavingCategory = true;

    categoryElements.saveButton.disabled = true;
    categoryElements.saveButton.textContent = "Saving...";

    try {

        if (editingCategoryId !== null) {

            await categoryRequest(
                `${CATEGORY_API}/${editingCategoryId}`,
                {
                    method: "PUT",
                    body: JSON.stringify(payload)
                }
            );

            closeCategoryModalAfterSave();

            await loadCategories();

            showCategoryPageMessage(
                "Category updated successfully."
            );

        } else {

            await categoryRequest(
                CATEGORY_API,
                {
                    method: "POST",
                    body: JSON.stringify(payload)
                }
            );

            closeCategoryModalAfterSave();

            await loadCategories();

            showCategoryPageMessage(
                "Category created successfully."
            );

        }

    } catch (error) {

        showCategoryFormMessage(error.message);

    } finally {

        isSavingCategory = false;

        categoryElements.saveButton.disabled = false;

        categoryElements.saveButton.textContent =
            editingCategoryId !== null
                ? "Update Category"
                : "Save Category";

    }

}


function closeCategoryModalAfterSave() {

    categoryElements.modal.hidden = true;

    categoryElements.form.reset();

    categoryElements.formMessage.textContent = "";
    categoryElements.formMessage.classList.remove("show");

    editingCategoryId = null;

}


/* ========================================
   DELETE
======================================== */

async function deleteCategory(categoryId) {

    const category = categories.find(
        item => Number(item.id) === Number(categoryId)
    );

    if (!category) {
        return;
    }

    const confirmed = window.confirm(
        `Are you sure you want to delete "${category.categoryName}"?`
    );

    if (!confirmed) {
        return;
    }

    try {

        await categoryRequest(
            `${CATEGORY_API}/${categoryId}`,
            {
                method: "DELETE"
            }
        );

        await loadCategories();

        showCategoryPageMessage(
            "Category deleted successfully."
        );

    } catch (error) {

        showCategoryPageMessage(error.message);

    }

}


/* ========================================
   HELPERS
======================================== */

function formatCategoryDate(value) {

    if (!value) {
        return "-";
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "-";
    }

    return date.toLocaleDateString("en-MY", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    });

}


function escapeCategoryHTML(value) {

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


function showCategoryPageMessage(message) {

    categoryElements.pageMessage.textContent = message;

    categoryElements.pageMessage.classList.add("show");

}


function hideCategoryPageMessage() {

    categoryElements.pageMessage.textContent = "";

    categoryElements.pageMessage.classList.remove("show");

}


function showCategoryFormMessage(message) {

    categoryElements.formMessage.textContent = message;

    categoryElements.formMessage.classList.add("show");

}
