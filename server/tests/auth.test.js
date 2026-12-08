import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { hashPassword } from "../security.js";
import { PW, createTestServer } from "./helpers.js";

describe("Authentication, Consent, and Security Headers", () => {
  let ctx;

  beforeEach(async () => {
    ctx = await createTestServer();
  });

  afterEach(async () => {
    await ctx.close();
  });

  const registerData = (overrides = {}) => ({
    role: "graduate",
    first_name: "Ana",
    last_name: "Mwanza",
    email: "Ana@Example.test",
    phone: "",
    password1: PW,
    password2: PW,
    consent: true,
    ...overrides,
  });

  it("requires consent to register", async () => {
    const c = ctx.createClient();
    const r = await c.post("/api/auth/register/", registerData({ consent: false }));
    assert.equal(r.status, 400);
    assert.equal(ctx.db.prepare("SELECT COUNT(*) AS c FROM users").get().c, 0);
  });

  it("rejects weak passwords", async () => {
    const c = ctx.createClient();
    const r = await c.post("/api/auth/register/", registerData({ password1: "password", password2: "password" }));
    assert.equal(r.status, 400);
    assert.equal(ctx.db.prepare("SELECT COUNT(*) AS c FROM users").get().c, 0);
  });

  it("hashes password with scrypt and normalizes email", async () => {
    const c = ctx.createClient();
    const r = await c.post("/api/auth/register/", registerData());
    assert.equal(r.status, 201);
    const u = ctx.db.prepare("SELECT * FROM users").get();
    assert.ok(u.password_hash.startsWith("scrypt$"));
    assert.equal(u.email, "ana@example.test");
  });

  it("runs full verify-then-login flow and rejects tampered token", async () => {
    const c = ctx.createClient();
    await c.post("/api/auth/register/", registerData());
    const u = ctx.db.prepare("SELECT * FROM users").get();
    assert.equal(u.email_verified, 0);
    assert.ok(ctx.db.prepare("SELECT * FROM graduate_profiles WHERE user_id = ?").get(u.id));

    const bad = await c.post("/api/auth/verify/forged-token/", {});
    assert.equal(bad.status, 400);

    const pre = await c.post("/api/auth/login/", { email: u.email, password: PW });
    assert.equal(pre.status, 403);
    assert.match(pre.json.detail, /verify your email/i);

    const tokenMatch = ctx.outbox[0].text.match(/\/accounts\/verify\/([^\s/]+)\//);
    assert.ok(tokenMatch);
    const ver = await c.post(`/api/auth/verify/${tokenMatch[1]}/`, {});
    assert.equal(ver.status, 200);

    const loginRes = await c.post("/api/auth/login/", { email: u.email, password: PW });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.json.user.email, u.email);
  });

  it("requires org name for org roles and blocks admin self-signup", async () => {
    const c = ctx.createClient();
    await c.post("/api/auth/register/", registerData({ role: "admin" }));
    assert.equal(ctx.db.prepare("SELECT COUNT(*) AS c FROM users").get().c, 0);

    await c.post("/api/auth/register/", registerData({ role: "employer" }));
    assert.equal(ctx.db.prepare("SELECT COUNT(*) AS c FROM users").get().c, 0);

    const ok = await c.post("/api/auth/register/", registerData({ role: "employer", organization_name: "Acme Ltd" }));
    assert.equal(ok.status, 201);
    assert.equal(ctx.db.prepare("SELECT name FROM organization_profiles").get().name, "Acme Ltd");
  });

  it("enforces brute-force lockout and records audit log", async () => {
    process.env.LOGIN_MAX_ATTEMPTS = "3";
    const now = new Date().toISOString();
    ctx.db.prepare("INSERT INTO users (email, password_hash, role, email_verified, consent_given_at, date_joined) VALUES (?, ?, 'graduate', 1, ?, ?)").run("v@x.test", hashPassword(PW), now, now);

    const c = ctx.createClient();
    for (let i = 0; i < 3; i++) {
      await c.post("/api/auth/login/", { email: "v@x.test", password: "wrong" });
    }
    const locked = await c.post("/api/auth/login/", { email: "v@x.test", password: PW });
    assert.equal(locked.status, 429);
    assert.ok(ctx.db.prepare("SELECT 1 FROM audit_logs WHERE action = 'login_locked'").get());
    delete process.env.LOGIN_MAX_ATTEMPTS;
  });

  it("sets strict security headers and enforces consent middleware", async () => {
    const c = ctx.createClient();
    const r = await c.get("/api/public/landing/");
    assert.match(r.headers.get("content-security-policy"), /default-src 'self'/);
    assert.match(r.headers.get("content-security-policy"), /frame-ancestors 'none'/);
    assert.equal(r.headers.get("x-frame-options"), "DENY");
    assert.equal(r.headers.get("x-content-type-options"), "nosniff");

    const now = new Date().toISOString();
    const info = ctx.db.prepare("INSERT INTO users (email, password_hash, role, email_verified, date_joined) VALUES (?, ?, 'graduate', 1, ?)").run("c@x.test", hashPassword(PW), now);
    ctx.db.prepare("INSERT INTO graduate_profiles (user_id, updated_at) VALUES (?, ?)").run(Number(info.lastInsertRowid), now);

    await c.post("/api/auth/login/", { email: "c@x.test", password: PW });
    const blocked = await c.get("/api/dashboard/");
    assert.equal(blocked.status, 403);
    assert.equal(blocked.json.code, "consent_required");
  });

  it("exports user data and deletes account", async () => {
    const now = new Date().toISOString();
    const info = ctx.db.prepare("INSERT INTO users (email, password_hash, role, email_verified, consent_given_at, date_joined) VALUES (?, ?, 'graduate', 1, ?, ?)").run("d@x.test", hashPassword(PW), now, now);
    ctx.db.prepare("INSERT INTO graduate_profiles (user_id, updated_at) VALUES (?, ?)").run(Number(info.lastInsertRowid), now);

    const c = ctx.createClient();
    await c.post("/api/auth/login/", { email: "d@x.test", password: PW });
    const exp = await c.get("/api/accounts/export/");
    assert.equal(exp.status, 200);
    assert.equal(exp.json.account.email, "d@x.test");

    const del = await c.post("/api/accounts/delete/", { password: PW });
    assert.equal(del.status, 200);
    assert.equal(ctx.db.prepare("SELECT COUNT(*) AS c FROM users WHERE email = 'd@x.test'").get().c, 0);
  });
});
