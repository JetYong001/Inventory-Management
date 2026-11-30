
const API_BASE_URL = "/api/auth";

const loginForm = document.getElementById("login-form");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const rememberInput = document.getElementById("remember");
const loginButton = document.getElementById("login-button");
const passwordToggle = document.getElementById("password-toggle");
const formMessage = document.getElementById("form-message");
const emailError = document.getElementById("email-error");
const passwordError = document.getElementById("password-error");

function showMessage(message) {
  formMessage.textContent = message;
  formMessage.classList.add("show");
}

function clearMessages() {
  formMessage.textContent = "";
  formMessage.classList.remove("show");

  emailError.textContent = "";
  passwordError.textContent = "";

  emailInput.classList.remove("invalid");
  passwordInput.classList.remove("invalid");
}

function getErrorMessage(data) {
  if (typeof data === "string") {
    return data;
  }

  return data?.message
      || data?.error
      || data?.detail
      || "Unable to sign in. Please check your email and password.";
}

function saveAuthentication(authData) {

  localStorage.removeItem("accessToken");
  localStorage.removeItem("user");

  sessionStorage.removeItem("accessToken");
  sessionStorage.removeItem("user");

  const storage = rememberInput.checked
      ? localStorage
      : sessionStorage;

  const role = String(authData.role || "")
      .replace(/^ROLE_/i, "")
      .toUpperCase();

  const mustChangePassword =
      role !== "ADMIN"
      && authData.mustChangePassword === true;

  storage.setItem("accessToken", authData.accessToken);

  storage.setItem("user", JSON.stringify({
    userId: authData.userId,
    fullName: authData.fullName,
    email: authData.email,
    role: authData.role,
    mustChangePassword: mustChangePassword
  }));
}

passwordToggle.addEventListener("click", () => {

  const isPassword = passwordInput.type === "password";

  passwordInput.type = isPassword ? "text" : "password";

  passwordToggle.textContent = isPassword ? "Hide" : "Show";

  passwordToggle.setAttribute(
      "aria-label",
      isPassword ? "Hide password" : "Show password"
  );

  passwordToggle.setAttribute(
      "aria-pressed",
      String(isPassword)
  );
});

loginForm.addEventListener("submit", async (event) => {

  event.preventDefault();
  clearMessages();

  const email = emailInput.value.trim();
  const password = passwordInput.value;

  let hasError = false;

  if (!email) {
    emailError.textContent = "Email address is required.";
    emailInput.classList.add("invalid");
    hasError = true;

  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    emailError.textContent = "Please enter a valid email address.";
    emailInput.classList.add("invalid");
    hasError = true;
  }

  if (!password) {
    passwordError.textContent = "Password is required.";
    passwordInput.classList.add("invalid");
    hasError = true;
  }

  if (hasError) {
    return;
  }

  loginButton.disabled = true;
  loginButton.textContent = "Signing in...";

  try {

    const response = await fetch(`${API_BASE_URL}/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        email: email,
        password: password
      })
    });

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      throw new Error(getErrorMessage(data));
    }

    if (!data?.accessToken) {
      throw new Error(
          "Login response does not contain an access token."
      );
    }

    saveAuthentication(data);

    const role = String(data.role || "")
        .replace(/^ROLE_/i, "")
        .toUpperCase();

    if (
        role !== "ADMIN"
        && data.mustChangePassword === true
    ) {
      window.location.replace("/change-password.html");
      return;
    }

    window.location.replace("/dashboard.html");

  } catch (error) {

    showMessage(
        error.message || "Something went wrong. Please try again."
    );

  } finally {

    loginButton.disabled = false;

    loginButton.innerHTML =
        'Sign in <span aria-hidden="true">→</span>';
  }
});
