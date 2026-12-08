import crypto from "node:crypto";
import { isPlatformAdmin } from "./permissions.js";

const SESSION_AGE_SEC = 60 * 60 * 2; // 2 hours
const COOKIE_NAME = "gm_sid";

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

export function securityHeaders(req, res, next) {
  res.setHeader("Content-Security-Policy", CSP);
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
  next();
}

export function createSession(db, userId = null) {
  const sid = crypto.randomBytes(24).toString("base64url");
  const csrfToken = crypto.randomBytes(24).toString("base64url");
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_AGE_SEC;
  db.prepare("INSERT INTO sessions (sid, user_id, csrf_token, expires_at) VALUES (?, ?, ?, ?)").run(
    sid,
    userId,
    csrfToken,
    expiresAt
  );
  return { sid, user_id: userId, csrf_token: csrfToken, expires_at: expiresAt };
}

export function setSessionCookie(res, sid) {
  const isProd = process.env.NODE_ENV === "production";
  res.cookie(COOKIE_NAME, sid, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProd,
    maxAge: SESSION_AGE_SEC * 1000,
    path: "/",
  });
}

export function sessionMiddleware(db) {
  return (req, res, next) => {
    const now = Math.floor(Date.now() / 1000);
    const sid = req.cookies?.[COOKIE_NAME];
    let session = sid ? db.prepare("SELECT * FROM sessions WHERE sid = ?").get(sid) : null;

    if (session && session.expires_at <= now) {
      db.prepare("DELETE FROM sessions WHERE sid = ?").run(session.sid);
      session = null;
    }

    if (!session) {
      session = createSession(db, null);
      setSessionCookie(res, session.sid);
    } else {
      const nextExp = now + SESSION_AGE_SEC;
      db.prepare("UPDATE sessions SET expires_at = ? WHERE sid = ?").run(nextExp, session.sid);
      session.expires_at = nextExp;
    }

    req.session = session;
    req.user = null;
    if (session.user_id) {
      const u = db.prepare("SELECT * FROM users WHERE id = ? AND is_active = 1").get(session.user_id);
      if (u) {
        req.user = u;
        res.setHeader("Cache-Control", "no-store, private");
      } else {
        db.prepare("UPDATE sessions SET user_id = NULL WHERE sid = ?").run(session.sid);
      }
    }
    next();
  };
}

export function csrfProtection(req, res, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  const sent = req.get("x-csrftoken") || "";
  const expected = req.session?.csrf_token || "";
  if (!sent || !expected) {
    return res.status(403).json({ detail: "CSRF verification failed." });
  }
  const a = Buffer.from(sent);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(403).json({ detail: "CSRF verification failed." });
  }
  next();
}

const API_EXEMPT_PREFIXES = ["/api/auth/", "/api/meta/", "/api/public/", "/api/matching/how-it-works/"];

export function consentMiddleware(req, res, next) {
  if (req.user && !req.user.consent_given_at && req.path.startsWith("/api/")) {
    if (!API_EXEMPT_PREFIXES.some((p) => req.path.startsWith(p))) {
      return res.status(403).json({ detail: "Consent required.", code: "consent_required" });
    }
  }
  next();
}

export function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ detail: "Authentication required." });
  }
  next();
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ detail: "Authentication required." });
    if (roles.includes(req.user.role) || (roles.includes("admin") && isPlatformAdmin(req.user))) {
      return next();
    }
    return res.status(403).json({ detail: "Permission denied." });
  };
}

export const requireSeeker = requireRole("student", "graduate");
export const requirePublisher = requireRole("employer", "provider");
export const requireOrg = requireRole("employer", "provider", "institution");
export const requireAdmin = requireRole("admin");

export function paginate(items, pageParam, perPage = 12) {
  const count = items.length;
  const numPages = Math.max(1, Math.ceil(count / perPage));
  let page = Number.parseInt(pageParam, 10);
  if (Number.isNaN(page) || page < 1) page = 1;
  if (page > numPages) page = numPages;
  const start = (page - 1) * perPage;
  return {
    items: items.slice(start, start + perPage),
    pagination: {
      page,
      num_pages: numPages,
      count,
      has_next: page < numPages,
      has_previous: page > 1,
    },
  };
}
