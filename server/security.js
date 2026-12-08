import crypto from "node:crypto";
import path from "node:path";

const SECRET = process.env.DJANGO_SECRET_KEY || process.env.SESSION_SECRET || "dev-only-insecure-key-change-me";
const COMMON_PASSWORDS = new Set([
  "password", "password123", "1234567890", "qwerty12345", "letmein1234", "admin123456", "welcome1234",
]);
const DANGEROUS_PDF_TOKENS = ["/JavaScript", "/JS", "/Launch", "/EmbeddedFile", "/OpenAction", "/AA"];

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password, stored) {
  if (!stored || !stored.startsWith("scrypt$")) return false;
  const parts = stored.split("$");
  if (parts.length !== 3) return false;
  const [, salt, hex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function validatePasswordStrength(password, user = {}) {
  const errors = [];
  if (!password || password.length < 10) {
    errors.push("This password is too short. It must contain at least 10 characters.");
  }
  if (password && /^\d+$/.test(password)) {
    errors.push("This password is entirely numeric.");
  }
  if (password && COMMON_PASSWORDS.has(password.toLowerCase())) {
    errors.push("This password is too common.");
  }
  const hasLower = /[a-z]/.test(password || "");
  const hasUpper = /[A-Z]/.test(password || "");
  const hasDigit = /\d/.test(password || "");
  const hasSymbol = /[^A-Za-z0-9]/.test(password || "");
  if (password && !(hasLower && hasUpper && hasDigit && hasSymbol)) {
    errors.push("Use uppercase and lowercase letters, a number, and a symbol.");
  }
  const attrs = [user.email, user.first_name, user.last_name].filter(Boolean);
  for (const attr of attrs) {
    const clean = String(attr).toLowerCase().split("@")[0];
    if (clean.length >= 3 && password && password.toLowerCase().includes(clean)) {
      errors.push("The password is too similar to your personal information.");
      break;
    }
  }
  return errors;
}

export function signToken(payload, salt) {
  const body = Buffer.from(JSON.stringify({ ...payload, iat: Math.floor(Date.now() / 1000) })).toString("base64url");
  const sig = crypto.createHmac("sha256", `${SECRET}:${salt}`).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function readToken(token, salt, maxAgeSeconds) {
  if (!token || !token.includes(".")) throw new Error("BAD_SIGNATURE");
  const [body, sig] = token.split(".");
  const expected = crypto.createHmac("sha256", `${SECRET}:${salt}`).update(body).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new Error("BAD_SIGNATURE");
  }
  const data = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  if (maxAgeSeconds && Math.floor(Date.now() / 1000) - data.iat > maxAgeSeconds) {
    throw new Error("SIGNATURE_EXPIRED");
  }
  return data;
}

export function clientIp(req) {
  const count = Number(process.env.TRUSTED_PROXY_COUNT ?? 1);
  const xff = String(req.headers["x-forwarded-for"] || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (count > 0 && xff.length >= count) {
    return xff[xff.length - count];
  }
  return req.socket?.remoteAddress || null;
}

export function audit(db, req, action, detail = "", explicitUserId = undefined) {
  try {
    const uid = explicitUserId !== undefined ? explicitUserId : req?.user?.id ?? null;
    db.prepare("INSERT INTO audit_logs (user_id, action, detail, ip_address, created_at) VALUES (?, ?, ?, ?, ?)").run(
      uid,
      action,
      String(detail || "").slice(0, 300),
      req ? clientIp(req) : null,
      new Date().toISOString()
    );
  } catch {
    // Auditing must never break a request
  }
}

export function notify(db, userId, message, link = "") {
  db.prepare("INSERT INTO notifications (user_id, message, link, is_read, created_at) VALUES (?, ?, ?, 0, ?)").run(
    userId,
    String(message || "").slice(0, 300),
    link,
    new Date().toISOString()
  );
}

export function rateGet(db, key) {
  const now = Math.floor(Date.now() / 1000);
  const row = db.prepare("SELECT count, expires_at FROM rate_limits WHERE key = ?").get(key);
  if (!row || row.expires_at <= now) return 0;
  return row.count;
}

export function rateHit(db, key, ttlSeconds) {
  const now = Math.floor(Date.now() / 1000);
  const current = rateGet(db, key);
  db.prepare(
    "INSERT INTO rate_limits (key, count, expires_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET count = excluded.count, expires_at = excluded.expires_at"
  ).run(key, current + 1, now + ttlSeconds);
}

export function rateClear(db, keys) {
  for (const k of keys) {
    db.prepare("DELETE FROM rate_limits WHERE key = ?").run(k);
  }
}

export function validatePdfUpload(file, maxBytes = 5 * 1024 * 1024) {
  if (!file) return "No file uploaded.";
  if (file.size > maxBytes) {
    return `File too large. Maximum size is ${Math.floor(maxBytes / (1024 * 1024))} MB.`;
  }
  if (path.extname(file.originalname || "").toLowerCase() !== ".pdf") {
    return "Only PDF files are accepted.";
  }
  const buf = file.buffer;
  if (!buf || !buf.subarray(0, 5).equals(Buffer.from("%PDF-"))) {
    return "This file is not a valid PDF document.";
  }
  const text = buf.toString("latin1");
  for (const token of DANGEROUS_PDF_TOKENS) {
    if (text.includes(token)) {
      return "This PDF contains active content (scripts, actions or embedded files) and cannot be accepted. Please export a plain PDF.";
    }
  }
  return null;
}

export function localTodayIso() {
  // Africa/Lusaka is UTC+2 year-round
  const lusakaMs = Date.now() + 2 * 60 * 60 * 1000;
  return new Date(lusakaMs).toISOString().slice(0, 10);
}
