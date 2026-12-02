
"use strict";

const forgotForm = document.getElementById("forgot-form");
const forgotEmail = document.getElementById("email");
const forgotButton = document.getElementById("forgot-button");
const forgotMessage = document.getElementById("form-message");
const forgotError = document.getElementById("email-error");

function showForgotMessage(message, success = false) {
  forgotMessage.textContent = message;
  forgotMessage.classList.add("show");
  forgotMessage.classList.toggle("success", success);
}

function clearForgotMessages() {
  forgotMessage.textContent = "";
  forgotMessage.classList.remove("show", "success");
  forgotError.textContent = "";
  forgotEmail.classList.remove("invalid");
}

forgotEmail.addEventListener("input", clearForgotMessages);

forgotForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  clearForgotMessages();

  const email = forgotEmail.value.trim().toLowerCase();

  if (!email) {
    forgotError.textContent = "Email address is required.";
    forgotEmail.classList.add("invalid");
    return;
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    forgotError.textContent = "Please enter a valid email address.";
    forgotEmail.classList.add("invalid");
    return;
  }

  forgotButton.disabled = true;
  forgotButton.textContent = "Sending verification code...";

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
          "Unable to send verification code."
      );
    }

    sessionStorage.setItem("smartstock_reset_email", email);

    window.location.replace(
        "/reset_password.html?email=" + encodeURIComponent(email)
    );

  } catch (error) {
    showForgotMessage(
        error.message || "Something went wrong. Please try again."
    );

    forgotButton.disabled = false;
    forgotButton.innerHTML =
        'Send verification code <span aria-hidden="true">→</span>';
  }
});
