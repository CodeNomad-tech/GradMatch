import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { openDatabase } from "../db.js";
import { fieldRelevance, loadProfileMatchContext, matchProfileToOpportunity } from "../matching.js";
import { hashPassword } from "../security.js";

describe("Matching Engine", () => {
  let db;
  let profile;
  let org;
  let skills;

  beforeEach(() => {
    db = openDatabase(":memory:");
    const now = new Date().toISOString();
    const techId = Number(db.prepare("INSERT INTO skill_categories (name, kind) VALUES ('Programming', 'technical')").run().lastInsertRowid);
    const softId = Number(db.prepare("INSERT INTO skill_categories (name, kind) VALUES ('Soft', 'professional')").run().lastInsertRowid);

    skills = {};
    for (const n of ["Java", "Python", "SQL", "JavaScript", "React", "Node.js"]) {
      skills[n] = Number(db.prepare("INSERT INTO skills (name, category_id) VALUES (?, ?)").run(n, techId).lastInsertRowid);
    }
    skills.Teamwork = Number(db.prepare("INSERT INTO skills (name, category_id) VALUES ('Teamwork', ?)").run(softId).lastInsertRowid);

    const empId = Number(db.prepare("INSERT INTO users (email, password_hash, role, date_joined) VALUES ('emp@x.test', ?, 'employer', ?)").run(hashPassword("Pass#word123"), now).lastInsertRowid);
    const orgId = Number(db.prepare("INSERT INTO organization_profiles (user_id, name, kind, is_verified, created_at) VALUES (?, 'Org', 'employer', 1, ?)").run(empId, now).lastInsertRowid);
    org = db.prepare("SELECT * FROM organization_profiles WHERE id = ?").get(orgId);

    const gradId = Number(db.prepare("INSERT INTO users (email, password_hash, role, date_joined) VALUES ('grad@x.test', ?, 'graduate', ?)").run(hashPassword("Pass#word123"), now).lastInsertRowid);
    const profId = Number(db.prepare("INSERT INTO graduate_profiles (user_id, highest_qualification, field_of_study, updated_at) VALUES (?, 3, 'Software Engineering', ?)").run(gradId, now).lastInsertRowid);
    profile = db.prepare("SELECT * FROM graduate_profiles WHERE id = ?").get(profId);

    for (const n of ["Java", "Python", "SQL"]) {
      db.prepare("INSERT INTO graduate_skills (profile_id, skill_id, level) VALUES (?, ?, 3)").run(profile.id, skills[n]);
    }
  });

  afterEach(() => {
    db.close();
  });

  const makeOpp = (oppSkills, extra = {}) => {
    const now = new Date().toISOString();
    const deadline = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
    const id = Number(
      db
        .prepare(
          "INSERT INTO opportunities (organization_id, title, description, deadline, min_qualification, min_experience_years, required_certifications, created_at, updated_at) VALUES (?, 'Dev', 'x', ?, ?, ?, ?, ?, ?)"
        )
        .run(org.id, deadline, extra.min_qualification ?? 0, extra.min_experience_years ?? 0, extra.required_certifications ?? "", now, now)
        .lastInsertRowid
    );
    for (const [name, imp, w] of oppSkills) {
      db.prepare("INSERT INTO opportunity_skills (opportunity_id, skill_id, importance, weight) VALUES (?, ?, ?, ?)").run(id, skills[name], imp, w);
    }
    return db.prepare("SELECT * FROM opportunities WHERE id = ?").get(id);
  };

  it("identifies missing skills from the scope example", () => {
    const o = makeOpp([["JavaScript", "required", 2], ["React", "required", 2], ["Node.js", "required", 2], ["SQL", "required", 2]]);
    const r = matchProfileToOpportunity(db, loadProfileMatchContext(db, profile), o);
    assert.deepEqual(new Set(r.missing.map((m) => m.name)), new Set(["JavaScript", "React", "Node.js"]));
    assert.deepEqual(new Set(r.matched.map((m) => m.name)), new Set(["SQL"]));
    assert.ok(r.score > 0 && r.score < 100);
    assert.ok(r.reasons.length && r.concerns.length);
  });

  it("scores 100 on full verified match", () => {
    const o = makeOpp([["Java", "required", 2], ["Python", "required", 2]], { min_qualification: 3 });
    db.prepare("UPDATE graduate_skills SET verified_by_assessment = 1, assessment_score = 90 WHERE profile_id = ?").run(profile.id);
    const r = matchProfileToOpportunity(db, loadProfileMatchContext(db, profile), o);
    assert.equal(r.score, 100);
  });

  it("awards higher credit to assessment-verified skills than self-declared", () => {
    const o = makeOpp([["Java", "required", 2]]);
    const before = matchProfileToOpportunity(db, loadProfileMatchContext(db, profile), o).score;
    db.prepare("UPDATE graduate_skills SET verified_by_assessment = 1, assessment_score = 80 WHERE profile_id = ? AND skill_id = ?").run(profile.id, skills.Java);
    const after = matchProfileToOpportunity(db, loadProfileMatchContext(db, profile), o).score;
    assert.ok(after > before);
  });

  it("ranks required missing skills before preferred and skips unspecified factors", () => {
    const o = makeOpp([["React", "preferred", 1], ["JavaScript", "required", 3]]);
    const r = matchProfileToOpportunity(db, loadProfileMatchContext(db, profile), o);
    assert.equal(r.missing[0].name, "JavaScript");
    assert.equal(r.missing[0].priority, "High");
    assert.equal(r.missing[1].priority, "Low");
    const keys = new Set(r.components.map((c) => c.key));
    assert.ok(!keys.has("experience") && !keys.has("certifications") && !keys.has("professional"));
  });

  it("applies required-skills adjustment and field relevance", () => {
    const o = makeOpp([["JavaScript", "required", 2], ["Teamwork", "preferred", 1]], { min_qualification: 3 });
    const r = matchProfileToOpportunity(db, loadProfileMatchContext(db, profile), o);
    assert.equal(r.adjustment, 0.5);
    assert.ok(r.score <= Math.floor(r.base_score / 2) + 1);

    assert.equal(fieldRelevance("Computer Science", ["Computer Science"]), 1.0);
    assert.equal(fieldRelevance("Software Engineering", ["Computer Engineering"]), 0.7);
    assert.equal(fieldRelevance("Nursing", ["Accounting"]), 0.0);
    assert.equal(fieldRelevance("Nursing", []), null);
  });
});
