import express from "express";
import {
  ALL_OPPORTUNITY_STATUSES,
  APPLICATION_STATUSES,
  CORRECTION_STATUSES,
  EMPLOYMENT_RECORD_STATUSES,
  OPPORTUNITY_KINDS,
  ORG_KINDS,
  PROFILE_STATUSES,
  PROVINCES,
  REPORT_REASONS,
  REPORT_STATUSES,
  USER_ROLES,
  labelFor,
} from "../constants.js";
import { openOpportunities, recommendOpportunities } from "../matching.js";
import { paginate, requireAdmin, requireAuth } from "../middleware.js";
import { isPlatformAdmin, isPublisher, isSeeker } from "../permissions.js";
import { audit, localTodayIso, notify } from "../security.js";
import { fullName, serializeEmploymentRecord, serializeOpportunityCard } from "../serializers.js";
import { employmentSummary } from "../stats.js";

export function dashboardRouter(db) {
  const router = express.Router();

  router.get("/public/landing/", (req, res) => {
    const featured = openOpportunities(db).slice(0, 6);
    const stats = {
      opportunities: openOpportunities(db).length,
      employers: db.prepare("SELECT COUNT(*) AS c FROM organization_profiles WHERE is_verified = 1 AND kind != 'institution'").get().c,
      graduates: db.prepare("SELECT COUNT(*) AS c FROM users WHERE role IN ('student', 'graduate') AND is_active = 1").get().c,
      trainings: db.prepare("SELECT COUNT(*) AS c FROM training_opportunities WHERE is_active = 1").get().c,
    };
    res.json({ featured: featured.map((o) => serializeOpportunityCard(o)), stats });
  });

  router.get("/dashboard/", requireAuth, (req, res) => {
    const u = req.user;
    if (isPlatformAdmin(u)) return res.json({ kind: "admin" });

    if (isSeeker(u)) {
      const p = db.prepare("SELECT * FROM graduate_profiles WHERE user_id = ?").get(u.id);
      const recs = recommendOpportunities(db, p, { limit: 5 });
      const apps = db
        .prepare(
          `SELECT a.*, o.title AS opportunity_title, op.name AS organization_name
           FROM applications a
           JOIN opportunities o ON o.id = a.opportunity_id
           JOIN organization_profiles op ON op.id = o.organization_id
           WHERE a.applicant_id = ?
           ORDER BY a.created_at DESC
           LIMIT 5`
        )
        .all(u.id)
        .map((a) => ({
          id: a.id,
          opportunity_id: a.opportunity_id,
          opportunity_title: a.opportunity_title,
          organization_name: a.organization_name,
          status: a.status,
          status_display: labelFor(APPLICATION_STATUSES, a.status, a.status),
        }));
      const attempts = db
        .prepare(
          `SELECT att.id, a.title AS assessment_title, att.score, att.passed
           FROM attempts att
           JOIN assessments a ON a.id = att.assessment_id
           WHERE att.user_id = ? AND att.completed_at IS NOT NULL
           ORDER BY att.started_at DESC
           LIMIT 5`
        )
        .all(u.id)
        .map((t) => ({ ...t, passed: Boolean(t.passed) }));

      const totalApps = db.prepare("SELECT COUNT(*) AS c FROM applications WHERE applicant_id = ? AND status != 'withdrawn'").get(u.id).c;
      const activeApps = db
        .prepare("SELECT COUNT(*) AS c FROM applications WHERE applicant_id = ? AND status IN ('submitted', 'reviewing', 'shortlisted', 'interview', 'offered')")
        .get(u.id).c;
      const verifiedSkills = db
        .prepare("SELECT COUNT(*) AS c FROM graduate_skills WHERE profile_id = ? AND verified_by_assessment = 1")
        .get(p.id).c;
      const notifications = db
        .prepare("SELECT id, message, link FROM notifications WHERE user_id = ? AND is_read = 0 ORDER BY created_at DESC LIMIT 5")
        .all(u.id);
      const latestRecord = db.prepare("SELECT status FROM employment_records WHERE user_id = ? ORDER BY start_date DESC LIMIT 1").get(u.id);

      const checks = [
        Boolean(p.headline),
        Boolean(p.bio),
        Boolean(p.province),
        Number(p.highest_qualification) > 0,
        Boolean(p.field_of_study),
        db.prepare("SELECT 1 FROM educations WHERE profile_id = ?").get(p.id) !== undefined,
        db.prepare("SELECT COUNT(*) AS c FROM graduate_skills WHERE profile_id = ?").get(p.id).c >= 3,
        db.prepare("SELECT 1 FROM experiences WHERE profile_id = ?").get(p.id) !== undefined,
        Boolean(p.career_interests),
        Boolean(p.cv_file) || db.prepare("SELECT 1 FROM graduate_skills WHERE profile_id = ?").get(p.id) !== undefined,
      ];
      const completeness = Math.floor((checks.filter(Boolean).length / checks.length) * 100);

      return res.json({
        kind: "seeker",
        profile: {
          status_display: labelFor(PROFILE_STATUSES, p.status, p.status),
          field_of_study: p.field_of_study,
          completeness,
        },
        recs: recs.map(({ opp, match }) => serializeOpportunityCard(opp, match)),
        apps,
        attempts,
        app_counts: { total: totalApps, active: activeApps, verified_skills: verifiedSkills },
        notifications,
        latest_record: latestRecord ? { status_display: labelFor(EMPLOYMENT_RECORD_STATUSES, latestRecord.status, latestRecord.status) } : null,
      });
    }

    if (u.role === "institution") {
      const org = db.prepare("SELECT * FROM organization_profiles WHERE user_id = ?").get(u.id);
      const trainings = db.prepare("SELECT * FROM training_opportunities WHERE institution_id = ? ORDER BY title LIMIT 10").all(org.id).map((t) => ({
        id: t.id,
        title: t.title,
        kind_display: t.kind,
        skills: db.prepare("SELECT s.id, s.name FROM skills s JOIN training_skills ts ON ts.skill_id = s.id WHERE ts.training_id = ?").all(t.id),
      }));
      return res.json({
        kind: "institution",
        org: { id: org.id, name: org.name, is_verified: Boolean(org.is_verified) },
        trainings,
      });
    }

    if (isPublisher(u)) {
      const org = db.prepare("SELECT * FROM organization_profiles WHERE user_id = ?").get(u.id);
      const opps = db
        .prepare(
          `SELECT o.*, (SELECT COUNT(*) FROM applications a WHERE a.opportunity_id = o.id AND a.status != 'withdrawn') AS n
           FROM opportunities o WHERE o.organization_id = ? ORDER BY o.created_at DESC`
        )
        .all(org.id);
      const apps = db
        .prepare(
          `SELECT a.*, u.first_name, u.last_name, u.email, o.title AS opp_title
           FROM applications a
           JOIN opportunities o ON o.id = a.opportunity_id
           JOIN users u ON u.id = a.applicant_id
           WHERE o.organization_id = ? AND a.status != 'withdrawn'
           ORDER BY a.created_at DESC`
        )
        .all(org.id);
      const statusCounts = new Map();
      for (const a of apps) statusCounts.set(a.status, (statusCounts.get(a.status) || 0) + 1);

      return res.json({
        kind: "employer",
        org: {
          id: org.id,
          name: org.name,
          kind_display: labelFor(ORG_KINDS, org.kind, org.kind),
          is_verified: Boolean(org.is_verified),
        },
        opps: opps.slice(0, 8).map((o) => ({
          id: o.id,
          title: o.title,
          kind_display: labelFor(OPPORTUNITY_KINDS, o.kind, o.kind),
          deadline: o.deadline,
          status: o.status,
          status_display: labelFor(ALL_OPPORTUNITY_STATUSES, o.status, o.status),
          n_apps: o.n,
        })),
        recent: apps.slice(0, 8).map((a) => ({
          id: a.id,
          applicant_name: fullName(a),
          opportunity_title: a.opp_title,
          match_score: a.match_score,
          status: a.status,
          status_display: labelFor(APPLICATION_STATUSES, a.status, a.status),
        })),
        counts: {
          open: opps.filter((o) => o.status === "open").length,
          apps: apps.length,
          shortlisted: apps.filter((a) => ["shortlisted", "interview", "offered"].includes(a.status)).length,
          hired: apps.filter((a) => a.status === "hired").length,
        },
        chart: {
          labels: [...statusCounts.keys()].map((k) => labelFor(APPLICATION_STATUSES, k, k)),
          values: [...statusCounts.values()],
        },
      });
    }

    return res.json({ kind: "other" });
  });

  // ---------------- Administration ----------------

  router.get("/admin/overview/", requireAdmin, (req, res) => {
    const s = employmentSummary(db);
    const roleRows = db.prepare("SELECT role, COUNT(*) AS c FROM users GROUP BY role").all();
    const recentActivity = db
      .prepare(
        `SELECT al.*, u.first_name, u.last_name, u.email
         FROM audit_logs al
         LEFT JOIN users u ON u.id = al.user_id
         ORDER BY al.created_at DESC
         LIMIT 10`
      )
      .all()
      .map((e) => ({
        id: e.id,
        created_at: e.created_at,
        action: e.action,
        user: e.email ? fullName(e) : "",
        detail: e.detail,
      }));
    const topSkills = db
      .prepare(
        `SELECT s.name, COUNT(os.id) AS n
         FROM skills s
         JOIN opportunity_skills os ON os.skill_id = s.id
         GROUP BY s.id
         HAVING n > 0
         ORDER BY n DESC
         LIMIT 8`
      )
      .all();

    res.json({
      s,
      counts: {
        users: db.prepare("SELECT COUNT(*) AS c FROM users").get().c,
        pending_orgs: db.prepare("SELECT COUNT(*) AS c FROM organization_profiles WHERE is_verified = 0").get().c,
        open_reports: db.prepare("SELECT COUNT(*) AS c FROM content_reports WHERE status = 'open'").get().c,
        open_corrections: db.prepare("SELECT COUNT(*) AS c FROM correction_requests WHERE status = 'open'").get().c,
        opportunities: db.prepare("SELECT COUNT(*) AS c FROM opportunities WHERE status = 'open'").get().c,
        applications: db.prepare("SELECT COUNT(*) AS c FROM applications").get().c,
        attempts: db.prepare("SELECT COUNT(*) AS c FROM attempts WHERE completed_at IS NOT NULL").get().c,
        trainings: db.prepare("SELECT COUNT(*) AS c FROM training_opportunities").get().c,
      },
      role_chart: {
        labels: roleRows.map((r) => labelFor(USER_ROLES, r.role, r.role)),
        values: roleRows.map((r) => r.c),
      },
      recent_activity: recentActivity,
      top_skills: topSkills,
    });
  });

  router.get("/admin/users/", requireAdmin, (req, res) => {
    let rows = db.prepare("SELECT * FROM users ORDER BY date_joined DESC").all();
    const q = String(req.query.q || "").trim().toLowerCase();
    const role = String(req.query.role || "");
    const state = String(req.query.state || "");
    if (q) rows = rows.filter((u) => u.email.toLowerCase().includes(q) || u.first_name.toLowerCase().includes(q) || u.last_name.toLowerCase().includes(q));
    if (role) rows = rows.filter((u) => u.role === role);
    if (state === "inactive") rows = rows.filter((u) => !u.is_active);
    else if (state === "unverified") rows = rows.filter((u) => !u.email_verified);

    const { items, pagination } = paginate(rows, req.query.page, 25);
    res.json({
      users: items.map((u) => ({
        id: u.id,
        full_name: `${u.first_name} ${u.last_name}`.trim(),
        email: u.email,
        role: u.role,
        role_display: labelFor(USER_ROLES, u.role, u.role),
        email_verified: Boolean(u.email_verified),
        date_joined: u.date_joined,
        is_active: Boolean(u.is_active),
        is_superuser: Boolean(u.is_superuser),
      })),
      pagination,
    });
  });

  router.post("/admin/users/:pk/toggle/", requireAdmin, (req, res) => {
    const u = db.prepare("SELECT * FROM users WHERE id = ?").get(Number(req.params.pk));
    if (!u) return res.status(404).json({ detail: "Not found." });
    if (u.id === req.user.id || u.is_superuser) {
      return res.status(400).json({ detail: "You cannot deactivate this account." });
    }
    const nextActive = u.is_active ? 0 : 1;
    db.prepare("UPDATE users SET is_active = ? WHERE id = ?").run(nextActive, u.id);
    audit(db, req, nextActive ? "user_activated" : "user_deactivated", u.email);
    res.json({ detail: `${u.email} is now ${nextActive ? "active" : "deactivated"}.`, is_active: Boolean(nextActive) });
  });

  router.get("/admin/organisations/", requireAdmin, (req, res) => {
    const state = String(req.query.state || "pending");
    const kind = String(req.query.kind || "");
    let rows = db
      .prepare(
        `SELECT o.*, u.first_name, u.last_name, u.email, u.email_verified, s.name AS sector_name,
                (SELECT COUNT(*) FROM opportunities op WHERE op.organization_id = o.id) AS n_opps
         FROM organization_profiles o
         JOIN users u ON u.id = o.user_id
         LEFT JOIN sectors s ON s.id = o.sector_id
         ORDER BY o.created_at DESC`
      )
      .all();
    if (state === "pending") rows = rows.filter((o) => !o.is_verified);
    else if (state === "verified") rows = rows.filter((o) => o.is_verified);
    if (kind) rows = rows.filter((o) => o.kind === kind);

    res.json({
      orgs: rows.map((o) => ({
        id: o.id,
        name: o.name,
        kind: o.kind,
        kind_display: labelFor(ORG_KINDS, o.kind, o.kind),
        sector_name: o.sector_name || "",
        created_at: o.created_at,
        n_opps: o.n_opps,
        contact_name: fullName(o),
        contact_email: o.email,
        contact_email_verified: Boolean(o.email_verified),
        registration_number: o.registration_number,
        website: o.website,
        address: o.address,
        province_display: o.province ? labelFor(PROVINCES, o.province, o.province) : "",
        description: o.description,
        is_verified: Boolean(o.is_verified),
      })),
    });
  });

  router.post("/admin/organisations/:pk/verify/", requireAdmin, (req, res) => {
    const org = db.prepare("SELECT * FROM organization_profiles WHERE id = ?").get(Number(req.params.pk));
    if (!org) return res.status(404).json({ detail: "Not found." });
    const verify = req.body?.action === "verify" ? 1 : 0;
    db.prepare("UPDATE organization_profiles SET is_verified = ?, verified_at = ? WHERE id = ?").run(
      verify,
      verify ? new Date().toISOString() : null,
      org.id
    );
    audit(db, req, verify ? "org_verified" : "org_unverified", org.name);
    notify(
      db,
      org.user_id,
      `Your organisation '${org.name}' has been ${verify ? "verified — your listings are now public" : "marked unverified. Contact support for details"}.`
    );
    res.json({ detail: `${org.name} ${verify ? "verified" : "unverified"}.`, is_verified: Boolean(verify) });
  });

  router.get("/admin/opportunities/", requireAdmin, (req, res) => {
    let rows = db
      .prepare(
        `SELECT o.*, op.name AS org_name, op.is_verified AS org_verified,
                (SELECT COUNT(*) FROM applications a WHERE a.opportunity_id = o.id) AS n_apps,
                (SELECT COUNT(*) FROM content_reports cr WHERE cr.opportunity_id = o.id) AS n_reports
         FROM opportunities o
         JOIN organization_profiles op ON op.id = o.organization_id
         ORDER BY o.created_at DESC`
      )
      .all();
    const status = String(req.query.status || "");
    const q = String(req.query.q || "").trim().toLowerCase();
    if (status) rows = rows.filter((o) => o.status === status);
    if (q) rows = rows.filter((o) => o.title.toLowerCase().includes(q) || o.org_name.toLowerCase().includes(q));
    const { items, pagination } = paginate(rows, req.query.page, 25);

    res.json({
      opportunities: items.map((o) => ({
        id: o.id,
        title: o.title,
        created_at: o.created_at,
        deadline: o.deadline,
        organization_name: o.org_name,
        organization_verified: Boolean(o.org_verified),
        kind_display: labelFor(OPPORTUNITY_KINDS, o.kind, o.kind),
        status: o.status,
        status_display: labelFor(ALL_OPPORTUNITY_STATUSES, o.status, o.status),
        n_apps: o.n_apps,
        n_reports: o.n_reports,
      })),
      pagination,
    });
  });

  router.post("/admin/opportunities/:pk/moderate/", requireAdmin, (req, res) => {
    const opp = db
      .prepare("SELECT o.*, op.user_id AS org_user_id FROM opportunities o JOIN organization_profiles op ON op.id = o.organization_id WHERE o.id = ?")
      .get(Number(req.params.pk));
    if (!opp) return res.status(404).json({ detail: "Not found." });
    const action = req.body?.action;
    let status;
    if (action === "remove") {
      status = "removed";
      notify(db, opp.org_user_id, `Your listing '${opp.title}' was removed by an administrator for violating platform rules.`);
    } else if (action === "restore") {
      status = "closed";
    } else {
      return res.status(400).json({ detail: "Invalid action." });
    }
    db.prepare("UPDATE opportunities SET status = ? WHERE id = ?").run(status, opp.id);
    audit(db, req, `opportunity_${action}`, `opp=${opp.id}`);
    res.json({ detail: "Listing updated.", status, status_display: labelFor(ALL_OPPORTUNITY_STATUSES, status, status) });
  });

  router.get("/admin/reports/", requireAdmin, (req, res) => {
    const state = String(req.query.state || "open");
    let rows = db
      .prepare(
        `SELECT cr.*, u.email AS reporter_email, o.title AS opp_title, o.status AS opp_status, op.name AS org_name
         FROM content_reports cr
         JOIN users u ON u.id = cr.reporter_id
         JOIN opportunities o ON o.id = cr.opportunity_id
         JOIN organization_profiles op ON op.id = o.organization_id
         ORDER BY cr.created_at DESC`
      )
      .all();
    if (state !== "all") rows = rows.filter((r) => r.status === state);
    res.json({
      reports: rows.map((r) => ({
        id: r.id,
        reason_display: labelFor(REPORT_REASONS, r.reason, r.reason),
        details: r.details,
        status: r.status,
        status_display: labelFor(REPORT_STATUSES, r.status, r.status),
        created_at: r.created_at,
        reporter_email: r.reporter_email,
        opportunity: {
          id: r.opportunity_id,
          title: r.opp_title,
          organization_name: r.org_name,
          status_display: labelFor(ALL_OPPORTUNITY_STATUSES, r.opp_status, r.opp_status),
        },
      })),
    });
  });

  router.post("/admin/reports/:pk/action/", requireAdmin, (req, res) => {
    const r = db
      .prepare(
        `SELECT cr.*, o.title AS opp_title, op.user_id AS org_user_id
         FROM content_reports cr
         JOIN opportunities o ON o.id = cr.opportunity_id
         JOIN organization_profiles op ON op.id = o.organization_id
         WHERE cr.id = ?`
      )
      .get(Number(req.params.pk));
    if (!r) return res.status(404).json({ detail: "Not found." });
    const action = req.body?.action;
    let status = "dismissed";
    if (action === "remove") {
      db.prepare("UPDATE opportunities SET status = 'removed' WHERE id = ?").run(r.opportunity_id);
      notify(db, r.org_user_id, `Your listing '${r.opp_title}' was removed following a review.`);
      status = "actioned";
    }
    db.prepare("UPDATE content_reports SET status = ? WHERE id = ?").run(status, r.id);
    audit(db, req, `report_${status}`, `report=${r.id}`);
    res.json({ detail: "Report handled." });
  });

  router.get("/admin/corrections/", requireAdmin, (req, res) => {
    const state = String(req.query.state || "open");
    let rows = db
      .prepare(
        `SELECT cr.*, u.first_name, u.last_name, u.email, u.role
         FROM correction_requests cr
         JOIN users u ON u.id = cr.user_id
         ORDER BY cr.created_at DESC`
      )
      .all();
    if (state !== "all") rows = rows.filter((c) => c.status === state);
    res.json({
      items: rows.map((c) => ({
        id: c.id,
        subject: c.subject,
        details: c.details,
        status: c.status,
        status_display: labelFor(CORRECTION_STATUSES, c.status, c.status),
        admin_note: c.admin_note,
        created_at: c.created_at,
        user_name: fullName(c),
        user_email: c.email,
        user_role_display: labelFor(USER_ROLES, c.role, c.role),
      })),
    });
  });

  router.post("/admin/corrections/:pk/action/", requireAdmin, (req, res) => {
    const cr = db.prepare("SELECT * FROM correction_requests WHERE id = ?").get(Number(req.params.pk));
    if (!cr) return res.status(404).json({ detail: "Not found." });
    const status = req.body?.action === "resolve" ? "resolved" : "rejected";
    const note = String(req.body?.note || "").slice(0, 300);
    db.prepare("UPDATE correction_requests SET status = ?, admin_note = ?, resolved_at = ? WHERE id = ?").run(
      status, note, new Date().toISOString(), cr.id
    );
    const statusLabel = labelFor(CORRECTION_STATUSES, status, status).toLowerCase();
    notify(db, cr.user_id, `Your correction request '${cr.subject}' was ${statusLabel}.` + (note ? ` Note: ${note}` : ""));
    audit(db, req, `correction_${status}`, `cr=${cr.id}`);
    res.json({ detail: "Correction request updated." });
  });

  router.get("/admin/activity/", requireAdmin, (req, res) => {
    const action = String(req.query.action || "");
    let rows = db
      .prepare(
        `SELECT al.*, u.email AS user_email
         FROM audit_logs al
         LEFT JOIN users u ON u.id = al.user_id
         ORDER BY al.created_at DESC`
      )
      .all();
    if (action) rows = rows.filter((e) => e.action === action);
    const actions = db.prepare("SELECT DISTINCT action FROM audit_logs ORDER BY action").all().map((r) => r.action);
    const cutoff = new Date(Date.now() - 7 * 86400 * 1000).toISOString();
    const security = db
      .prepare("SELECT COUNT(*) AS c FROM audit_logs WHERE action IN ('login_failed', 'login_locked', 'cv_access_denied', 'profile_access_denied') AND created_at >= ?")
      .get(cutoff).c;
    const { items, pagination } = paginate(rows, req.query.page, 40);
    res.json({
      items: items.map((e) => ({
        id: e.id,
        created_at: e.created_at,
        action: e.action,
        user_email: e.user_email || "",
        ip_address: e.ip_address || "",
        detail: e.detail,
      })),
      pagination,
      actions,
      security,
    });
  });

  router.all("/admin/employment/", requireAdmin, (req, res) => {
    if (req.method === "POST") {
      const b = req.body || {};
      const errors = {};
      const email = String(b.user_email || "").trim().toLowerCase();
      const user = db.prepare("SELECT * FROM users WHERE LOWER(email) = ? AND role IN ('student', 'graduate')").get(email);
      if (!user) errors.user_email = ["No student/graduate account with that email."];
      if (!b.start_date) errors.start_date = ["This field is required."];
      if (b.end_date && b.start_date && b.end_date < b.start_date) errors.end_date = ["End date cannot be before start date."];
      if (b.status !== "seeking" && !String(b.organisation || "").trim()) errors.organisation = ["Please enter the organisation."];
      if (Object.keys(errors).length) return res.status(400).json({ errors });

      db.prepare(
        "INSERT INTO employment_records (user_id, status, organisation, job_title, sector_id, start_date, end_date, source, verified, recorded_by_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'admin', ?, ?, ?)"
      ).run(
        user.id, b.status, b.organisation || "", b.job_title || "", b.sector ? Number(b.sector) : null,
        b.start_date, b.end_date || null, b.verified ? 1 : 0, req.user.id, new Date().toISOString()
      );
      audit(db, req, "employment_record_admin", `user=${user.id}`);
      return res.status(201).json({ detail: "Employment record added." });
    }

    let rows = db
      .prepare(
        `SELECT er.*, u.first_name, u.last_name, u.email, s.name AS sector_name
         FROM employment_records er
         JOIN users u ON u.id = er.user_id
         LEFT JOIN sectors s ON s.id = er.sector_id
         ORDER BY er.start_date DESC`
      )
      .all();
    if (req.query.state === "unverified") rows = rows.filter((r) => !r.verified);
    const { items, pagination } = paginate(rows, req.query.page, 25);

    res.json({
      records: items.map((r) => serializeEmploymentRecord({ ...r, user_name: fullName(r) })),
      pagination,
      s: employmentSummary(db),
    });
  });

  router.post("/admin/employment/:pk/verify/", requireAdmin, (req, res) => {
    const rec = db.prepare("SELECT * FROM employment_records WHERE id = ?").get(Number(req.params.pk));
    if (!rec) return res.status(404).json({ detail: "Not found." });
    const verified = rec.verified ? 0 : 1;
    db.prepare("UPDATE employment_records SET verified = ? WHERE id = ?").run(verified, rec.id);
    audit(db, req, "employment_verify", `rec=${rec.id} -> ${Boolean(verified)}`);
    res.json({ verified: Boolean(verified) });
  });

  router.get("/admin/system-reports/", requireAdmin, (req, res) => {
    const s = employmentSummary(db);
    const appRows = db.prepare("SELECT status, COUNT(*) AS c FROM applications GROUP BY status").all();
    const oppRows = db.prepare("SELECT kind, COUNT(*) AS c FROM opportunities GROUP BY kind").all();
    const attemptTotal = db.prepare("SELECT COUNT(*) AS c FROM attempts WHERE completed_at IS NOT NULL").get().c;
    const attemptPass = db.prepare("SELECT COUNT(*) AS c FROM attempts WHERE completed_at IS NOT NULL AND passed = 1").get().c;
    const assess = db
      .prepare(
        `SELECT a.id, a.title,
                COUNT(CASE WHEN att.completed_at IS NOT NULL THEN 1 END) AS n,
                COUNT(CASE WHEN att.passed = 1 THEN 1 END) AS p
         FROM assessments a
         LEFT JOIN attempts att ON att.assessment_id = a.id
         GROUP BY a.id
         HAVING n > 0`
      )
      .all();
    const demand = db
      .prepare(
        `SELECT s.name, COUNT(os.id) AS n
         FROM skills s
         JOIN opportunity_skills os ON os.skill_id = s.id
         GROUP BY s.id
         HAVING n > 0
         ORDER BY n DESC
         LIMIT 10`
      )
      .all();

    res.json({
      s,
      apps_chart: { labels: appRows.map((r) => labelFor(APPLICATION_STATUSES, r.status, r.status)), values: appRows.map((r) => r.c) },
      opp_chart: { labels: oppRows.map((r) => labelFor(OPPORTUNITY_KINDS, r.kind, r.kind)), values: oppRows.map((r) => r.c) },
      demand_chart: { labels: demand.map((d) => d.name), values: demand.map((d) => d.n) },
      monthly_chart: { labels: s.monthly_labels, values: s.monthly_values },
      status_chart: { labels: Object.keys(s.status_counts), values: Object.values(s.status_counts) },
      sector_chart: { labels: Object.keys(s.sector_counts), values: Object.values(s.sector_counts) },
      assess,
      attempt_total: attemptTotal,
      attempt_pass: attemptPass,
    });
  });

  router.get("/admin/export/:what/", requireAdmin, (req, res) => {
    const what = req.params.what;
    const safe = (v) => {
      const str = v === null || v === undefined ? "" : String(v);
      const neutralized = ["=", "+", "-", "@", "\t", "\r"].includes(str[0]) ? "'" + str : str;
      return `"${neutralized.replace(/"/g, '""')}"`;
    };
    const row = (cols) => cols.map(safe).join(",");
    const lines = [];

    if (what === "employment") {
      lines.push(row(["Graduate ID", "Status", "Organisation", "Role", "Sector", "Start", "End", "Source", "Verified"]));
      const recs = db.prepare("SELECT er.*, s.name AS sector_name FROM employment_records er LEFT JOIN sectors s ON s.id = er.sector_id").all();
      for (const r of recs) {
        lines.push(row([r.user_id, labelFor(EMPLOYMENT_RECORD_STATUSES, r.status, r.status), r.organisation, r.job_title, r.sector_name || "", r.start_date, r.end_date || "", r.source, Boolean(r.verified)]));
      }
    } else if (what === "applications") {
      lines.push(row(["Application ID", "Opportunity", "Organisation", "Type", "Status", "Match %", "Date"]));
      const apps = db
        .prepare("SELECT a.*, o.title, o.kind, op.name AS org_name FROM applications a JOIN opportunities o ON o.id = a.opportunity_id JOIN organization_profiles op ON op.id = o.organization_id")
        .all();
      for (const a of apps) {
        lines.push(row([a.id, a.title, a.org_name, labelFor(OPPORTUNITY_KINDS, a.kind, a.kind), labelFor(APPLICATION_STATUSES, a.status, a.status), a.match_score, a.created_at.slice(0, 10)]));
      }
    } else if (what === "opportunities") {
      lines.push(row(["ID", "Title", "Organisation", "Type", "Province", "Status", "Deadline", "Applications"]));
      const opps = db
        .prepare("SELECT o.*, op.name AS org_name, (SELECT COUNT(*) FROM applications a WHERE a.opportunity_id = o.id) AS n FROM opportunities o JOIN organization_profiles op ON op.id = o.organization_id")
        .all();
      for (const o of opps) {
        lines.push(row([o.id, o.title, o.org_name, labelFor(OPPORTUNITY_KINDS, o.kind, o.kind), labelFor(PROVINCES, o.province, o.province), labelFor(ALL_OPPORTUNITY_STATUSES, o.status, o.status), o.deadline, o.n]));
      }
    } else {
      return res.status(400).json({ detail: "Invalid export type." });
    }

    audit(db, req, "report_exported", what);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="gradmatch-${what}-${localTodayIso()}.csv"`);
    res.send(lines.join("\r\n"));
  });

  router.get("/admin/catalogue/", requireAdmin, (req, res) => {
    res.json({
      n_skills: db.prepare("SELECT COUNT(*) AS c FROM skills").get().c,
      n_assess: db.prepare("SELECT COUNT(*) AS c FROM assessments").get().c,
      n_train: db.prepare("SELECT COUNT(*) AS c FROM training_opportunities").get().c,
      n_paths: db.prepare("SELECT COUNT(*) AS c FROM career_paths").get().c,
      sectors: db.prepare("SELECT id, name FROM sectors ORDER BY name").all(),
      skills: db
        .prepare("SELECT s.id, s.name, sc.name AS category, sc.kind FROM skills s JOIN skill_categories sc ON sc.id = s.category_id ORDER BY sc.name, s.name")
        .all(),
      assessments: db.prepare("SELECT a.id, a.title, s.name AS skill_name, a.pass_mark, a.time_limit_minutes FROM assessments a JOIN skills s ON s.id = a.skill_id ORDER BY s.name").all(),
      career_paths: db.prepare("SELECT cp.id, cp.name, s.name AS sector_name, cp.typical_roles FROM career_paths cp LEFT JOIN sectors s ON s.id = cp.sector_id ORDER BY cp.name").all(),
    });
  });

  return router;
}
