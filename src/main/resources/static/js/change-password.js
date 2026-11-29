const form = document.getElementById("change-password-form");

const currentPasswordInput = document.getElementById("current-password");
const newPasswordInput = document.getElementById("new-password");
const confirmPasswordInput = document.getElementById("confirm-password");

const currentPasswordError = document.getElementById("current-password-error");
const newPasswordError = document.getElementById("new-password-error");
const confirmPasswordError = document.getElementById("confirm-password-error");

const formMessage = document.getElementById("form-message");
const submitButton = document.getElementById("change-password-button");

function getToken() {
    return localStorage.getItem("accessToken")
        || sessionStorage.getItem("accessToken");
}

function showMessage(message) {
    formMessage.textContent = message;
    formMessage.classList.add("show");
}

function clearMessages() {
    formMessage.textContent = "";
    formMessage.classList.remove("show");

    currentPasswordError.textContent = "";
    newPasswordError.textContent = "";
    confirmPasswordError.textContent = "";

    currentPasswordInput.classList.remove("invalid");
    newPasswordInput.classList.remove("invalid");
    confirmPasswordInput.classList.remove("invalid");
}

function getErrorMessage(data) {
    if (typeof data === "string") {
        return data;
    }

    return data?.message
        || data?.error
        || data?.detail
        || "Unable to update password. Please try again.";
}

function updateStoredAuthentication(data) {
    const storage = localStorage.getItem("accessToken")
        ? localStorage
        : sessionStorage;

    if (data?.accessToken) {
        storage.setItem("accessToken", data.accessToken);
    }

    if (data?.userId !== undefined) {
        const user = {
            userId: data.userId,
            fullName: data.fullName,
            email: data.email,
            role: data.role,
            mustChangePassword: data.mustChangePassword
        };

        storage.setItem("user", JSON.stringify(user));
    } else {
        const savedUser = storage.getItem("user");

        if (savedUser) {
            const user = JSON.parse(savedUser);
            user.mustChangePassword = false;
            storage.setItem("user", JSON.stringify(user));
        }
    }
}

form.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearMessages();

    const currentPassword = currentPasswordInput.value;
    const newPassword = newPasswordInput.value;
    const confirmNewPassword = confirmPasswordInput.value;

    let hasError = false;

    if (!currentPassword) {
        currentPasswordError.textContent = "Current password is required.";
        currentPasswordInput.classList.add("invalid");
        hasError = true;
    }

    if (!newPassword) {
        newPasswordError.textContent = "New password is required.";
        newPasswordInput.classList.add("invalid");
        hasError = true;
    } else if (newPassword.length < 8 || newPassword.length > 72) {
        newPasswordError.textContent = "Password must be between 8 and 72 characters.";
        newPasswordInput.classList.add("invalid");
        hasError = true;
    }

    if (!confirmNewPassword) {
        confirmPasswordError.textContent = "Please confirm your new password.";
        confirmPasswordInput.classList.add("invalid");
        hasError = true;
    } else if (newPassword !== confirmNewPassword) {
        confirmPasswordError.textContent = "Passwords do not match.";
        confirmPasswordInput.classList.add("invalid");
        hasError = true;
    }

    if (currentPassword && newPassword === currentPassword) {
        newPasswordError.textContent = "New password must be different from current password.";
        newPasswordInput.classList.add("invalid");
        hasError = true;
    }

    if (hasError) {
        return;
    }

    const token = getToken();

    if (!token) {
        showMessage("Your session has expired. Please sign in again.");
        return;
    }

    submitButton.disabled = true;
    submitButton.textContent = "Updating password...";

    try {
        const response = await fetch("/api/auth/change-password", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${token}`
            },
            body: JSON.stringify({
                currentPassword: currentPassword,
                newPassword: newPassword,
                confirmNewPassword: confirmNewPassword
            })
        });

        const data = await response.json().catch(() => null);

        if (!response.ok) {
            throw new Error(getErrorMessage(data));
        }

        updateStoredAuthentication(data);

        window.location.replace("/dashboard.html");

    } catch (error) {
        showMessage(error.message || "Something went wrong. Please try again.");

    } finally {
        submitButton.disabled = false;
        submitButton.innerHTML = 'Update password <span aria-hidden="true">→</span>';
    }
});