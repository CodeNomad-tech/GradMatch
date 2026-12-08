import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { hashPassword } from "../security.js";
import { PW, createTestServer } from "./helpers.js";

const PDF_BYTES = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF");

describe("Profiles, Assessments, Recruitment, and Admin Flows", () => {
  let ctx;
  let grad;
  let gradProfileId;
  let emp;
  let orgId;
  let oppId;
  let otherEmp;
  let admin;

  beforeEach(async () => {
    ctx = await createTestServer();
    const now = new Date().toISOString();
    const pw = hashPassword(PW);
    const deadline = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);

    const mkUser = (email, role, superuser = 0) => {
      const id = Number(
        ctx.db.prepare("INSERT INTO users (email, password_hash, first_name, last_name, role, email_verified, consent_given_at, is_superuser, date_joined) VALUES (?, ?, 'Test', 'User', ?, 1, ?, ?, ?)").run(email, pw, role, now, superuser, now).lastInsertRowid
      );
      return { id, email };
    };

    grad = mkUser("g@x.test", "graduate");
    gradProfileId = Number(ctx.db.prepare("INSERT INTO graduate_profiles (user_id, visibility, updated_at) VALUES (?, 'applied', ?)").run(grad.id, now).lastInsertRowid);
    emp = mkUser("e@x.test", "employer");
    orgId = Number(ctx.db.prepare("INSERT INTO organization_profiles (user_id, name, kind, is_verified, created_at) VALUES (?, 'E', 'employer', 1, ?)").run(emp.id, now).lastInsertRowid);
    oppId = Number(ctx.db.prepare("INSERT INTO opportunities (organization_id, title, description, deadline, created_at, updated_at) VALUES (?, 'Job', 'd', ?, ?, ?)").run(orgId, deadline, now, now).lastInsertRowid);

    otherEmp = mkUser("o@x.test", "employer");
    ctx.db.prepare("INSERT INTO organization_profiles (user_id, name, kind, is_verified, created_at) VALUES (?, 'O', 'employer', 1, ?)").run(otherEmp.id, now);
    admin = mkUser("a@x.test", "admin", 1);
  });

  afterEach(async () => {
    await ctx.close();
  });

  it("validates PDF CV uploads and enforces download/visibility permissions", async () => {
    const gc = ctx.createClient();
    await gc.post("/api/auth/login/", { email: grad.email, password: PW });

    const uploadPdf = async (buf, name = "cv.pdf") => {
      return gc.postFile("/api/profiles/cv/upload/", { field: "cv", name, type: "application/pdf", buffer: buf });
    };

    assert.equal((await uploadPdf(Buffer.from("MZ\x90\x00 not a pdf"))).status, 400);
    assert.equal((await uploadPdf(PDF_BYTES, "cv.exe")).status, 400);
    assert.equal((await uploadPdf(Buffer.from("%PDF-1.4\n<< /OpenAction << /JS (app.alert(1)) >> >>"))).status, 400);

    const ok = await uploadPdf(PDF_BYTES);
    assert.equal(ok.status, 200);
    assert.ok(ctx.db.prepare("SELECT cv_file FROM graduate_profiles WHERE id = ?").get(gradProfileId).cv_file.startsWith("cvs/"));

    const ec = ctx.createClient();
    await ec.post("/api/auth/login/", { email: emp.email, password: PW });
    assert.equal((await ec.get(`/api/profiles/cv/${gradProfileId}/download/`)).status, 403);
    assert.equal((await ec.get(`/api/profiles/graduate/${gradProfileId}/`)).status, 403);

    await gc.post(`/api/opportunities/${oppId}/apply/`, { cover_letter: "Hi", share_cv: true });
    const dl = await ec.get(`/api/profiles/cv/${gradProfileId}/download/`);
    assert.equal(dl.status, 200);
    assert.match(dl.headers.get("content-disposition"), /attachment/);

    const oc = ctx.createClient();
    await oc.post("/api/auth/login/", { email: otherEmp.email, password: PW });
    assert.equal((await oc.get(`/api/profiles/cv/${gradProfileId}/download/`)).status, 403);

    const anon = ctx.createClient();
    assert.equal((await anon.get(`/api/profiles/cv/${gradProfileId}/download/`)).status, 401);
  });

  it("verifies skill on passed assessment, prevents choice tampering, and enforces cooldown", async () => {
    const now = new Date().toISOString();
    const catId = Number(ctx.db.prepare("INSERT INTO skill_categories (name, kind) VALUES ('P', 'technical')").run().lastInsertRowid);
    const skillId = Number(ctx.db.prepare("INSERT INTO skills (name, category_id) VALUES ('Python', ?)").run(catId).lastInsertRowid);
    const assessId = Number(ctx.db.prepare("INSERT INTO assessments (title, skill_id, pass_mark, created_at) VALUES ('Py', ?, 60, ?)").run(skillId, now).lastInsertRowid);

    const correct = [];
    for (let i = 0; i < 5; i++) {
      const qid = Number(ctx.db.prepare("INSERT INTO questions (assessment_id, text, sort_order) VALUES (?, ?, ?)").run(assessId, `Q${i}`, i).lastInsertRowid);
      const cid = Number(ctx.db.prepare("INSERT INTO choices (question_id, text, is_correct) VALUES (?, 'right', 1)").run(qid).lastInsertRowid);
      ctx.db.prepare("INSERT INTO choices (question_id, text, is_correct) VALUES (?, 'wrong', 0)").run(qid);
      correct.push([qid, cid]);
    }

    const gc = ctx.createClient();
    await gc.post("/api/auth/login/", { email: grad.email, password: PW });
    const start = await gc.post(`/api/assessments/${assessId}/start/`, {});
    assert.equal(start.status, 201);

    const take = await gc.get(`/api/assessments/attempt/${start.json.attempt_id}/`);
    assert.ok(!take.text.includes("is_correct"));

    const answers = Object.fromEntries(correct.map(([q, c]) => [String(q), c]));
    await gc.post(`/api/assessments/attempt/${start.json.attempt_id}/`, { answers });

    const gs = ctx.db.prepare("SELECT * FROM graduate_skills WHERE profile_id = ? AND skill_id = ?").get(gradProfileId, skillId);
    assert.equal(gs.verified_by_assessment, 1);
    assert.equal(gs.level, 4);

    const blockedRetake = await gc.post(`/api/assessments/${assessId}/start/`, {});
    assert.equal(blockedRetake.status, 400);
  });

  it("handles recruitment workflow, hire tracking, and admin controls", async () => {
    const gc = ctx.createClient();
    await gc.post("/api/auth/login/", { email: grad.email, password: PW });
    assert.equal((await gc.get("/api/opportunities/manage/new/")).status, 403);

    const r1 = await gc.post(`/api/opportunities/${oppId}/apply/`, { cover_letter: "Hi", share_cv: true });
    assert.equal(r1.status, 201);
    assert.equal((await gc.post(`/api/opportunities/${oppId}/apply/`, {})).status, 409);

    const app = ctx.db.prepare("SELECT * FROM applications").get();
    const ec = ctx.createClient();
    await ec.post("/api/auth/login/", { email: emp.email, password: PW });
    assert.equal((await ec.get("/api/admin/overview/")).status, 403);

    await ec.post(`/api/opportunities/manage/application/${app.id}/`, { action: "status", status: "hired", note: "Welcome" });
    assert.ok(ctx.db.prepare("SELECT 1 FROM employment_records WHERE user_id = ? AND source = 'platform'").get(grad.id));

    const ac = ctx.createClient();
    await ac.post("/api/auth/login/", { email: admin.email, password: PW });
    ctx.db.prepare("UPDATE opportunities SET title = '=HYPERLINK(\"x\")' WHERE id = ?").run(oppId);
    const csv = await ac.get("/api/admin/export/opportunities/");
    assert.match(csv.text, /'=HYPERLINK/);
  });
});
