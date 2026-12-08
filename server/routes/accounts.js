import fs from "node:fs";
import path from "node:path";
import express from "express";
import { ORG_ROLES, SEEKER_ROLES, SIGNUP_ROLES } from "../constants.js";
import { withTransaction } from "../db.js";
import { createSession, requireAuth, setSessionCookie } from "../middleware.js";
import { isOrg, isSeeker } from "../permissions.js";
import { fullName, serializeUser } from "../serializers.js";
import {
  audit,
  clientIp,
  hashPassword,
  rateClear,
  rateGet,
  rateHit,
  readToken,
  signToken,
  validatePasswordStrength,
  verifyPassword,
} from "../security.js";

const VERIFY_SALT = "gradmatch.email-verify";
const RESET_SALT = "gradmatch.pw-reset";
const VERIFY_MAX_AGE = 60 * 60 * 24 * 2; // 48 hours
const RESET_MAX_AGE = 60 * 60; // 1 hour

export function ensureProfile(db, user, orgName = "") {
  const now = new Date().toISOString();
  if (isSeeker(user)) {
    const existing = db.prepare("SELECT id FROM graduate_profiles WHERE user_id = ?").get(user.id);
    if (!existing) {
      db.prepare("INSERT INTO graduate_profiles (user_id, status, updated_at) VALUES (?, ?, ?)").run(
        user.id,
        user.role === "student" ? "student" : "graduate",
        now
      );
    }
  } else if (isOrg(user)) {
    const existing = db.prepare("SELECT id FROM organization_profiles WHERE user_id = ?").get(user.id);
    if (!existing) {
      db.prepare("INSERT INTO organization_profiles (user_id, name, kind, created_at) VALUES (?, ?, ?, ?)").run(
        user.id,
        orgName || fullName(user),
        user.role,
        now
      );
    }
  }
}

export function accountsRouter(db, { sendMail, privateMediaRoot }) {
  const router = express.Router();
  const siteName = process.env.SITE_NAME || "GradMatch Zambia";
  const siteUrl = (process.env.SITE_URL || "http://localhost:5173").replace(/\/+$/, "");

  const sendVerificationEmail = (user) => {
    const token = signToken({ uid: user.id, email: user.email }, VERIFY_SALT);
    const url = `${siteUrl}/accounts/verify/${token}/`;
    const body = `Hello ${user.first_name || "there"},\n\nWelcome to ${siteName}! Please confirm your email address by opening the link below:\n\n${url}\n\nThis link expires in 48 hours. If you did not create an account, you can ignore this email.\n\n— The ${siteName} team`;
    sendMail({ to: user.email, subject: `Verify your ${siteName} account`, text: body });
  };

  router.get("/auth/csrf/", (req, res) => {
    res.json({ csrfToken: req.session.csrf_token });
  });

  router.get("/auth/session/", (req, res) => {
    res.json({
      authenticated: Boolean(req.user),
      user: req.user ? serializeUser(db, req.user) : null,
      csrfToken: req.session.csrf_token,
      siteName,
    });
  });

  router.post("/auth/register/", (req, res) => {
    if (req.user) return res.status(400).json({ detail: "Already signed in." });
    const b = req.body || {};
    const errors = {};
    const validRoles = new Set(SIGNUP_ROLES.map((r) => r.value));
    const role = String(b.role || "graduate");
    if (!validRoles.has(role)) errors.role = ["Select a valid role."];

    const firstName = String(b.first_name || "").trim();
    const lastName = String(b.last_name || "").trim();
    const email = String(b.email || "").trim().toLowerCase();
    const phone = String(b.phone || "").trim();
    const orgName = String(b.organization_name || "").trim();
    const p1 = String(b.password1 || "");
    const p2 = String(b.password2 || "");

    if (!firstName) errors.first_name = ["This field is required."];
    if (!lastName) errors.last_name = ["This field is required."];
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.email = ["Enter a valid email address."];
    } else if (db.prepare("SELECT 1 FROM users WHERE LOWER(email) = ?").get(email)) {
      errors.email = ["An account with this email already exists. Try signing in or resetting your password."];
    }
    if (phone && !/^[0-9+\- ]+$/.test(phone)) {
      errors.phone = ["Enter a valid phone number, e.g. +260 97 1234567."];
    }
    if (ORG_ROLES.has(role) && !orgName) {
      errors.organization_name = ["Please enter your organisation's name."];
    }
    if (!p1) errors.password1 = ["This field is required."];
    if (!p2) errors.password2 = ["This field is required."];
    if (p1 && p2 && p1 !== p2) errors.password2 = ["The two passwords do not match."];
    if (p1) {
      const pwErrs = validatePasswordStrength(p1, { email, first_name: firstName, last_name: lastName });
      if (pwErrs.length) errors.password1 = pwErrs;
    }
    if (!b.consent) {
      errors.consent = ["This field is required."];
    }

    if (Object.keys(errors).length) {
      return res.status(400).json({ errors });
    }

    const now = new Date().toISOString();
    const user = withTransaction(db, () => {
      const info = db
        .prepare(
          "INSERT INTO users (email, password_hash, first_name, last_name, phone, role, email_verified, consent_given_at, date_joined) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)"
        )
        .run(email, hashPassword(p1), firstName, lastName, phone, role, now, now);
      const u = db.prepare("SELECT * FROM users WHERE id = ?").get(Number(info.lastInsertRowid));
      ensureProfile(db, u, orgName);
      return u;
    });

    audit(db, req, "register", `role=${user.role}`, user.id);
    sendVerificationEmail(user);
    return res.status(201).json({ email: user.email, detail: "Verification email sent." });
  });

  router.post("/auth/verify/:token/", (req, res) => {
    let data;
    try {
      data = readToken(req.params.token, VERIFY_SALT, VERIFY_MAX_AGE);
    } catch (err) {
      if (err.message === "SIGNATURE_EXPIRED") {
        return res.status(400).json({ detail: "This verification link has expired. Request a new one below.", expired: true });
      }
      return res.status(400).json({ detail: "This verification link is invalid." });
    }
    const user = db.prepare("SELECT * FROM users WHERE id = ? AND email = ?").get(data.uid, data.email);
    if (!user) return res.status(404).json({ detail: "Account not found." });
    if (!user.email_verified) {
      db.prepare("UPDATE users SET email_verified = 1 WHERE id = ?").run(user.id);
      audit(db, req, "email_verified", "", user.id);
    }
    return res.json({ detail: "Your email address is verified. You can now sign in." });
  });

  router.post("/auth/verify-resend/", (req, res) => {
    const email = String(req.body?.email || "").trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ errors: { email: ["Enter a valid email address."] } });
    }
    const key = `resend:${clientIp(req)}`;
    if (rateGet(db, key) >= 3) {
      return res.status(429).json({ detail: "Too many requests. Please try again later." });
    }
    rateHit(db, key, 60 * 60);
    const user = db.prepare("SELECT * FROM users WHERE LOWER(email) = ? AND email_verified = 0").get(email);
    if (user) sendVerificationEmail(user);
    return res.json({ detail: "If an unverified account exists for that address, a new link has been sent." });
  });

  router.post("/auth/login/", (req, res) => {
    if (req.user) {
      return res.json({ user: serializeUser(db, req.user), csrfToken: req.session.csrf_token });
    }
    const b = req.body || {};
    const email = String(b.email || "").trim().toLowerCase();
    const password = String(b.password || "");
    const errors = {};
    if (!email) errors.email = ["This field is required."];
    if (!password) errors.password = ["This field is required."];
    if (Object.keys(errors).length) return res.status(400).json({ errors });

    const limit = Number(process.env.LOGIN_MAX_ATTEMPTS || 5);
    const lockout = Number(process.env.LOGIN_LOCKOUT_SECONDS || 15 * 60);
    const ipKey = `login-fail:ip:${clientIp(req)}`;
    const emKey = `login-fail:em:${email}`;

    if (rateGet(db, ipKey) >= limit * 3 || rateGet(db, emKey) >= limit) {
      audit(db, req, "login_locked", email);
      return res.status(429).json({
        detail: `Too many failed sign-in attempts. Please wait ${Math.floor(lockout / 60)} minutes or reset your password.`,
      });
    }

    const user = db.prepare("SELECT * FROM users WHERE LOWER(email) = ? AND is_active = 1").get(email);
    if (!user || !verifyPassword(password, user.password_hash)) {
      rateHit(db, ipKey, lockout);
      rateHit(db, emKey, lockout);
      audit(db, req, "login_failed", email);
      return res.status(400).json({ detail: "Invalid email or password." });
    }
    if (!user.email_verified) {
      return res.status(403).json({
        detail: "Please verify your email address first. Check your inbox or request a new link.",
        show_resend: true,
      });
    }

    rateClear(db, [ipKey, emKey]);
    db.prepare("DELETE FROM sessions WHERE sid = ?").run(req.session.sid);
    const freshSession = createSession(db, user.id); // rotate session ID (prevents session fixation)
    setSessionCookie(res, freshSession.sid);
    req.session = freshSession;
    db.prepare("UPDATE users SET last_login = ? WHERE id = ?").run(new Date().toISOString(), user.id);
    ensureProfile(db, user);
    audit(db, req, "login", "", user.id);
    const refreshed = db.prepare("SELECT * FROM users WHERE id = ?").get(user.id);
    return res.json({ user: serializeUser(db, refreshed), csrfToken: freshSession.csrf_token });
  });

  router.post("/auth/logout/", (req, res) => {
    if (req.user) audit(db, req, "logout");
    db.prepare("DELETE FROM sessions WHERE sid = ?").run(req.session.sid);
    const freshSession = createSession(db, null);
    setSessionCookie(res, freshSession.sid);
    return res.json({ detail: "You have been signed out.", csrfToken: freshSession.csrf_token });
  });

  router.post("/auth/consent/", requireAuth, (req, res) => {
    if (!req.body?.consent) {
      return res.status(400).json({ errors: { consent: ["This field is required."] } });
    }
    const now = new Date().toISOString();
    db.prepare("UPDATE users SET consent_given_at = ? WHERE id = ?").run(now, req.user.id);
    audit(db, req, "consent_given");
    const refreshed = db.prepare("SELECT * FROM users WHERE id = ?").get(req.user.id);
    return res.json({ user: serializeUser(db, refreshed) });
  });

  router.get("/accounts/settings/", requireAuth, (req, res) => {
    res.json({ user: serializeUser(db, req.user) });
  });

  router.post("/accounts/settings/", requireAuth, (req, res) => {
    const first = String(req.body?.first_name ?? "").trim();
    const last = String(req.body?.last_name ?? "").trim();
    const phone = String(req.body?.phone ?? "").trim();
    db.prepare("UPDATE users SET first_name = ?, last_name = ?, phone = ? WHERE id = ?").run(first, last, phone, req.user.id);
    const refreshed = db.prepare("SELECT * FROM users WHERE id = ?").get(req.user.id);
    res.json({ detail: "Account details updated.", user: serializeUser(db, refreshed) });
  });

  router.post("/accounts/password/change/", requireAuth, (req, res) => {
    const b = req.body || {};
    const oldPw = String(b.old_password || "");
    const p1 = String(b.new_password1 || "");
    const p2 = String(b.new_password2 || "");
    const errors = {};
    if (!verifyPassword(oldPw, req.user.password_hash)) errors.old_password = ["Your old password was entered incorrectly."];
    if (!p1) errors.new_password1 = ["This field is required."];
    if (p1 && p2 && p1 !== p2) errors.new_password2 = ["The two password fields didn't match."];
    if (p1) {
      const pwErrs = validatePasswordStrength(p1, req.user);
      if (pwErrs.length) errors.new_password1 = pwErrs;
    }
    if (Object.keys(errors).length) return res.status(400).json({ errors });
    db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hashPassword(p1), req.user.id);
    audit(db, req, "password_changed");
    return res.json({ detail: "Your password has been changed." });
  });

  router.post("/accounts/password/reset/", (req, res) => {
    const email = String(req.body?.email || "").trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ errors: { email: ["Enter a valid email address."] } });
    }
    const key = `pwreset:${clientIp(req)}`;
    if (rateGet(db, key) >= 5) {
      return res.status(429).json({ detail: "Too many reset requests. Please try again later." });
    }
    rateHit(db, key, 60 * 60);
    audit(db, req, "password_reset_requested", email);
    const user = db.prepare("SELECT * FROM users WHERE LOWER(email) = ? AND is_active = 1").get(email);
    if (user) {
      const token = signToken({ uid: user.id, pwh: user.password_hash.slice(0, 16) }, RESET_SALT);
      const url = `${siteUrl}/accounts/password/reset/${user.id}/${token}/`;
      const body = `Hello ${user.first_name || "there"},\n\nWe received a request to reset the password for your ${siteName} account. Open the link below to choose a new password (valid for 1 hour):\n\n${url}\n\nIf you did not request this, you can ignore this email — your password will not change.\n\n— The ${siteName} team`;
      sendMail({ to: user.email, subject: `Reset your ${siteName} password`, text: body });
    }
    return res.json({ detail: "If an account exists for that email address, a password reset link has been sent." });
  });

  function validateReset(uidb64, token) {
    const uid = Number.parseInt(uidb64, 10);
    if (!uid) return null;
    const user = db.prepare("SELECT * FROM users WHERE id = ? AND is_active = 1").get(uid);
    if (!user) return null;
    try {
      const data = readToken(token, RESET_SALT, RESET_MAX_AGE);
      if (data.uid !== user.id || data.pwh !== user.password_hash.slice(0, 16)) return null;
      return user;
    } catch {
      return null;
    }
  }

  router.get("/accounts/password/reset/validate/:uidb64/:token/", (req, res) => {
    const user = validateReset(req.params.uidb64, req.params.token);
    res.json({ valid: Boolean(user) });
  });

  router.post("/accounts/password/reset/confirm/:uidb64/:token/", (req, res) => {
    const user = validateReset(req.params.uidb64, req.params.token);
    if (!user) return res.status(400).json({ detail: "This password reset link is invalid or has expired." });
    const p1 = String(req.body?.new_password1 || "");
    const p2 = String(req.body?.new_password2 || "");
    const errors = {};
    if (!p1) errors.new_password1 = ["This field is required."];
    if (p1 && p2 && p1 !== p2) errors.new_password2 = ["The two password fields didn't match."];
    if (p1) {
      const pwErrs = validatePasswordStrength(p1, user);
      if (pwErrs.length) errors.new_password1 = pwErrs;
    }
    if (Object.keys(errors).length) return res.status(400).json({ errors });
    db.prepare("UPDATE users SET password_hash = ?, email_verified = 1 WHERE id = ?").run(hashPassword(p1), user.id);
    audit(db, req, "password_reset_completed", "", user.id);
    return res.json({ detail: "Your password has been updated. You can now sign in." });
  });

  router.get("/accounts/notifications/", requireAuth, (req, res) => {
    const items = db
      .prepare("SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 100")
      .all(req.user.id)
      .map((n) => ({ ...n, is_read: Boolean(n.is_read) }));
    res.json({ items });
  });

  router.post("/accounts/notifications/read/", requireAuth, (req, res) => {
    db.prepare("UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0").run(req.user.id);
    res.json({ ok: true, unread_notifications: 0 });
  });

  router.get("/accounts/export/", requireAuth, (req, res) => {
    const u = req.user;
    const data = {
      account: {
        email: u.email,
        first_name: u.first_name,
        last_name: u.last_name,
        phone: u.phone,
        role: u.role,
        date_joined: u.date_joined,
        consent_given_at: u.consent_given_at,
      },
    };
    const prof = db.prepare("SELECT * FROM graduate_profiles WHERE user_id = ?").get(u.id);
    if (prof) {
      data.profile = {
        headline: prof.headline,
        bio: prof.bio,
        province: prof.province,
        town: prof.town,
        status: prof.status,
        highest_qualification: prof.highest_qualification,
        field_of_study: prof.field_of_study,
        institution: prof.institution_name,
        graduation_year: prof.graduation_year,
        career_interests: prof.career_interests,
        visibility: prof.visibility,
        education: db.prepare("SELECT institution, programme, start_year AS start, end_year AS end, grade FROM educations WHERE profile_id = ?").all(prof.id),
        experience: db.prepare("SELECT title, organisation, start_date AS start, COALESCE(end_date, '') AS end FROM experiences WHERE profile_id = ?").all(prof.id),
        certifications: db.prepare("SELECT name, issuer, year FROM certifications WHERE profile_id = ?").all(prof.id),
        skills: db.prepare("SELECT s.name AS skill, gs.level, gs.verified_by_assessment AS verified FROM graduate_skills gs JOIN skills s ON s.id = gs.skill_id WHERE gs.profile_id = ?").all(prof.id),
      };
    }
    const org = db.prepare("SELECT * FROM organization_profiles WHERE user_id = ?").get(u.id);
    if (org) {
      data.organization = { name: org.name, kind: org.kind, website: org.website, verified: Boolean(org.is_verified) };
    }
    data.applications = db.prepare("SELECT o.title AS opportunity, a.status, a.created_at AS date FROM applications a JOIN opportunities o ON o.id = a.opportunity_id WHERE a.applicant_id = ?").all(u.id);
    data.assessment_attempts = db.prepare("SELECT asmt.title AS assessment, att.score, att.passed, att.started_at AS date FROM attempts att JOIN assessments asmt ON asmt.id = att.assessment_id WHERE att.user_id = ?").all(u.id);
    data.employment_records = db.prepare("SELECT status, organisation, job_title AS title, start_date AS start FROM employment_records WHERE user_id = ?").all(u.id);

    audit(db, req, "data_export");
    res.setHeader("Content-Disposition", 'attachment; filename="my-gradmatch-data.json"');
    res.setHeader("Content-Type", "application/json");
    res.send(JSON.stringify(data, null, 2));
  });

  router.post("/accounts/delete/", requireAuth, (req, res) => {
    const password = String(req.body?.password || "");
    if (!verifyPassword(password, req.user.password_hash)) {
      return res.status(400).json({ errors: { password: ["Incorrect password."] } });
    }
    if (req.user.is_superuser) {
      return res.status(400).json({ detail: "Superuser accounts cannot be deleted here." });
    }
    const prof = db.prepare("SELECT cv_file FROM graduate_profiles WHERE user_id = ?").get(req.user.id);
    if (prof?.cv_file) {
      try {
        fs.unlinkSync(path.join(privateMediaRoot, prof.cv_file));
      } catch {
        // ignore missing file
      }
    }
    audit(db, req, "account_deleted", req.user.email, null);
    db.prepare("DELETE FROM users WHERE id = ?").run(req.user.id);
    const freshSession = createSession(db, null);
    setSessionCookie(res, freshSession.sid);
    return res.json({ detail: "Your account and personal data have been deleted.", csrfToken: freshSession.csrf_token });
  });

  return router;
}
