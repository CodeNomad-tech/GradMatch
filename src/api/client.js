let csrfToken = "";

export function setCsrfToken(token) {
  if (token) csrfToken = token;
}

export async function ensureCsrfToken() {
  if (csrfToken) return csrfToken;
  const res = await fetch("/api/auth/csrf/", { credentials: "same-origin" });
  const data = await res.json();
  csrfToken = data.csrfToken || "";
  return csrfToken;
}

export async function apiFetch(path, options = {}) {
  const url = path.startsWith("/api") ? path : `/api${path}`;
  const method = (options.method || "GET").toUpperCase();
  const headers = { ...(options.headers || {}) };

  let body = options.body;
  if (body && !(body instanceof FormData) && typeof body === "object") {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(body);
  }

  if (!["GET", "HEAD", "OPTIONS", "TRACE"].includes(method)) {
    headers["X-CSRFToken"] = await ensureCsrfToken();
  }

  const res = await fetch(url, {
    ...options,
    method,
    headers,
    body,
    credentials: "same-origin",
  });

  const text = await res.text();
  let data = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { detail: text };
    }
  }

  if (data && data.csrfToken) {
    setCsrfToken(data.csrfToken);
  }

  if (!res.ok) {
    const err = new Error(data.detail || "Request failed");
    err.status = res.status;
    err.data = data;
    err.errors = data.errors || {};
    throw err;
  }
  return data;
}
