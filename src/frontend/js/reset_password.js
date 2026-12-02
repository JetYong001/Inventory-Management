
"use strict";

const resetForm = document.getElementById("reset-form");

const emailInput = document.getElementById("email");
const otpInput = document.getElementById("otp");
const newPasswordInput = document.getElementById("new-password");
const confirmPasswordInput = document.getElementById("confirm-password");

const otpError = document.getElementById("otp-error");
const newPasswordError = document.getElementById("new-password-error");
const confirmPasswordError = document.getElementById("confirm-password-error");

const resetMessage = document.getElementById("reset-message");
const resetButton = document.getElementById("reset-button");
const resendButton = document.getElementById("resend-button");
const returnLogin = document.getElementById("return-login");

const params = new URLSearchParams(window.location.search);

const email = (
    params.get("email") ||
    sessionStorage.getItem("smartstock_reset_email") ||
    ""
).trim().toLowerCase();

let resetCompleted = false;

emailInput.value = email;

function showResetMessage(message, success = false) {
    resetMessage.textContent = message;
    resetMessage.classList.add("show");
    resetMessage.classList.toggle("success", success);
}

function clearResetMessages() {
    resetMessage.textContent = "";
    resetMessage.classList.remove("show", "success");

    otpError.textContent = "";
    newPasswordError.textContent = "";
    confirmPasswordError.textContent = "";

    otpInput.classList.remove("invalid");
    newPasswordInput.classList.remove("invalid");
    confirmPasswordInput.classList.remove("invalid");
}

function validateForm() {
    clearResetMessages();

    let valid = true;

    const otp = otpInput.value.trim();
    const newPassword = newPasswordInput.value;
    const confirmPassword = confirmPasswordInput.value;

    if (!/^\d{6}$/.test(otp)) {
        otpError.textContent = "Please enter a valid 6-digit OTP.";
        otpInput.classList.add("invalid");
        valid = false;
    }

    if (newPassword.length < 8 || newPassword.length > 72) {
        newPasswordError.textContent =
            "Password must contain between 8 and 72 characters.";

        newPasswordInput.classList.add("invalid");
        valid = false;
    }

    if (confirmPassword !== newPassword) {
        confirmPasswordError.textContent = "Passwords do not match.";
        confirmPasswordInput.classList.add("invalid");
        valid = false;
    }

    return valid;
}

otpInput.addEventListener("input", () => {
    otpInput.value = otpInput.value.replace(/\D/g, "").slice(0, 6);
});

if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    resetButton.disabled = true;
    resendButton.disabled = true;

    showResetMessage(
        "Invalid email address. Please request a new verification code."
    );
}

resetForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (resetCompleted || !email) {
        return;
    }

    if (!validateForm()) {
        return;
    }

    resetButton.disabled = true;
    resendButton.disabled = true;
    resetButton.textContent = "Resetting password...";

    try {
        const response = await fetch("/api/auth/reset-password", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Accept": "application/json"
            },
            body: JSON.stringify({
                email: email,
                otp: otpInput.value.trim(),
                newPassword: newPasswordInput.value,
                confirmPassword: confirmPasswordInput.value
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

        emailInput.value = email;

        otpInput.disabled = true;
        newPasswordInput.disabled = true;
        confirmPasswordInput.disabled = true;

        resetButton.hidden = true;
        resendButton.hidden = true;

        returnLogin.hidden = false;

        sessionStorage.removeItem("smartstock_reset_email");

        showResetMessage(
            "Password reset successfully. You can now sign in with your new password.",
            true
        );

    } catch (error) {
        showResetMessage(
            error.message || "Something went wrong. Please try again."
        );

    } finally {
        if (!resetCompleted) {
            resetButton.disabled = false;
            resendButton.disabled = false;

            resetButton.innerHTML =
                'Reset password <span aria-hidden="true">→</span>';
        }
    }
});

resendButton.addEventListener("click", async () => {
    if (!email || resetCompleted) {
        return;
    }

    resendButton.disabled = true;
    resendButton.textContent = "Sending...";

    try {
        const response = await fetch("/api/auth/forgot-password", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Accept": "application/json"
            },
            body: JSON.stringify({ email })
        });

        const data = await response.json().catch(() => null);

        if (!response.ok) {
            throw new Error(
                data?.detail ||
                data?.message ||
                data?.error ||
                "Unable to resend verification code."
            );
        }

        otpInput.value = "";

        showResetMessage(
            "If the account exists and resend is allowed, a new verification code will be sent.",
            true
        );

    } catch (error) {
        showResetMessage(
            error.message || "Unable to resend verification code."
        );

    } finally {
        resendButton.disabled = false;
        resendButton.textContent = "Resend verification code";
    }
});
