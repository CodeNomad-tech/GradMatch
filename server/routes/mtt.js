import express from "express";
import { DEFAULT_WEIGHTS, OPPORTUNITY_KINDS } from "../constants.js";
import { withTransaction } from "../db.js";
import {
  aggregateMissingSkills,
  gapAgainstCareerPath,
  loadProfileMatchContext,
  matchProfileToOpportunity,
  openOpportunities,
  recommendCareerPaths,
  recommendOpportunities,
  recommendTrainings,
} from "../matching.js";
import { paginate, requireRole, requireSeeker } from "../middleware.js";
import { isPlatformAdmin, isSeeker } from "../permissions.js";
import { audit } from "../security.js";
import { serializeEmploymentRecord, serializeOpportunityCard, serializeTraining } from "../serializers.js";

export function mttRouter(db) {
  const router = express.Router();
  const requireInstitutionOrAdmin = requireRole("institution", "admin");

  const getSkillsForTraining = (tid) =>
    db.prepare("SELECT s.id, s.name FROM skills s JOIN training_skills ts ON ts.skill_id = s.id WHERE ts.training_id = ?").all(tid);

  // ---------------- Matching ----------------

  router.get("/matching/recommendations/", requireSeeker, (req, res) => {
    const profile = db.prepare("SELECT * FROM graduate_profiles WHERE user_id = ?").get(req.user.id);
    const kind = String(req.query.kind || "");
    const validKinds = new Set(OPPORTUNITY_KINDS.map((k) => k.value));
    const kinds = validKinds.has(kind) ? [kind] : null;
    const results = recommendOpportunities(db, profile, { limit: 20, kinds });

    const checks = [
      Boolean(profile.headline),
      Boolean(profile.bio),
      Boolean(profile.province),
      Number(profile.highest_qualification) > 0,
      Boolean(profile.field_of_study),
      db.prepare("SELECT 1 FROM educations WHERE profile_id = ?").get(profile.id) !== undefined,
      db.prepare("SELECT COUNT(*) AS c FROM graduate_skills WHERE profile_id = ?").get(profile.id).c >= 3,
      db.prepare("SELECT 1 FROM experiences WHERE profile_id = ?").get(profile.id) !== undefined,
      Boolean(profile.career_interests),
      Boolean(profile.cv_file) || db.prepare("SELECT 1 FROM graduate_skills WHERE profile_id = ?").get(profile.id) !== undefined,
    ];
    const completeness = Math.floor((checks.filter(Boolean).length / checks.length) * 100);

    res.json({
      results: results.map(({ opp, match }) => serializeOpportunityCard(opp, match)),
      kind,
      completeness,
      weights: DEFAULT_WEIGHTS,
    });
  });

  router.get("/matching/skills-gap/", requireSeeker, (req, res) => {
    const profile = db.prepare("SELECT * FROM graduate_profiles WHERE user_id = ?").get(req.user.id);
    const ctx = loadProfileMatchContext(db, profile);
    const openOpps = openOpportunities(db);
    let targetType = null;
    let target = null;
    let result = null;

    const oppId = req.query.opportunity;
    const pathId = req.query.path;
    if (oppId && /^\d+$/.test(String(oppId))) {
      const opp = openOpps.find((o) => o.id === Number(oppId));
      if (!opp) return res.status(404).json({ detail: "Not found." });
      targetType = "opportunity";
      target = { id: opp.id, title: opp.title };
      result = matchProfileToOpportunity(db, ctx, opp);
    } else if (pathId && /^\d+$/.test(String(pathId))) {
      const cp = db.prepare("SELECT * FROM career_paths WHERE id = ?").get(Number(pathId));
      if (!cp) return res.status(404).json({ detail: "Not found." });
      targetType = "path";
      target = { id: cp.id, name: cp.name };
      result = gapAgainstCareerPath(db, ctx, cp.id);
    }

    const trainings = result ? recommendTrainings(db, result.missing) : [];
    const overview = !result ? aggregateMissingSkills(db, profile) : [];
    const overviewTrainings = overview.length ? recommendTrainings(db, overview.map((o) => o.skill)) : [];

    res.json({
      target_type: targetType,
      target,
      result,
      trainings: trainings.map(({ t, allSkills, covered }) => serializeTraining(t, allSkills, covered)),
      overview,
      overview_trainings: overviewTrainings.map(({ t, allSkills, covered }) => serializeTraining(t, allSkills, covered)),
      opp_choices: [...openOpps]
        .sort((a, b) => a.title.localeCompare(b.title))
        .slice(0, 200)
        .map((o) => ({ id: o.id, title: o.title, organization_name: o.org_name })),
      path_choices: db.prepare("SELECT id, name FROM career_paths ORDER BY name").all(),
    });
  });

  router.get("/matching/career-paths/", requireSeeker, (req, res) => {
    const profile = db.prepare("SELECT * FROM graduate_profiles WHERE user_id = ?").get(req.user.id);
    const recs = recommendCareerPaths(db, profile, 20);
    res.json({
      recs: recs.map(({ cp, result }) => ({
        career_path: {
          id: cp.id,
          name: cp.name,
          sector: cp.sector_name || "",
          description: cp.description,
          typical_roles: cp.typical_roles,
        },
        result,
      })),
    });
  });

  router.get("/matching/how-it-works/", (req, res) => {
    res.json({ weights: DEFAULT_WEIGHTS });
  });

  // ---------------- Training ----------------

  const visibleTrainings = () =>
    db
      .prepare(
        `SELECT t.*, op.name AS inst_name
         FROM training_opportunities t
         LEFT JOIN organization_profiles op ON op.id = t.institution_id
         WHERE t.is_active = 1 AND (t.institution_id IS NULL OR op.is_verified = 1)
         ORDER BY t.title`
      )
      .all();

  router.get("/training/", (req, res) => {
    let items = visibleTrainings();
    const q = String(req.query.q || "").trim().toLowerCase();
    const skillId = req.query.skill && /^\d+$/.test(String(req.query.skill)) ? Number(req.query.skill) : null;

    if (q) {
      items = items.filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          t.provider_name.toLowerCase().includes(q) ||
          (t.inst_name || "").toLowerCase().includes(q)
      );
    }
    if (skillId) {
      items = items.filter((t) =>
        Boolean(db.prepare("SELECT 1 FROM training_skills WHERE training_id = ? AND skill_id = ?").get(t.id, skillId))
      );
    }

    const { items: pageItems, pagination } = paginate(items, req.query.page, 12);
    res.json({
      results: pageItems.map((t) => serializeTraining(t, getSkillsForTraining(t.id))),
      pagination,
    });
  });

  router.get("/training/manage/", requireInstitutionOrAdmin, (req, res) => {
    const org = db.prepare("SELECT * FROM organization_profiles WHERE user_id = ?").get(req.user.id);
    const items =
      isPlatformAdmin(req.user) && !org
        ? db
            .prepare(
              `SELECT t.*, op.name AS inst_name FROM training_opportunities t LEFT JOIN organization_profiles op ON op.id = t.institution_id ORDER BY t.title`
            )
            .all()
        : db
            .prepare(
              `SELECT t.*, op.name AS inst_name FROM training_opportunities t LEFT JOIN organization_profiles op ON op.id = t.institution_id WHERE t.institution_id = ? ORDER BY t.title`
            )
            .all(org.id);

    res.json({
      items: items.map((t) => serializeTraining(t, getSkillsForTraining(t.id))),
      org_verified: org ? Boolean(org.is_verified) : true,
    });
  });

  function handleTrainingEdit(req, res) {
    const org = db.prepare("SELECT * FROM organization_profiles WHERE user_id = ?").get(req.user.id);
    const isAdmin = isPlatformAdmin(req.user) && !org;
    const pk = req.params.pk ? Number(req.params.pk) : null;
    const t = pk
      ? isAdmin
        ? db
            .prepare("SELECT t.*, op.name AS inst_name FROM training_opportunities t LEFT JOIN organization_profiles op ON op.id = t.institution_id WHERE t.id = ?")
            .get(pk)
        : db
            .prepare("SELECT t.*, op.name AS inst_name FROM training_opportunities t LEFT JOIN organization_profiles op ON op.id = t.institution_id WHERE t.id = ? AND t.institution_id = ?")
            .get(pk, org.id)
      : null;
    if (pk && !t) return res.status(404).json({ detail: "Not found." });

    if (req.method === "GET") {
      return res.json({
        training: t ? serializeTraining(t, getSkillsForTraining(t.id)) : null,
        admin_mode: isAdmin,
      });
    }
    if (req.method === "POST") {
      const b = req.body || {};
      const errors = {};
      if (!String(b.title || "").trim()) errors.title = ["This field is required."];
      if (isAdmin && !String(b.provider_name || "").trim()) errors.provider_name = ["This field is required."];
      const url = String(b.url || "").trim();
      if (url && !/^https?:\/\//i.test(url)) errors.url = ["Only http(s) links are allowed."];
      const skills = Array.isArray(b.skills) ? b.skills.map(Number).filter(Boolean) : [];
      if (!skills.length) errors.skills = ["Select at least one skill."];
      if (Object.keys(errors).length) return res.status(400).json({ errors });

      const id = withTransaction(db, () => {
        let tid = t?.id;
        const instId = isAdmin ? (t?.institution_id || null) : org.id;
        const providerName = isAdmin ? String(b.provider_name).trim() : org.name;
        const isActive = b.is_active === false ? 0 : 1;
        if (t) {
          db.prepare(
            `UPDATE training_opportunities SET provider_name = ?, title = ?, kind = ?, mode = ?, province = ?, description = ?, duration = ?, cost = ?, url = ?, is_active = ? WHERE id = ?`
          ).run(
            providerName, b.title.trim(), b.kind || "course", b.mode || "blended", b.province || "lusaka",
            b.description || "", b.duration || "", b.cost || "", url, isActive, t.id
          );
        } else {
          const info = db
            .prepare(
              `INSERT INTO training_opportunities (institution_id, provider_name, title, kind, mode, province, description, duration, cost, url, is_active, created_by_id, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .run(
              instId, providerName, b.title.trim(), b.kind || "course", b.mode || "blended", b.province || "lusaka",
              b.description || "", b.duration || "", b.cost || "", url, isActive, req.user.id, new Date().toISOString()
            );
          tid = Number(info.lastInsertRowid);
        }
        db.prepare("DELETE FROM training_skills WHERE training_id = ?").run(tid);
        for (const sid of skills) {
          db.prepare("INSERT OR IGNORE INTO training_skills (training_id, skill_id) VALUES (?, ?)").run(tid, sid);
        }
        return tid;
      });

      audit(db, req, "training_saved", `training=${id}`);
      return res.json({ detail: "Training opportunity saved.", id });
    }
    return res.status(405).json({ detail: "Method not allowed." });
  }

  router.all("/training/manage/new/", requireInstitutionOrAdmin, handleTrainingEdit);
  router.all("/training/manage/:pk/edit/", requireInstitutionOrAdmin, handleTrainingEdit);

  router.get("/training/career-path/:pk/", (req, res) => {
    const cp = db
      .prepare("SELECT cp.*, s.name AS sector_name FROM career_paths cp LEFT JOIN sectors s ON s.id = cp.sector_id WHERE cp.id = ?")
      .get(Number(req.params.pk));
    if (!cp) return res.status(404).json({ detail: "Not found." });

    let result = null;
    if (req.user && isSeeker(req.user)) {
      const prof = db.prepare("SELECT * FROM graduate_profiles WHERE user_id = ?").get(req.user.id);
      result = gapAgainstCareerPath(db, loadProfileMatchContext(db, prof), cp.id);
    }

    const reqs = db
      .prepare("SELECT cps.*, s.name AS skill_name FROM career_path_skills cps JOIN skills s ON s.id = cps.skill_id WHERE cps.career_path_id = ?")
      .all(cp.id)
      .map((r) => ({
        id: r.id,
        skill_id: r.skill_id,
        skill_name: r.skill_name,
        importance: r.importance,
        importance_display: r.importance === "required" ? "Core" : "Useful",
      }));

    const reqSkillIds = new Set(reqs.map((r) => r.skill_id));
    const trainings = visibleTrainings()
      .filter((t) => getSkillsForTraining(t.id).some((s) => reqSkillIds.has(s.id)))
      .slice(0, 6)
      .map((t) => serializeTraining(t, getSkillsForTraining(t.id)));

    res.json({
      career_path: {
        id: cp.id,
        name: cp.name,
        sector: cp.sector_name || "",
        description: cp.description,
        typical_roles: cp.typical_roles,
      },
      reqs,
      result,
      trainings,
    });
  });

  router.get("/training/:pk/", (req, res) => {
    const t = visibleTrainings().find((row) => row.id === Number(req.params.pk));
    if (!t) return res.status(404).json({ detail: "Not found." });
    res.json({ training: serializeTraining(t, getSkillsForTraining(t.id)) });
  });

  // ---------------- Tracking ----------------

  router.get("/tracking/", requireSeeker, (req, res) => {
    const records = db
      .prepare(
        `SELECT er.*, s.name AS sector_name, u.first_name, u.last_name, u.email
         FROM employment_records er
         LEFT JOIN sectors s ON s.id = er.sector_id
         JOIN users u ON u.id = er.user_id
         WHERE er.user_id = ?
         ORDER BY er.start_date DESC`
      )
      .all(req.user.id)
      .map((r) => serializeEmploymentRecord({ ...r, user_name: `${r.first_name} ${r.last_name}`.trim() || r.email }));
    res.json({ records });
  });

  function handleTrackingEdit(req, res) {
    const pk = req.params.pk ? Number(req.params.pk) : null;
    const rec = pk
      ? db
          .prepare(
            `SELECT er.*, s.name AS sector_name, u.first_name, u.last_name, u.email
             FROM employment_records er
             LEFT JOIN sectors s ON s.id = er.sector_id
             JOIN users u ON u.id = er.user_id
             WHERE er.id = ? AND er.user_id = ?`
          )
          .get(pk, req.user.id)
      : null;
    if (pk && !rec) return res.status(404).json({ detail: "Not found." });
    if (rec && rec.verified) {
      return res.status(403).json({ detail: "Verified records can only be changed through a correction request." });
    }
    if (req.method === "GET") {
      return res.json({
        record: rec ? serializeEmploymentRecord({ ...rec, user_name: `${rec.first_name} ${rec.last_name}`.trim() || rec.email }) : null,
      });
    }
    if (req.method === "POST") {
      const b = req.body || {};
      const errors = {};
      if (!b.start_date) errors.start_date = ["This field is required."];
      if (b.end_date && b.start_date && b.end_date < b.start_date) errors.end_date = ["End date cannot be before start date."];
      if (b.status !== "seeking" && !String(b.organisation || "").trim()) errors.organisation = ["Please enter the organisation."];
      if (Object.keys(errors).length) return res.status(400).json({ errors });

      let id = rec?.id;
      if (rec) {
        db.prepare("UPDATE employment_records SET status = ?, organisation = ?, job_title = ?, sector_id = ?, start_date = ?, end_date = ? WHERE id = ?").run(
          b.status, b.organisation || "", b.job_title || "", b.sector ? Number(b.sector) : null, b.start_date, b.end_date || null, rec.id
        );
      } else {
        const info = db
          .prepare(
            "INSERT INTO employment_records (user_id, status, organisation, job_title, sector_id, start_date, end_date, source, recorded_by_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'graduate', ?, ?)"
          )
          .run(
            req.user.id, b.status, b.organisation || "", b.job_title || "", b.sector ? Number(b.sector) : null,
            b.start_date, b.end_date || null, req.user.id, new Date().toISOString()
          );
        id = Number(info.lastInsertRowid);
      }
      audit(db, req, "employment_updated", b.status);
      return res.json({
        detail: "Employment status saved. Thank you — this helps track graduate outcomes in Zambia.",
        id,
      });
    }
    return res.status(405).json({ detail: "Method not allowed." });
  }

  router.all("/tracking/add/", requireSeeker, handleTrackingEdit);
  router.all("/tracking/:pk/edit/", requireSeeker, handleTrackingEdit);

  router.post("/tracking/:pk/delete/", requireSeeker, (req, res) => {
    const rec = db
      .prepare("SELECT id FROM employment_records WHERE id = ? AND user_id = ? AND verified = 0")
      .get(Number(req.params.pk), req.user.id);
    if (!rec) return res.status(404).json({ detail: "Not found." });
    db.prepare("DELETE FROM employment_records WHERE id = ?").run(rec.id);
    res.json({ detail: "Record removed." });
  });

  return router;
}
