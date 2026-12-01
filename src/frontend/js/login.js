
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

const eyeOpen = `
    <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/>
        <circle cx="12" cy="12" r="3"/>
    </svg>
`;

const eyeClosed = `
    <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="m3 3 18 18"/>
        <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8"/>
        <path d="M9.9 5.2A11 11 0 0 1 12 5c6.4 0 10 7 10 7a13 13 0 0 1-3 3.8"/>
        <path d="M6.2 6.2C3.5 8 2 12 2 12s3.6 7 10 7a10 10 0 0 0 4-.8"/>
    </svg>
`;

passwordToggle.addEventListener("click", () => {
  const isHidden = passwordInput.type === "password";

  passwordInput.type = isHidden ? "text" : "password";
  passwordToggle.innerHTML = isHidden ? eyeClosed : eyeOpen;
  passwordToggle.setAttribute(
      "aria-label",
      isHidden ? "Hide password" : "Show password"
  );
  passwordToggle.setAttribute("aria-pressed", String(isHidden));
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
