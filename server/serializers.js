import {
  EMPLOYMENT_RECORD_STATUSES,
  EMPLOYMENT_SOURCES,
  EMPLOYMENT_TYPES,
  EXPERIENCE_KINDS,
  OPEN_TO_CHOICES,
  OPPORTUNITY_KINDS,
  OPPORTUNITY_STATUSES,
  ALL_OPPORTUNITY_STATUSES,
  ORG_KINDS,
  PROFILE_STATUSES,
  PROVINCES,
  QUALIFICATIONS,
  SKILL_LEVELS,
  TRAINING_KINDS,
  TRAINING_MODES,
  USER_ROLES,
  VISIBILITY_CHOICES,
  labelFor,
} from "./constants.js";
import { computeYearsExperience } from "./matching.js";
import { isOrg, isPlatformAdmin, isPublisher, isSeeker } from "./permissions.js";
import { localTodayIso } from "./security.js";

export function fullName(u) {
  const n = `${u.first_name || ""} ${u.last_name || ""}`.trim();
  return n || u.email;
}

export function serializeUser(db, user) {
  const org = isOrg(user)
    ? db.prepare("SELECT id, name, is_verified FROM organization_profiles WHERE user_id = ?").get(user.id)
    : null;
  const unread = db
    .prepare("SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND is_read = 0")
    .get(user.id).c;
  return {
    id: user.id,
    email: user.email,
    first_name: user.first_name,
    last_name: user.last_name,
    full_name: fullName(user),
    phone: user.phone,
    role: user.role,
    role_display: labelFor(USER_ROLES, user.role, user.role),
    email_verified: Boolean(user.email_verified),
    consent_given_at: user.consent_given_at || null,
    last_login: user.last_login || null,
    date_joined: user.date_joined,
    is_active: Boolean(user.is_active),
    is_seeker: isSeeker(user),
    is_org: isOrg(user),
    is_publisher: isPublisher(user),
    is_platform_admin: isPlatformAdmin(user),
    is_institution: user.role === "institution",
    is_superuser: Boolean(user.is_superuser),
    unread_notifications: unread,
    organization_id: org ? org.id : null,
    organization_name: org ? org.name : null,
    organization_verified: org ? Boolean(org.is_verified) : false,
  };
}

export function serializeOpportunityCard(opp, match = null) {
  const today = localTodayIso();
  const isAccepting = opp.status === "open" && opp.deadline >= today && Boolean(opp.org_verified);
  return {
    id: opp.id,
    title: opp.title,
    kind: opp.kind,
    kind_display: labelFor(OPPORTUNITY_KINDS, opp.kind, opp.kind),
    status: opp.status,
    status_display: labelFor(ALL_OPPORTUNITY_STATUSES, opp.status, opp.status),
    employment_type: opp.employment_type,
    employment_type_display: labelFor(EMPLOYMENT_TYPES, opp.employment_type, opp.employment_type),
    province: opp.province,
    province_display: labelFor(PROVINCES, opp.province, opp.province),
    town: opp.town,
    deadline: opp.deadline,
    created_at: opp.created_at,
    organization: {
      id: opp.organization_id,
      name: opp.org_name,
      is_verified: Boolean(opp.org_verified),
    },
    sector: opp.sector_id ? { id: opp.sector_id, name: opp.sector_name } : null,
    salary_info: opp.salary_info,
    positions: opp.positions,
    is_accepting: isAccepting,
    match,
  };
}

export function serializeOpportunityDetail(db, opp) {
  const reqs = db
    .prepare(
      `SELECT os.*, s.name AS skill_name, sc.kind AS skill_kind
       FROM opportunity_skills os
       JOIN skills s ON s.id = os.skill_id
       JOIN skill_categories sc ON sc.id = s.category_id
       WHERE os.opportunity_id = ?`
    )
    .all(opp.id);
  const card = serializeOpportunityCard(opp);
  return {
    ...card,
    description: opp.description,
    responsibilities: opp.responsibilities,
    eligibility: opp.eligibility,
    min_qualification: opp.min_qualification,
    min_qualification_display: labelFor(QUALIFICATIONS, opp.min_qualification, "No minimum"),
    fields_of_study: opp.fields_of_study,
    field_list: (opp.fields_of_study || "").split(",").map((s) => s.trim()).filter(Boolean),
    min_experience_years: Number(opp.min_experience_years || 0),
    required_certifications: opp.required_certifications,
    cert_list: (opp.required_certifications || "").split(",").map((s) => s.trim()).filter(Boolean),
    requirements: reqs.map((r) => ({
      id: r.id,
      skill_id: r.skill_id,
      skill_name: r.skill_name,
      skill_kind: r.skill_kind,
      importance: r.importance,
      importance_display: r.importance === "required" ? "Required" : "Preferred",
      weight: r.weight,
    })),
  };
}

export function serializeProfile(db, p) {
  const u = db.prepare("SELECT * FROM users WHERE id = ?").get(p.user_id);
  const educations = db
    .prepare("SELECT * FROM educations WHERE profile_id = ? ORDER BY start_year DESC")
    .all(p.id)
    .map((e) => ({
      ...e,
      qualification_display: labelFor(QUALIFICATIONS, e.qualification, ""),
    }));
  const experiences = db
    .prepare("SELECT * FROM experiences WHERE profile_id = ? ORDER BY start_date DESC")
    .all(p.id)
    .map((x) => ({
      ...x,
      kind_display: labelFor(EXPERIENCE_KINDS, x.kind, x.kind),
    }));
  const certifications = db
    .prepare("SELECT * FROM certifications WHERE profile_id = ? ORDER BY year DESC")
    .all(p.id);
  const achievements = db.prepare("SELECT * FROM achievements WHERE profile_id = ?").all(p.id);
  const skills = db
    .prepare(
      `SELECT gs.*, s.name, sc.name AS category, sc.kind
       FROM graduate_skills gs
       JOIN skills s ON s.id = gs.skill_id
       JOIN skill_categories sc ON sc.id = s.category_id
       WHERE gs.profile_id = ?
       ORDER BY s.name`
    )
    .all(p.id)
    .map((gs) => ({
      id: gs.id,
      skill_id: gs.skill_id,
      name: gs.name,
      category: gs.category,
      kind: gs.kind,
      level: gs.level,
      level_display: labelFor(SKILL_LEVELS, gs.level, ""),
      verified_by_assessment: Boolean(gs.verified_by_assessment),
      assessment_score: gs.assessment_score,
    }));
  const preferredSectors = db
    .prepare(
      `SELECT s.id, s.name FROM sectors s
       JOIN graduate_profile_sectors gps ON gps.sector_id = s.id
       WHERE gps.profile_id = ?
       ORDER BY s.name`
    )
    .all(p.id);

  const checks = [
    Boolean(p.headline),
    Boolean(p.bio),
    Boolean(p.province),
    Number(p.highest_qualification) > 0,
    Boolean(p.field_of_study),
    educations.length > 0,
    skills.length >= 3,
    experiences.length > 0,
    Boolean(p.career_interests),
    Boolean(p.cv_file) || skills.length > 0,
  ];
  const completeness = Math.floor((checks.filter(Boolean).length / checks.length) * 100);

  return {
    id: p.id,
    user: {
      id: u.id,
      full_name: fullName(u),
      email: u.email,
      phone: u.phone,
    },
    headline: p.headline,
    bio: p.bio,
    province: p.province,
    province_display: p.province ? labelFor(PROVINCES, p.province, p.province) : "",
    town: p.town,
    status: p.status,
    status_display: labelFor(PROFILE_STATUSES, p.status, p.status),
    highest_qualification: p.highest_qualification,
    highest_qualification_display: labelFor(QUALIFICATIONS, p.highest_qualification, "No minimum"),
    field_of_study: p.field_of_study,
    institution_name: p.institution_name,
    graduation_year: p.graduation_year,
    career_interests: p.career_interests,
    preferred_sectors: preferredSectors,
    preferred_sector_ids: preferredSectors.map((s) => s.id),
    open_to: p.open_to,
    open_to_display: labelFor(OPEN_TO_CHOICES, p.open_to, p.open_to),
    visibility: p.visibility,
    visibility_display: labelFor(VISIBILITY_CHOICES, p.visibility, p.visibility),
    share_cv_with_applied: Boolean(p.share_cv_with_applied),
    has_cv: Boolean(p.cv_file),
    cv_uploaded_at: p.cv_uploaded_at || null,
    completeness,
    years_experience: computeYearsExperience(experiences),
    educations,
    experiences,
    certifications,
    achievements,
    skills,
  };
}

export function serializeOrg(db, org) {
  const sector = org.sector_id ? db.prepare("SELECT name FROM sectors WHERE id = ?").get(org.sector_id) : null;
  return {
    id: org.id,
    name: org.name,
    kind: org.kind,
    kind_display: labelFor(ORG_KINDS, org.kind, org.kind),
    sector: org.sector_id || null,
    sector_name: sector ? sector.name : "",
    registration_number: org.registration_number,
    website: org.website,
    province: org.province,
    province_display: org.province ? labelFor(PROVINCES, org.province, org.province) : "",
    address: org.address,
    description: org.description,
    is_verified: Boolean(org.is_verified),
    verified_at: org.verified_at || null,
    created_at: org.created_at,
  };
}

export function serializeTraining(t, skills, covered = null) {
  return {
    id: t.id,
    title: t.title,
    provider: t.inst_name || t.provider_name,
    provider_name: t.provider_name,
    institution_id: t.institution_id || null,
    kind: t.kind,
    kind_display: labelFor(TRAINING_KINDS, t.kind, t.kind),
    mode: t.mode,
    mode_display: labelFor(TRAINING_MODES, t.mode, t.mode),
    province: t.province,
    province_display: labelFor(PROVINCES, t.province, t.province),
    description: t.description,
    duration: t.duration,
    cost: t.cost,
    url: t.url,
    is_active: Boolean(t.is_active),
    skills: skills.map((s) => ({ id: s.id, name: s.name })),
    skill_ids: skills.map((s) => s.id),
    covered_skills: covered ? covered.map((s) => ({ id: s.id, name: s.name })) : null,
  };
}

export function serializeEmploymentRecord(r) {
  return {
    id: r.id,
    user_id: r.user_id,
    user_name: r.user_name,
    status: r.status,
    status_display: labelFor(EMPLOYMENT_RECORD_STATUSES, r.status, r.status),
    organisation: r.organisation,
    job_title: r.job_title,
    sector: r.sector_id || null,
    sector_name: r.sector_name || "",
    start_date: r.start_date,
    end_date: r.end_date || null,
    source: r.source,
    source_display: labelFor(EMPLOYMENT_SOURCES, r.source, r.source),
    verified: Boolean(r.verified),
    opportunity_id: r.opportunity_id || null,
  };
}
