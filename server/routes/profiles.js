import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import express from "express";
import multer from "multer";
import {
  ALL_OPPORTUNITY_STATUSES,
  APPLICATION_STATUSES,
  DEFAULT_WEIGHTS,
  EMPLOYER_STATUSES,
  EMPLOYMENT_RECORD_STATUSES,
  EMPLOYMENT_TYPES,
  EXPERIENCE_KINDS,
  OPEN_TO_CHOICES,
  OPPORTUNITY_KINDS,
  OPPORTUNITY_STATUSES,
  ORG_KINDS,
  PROFILE_STATUSES,
  PROVINCES,
  QUALIFICATIONS,
  REPORT_REASONS,
  SIGNUP_ROLES,
  SKILL_LEVELS,
  TRAINING_KINDS,
  TRAINING_MODES,
  USER_ROLES,
  VISIBILITY_CHOICES,
} from "../constants.js";
import { withTransaction } from "../db.js";
import { requireAuth, requireOrg, requireSeeker } from "../middleware.js";
import { canDownloadCv, canViewProfile, isSeeker } from "../permissions.js";
import { audit, localTodayIso, validatePdfUpload } from "../security.js";
import { fullName, serializeOrg, serializeProfile } from "../serializers.js";

const ITEM_TABLES = {
  education: { table: "educations", label: "Education" },
  experience: { table: "experiences", label: "Work experience" },
  certification: { table: "certifications", label: "Certification" },
  achievement: { table: "achievements", label: "Achievement" },
};

export function profilesRouter(db, { privateMediaRoot, maxUploadSize }) {
  const router = express.Router();
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: maxUploadSize + 1024 * 256 } });

  const availableSkillsFor = (profileId) =>
    db
      .prepare(
        `SELECT s.id, s.name, sc.name AS category, sc.kind
         FROM skills s
         JOIN skill_categories sc ON sc.id = s.category_id
         WHERE s.id NOT IN (SELECT skill_id FROM graduate_skills WHERE profile_id = ?)
         ORDER BY sc.kind, sc.name, s.name`
      )
      .all(profileId);

  const getMyProfile = (userId) => db.prepare("SELECT * FROM graduate_profiles WHERE user_id = ?").get(userId);

  router.get("/meta/choices/", (req, res) => {
    const skills = db
      .prepare(
        `SELECT s.id, s.name, sc.name AS category, sc.kind
         FROM skills s
         JOIN skill_categories sc ON sc.id = s.category_id
         ORDER BY sc.kind, sc.name, s.name`
      )
      .all()
      .map((s) => ({
        ...s,
        kind_display: s.kind === "technical" ? "Technical" : "Professional / Soft",
      }));
    const sectors = db.prepare("SELECT id, name FROM sectors ORDER BY name").all();
    res.json({
      provinces: PROVINCES,
      qualifications: QUALIFICATIONS,
      sectors,
      skills,
      skill_levels: SKILL_LEVELS,
      profile_statuses: PROFILE_STATUSES,
      open_to_choices: OPEN_TO_CHOICES,
      visibility_choices: VISIBILITY_CHOICES,
      experience_kinds: EXPERIENCE_KINDS,
      opportunity_kinds: OPPORTUNITY_KINDS,
      employment_types: EMPLOYMENT_TYPES,
      opportunity_statuses: OPPORTUNITY_STATUSES,
      all_opportunity_statuses: ALL_OPPORTUNITY_STATUSES,
      application_statuses: APPLICATION_STATUSES,
      employer_statuses: EMPLOYER_STATUSES,
      report_reasons: REPORT_REASONS,
      training_kinds: TRAINING_KINDS,
      training_modes: TRAINING_MODES,
      employment_record_statuses: EMPLOYMENT_RECORD_STATUSES,
      user_roles: USER_ROLES,
      signup_roles: SIGNUP_ROLES,
      org_kinds: ORG_KINDS,
      weights: DEFAULT_WEIGHTS,
    });
  });

  router.get("/profiles/me/", requireSeeker, (req, res) => {
    const p = getMyProfile(req.user.id);
    res.json({ profile: serializeProfile(db, p), available_skills: availableSkillsFor(p.id) });
  });

  router.post("/profiles/me/", requireSeeker, (req, res) => {
    const p = getMyProfile(req.user.id);
    const b = req.body || {};
    const errors = {};
    const gradYear = b.graduation_year !== null && b.graduation_year !== undefined && b.graduation_year !== "" ? Number(b.graduation_year) : null;
    if (gradYear !== null && (Number.isNaN(gradYear) || gradYear < 1970 || gradYear > 2040)) {
      errors.graduation_year = ["Enter a year between 1970 and 2040."];
    }
    if (Object.keys(errors).length) return res.status(400).json({ errors });

    withTransaction(db, () => {
      db.prepare(
        `UPDATE graduate_profiles
         SET headline = ?, bio = ?, status = ?, province = ?, town = ?, highest_qualification = ?,
             field_of_study = ?, institution_name = ?, graduation_year = ?, career_interests = ?, open_to = ?, updated_at = ?
         WHERE id = ?`
      ).run(
        String(b.headline || "").slice(0, 120),
        String(b.bio || "").slice(0, 1500),
        b.status || "graduate",
        b.province || "",
        String(b.town || "").slice(0, 60),
        Number(b.highest_qualification || 0),
        String(b.field_of_study || "").slice(0, 120),
        String(b.institution_name || "").slice(0, 120),
        gradYear,
        String(b.career_interests || "").slice(0, 300),
        b.open_to || "all",
        new Date().toISOString(),
        p.id
      );
      if (Array.isArray(b.preferred_sectors)) {
        db.prepare("DELETE FROM graduate_profile_sectors WHERE profile_id = ?").run(p.id);
        for (const sid of b.preferred_sectors) {
          db.prepare("INSERT OR IGNORE INTO graduate_profile_sectors (profile_id, sector_id) VALUES (?, ?)").run(p.id, Number(sid));
        }
      }
    });
    const updated = getMyProfile(req.user.id);
    res.json({ detail: "Profile updated.", profile: serializeProfile(db, updated) });
  });

  router.get("/profiles/privacy/", requireSeeker, (req, res) => {
    const p = getMyProfile(req.user.id);
    res.json({ visibility: p.visibility, share_cv_with_applied: Boolean(p.share_cv_with_applied) });
  });

  router.post("/profiles/privacy/", requireSeeker, (req, res) => {
    const p = getMyProfile(req.user.id);
    const vis = req.body?.visibility;
    if (!["employers", "applied", "private"].includes(vis)) {
      return res.status(400).json({ errors: { visibility: ["Select a valid choice."] } });
    }
    const shareCv = req.body?.share_cv_with_applied ? 1 : 0;
    db.prepare("UPDATE graduate_profiles SET visibility = ?, share_cv_with_applied = ?, updated_at = ? WHERE id = ?").run(
      vis,
      shareCv,
      new Date().toISOString(),
      p.id
    );
    audit(db, req, "privacy_updated", `visibility=${vis}`);
    res.json({ detail: "Privacy settings saved.", visibility: vis, share_cv_with_applied: Boolean(shareCv) });
  });

  function handleItemRoute(req, res) {
    const meta = ITEM_TABLES[req.params.kind];
    if (!meta) return res.status(404).json({ detail: "Not found." });
    const p = getMyProfile(req.user.id);
    const pk = req.params.pk ? Number(req.params.pk) : null;
    const existing = pk ? db.prepare(`SELECT * FROM ${meta.table} WHERE id = ? AND profile_id = ?`).get(pk, p.id) : null;
    if (pk && !existing) return res.status(404).json({ detail: "Not found." });

    if (req.method === "GET") {
      return res.json({ item: existing });
    }
    if (req.method === "DELETE" && existing) {
      db.prepare(`DELETE FROM ${meta.table} WHERE id = ? AND profile_id = ?`).run(pk, p.id);
      return res.json({ detail: `${meta.label} removed.`, profile: serializeProfile(db, getMyProfile(req.user.id)) });
    }
    if (req.method === "POST") {
      const b = req.body || {};
      const errors = {};
      if (req.params.kind === "education") {
        const sy = Number(b.start_year);
        const ey = b.end_year !== null && b.end_year !== undefined && b.end_year !== "" ? Number(b.end_year) : null;
        if (!b.institution) errors.institution = ["This field is required."];
        if (!b.programme) errors.programme = ["This field is required."];
        if (!sy || sy < 1970 || sy > 2040) errors.start_year = ["Enter a valid start year."];
        if (ey !== null && sy && ey < sy) errors.end_year = ["End year cannot be before start year."];
        if (Object.keys(errors).length) return res.status(400).json({ errors });
        if (existing) {
          db.prepare("UPDATE educations SET institution = ?, qualification = ?, programme = ?, start_year = ?, end_year = ?, grade = ? WHERE id = ?").run(
            b.institution, Number(b.qualification), b.programme, sy, ey, b.grade || "", existing.id
          );
        } else {
          db.prepare("INSERT INTO educations (profile_id, institution, qualification, programme, start_year, end_year, grade) VALUES (?, ?, ?, ?, ?, ?, ?)").run(
            p.id, b.institution, Number(b.qualification), b.programme, sy, ey, b.grade || ""
          );
        }
      } else if (req.params.kind === "experience") {
        if (!b.title) errors.title = ["This field is required."];
        if (!b.organisation) errors.organisation = ["This field is required."];
        if (!b.start_date) errors.start_date = ["This field is required."];
        if (b.end_date && b.start_date && b.end_date < b.start_date) errors.end_date = ["End date cannot be before start date."];
        if (Object.keys(errors).length) return res.status(400).json({ errors });
        if (existing) {
          db.prepare("UPDATE experiences SET title = ?, organisation = ?, kind = ?, start_date = ?, end_date = ?, description = ? WHERE id = ?").run(
            b.title, b.organisation, b.kind || "job", b.start_date, b.end_date || null, b.description || "", existing.id
          );
        } else {
          db.prepare("INSERT INTO experiences (profile_id, title, organisation, kind, start_date, end_date, description) VALUES (?, ?, ?, ?, ?, ?, ?)").run(
            p.id, b.title, b.organisation, b.kind || "job", b.start_date, b.end_date || null, b.description || ""
          );
        }
      } else if (req.params.kind === "certification") {
        if (!b.name) errors.name = ["This field is required."];
        if (Object.keys(errors).length) return res.status(400).json({ errors });
        const yr = b.year !== null && b.year !== undefined && b.year !== "" ? Number(b.year) : null;
        if (existing) {
          db.prepare("UPDATE certifications SET name = ?, issuer = ?, year = ? WHERE id = ?").run(b.name, b.issuer || "", yr, existing.id);
        } else {
          db.prepare("INSERT INTO certifications (profile_id, name, issuer, year) VALUES (?, ?, ?, ?)").run(p.id, b.name, b.issuer || "", yr);
        }
      } else if (req.params.kind === "achievement") {
        if (!b.title) errors.title = ["This field is required."];
        if (Object.keys(errors).length) return res.status(400).json({ errors });
        const yr = b.year !== null && b.year !== undefined && b.year !== "" ? Number(b.year) : null;
        if (existing) {
          db.prepare("UPDATE achievements SET title = ?, year = ?, description = ? WHERE id = ?").run(b.title, yr, b.description || "", existing.id);
        } else {
          db.prepare("INSERT INTO achievements (profile_id, title, year, description) VALUES (?, ?, ?, ?)").run(p.id, b.title, yr, b.description || "");
        }
      }
      return res.json({ detail: `${meta.label} saved.`, profile: serializeProfile(db, getMyProfile(req.user.id)) });
    }
    return res.status(405).json({ detail: "Method not allowed." });
  }

  router.all("/profiles/item/:kind/", requireSeeker, handleItemRoute);
  router.all("/profiles/item/:kind/:pk/", requireSeeker, handleItemRoute);

  router.post("/profiles/skills/", requireSeeker, (req, res) => {
    const p = getMyProfile(req.user.id);
    const skillId = Number(req.body?.skill);
    const level = Number(req.body?.level || 2);
    const skill = db.prepare("SELECT * FROM skills WHERE id = ?").get(skillId);
    if (!skill || ![1, 2, 3, 4].includes(level)) {
      return res.status(400).json({ detail: "Could not add that skill." });
    }
    try {
      db.prepare("INSERT INTO graduate_skills (profile_id, skill_id, level) VALUES (?, ?, ?)").run(p.id, skillId, level);
    } catch {
      return res.status(400).json({ detail: "Could not add that skill." });
    }
    res.status(201).json({
      detail: `Added ${skill.name}. Take an assessment to verify it.`,
      profile: serializeProfile(db, p),
      available_skills: availableSkillsFor(p.id),
    });
  });

  router.post("/profiles/skills/:pk/remove/", requireSeeker, (req, res) => {
    const p = getMyProfile(req.user.id);
    const gs = db.prepare("SELECT id FROM graduate_skills WHERE id = ? AND profile_id = ?").get(Number(req.params.pk), p.id);
    if (!gs) return res.status(404).json({ detail: "Not found." });
    db.prepare("DELETE FROM graduate_skills WHERE id = ?").run(gs.id);
    res.json({
      detail: "Skill removed.",
      profile: serializeProfile(db, p),
      available_skills: availableSkillsFor(p.id),
    });
  });

  router.post("/profiles/cv/upload/", requireSeeker, upload.single("cv"), (req, res) => {
    const p = getMyProfile(req.user.id);
    const errMsg = validatePdfUpload(req.file, maxUploadSize);
    if (errMsg) return res.status(400).json({ detail: errMsg, errors: { cv: [errMsg] } });

    const cvsDir = path.join(privateMediaRoot, "cvs");
    fs.mkdirSync(cvsDir, { recursive: true });
    if (p.cv_file) {
      try {
        fs.unlinkSync(path.join(privateMediaRoot, p.cv_file));
      } catch {
        // ignore missing
      }
    }
    const relName = `cvs/${crypto.randomBytes(16).toString("hex")}.pdf`;
    fs.writeFileSync(path.join(privateMediaRoot, relName), req.file.buffer, { mode: 0o640 });
    db.prepare("UPDATE graduate_profiles SET cv_file = ?, cv_uploaded_at = ?, updated_at = ? WHERE id = ?").run(
      relName,
      new Date().toISOString(),
      new Date().toISOString(),
      p.id
    );
    audit(db, req, "cv_uploaded");
    res.json({ detail: "CV uploaded securely.", profile: serializeProfile(db, getMyProfile(req.user.id)) });
  });

  router.post("/profiles/cv/delete/", requireSeeker, (req, res) => {
    const p = getMyProfile(req.user.id);
    if (p.cv_file) {
      try {
        fs.unlinkSync(path.join(privateMediaRoot, p.cv_file));
      } catch {
        // ignore missing
      }
      db.prepare("UPDATE graduate_profiles SET cv_file = '', cv_uploaded_at = NULL, updated_at = ? WHERE id = ?").run(
        new Date().toISOString(),
        p.id
      );
      audit(db, req, "cv_deleted");
    }
    res.json({ detail: "CV deleted.", profile: serializeProfile(db, getMyProfile(req.user.id)) });
  });

  router.get("/profiles/cv/:profileId/download/", requireAuth, (req, res) => {
    const p = db.prepare("SELECT * FROM graduate_profiles WHERE id = ?").get(Number(req.params.profileId));
    if (!p) return res.status(404).json({ detail: "Not found." });
    if (!canDownloadCv(db, req.user, p)) {
      audit(db, req, "cv_access_denied", `profile=${p.id}`);
      return res.status(403).json({ detail: "Permission denied." });
    }
    if (req.user.id !== p.user_id) audit(db, req, "cv_downloaded", `profile=${p.id}`);
    const fullPath = path.join(privateMediaRoot, p.cv_file);
    if (!fs.existsSync(fullPath)) return res.status(404).json({ detail: "Not found." });
    const owner = db.prepare("SELECT * FROM users WHERE id = ?").get(p.user_id);
    const filename = `CV-${fullName(owner).replace(/\s+/g, "_") || p.id}.pdf`;
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "no-store, private");
    fs.createReadStream(fullPath).pipe(res);
  });

  function handleDigitalCv(req, res) {
    let p;
    if (!req.params.profileId) {
      if (!isSeeker(req.user)) return res.status(403).json({ detail: "Permission denied." });
      p = getMyProfile(req.user.id);
    } else {
      p = db.prepare("SELECT * FROM graduate_profiles WHERE id = ?").get(Number(req.params.profileId));
      if (!p) return res.status(404).json({ detail: "Not found." });
      if (!canViewProfile(db, req.user, p)) return res.status(403).json({ detail: "Permission denied." });
    }
    const data = serializeProfile(db, p);
    const isOwner = req.user.id === p.user_id;
    const showContact = isOwner || p.visibility !== "private";
    if (!showContact) {
      data.user.email = "";
      data.user.phone = "";
    }
    res.json({ profile: data, is_owner: isOwner, show_contact: showContact });
  }

  router.get("/profiles/digital-cv/", requireAuth, handleDigitalCv);
  router.get("/profiles/digital-cv/:profileId/", requireAuth, handleDigitalCv);

  router.get("/profiles/graduate/:profileId/", requireAuth, (req, res) => {
    const p = db.prepare("SELECT * FROM graduate_profiles WHERE id = ?").get(Number(req.params.profileId));
    if (!p) return res.status(404).json({ detail: "Not found." });
    if (!canViewProfile(db, req.user, p)) {
      audit(db, req, "profile_access_denied", `profile=${p.id}`);
      return res.status(403).json({ detail: "Permission denied." });
    }
    if (req.user.id !== p.user_id) audit(db, req, "profile_viewed", `profile=${p.id}`);
    res.json({ profile: serializeProfile(db, p), can_cv: canDownloadCv(db, req.user, p) });
  });

  router.get("/profiles/organisation/", requireOrg, (req, res) => {
    const org = db.prepare("SELECT * FROM organization_profiles WHERE user_id = ?").get(req.user.id);
    res.json({ org: serializeOrg(db, org) });
  });

  router.post("/profiles/organisation/", requireOrg, (req, res) => {
    const org = db.prepare("SELECT * FROM organization_profiles WHERE user_id = ?").get(req.user.id);
    const b = req.body || {};
    const errors = {};
    if (!String(b.name || "").trim()) errors.name = ["This field is required."];
    if (b.website && !/^https?:\/\//i.test(String(b.website).trim())) errors.website = ["Enter a valid URL."];
    if (Object.keys(errors).length) return res.status(400).json({ errors });
    db.prepare(
      "UPDATE organization_profiles SET name = ?, sector_id = ?, registration_number = ?, website = ?, province = ?, address = ?, description = ? WHERE id = ?"
    ).run(
      String(b.name).trim(),
      b.sector ? Number(b.sector) : null,
      String(b.registration_number || "").trim(),
      String(b.website || "").trim(),
      b.province || "",
      String(b.address || "").trim(),
      String(b.description || "").trim(),
      org.id
    );
    const updated = db.prepare("SELECT * FROM organization_profiles WHERE id = ?").get(org.id);
    res.json({ detail: "Organisation profile saved.", org: serializeOrg(db, updated) });
  });

  router.get("/profiles/organisation/:pk/", (req, res) => {
    const org = db.prepare("SELECT * FROM organization_profiles WHERE id = ? AND is_verified = 1").get(Number(req.params.pk));
    if (!org) return res.status(404).json({ detail: "Not found." });
    const today = localTodayIso();
    const opps = db
      .prepare("SELECT id, title, kind, deadline FROM opportunities WHERE organization_id = ? AND status = 'open' AND deadline >= ?")
      .all(org.id, today)
      .map((o) => ({
        id: o.id,
        title: o.title,
        kind_display: OPPORTUNITY_KINDS.find((k) => k.value === o.kind)?.label || o.kind,
        deadline: o.deadline,
      }));
    const trainings = db
      .prepare("SELECT id, title FROM training_opportunities WHERE institution_id = ? AND is_active = 1")
      .all(org.id);
    res.json({ org: serializeOrg(db, org), opportunities: opps, trainings });
  });

  router.get("/profiles/corrections/", requireAuth, (req, res) => {
    const items = db
      .prepare("SELECT * FROM correction_requests WHERE user_id = ? ORDER BY created_at DESC")
      .all(req.user.id)
      .map((c) => ({
        ...c,
        status_display: c.status === "open" ? "Open" : c.status === "resolved" ? "Resolved" : "Rejected",
      }));
    res.json({ items });
  });

  router.post("/profiles/corrections/", requireAuth, (req, res) => {
    const subject = String(req.body?.subject || "").trim();
    const details = String(req.body?.details || "").trim();
    const errors = {};
    if (!subject) errors.subject = ["This field is required."];
    if (!details) errors.details = ["This field is required."];
    if (Object.keys(errors).length) return res.status(400).json({ errors });
    db.prepare("INSERT INTO correction_requests (user_id, subject, details, created_at) VALUES (?, ?, ?, ?)").run(
      req.user.id,
      subject.slice(0, 120),
      details.slice(0, 1500),
      new Date().toISOString()
    );
    audit(db, req, "correction_requested", subject);
    res.status(201).json({ detail: "Your correction request has been sent to the administrators." });
  });

  return router;
}
