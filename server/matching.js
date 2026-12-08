import { DEFAULT_WEIGHTS, QUALIFICATIONS, SKILL_LEVELS, labelFor } from "./constants.js";
import { localTodayIso } from "./security.js";

const SELF_DECLARED_CREDIT = { 1: 0.6, 2: 0.8, 3: 0.9, 4: 1.0 };
const IMPORTANCE_MULTIPLIER = { required: 2, preferred: 1 };
const STOPWORDS = new Set(["and", "of", "in", "the", "science", "studies", "bsc", "ba", "diploma", "degree", "&"]);

function tokens(text) {
  const matches = (text || "").toLowerCase().match(/[a-z]+/g) || [];
  return new Set(matches.filter((t) => !STOPWORDS.has(t) && t.length > 2));
}

export function fieldRelevance(profileField, requiredFields) {
  if (!requiredFields || requiredFields.length === 0) return null;
  const pf = (profileField || "").trim().toLowerCase();
  if (!pf) return 0.0;
  let best = 0.0;
  const ptoks = tokens(pf);
  for (const f of requiredFields) {
    const fl = f.toLowerCase();
    if (fl === pf || fl.includes(pf) || pf.includes(fl)) return 1.0;
    for (const t of tokens(fl)) {
      if (ptoks.has(t)) {
        best = Math.max(best, 0.7);
        break;
      }
    }
  }
  return best;
}

function skillCredit(gs) {
  if (!gs) return [0.0, ""];
  if (gs.verified_by_assessment) {
    return [1.0, `verified by assessment (${gs.assessment_score}%)`];
  }
  const lvlLabel = labelFor(SKILL_LEVELS, gs.level, "Intermediate").toLowerCase();
  return [SELF_DECLARED_CREDIT[gs.level] ?? 0.8, `self-declared ${lvlLabel}`];
}

function priorityFor(importance, weight) {
  if (importance === "required") return weight >= 2 ? "High" : "Medium";
  return weight >= 3 ? "Medium" : "Low";
}

function priorityRank(priority) {
  return { High: 0, Medium: 1, Low: 2 }[priority] ?? 2;
}

export function evaluateSkills(profileSkillMap, requirements) {
  const byKind = { technical: [], professional: [] };
  const matched = [];
  const missing = [];
  for (const req of requirements) {
    const gs = profileSkillMap.get(req.skill_id) || null;
    const [credit, evidence] = skillCredit(gs);
    const line = {
      skill_id: req.skill_id,
      name: req.skill_name,
      kind: req.skill_kind,
      importance: req.importance,
      weight: req.weight,
      credit,
      evidence,
      priority: priorityFor(req.importance, req.weight),
    };
    if (!byKind[line.kind]) byKind[line.kind] = [];
    byKind[line.kind].push(line);
    if (credit > 0) matched.push(line);
    else missing.push(line);
  }
  missing.sort((a, b) => priorityRank(a.priority) - priorityRank(b.priority) || b.weight - a.weight || a.name.localeCompare(b.name));
  return { byKind, matched, missing };
}

function skillComponentScore(lines) {
  let total = 0;
  let got = 0;
  for (const l of lines) {
    const m = IMPORTANCE_MULTIPLIER[l.importance] * l.weight;
    total += m;
    got += m * l.credit;
  }
  return total ? got / total : null;
}

export function computeYearsExperience(experiences) {
  let days = 0;
  const today = new Date(`${localTodayIso()}T00:00:00Z`);
  for (const e of experiences) {
    if (!e.start_date) continue;
    const start = new Date(`${e.start_date}T00:00:00Z`);
    const end = e.end_date ? new Date(`${e.end_date}T00:00:00Z`) : today;
    if (end >= start) {
      days += Math.floor((end - start) / (1000 * 60 * 60 * 24));
    }
  }
  return Math.round((days / 365.25) * 10) / 10;
}

export function loadProfileMatchContext(db, profile) {
  const skills = db
    .prepare(
      `SELECT gs.*, s.name AS skill_name, sc.kind AS skill_kind
       FROM graduate_skills gs
       JOIN skills s ON s.id = gs.skill_id
       JOIN skill_categories sc ON sc.id = s.category_id
       WHERE gs.profile_id = ?`
    )
    .all(profile.id);
  const skillMap = new Map(skills.map((s) => [s.skill_id, s]));
  const certifications = db.prepare("SELECT * FROM certifications WHERE profile_id = ?").all(profile.id);
  const experiences = db.prepare("SELECT * FROM experiences WHERE profile_id = ?").all(profile.id);
  return {
    profile,
    skillMap,
    certifications,
    yearsExperience: computeYearsExperience(experiences),
  };
}

function bandFromScore(score) {
  if (score >= 75) return { band: "Strong match", band_css: "success" };
  if (score >= 50) return { band: "Good match", band_css: "primary" };
  if (score >= 30) return { band: "Partial match", band_css: "warning" };
  return { band: "Low match", band_css: "secondary" };
}

export function matchProfileToOpportunity(db, ctx, opportunity, requirements = null, weights = DEFAULT_WEIGHTS) {
  const profile = ctx.profile;
  const reqs =
    requirements ||
    db
      .prepare(
        `SELECT os.*, s.name AS skill_name, sc.kind AS skill_kind
         FROM opportunity_skills os
         JOIN skills s ON s.id = os.skill_id
         JOIN skill_categories sc ON sc.id = s.category_id
         WHERE os.opportunity_id = ?`
      )
      .all(opportunity.id);

  const components = [];
  const reasons = [];
  const concerns = [];

  // 1. Qualification
  const minQ = Number(opportunity.min_qualification || 0);
  const haveQ = Number(profile.highest_qualification || 0);
  const qLabel = labelFor(QUALIFICATIONS, haveQ, "No minimum");
  const minQLabel = labelFor(QUALIFICATIONS, minQ, "No minimum");
  let levelScore = 0.0;
  if (minQ === 0 || haveQ >= minQ) levelScore = 1.0;
  else if (haveQ === minQ - 1) levelScore = 0.5;

  const fieldList = (opportunity.fields_of_study || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const rel = fieldRelevance(profile.field_of_study, fieldList);
  let qScore;
  let detail;
  const qualTxt = levelScore === 1 ? " meets the minimum" : ` vs required ${minQLabel}`;
  if (rel === null) {
    qScore = levelScore;
    detail = `${qLabel}${qualTxt}`;
  } else {
    qScore = 0.6 * levelScore + 0.4 * rel;
    const relTxt = { 1.0: "matches", 0.7: "is related to", 0.0: "does not match" }[rel] || "partly matches";
    detail = `${qLabel}${qualTxt}; field '${profile.field_of_study || "not set"}' ${relTxt} the requested fields`;
  }
  components.push({
    key: "qualification",
    label: "Academic qualification",
    weight: weights.qualification,
    score: qScore,
    percent: Math.round(qScore * 100),
    points: Math.round(qScore * weights.qualification * 10) / 10,
    detail,
  });
  if (levelScore === 1 && minQ) reasons.push(`Your ${qLabel} meets the minimum qualification.`);
  else if (levelScore < 1) concerns.push(`This opportunity asks for at least a ${minQLabel}.`);
  if (rel === 1.0) reasons.push(`Your field of study (${profile.field_of_study}) is one the employer is looking for.`);
  else if (rel === 0.0) concerns.push("Your field of study is not among the fields requested.");

  // 2 & 3. Skills
  const { byKind, matched, missing } = evaluateSkills(ctx.skillMap, reqs);
  for (const [kind, label] of [
    ["technical", "Technical skills"],
    ["professional", "Professional skills"],
  ]) {
    const lines = byKind[kind] || [];
    const s = skillComponentScore(lines);
    if (s === null) continue;
    const have = lines.filter((l) => l.credit > 0);
    components.push({
      key: kind,
      label,
      weight: weights[kind],
      score: s,
      percent: Math.round(s * 100),
      points: Math.round(s * weights[kind] * 10) / 10,
      detail: `${have.length} of ${lines.length} ${kind} skills held`,
    });
  }
  const reqMatched = matched.filter((m) => m.importance === "required");
  if (reqMatched.length) {
    reasons.push(`You have required skills: ${reqMatched.slice(0, 6).map((m) => m.name).join(", ")}.`);
  }
  const verified = matched.filter((m) => m.evidence.includes("verified"));
  if (verified.length) {
    reasons.push(`Assessment-verified: ${verified.slice(0, 5).map((m) => m.name).join(", ")}.`);
  }
  const missReq = missing.filter((m) => m.importance === "required");
  if (missReq.length) {
    concerns.push(`Missing required skills: ${missReq.slice(0, 6).map((m) => m.name).join(", ")}.`);
  }

  // 4. Experience
  const minExp = Number(opportunity.min_experience_years || 0);
  const years = ctx.yearsExperience;
  if (minExp > 0) {
    const eScore = Math.min(1.0, years / minExp);
    components.push({
      key: "experience",
      label: "Work experience",
      weight: weights.experience,
      score: eScore,
      percent: Math.round(eScore * 100),
      points: Math.round(eScore * weights.experience * 10) / 10,
      detail: `${years} yrs vs ${minExp} yrs requested`,
    });
    if (eScore >= 1) reasons.push(`Your ${years} years of experience meets the ${minExp}-year requirement.`);
    else concerns.push(`Requests ${minExp} years of experience; you have ${years}.`);
  } else if (years > 0) {
    reasons.push(`You bring ${years} years of work/placement experience.`);
  }

  // 5. Certifications
  const certsNeeded = (opportunity.required_certifications || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (certsNeeded.length) {
    const held = ctx.certifications.map((c) => c.name.toLowerCase());
    const hits = certsNeeded.filter((c) => held.some((h) => h.includes(c.toLowerCase()) || c.toLowerCase().includes(h)));
    const cScore = hits.length / certsNeeded.length;
    components.push({
      key: "certifications",
      label: "Certifications",
      weight: weights.certifications,
      score: cScore,
      percent: Math.round(cScore * 100),
      points: Math.round(cScore * weights.certifications * 10) / 10,
      detail: `${hits.length} of ${certsNeeded.length} requested certifications`,
    });
    if (hits.length) reasons.push(`Relevant certifications: ${hits.join(", ")}.`);
    const lacking = certsNeeded.filter((c) => !hits.includes(c));
    if (lacking.length) concerns.push(`Requested certifications not on your profile: ${lacking.join(", ")}.`);
  }

  const totalW = components.reduce((acc, c) => acc + c.weight, 0);
  const base = totalW ? (components.reduce((acc, c) => acc + c.score * c.weight, 0) / totalW) * 100 : 0;

  // Required-skills adjustment
  const required = [...matched, ...missing].filter((l) => l.importance === "required");
  let adjustment = 1.0;
  if (required.length) {
    const reqTotalW = required.reduce((acc, l) => acc + l.weight, 0);
    const reqGotW = required.reduce((acc, l) => acc + l.weight * l.credit, 0);
    const coverage = reqTotalW ? reqGotW / reqTotalW : 1;
    adjustment = 0.5 + 0.5 * coverage;
    if (adjustment < 0.999) {
      concerns.push(`Score adjusted ×${adjustment.toFixed(2)} because you hold ${Math.round(coverage * 100)}% of the required-skill weight.`);
    }
  }

  const score = Math.round(base * adjustment);
  const { band, band_css } = bandFromScore(score);
  return {
    score,
    base_score: Math.round(base),
    adjustment: Math.round(adjustment * 100) / 100,
    adjustment_pct: Math.round(adjustment * 100),
    band,
    band_css,
    components,
    matched,
    missing,
    missing_required: missing.filter((m) => m.importance === "required"),
    reasons,
    concerns,
  };
}

export function gapAgainstCareerPath(db, ctx, careerPathId) {
  const reqs = db
    .prepare(
      `SELECT cps.*, s.name AS skill_name, sc.kind AS skill_kind
       FROM career_path_skills cps
       JOIN skills s ON s.id = cps.skill_id
       JOIN skill_categories sc ON sc.id = s.category_id
       WHERE cps.career_path_id = ?`
    )
    .all(careerPathId);
  const { byKind, matched, missing } = evaluateSkills(ctx.skillMap, reqs);
  const lines = [...(byKind.technical || []), ...(byKind.professional || [])];
  const s = skillComponentScore(lines);
  const score = Math.round((s || 0) * 100);
  const { band, band_css } = bandFromScore(score);
  return {
    score,
    base_score: score,
    adjustment: 1.0,
    adjustment_pct: 100,
    band,
    band_css,
    components: [],
    matched,
    missing,
    missing_required: missing.filter((m) => m.importance === "required"),
    reasons: [],
    concerns: [],
  };
}

export function openOpportunities(db) {
  const today = localTodayIso();
  return db
    .prepare(
      `SELECT o.*, op.name AS org_name, op.is_verified AS org_verified, s.name AS sector_name
       FROM opportunities o
       JOIN organization_profiles op ON op.id = o.organization_id
       LEFT JOIN sectors s ON s.id = o.sector_id
       WHERE o.status = 'open' AND o.deadline >= ? AND op.is_verified = 1
       ORDER BY o.created_at DESC`
    )
    .all(today);
}

export function opportunityRequirementsMap(db, oppIds) {
  const map = new Map();
  if (!oppIds.length) return map;
  const rows = db
    .prepare(
      `SELECT os.*, s.name AS skill_name, sc.kind AS skill_kind
       FROM opportunity_skills os
       JOIN skills s ON s.id = os.skill_id
       JOIN skill_categories sc ON sc.id = s.category_id
       WHERE os.opportunity_id IN (${oppIds.map(() => "?").join(",")})`
    )
    .all(...oppIds);
  for (const r of rows) {
    if (!map.has(r.opportunity_id)) map.set(r.opportunity_id, []);
    map.get(r.opportunity_id).push(r);
  }
  return map;
}

export function recommendOpportunities(db, profile, { limit = 10, minScore = 0, kinds = null } = {}) {
  let opps = openOpportunities(db);
  if (profile.open_to === "jobs") opps = opps.filter((o) => o.kind === "job");
  else if (profile.open_to === "placements") opps = opps.filter((o) => o.kind !== "job");
  if (kinds && kinds.length) opps = opps.filter((o) => kinds.includes(o.kind));

  const ctx = loadProfileMatchContext(db, profile);
  const reqMap = opportunityRequirementsMap(db, opps.map((o) => o.id));
  const results = [];
  for (const opp of opps) {
    const r = matchProfileToOpportunity(db, ctx, opp, reqMap.get(opp.id) || []);
    if (r.score >= minScore) results.push({ opp, match: r });
  }
  results.sort((a, b) => b.match.score - a.match.score || a.opp.deadline.localeCompare(b.opp.deadline));
  return results.slice(0, limit);
}

export function recommendTrainings(db, missingLines, limit = 6) {
  if (!missingLines || !missingLines.length) return [];
  const prioWeight = { High: 3, Medium: 2, Low: 1 };
  const want = new Map(missingLines.map((m) => [m.skill_id, prioWeight[m.priority] || 1]));
  const skillIds = [...want.keys()];
  const trainings = db
    .prepare(
      `SELECT DISTINCT t.*, op.name AS inst_name, op.is_verified AS inst_verified
       FROM training_opportunities t
       JOIN training_skills ts ON ts.training_id = t.id
       LEFT JOIN organization_profiles op ON op.id = t.institution_id
       WHERE t.is_active = 1 AND ts.skill_id IN (${skillIds.map(() => "?").join(",")})`
    )
    .all(...skillIds);

  const ranked = [];
  for (const t of trainings) {
    if (t.institution_id && !t.inst_verified) continue;
    const tSkills = db
      .prepare("SELECT s.id, s.name FROM skills s JOIN training_skills ts ON ts.skill_id = s.id WHERE ts.training_id = ?")
      .all(t.id);
    const covered = tSkills.filter((s) => want.has(s.id));
    const score = covered.reduce((acc, s) => acc + want.get(s.id), 0);
    ranked.push({ score, t, allSkills: tSkills, covered });
  }
  ranked.sort((a, b) => b.score - a.score || a.t.title.localeCompare(b.t.title));
  return ranked.slice(0, limit);
}

export function aggregateMissingSkills(db, profile, topN = 8) {
  const counter = new Map();
  const lines = new Map();
  for (const { match } of recommendOpportunities(db, profile, { limit: 15 })) {
    for (const m of match.missing) {
      counter.set(m.skill_id, (counter.get(m.skill_id) || 0) + (m.importance === "required" ? 2 : 1));
      if (!lines.has(m.skill_id)) lines.set(m.skill_id, m);
    }
  }
  return [...counter.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, topN)
    .map(([sid, count]) => ({ skill: lines.get(sid), gap_score: count }));
}

export function recommendCareerPaths(db, profile, limit = 4) {
  const ctx = loadProfileMatchContext(db, profile);
  const interests = (profile.career_interests || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const sectorIds = new Set(
    db.prepare("SELECT sector_id FROM graduate_profile_sectors WHERE profile_id = ?").all(profile.id).map((r) => r.sector_id)
  );
  const paths = db
    .prepare("SELECT cp.*, s.name AS sector_name FROM career_paths cp LEFT JOIN sectors s ON s.id = cp.sector_id ORDER BY cp.name")
    .all();

  const scored = paths.map((cp) => {
    const r = gapAgainstCareerPath(db, ctx, cp.id);
    let bonus = 0;
    if (cp.sector_id && sectorIds.has(cp.sector_id)) bonus += 10;
    const text = `${cp.name} ${cp.description} ${cp.typical_roles}`.toLowerCase();
    if (interests.some((i) => text.includes(i))) bonus += 15;
    return { total: r.score + bonus, cp, result: r };
  });
  scored.sort((a, b) => b.total - a.total);
  return scored.slice(0, limit);
}
