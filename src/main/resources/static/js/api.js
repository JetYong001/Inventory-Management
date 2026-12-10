
"use strict";

let API_BASE_URL ;
if (
    window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1"
) {
  // Localhost → Local Spring Boot + Local MySQL
  API_BASE_URL = "http://localhost:8080";
} else {
  // Online → Hostless Backend + TiDB Cloud
  API_BASE_URL = "https://smartstock.hostless.app";
}

async function apiRequest(endpoint, options = {}) {
  const url = endpoint.startsWith("http")
      ? endpoint
      : `${API_BASE_URL}${endpoint.startsWith("/") ? "" : "/"}${endpoint}`;

  const token =
      localStorage.getItem("accessToken") ||
      sessionStorage.getItem("accessToken");

  const headers = new Headers(options.headers || {});

  headers.set("Accept", "application/json");

  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  if (
      options.body !== undefined &&
      options.body !== null &&
      !headers.has("Content-Type")
  ) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(url, {
    ...options,
    headers,
    mode: "cors",
    credentials: "omit"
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
    const message =
        typeof data === "object" && data !== null
            ? data.message || data.error || data.detail
            : data;

    throw new Error(
        message ||
        `API request failed: ${response.status} ${response.statusText}`
    );
  }

  return data;
}

async function apiGet(endpoint) {
  return apiRequest(endpoint, {
    method: "GET"
  });
}

async function apiPost(endpoint, body) {
  return apiRequest(endpoint, {
    method: "POST",
    body: JSON.stringify(body ?? {})
  });
}

async function apiPut(endpoint, body) {
  return apiRequest(endpoint, {
    method: "PUT",
    body: JSON.stringify(body ?? {})
  });
}

async function apiPatch(endpoint, body) {
  return apiRequest(endpoint, {
    method: "PATCH",
    body: JSON.stringify(body ?? {})
  });
}

async function apiDelete(endpoint) {
  return apiRequest(endpoint, {
    method: "DELETE"
  });
}

/**
 * Dedicated stock movement cancellation request.
 * Prevents accidental duplicate submissions from the API helper.
 */
async function apiCancelStockMovement(movementId) {
  if (!Number.isInteger(Number(movementId)) || Number(movementId) <= 0) {
    throw new Error("Invalid stock movement ID.");
  }

  return apiPost(
      `/api/inventory/history/${Number(movementId)}/cancel`,
      {}
  );
}

function normalizeArray(data) {
  if (Array.isArray(data)) {
    return data;
  }

  if (Array.isArray(data?.content)) {
    return data.content;
  }

  if (Array.isArray(data?.data)) {
    return data.data;
  }

  if (Array.isArray(data?.items)) {
    return data.items;
  }

  return [];
}

function formatCurrency(value) {
  const amount = Number(value ?? 0);

  return new Intl.NumberFormat("en-MY", {
    style: "currency",
    currency: "MYR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(Number.isFinite(amount) ? amount : 0);
}

function formatNumber(value) {
  const number = Number(value ?? 0);

  return new Intl.NumberFormat("en-MY").format(
      Number.isFinite(number) ? number : 0
  );
}

function formatDate(value) {
  const date = parseDate(value);

  if (!date) {
    return "-";
  }

  return date.toLocaleDateString("en-MY", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
}

function parseDate(value) {
  if (!value) {
    return null;
  }

  let date;

  if (
      typeof value === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    const [year, month, day] = value.split("-").map(Number);
    date = new Date(year, month - 1, day);
  } else {
    date = new Date(value);
  }

  return Number.isNaN(date.getTime()) ? null : date;
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    };

    return entities[character];
  });
}
