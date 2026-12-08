import express from "express";
import {
  ALL_OPPORTUNITY_STATUSES,
  APPLICATION_STATUSES,
  EMPLOYER_STATUSES,
  OPPORTUNITY_KINDS,
  PROVINCES,
  QUALIFICATIONS,
  REPORT_REASONS,
  labelFor,
} from "../constants.js";
import { withTransaction } from "../db.js";
import { loadProfileMatchContext, matchProfileToOpportunity, openOpportunities, opportunityRequirementsMap } from "../matching.js";
import { paginate, requireAuth, requirePublisher, requireSeeker } from "../middleware.js";
import { canDownloadCv, isPlatformAdmin, isSeeker } from "../permissions.js";
import { audit, localTodayIso, notify } from "../security.js";
import { fullName, serializeOpportunityCard, serializeOpportunityDetail, serializeProfile } from "../serializers.js";

export function opportunitiesRouter(db) {
  const router = express.Router();

  const myOrg = (userId) => db.prepare("SELECT * FROM organization_profiles WHERE user_id = ?").get(userId);

  router.get("/opportunities/", (req, res) => {
    let items = openOpportunities(db);
    const q = String(req.query.q || "").trim().toLowerCase();
    const kind = String(req.query.kind || "");
    const province = String(req.query.province || "");
    const sector = req.query.sector ? Number(req.query.sector) : null;
    let sort = String(req.query.sort || "");

    const reqMap = opportunityRequirementsMap(db, items.map((o) => o.id));
    if (q) {
      items = items.filter((o) => {
        const reqNames = (reqMap.get(o.id) || []).map((r) => r.skill_name.toLowerCase());
        return (
          o.title.toLowerCase().includes(q) ||
          o.description.toLowerCase().includes(q) ||
          o.org_name.toLowerCase().includes(q) ||
          reqNames.some((n) => n.includes(q))
        );
      });
    }
    if (kind) items = items.filter((o) => o.kind === kind);
    if (province) items = items.filter((o) => o.province === province);
    if (sector) items = items.filter((o) => o.sector_id === sector);

    items = items.slice(0, 300);
    const prof = req.user && isSeeker(req.user)
      ? db.prepare("SELECT * FROM graduate_profiles WHERE user_id = ?").get(req.user.id)
      : null;

    const matches = new Map();
    if (prof) {
      const ctx = loadProfileMatchContext(db, prof);
      for (const o of items) {
        matches.set(o.id, matchProfileToOpportunity(db, ctx, o, reqMap.get(o.id) || []));
      }
      if (!sort) sort = "match";
    } else if (!sort) {
      sort = "new";
    }

    if (sort === "match" && prof) {
      items.sort((a, b) => matches.get(b.id).score - matches.get(a.id).score);
    } else if (sort === "deadline") {
      items.sort((a, b) => a.deadline.localeCompare(b.deadline));
    }

    const { items: pageItems, pagination } = paginate(items, req.query.page, 12);
    res.json({
      results: pageItems.map((o) => serializeOpportunityCard(o, matches.get(o.id) || null)),
      pagination,
      sort,
    });
  });

  // Fixed routes before :pk
  router.get("/opportunities/my-applications/", requireSeeker, (req, res) => {
    const apps = db
      .prepare(
        `SELECT a.*, o.title AS opp_title, o.kind AS opp_kind, op.name AS org_name
         FROM applications a
         JOIN opportunities o ON o.id = a.opportunity_id
         JOIN organization_profiles op ON op.id = o.organization_id
         WHERE a.applicant_id = ?
         ORDER BY a.created_at DESC`
      )
      .all(req.user.id)
      .map((a) => ({
        id: a.id,
        opportunity: {
          id: a.opportunity_id,
          title: a.opp_title,
          kind_display: labelFor(OPPORTUNITY_KINDS, a.opp_kind, a.opp_kind),
          organization_name: a.org_name,
        },
        status: a.status,
        status_display: labelFor(APPLICATION_STATUSES, a.status, a.status),
        match_score: a.match_score,
        created_at: a.created_at,
        history: db
          .prepare("SELECT * FROM application_status_history WHERE application_id = ? ORDER BY changed_at ASC")
          .all(a.id)
          .map((h) => ({
            id: h.id,
            status: h.status,
            status_display: labelFor(APPLICATION_STATUSES, h.status, h.status),
            note: h.note,
            changed_at: h.changed_at,
          })),
      }));
    res.json({ apps });
  });

  router.post("/opportunities/applications/:pk/withdraw/", requireSeeker, (req, res) => {
    const app = db
      .prepare(
        `SELECT a.*, o.title AS opp_title, op.user_id AS org_user_id
         FROM applications a
         JOIN opportunities o ON o.id = a.opportunity_id
         JOIN organization_profiles op ON op.id = o.organization_id
         WHERE a.id = ? AND a.applicant_id = ?`
      )
      .get(Number(req.params.pk), req.user.id);
    if (!app) return res.status(404).json({ detail: "Not found." });
    if (app.status === "hired" || app.status === "withdrawn") {
      return res.status(400).json({ detail: "This application cannot be withdrawn." });
    }
    const now = new Date().toISOString();
    withTransaction(db, () => {
      db.prepare("UPDATE applications SET status = 'withdrawn', updated_at = ? WHERE id = ?").run(now, app.id);
      db.prepare("INSERT INTO application_status_history (application_id, status, changed_by_id, note, changed_at) VALUES (?, 'withdrawn', ?, 'Withdrawn by applicant', ?)").run(
        app.id,
        req.user.id,
        now
      );
    });
    notify(db, app.org_user_id, `${fullName(req.user)} withdrew their application for ${app.opp_title}`);
    res.json({ detail: "Application withdrawn." });
  });

  router.get("/opportunities/manage/", requirePublisher, (req, res) => {
    const org = myOrg(req.user.id);
    const opps = db
      .prepare(
        `SELECT o.*,
                (SELECT COUNT(*) FROM applications a WHERE a.opportunity_id = o.id AND a.status != 'withdrawn') AS n_apps
         FROM opportunities o
         WHERE o.organization_id = ?
         ORDER BY o.created_at DESC`
      )
      .all(org.id)
      .map((o) => ({
        id: o.id,
        title: o.title,
        kind_display: labelFor(OPPORTUNITY_KINDS, o.kind, o.kind),
        status: o.status,
        status_display: labelFor(ALL_OPPORTUNITY_STATUSES, o.status, o.status),
        deadline: o.deadline,
        n_apps: o.n_apps,
      }));
    res.json({ org_verified: Boolean(org.is_verified), opps });
  });

  function handleManageEdit(req, res) {
    const org = myOrg(req.user.id);
    const pk = req.params.pk ? Number(req.params.pk) : null;
    const opp = pk
      ? db
          .prepare(
            `SELECT o.*, op.name AS org_name, op.is_verified AS org_verified, s.name AS sector_name
             FROM opportunities o
             JOIN organization_profiles op ON op.id = o.organization_id
             LEFT JOIN sectors s ON s.id = o.sector_id
             WHERE o.id = ? AND o.organization_id = ?`
          )
          .get(pk, org.id)
      : null;
    if (pk && !opp) return res.status(404).json({ detail: "Not found." });
    if (opp && opp.status === "removed") {
      return res.status(403).json({ detail: "This listing was removed by an administrator and cannot be edited." });
    }
    if (req.method === "GET") {
      if (!opp) return res.json({ org_verified: Boolean(org.is_verified), opp: null });
      const data = serializeOpportunityDetail(db, opp);
      data.sector = opp.sector_id || null;
      return res.json({ org_verified: Boolean(org.is_verified), opp: data });
    }
    if (req.method === "POST") {
      const b = req.body || {};
      const errors = {};
      if (!String(b.title || "").trim()) errors.title = ["This field is required."];
      if (!String(b.description || "").trim()) errors.description = ["This field is required."];
      if (!b.deadline) errors.deadline = ["This field is required."];
      const status = b.status === "removed" ? "open" : b.status || "open";
      if (b.deadline && status === "open" && b.deadline < localTodayIso()) {
        errors.deadline = ["The deadline must be today or later for an open opportunity."];
      }
      const minExp = Number(b.min_experience_years || 0);
      if (Number.isNaN(minExp) || minExp < 0 || minExp > 40) {
        errors.min_experience_years = ["Enter a value between 0 and 40."];
      }
      const reqsRaw = Array.isArray(b.requirements) ? b.requirements : [];
      if (reqsRaw.length > 25) return res.status(400).json({ detail: "At most 25 skill requirements are allowed." });
      const validSkills = new Set(db.prepare("SELECT id FROM skills").all().map((s) => s.id));
      const parsedReqs = [];
      const seen = new Set();
      for (const item of reqsRaw) {
        if (!item || !item.skill_id) continue;
        const sid = Number(item.skill_id);
        const w = Number(item.weight || 2);
        const imp = item.importance || "required";
        if (!validSkills.has(sid) || seen.has(sid) || !["required", "preferred"].includes(imp) || ![1, 2, 3].includes(w)) {
          return res.status(400).json({ detail: "Invalid skill requirement." });
        }
        seen.add(sid);
        parsedReqs.push([sid, imp, w]);
      }
      if (Object.keys(errors).length) return res.status(400).json({ errors });

      const now = new Date().toISOString();
      const oppId = withTransaction(db, () => {
        let id = opp?.id;
        if (opp) {
          db.prepare(
            `UPDATE opportunities
             SET title = ?, kind = ?, employment_type = ?, sector_id = ?, province = ?, town = ?, positions = ?,
                 deadline = ?, description = ?, responsibilities = ?, eligibility = ?, min_qualification = ?,
                 fields_of_study = ?, min_experience_years = ?, required_certifications = ?, salary_info = ?, status = ?, updated_at = ?
             WHERE id = ?`
          ).run(
            b.title.trim(), b.kind || "job", b.employment_type || "full_time", b.sector ? Number(b.sector) : null,
            b.province || "lusaka", b.town || "", Number(b.positions || 1), b.deadline, b.description.trim(),
            b.responsibilities || "", b.eligibility || "", Number(b.min_qualification || 0),
            b.fields_of_study || "", minExp, b.required_certifications || "", b.salary_info || "", status, now, opp.id
          );
        } else {
          const info = db
            .prepare(
              `INSERT INTO opportunities
               (organization_id, posted_by_id, title, kind, employment_type, sector_id, province, town, positions,
                deadline, description, responsibilities, eligibility, min_qualification, fields_of_study,
                min_experience_years, required_certifications, salary_info, status, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .run(
              org.id, req.user.id, b.title.trim(), b.kind || "job", b.employment_type || "full_time",
              b.sector ? Number(b.sector) : null, b.province || "lusaka", b.town || "", Number(b.positions || 1),
              b.deadline, b.description.trim(), b.responsibilities || "", b.eligibility || "",
              Number(b.min_qualification || 0), b.fields_of_study || "", minExp,
              b.required_certifications || "", b.salary_info || "", status, now, now
            );
          id = Number(info.lastInsertRowid);
        }
        db.prepare("DELETE FROM opportunity_skills WHERE opportunity_id = ?").run(id);
        for (const [sid, imp, w] of parsedReqs) {
          db.prepare("INSERT INTO opportunity_skills (opportunity_id, skill_id, importance, weight) VALUES (?, ?, ?, ?)").run(id, sid, imp, w);
        }
        return id;
      });

      audit(db, req, "opportunity_saved", `opp=${oppId}`);
      const msg = "Opportunity saved." + (org.is_verified ? "" : " It will be visible once your organisation is verified.");
      return res.json({ detail: msg, id: oppId });
    }
    return res.status(405).json({ detail: "Method not allowed." });
  }

  router.all("/opportunities/manage/new/", requirePublisher, handleManageEdit);
  router.all("/opportunities/manage/:pk/edit/", requirePublisher, handleManageEdit);

  router.get("/opportunities/manage/:pk/applicants/", requirePublisher, (req, res) => {
    const org = myOrg(req.user.id);
    const opp = db.prepare("SELECT * FROM opportunities WHERE id = ? AND organization_id = ?").get(Number(req.params.pk), org.id);
    if (!opp) return res.status(404).json({ detail: "Not found." });

    const status = String(req.query.status || "");
    const minScore = Math.max(0, Math.min(100, Number.parseInt(req.query.min || "0", 10) || 0));
    const sort = String(req.query.sort || "match");
    const orderSql = sort === "new" ? "a.created_at DESC" : sort === "old" ? "a.created_at ASC" : "a.match_score DESC";

    let rows = db
      .prepare(
        `SELECT a.*, u.first_name, u.last_name, u.email, gp.headline, gp.highest_qualification, gp.field_of_study
         FROM applications a
         JOIN users u ON u.id = a.applicant_id
         JOIN graduate_profiles gp ON gp.user_id = u.id
         WHERE a.opportunity_id = ? AND a.status != 'withdrawn' AND a.match_score >= ?
         ORDER BY ${orderSql}`
      )
      .all(opp.id, minScore);
    if (status) rows = rows.filter((r) => r.status === status);

    res.json({
      opp: { id: opp.id, title: opp.title },
      apps: rows.map((a) => ({
        id: a.id,
        applicant_name: fullName(a),
        headline: a.headline,
        qualification_display: labelFor(QUALIFICATIONS, a.highest_qualification, "No minimum"),
        field_of_study: a.field_of_study,
        match_score: a.match_score,
        status: a.status,
        status_display: labelFor(APPLICATION_STATUSES, a.status, a.status),
        created_at: a.created_at,
      })),
    });
  });

  router.all("/opportunities/manage/application/:pk/", requirePublisher, (req, res) => {
    const org = myOrg(req.user.id);
    const app = db
      .prepare(
        `SELECT a.*, o.title AS opp_title, o.kind AS opp_kind, o.sector_id AS opp_sector_id,
                o.min_qualification, o.fields_of_study, o.min_experience_years, o.required_certifications
         FROM applications a
         JOIN opportunities o ON o.id = a.opportunity_id
         WHERE a.id = ? AND o.organization_id = ?`
      )
      .get(Number(req.params.pk), org.id);
    if (!app) return res.status(404).json({ detail: "Not found." });
    if (app.status === "withdrawn") {
      return res.status(410).json({ detail: "This application was withdrawn by the applicant.", withdrawn: true, opportunity_id: app.opportunity_id });
    }

    const profile = db.prepare("SELECT * FROM graduate_profiles WHERE user_id = ?").get(app.applicant_id);
    if (req.method === "POST") {
      const b = req.body || {};
      if (b.action === "status") {
        const nextStatus = b.status;
        if (!EMPLOYER_STATUSES.some((s) => s.value === nextStatus)) {
          return res.status(400).json({ detail: "Invalid status." });
        }
        const note = String(b.note || "").slice(0, 300);
        if (nextStatus !== app.status) {
          const now = new Date().toISOString();
          const statusLabel = labelFor(APPLICATION_STATUSES, nextStatus, nextStatus);
          withTransaction(db, () => {
            db.prepare("UPDATE applications SET status = ?, updated_at = ? WHERE id = ?").run(nextStatus, now, app.id);
            db.prepare("INSERT INTO application_status_history (application_id, status, note, changed_by_id, changed_at) VALUES (?, ?, ?, ?, ?)").run(
              app.id, nextStatus, note, req.user.id, now
            );
            notify(
              db,
              app.applicant_id,
              `Your application for ${app.opp_title} is now: ${statusLabel}.` + (note ? ` Note: ${note}` : ""),
              "/opportunities/my-applications/"
            );
            if (nextStatus === "hired") {
              const existingRec = db
                .prepare("SELECT 1 FROM employment_records WHERE user_id = ? AND opportunity_id = ?")
                .get(app.applicant_id, app.opportunity_id);
              if (!existingRec) {
                const kindMap = { job: "employed", internship: "internship", apprenticeship: "apprenticeship" };
                db.prepare(
                  `INSERT INTO employment_records
                   (user_id, opportunity_id, status, organisation, job_title, sector_id, start_date, source, verified, recorded_by_id, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, 'platform', 1, ?, ?)`
                ).run(
                  app.applicant_id, app.opportunity_id, kindMap[app.opp_kind] || "employed",
                  org.name, app.opp_title, app.opp_sector_id, localTodayIso(), req.user.id, now
                );
              }
            }
          });
          audit(db, req, "application_status", `app=${app.id} -> ${nextStatus}`);
          return res.json({ detail: "Status updated and applicant notified." });
        }
        return res.json({ detail: "No status change." });
      }
      if (b.action === "notes") {
        db.prepare("UPDATE applications SET employer_notes = ?, updated_at = ? WHERE id = ?").run(
          String(b.employer_notes || "").slice(0, 2000),
          new Date().toISOString(),
          app.id
        );
        return res.json({ detail: "Notes saved." });
      }
      return res.status(400).json({ detail: "Unknown action." });
    }

    const oppObj = db.prepare("SELECT * FROM opportunities WHERE id = ?").get(app.opportunity_id);
    const match = matchProfileToOpportunity(db, loadProfileMatchContext(db, profile), oppObj);
    const history = db
      .prepare("SELECT * FROM application_status_history WHERE application_id = ? ORDER BY changed_at ASC")
      .all(app.id)
      .map((h) => ({
        id: h.id,
        status: h.status,
        status_display: labelFor(APPLICATION_STATUSES, h.status, h.status),
        note: h.note,
        changed_at: h.changed_at,
      }));

    res.json({
      app: {
        id: app.id,
        opportunity_id: app.opportunity_id,
        opportunity_title: app.opp_title,
        status: app.status,
        status_display: labelFor(APPLICATION_STATUSES, app.status, app.status),
        cover_letter: app.cover_letter,
        employer_notes: app.employer_notes,
        created_at: app.created_at,
        history,
      },
      profile: serializeProfile(db, profile),
      match,
      can_cv: canDownloadCv(db, req.user, profile),
    });
  });

  router.get("/opportunities/candidates/", requirePublisher, (req, res) => {
    const org = myOrg(req.user.id);
    if (!org.is_verified) {
      return res.status(403).json({ detail: "Candidate search is available once your organisation is verified.", verified: false });
    }
    const opps = db.prepare("SELECT id, title FROM opportunities WHERE organization_id = ? AND status = 'open'").all(org.id);
    let opp = null;
    if (req.query.opp) {
      opp = db.prepare("SELECT * FROM opportunities WHERE id = ? AND organization_id = ?").get(Number(req.query.opp), org.id);
      if (!opp) return res.status(404).json({ detail: "Not found." });
    }
    const q = String(req.query.q || "").trim().toLowerCase();
    let profiles = db
      .prepare(
        `SELECT gp.*, u.first_name, u.last_name, u.email
         FROM graduate_profiles gp
         JOIN users u ON u.id = gp.user_id
         WHERE gp.visibility = 'employers' AND u.is_active = 1`
      )
      .all();

    const rows = [];
    for (const p of profiles) {
      const skills = db
        .prepare("SELECT gs.id, s.name, gs.verified_by_assessment FROM graduate_skills gs JOIN skills s ON s.id = gs.skill_id WHERE gs.profile_id = ?")
        .all(p.id);
      if (q) {
        const matchQ =
          (p.field_of_study || "").toLowerCase().includes(q) ||
          (p.headline || "").toLowerCase().includes(q) ||
          skills.some((s) => s.name.toLowerCase().includes(q));
        if (!matchQ) continue;
      }
      const match = opp ? matchProfileToOpportunity(db, loadProfileMatchContext(db, p), opp) : null;
      rows.push({
        profile: {
          id: p.id,
          full_name: fullName(p),
          headline: p.headline,
          field_of_study: p.field_of_study,
          highest_qualification_display: labelFor(QUALIFICATIONS, p.highest_qualification, "No minimum"),
          province_display: p.province ? labelFor(PROVINCES, p.province, p.province) : "",
          skills: skills.slice(0, 6).map((s) => ({ id: s.id, name: s.name, verified: Boolean(s.verified_by_assessment) })),
        },
        match,
      });
    }
    if (opp) rows.sort((a, b) => b.match.score - a.match.score);
    res.json({ opps, rows: rows.slice(0, 60) });
  });

  // Dynamic :pk routes
  router.get("/opportunities/:pk/", (req, res) => {
    const opp = db
      .prepare(
        `SELECT o.*, op.name AS org_name, op.is_verified AS org_verified, op.user_id AS org_user_id, s.name AS sector_name
         FROM opportunities o
         JOIN organization_profiles op ON op.id = o.organization_id
         LEFT JOIN sectors s ON s.id = o.sector_id
         WHERE o.id = ?`
      )
      .get(Number(req.params.pk));
    if (!opp) return res.status(404).json({ detail: "Not found." });

    const today = localTodayIso();
    const isAccepting = opp.status === "open" && opp.deadline >= today && Boolean(opp.org_verified);
    const viewerOrg = req.user ? myOrg(req.user.id) : null;
    const isOwner = Boolean(viewerOrg && opp.organization_id === viewerOrg.id);
    const hasApplied = Boolean(
      req.user && db.prepare("SELECT 1 FROM applications WHERE opportunity_id = ? AND applicant_id = ?").get(opp.id, req.user.id)
    );
    if (!(isAccepting || isOwner || isPlatformAdmin(req.user) || hasApplied)) {
      return res.status(404).json({ detail: "This opportunity is no longer available." });
    }

    let match = null;
    let application = null;
    let defaultShareCv = true;
    if (req.user && isSeeker(req.user)) {
      const prof = db.prepare("SELECT * FROM graduate_profiles WHERE user_id = ?").get(req.user.id);
      match = matchProfileToOpportunity(db, loadProfileMatchContext(db, prof), opp);
      defaultShareCv = Boolean(prof.share_cv_with_applied);
      const app = db.prepare("SELECT * FROM applications WHERE opportunity_id = ? AND applicant_id = ?").get(opp.id, req.user.id);
      if (app) {
        application = {
          id: app.id,
          status: app.status,
          status_display: labelFor(APPLICATION_STATUSES, app.status, app.status),
          created_at: app.created_at,
        };
      }
    }

    res.json({
      opp: serializeOpportunityDetail(db, opp),
      match,
      application,
      is_owner: isOwner,
      default_share_cv: defaultShareCv,
    });
  });

  router.post("/opportunities/:pk/apply/", requireSeeker, (req, res) => {
    const opp = db
      .prepare(
        `SELECT o.*, op.is_verified AS org_verified, op.user_id AS org_user_id
         FROM opportunities o
         JOIN organization_profiles op ON op.id = o.organization_id
         WHERE o.id = ?`
      )
      .get(Number(req.params.pk));
    if (!opp) return res.status(404).json({ detail: "Not found." });
    if (!(opp.status === "open" && opp.deadline >= localTodayIso() && opp.org_verified)) {
      return res.status(400).json({ detail: "This opportunity is no longer accepting applications." });
    }
    const existing = db.prepare("SELECT 1 FROM applications WHERE opportunity_id = ? AND applicant_id = ?").get(opp.id, req.user.id);
    if (existing) return res.status(409).json({ detail: "You have already applied for this opportunity." });

    const prof = db.prepare("SELECT * FROM graduate_profiles WHERE user_id = ?").get(req.user.id);
    const result = matchProfileToOpportunity(db, loadProfileMatchContext(db, prof), opp);
    const coverLetter = String(req.body?.cover_letter || "").slice(0, 3000);
    const shareCv = req.body?.share_cv === false ? 0 : 1;
    const now = new Date().toISOString();

    const appId = withTransaction(db, () => {
      const info = db
        .prepare(
          "INSERT INTO applications (opportunity_id, applicant_id, cover_letter, share_cv, match_score, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'submitted', ?, ?)"
        )
        .run(opp.id, req.user.id, coverLetter, shareCv, result.score, now, now);
      const id = Number(info.lastInsertRowid);
      db.prepare("INSERT INTO application_status_history (application_id, status, changed_by_id, note, changed_at) VALUES (?, 'submitted', ?, 'Application submitted', ?)").run(
        id, req.user.id, now
      );
      return id;
    });

    notify(
      db,
      opp.org_user_id,
      `New application from ${fullName(req.user)} for ${opp.title} (${result.score}% match)`,
      `/opportunities/manage/application/${appId}/`
    );
    audit(db, req, "application_submitted", `opp=${opp.id}`);
    res.status(201).json({
      detail: "Application submitted. You can track its status under My applications.",
      application: { id: appId, status: "submitted", status_display: "Submitted", created_at: now },
    });
  });

  router.post("/opportunities/:pk/report/", requireAuth, (req, res) => {
    const opp = db.prepare("SELECT * FROM opportunities WHERE id = ?").get(Number(req.params.pk));
    if (!opp) return res.status(404).json({ detail: "Not found." });
    const reason = req.body?.reason;
    if (!REPORT_REASONS.some((r) => r.value === reason)) {
      return res.status(400).json({ errors: { reason: ["Select a valid reason."] } });
    }
    db.prepare("INSERT INTO content_reports (reporter_id, opportunity_id, reason, details, created_at) VALUES (?, ?, ?, ?, ?)").run(
      req.user.id,
      opp.id,
      reason,
      String(req.body?.details || "").slice(0, 1000),
      new Date().toISOString()
    );
    audit(db, req, "content_reported", `opp=${opp.id} reason=${reason}`);
    res.status(201).json({ detail: "Thank you. An administrator will review this listing." });
  });

  return router;
}
