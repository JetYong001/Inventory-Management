
"use strict";

const resetForm = document.getElementById("reset-form");

const newPasswordInput = document.getElementById("new-password");
const confirmPasswordInput = document.getElementById("confirm-password");

const newPasswordError = document.getElementById("new-password-error");
const confirmPasswordError = document.getElementById("confirm-password-error");

const resetMessage = document.getElementById("reset-message");
const resetButton = document.getElementById("reset-button");
const returnLogin = document.getElementById("return-login");

const resetToken = new URLSearchParams(
    window.location.search
).get("token");

let resetCompleted = false;

function showResetMessage(message, success = false) {

    resetMessage.textContent = message;

    resetMessage.classList.add("show");

    resetMessage.classList.toggle("success", success);
}

function clearResetMessages() {

    resetMessage.textContent = "";

    resetMessage.classList.remove("show", "success");

    newPasswordError.textContent = "";
    confirmPasswordError.textContent = "";

    newPasswordInput.classList.remove("invalid");
    confirmPasswordInput.classList.remove("invalid");
}

function validatePasswords() {

    clearResetMessages();

    const newPassword = newPasswordInput.value;
    const confirmPassword = confirmPasswordInput.value;

    let valid = true;

    if (newPassword.length < 8 || newPassword.length > 72) {

        newPasswordError.textContent =
            "Password must contain between 8 and 72 characters.";

        newPasswordInput.classList.add("invalid");

        valid = false;
    }

    if (confirmPassword !== newPassword) {

        confirmPasswordError.textContent =
            "Passwords do not match.";

        confirmPasswordInput.classList.add("invalid");

        valid = false;
    }

    return valid;
}

if (!resetToken) {

    resetButton.disabled = true;

    showResetMessage(
        "Invalid password reset link. Please request a new one."
    );
}

resetForm.addEventListener("submit", async event => {

    event.preventDefault();

    if (resetCompleted || !resetToken) {
        return;
    }

    if (!validatePasswords()) {
        return;
    }

    resetButton.disabled = true;
    resetButton.textContent = "Resetting...";

    try {

        const response = await fetch("/api/auth/reset-password", {

            method: "POST",

            headers: {
                "Content-Type": "application/json",
                "Accept": "application/json"
            },

            body: JSON.stringify({

                token: resetToken,

                newPassword: newPasswordInput.value,

                confirmNewPassword: confirmPasswordInput.value

            })
        });

        const data = await response.json().catch(() => null);

        if (!response.ok) {

            throw new Error(
                data?.detail ||
                data?.message ||
                data?.error ||
                "Unable to reset password."
            );
        }

        resetCompleted = true;

        resetForm.reset();

        newPasswordInput.disabled = true;
        confirmPasswordInput.disabled = true;

        resetButton.hidden = true;

        returnLogin.hidden = false;

        showResetMessage(
            "Your password has been reset successfully. You can now sign in using your new password.",
            true
        );

    } catch (error) {

        showResetMessage(
            error.message || "Something went wrong. Please try again."
        );

    } finally {

        if (!resetCompleted) {
            resetButton.disabled = false;

            resetButton.innerHTML =
                'Reset Password <span aria-hidden="true">→</span>';
        }
    }
});
