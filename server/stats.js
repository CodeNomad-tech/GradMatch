import { EMPLOYMENT_RECORD_STATUSES, QUALIFICATIONS, labelFor } from "./constants.js";
import { localTodayIso } from "./security.js";

const OUTCOME_STATUSES = new Set(["employed", "self_employed", "internship", "apprenticeship"]);
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function employmentSummary(db) {
  const seekersCount = db
    .prepare("SELECT COUNT(*) AS c FROM users WHERE role IN ('student', 'graduate') AND is_active = 1")
    .get().c;
  const gradRows = db
    .prepare(
      `SELECT u.id, gp.highest_qualification
       FROM users u
       LEFT JOIN graduate_profiles gp ON gp.user_id = u.id
       WHERE u.role = 'graduate' AND u.is_active = 1`
    )
    .all();
  const gradIds = new Set(gradRows.map((g) => g.id));

  const records = db
    .prepare(
      `SELECT er.*, s.name AS sector_name
       FROM employment_records er
       LEFT JOIN sectors s ON s.id = er.sector_id
       ORDER BY er.user_id ASC, er.start_date ASC, er.id ASC`
    )
    .all();

  const latest = new Map();
  for (const r of records) {
    if (gradIds.has(r.user_id)) latest.set(r.user_id, r);
  }

  const statusCountsRaw = new Map();
  const sectorCountsRaw = new Map();
  let employed = 0;
  let placed = 0;

  for (const r of latest.values()) {
    if (r.end_date) continue;
    statusCountsRaw.set(r.status, (statusCountsRaw.get(r.status) || 0) + 1);
    if (r.status === "employed" || r.status === "self_employed") employed += 1;
    if (OUTCOME_STATUSES.has(r.status)) {
      placed += 1;
      const sec = r.sector_name || "Unspecified";
      sectorCountsRaw.set(sec, (sectorCountsRaw.get(sec) || 0) + 1);
    }
  }

  const totalGrads = gradIds.size;
  const byQualification = {};
  for (const g of gradRows) {
    const label = labelFor(QUALIFICATIONS, g.highest_qualification ?? 0, "No minimum");
    if (!byQualification[label]) byQualification[label] = { total: 0, employed: 0, rate: 0 };
    byQualification[label].total += 1;
    const r = latest.get(g.id);
    if (r && !r.end_date && (r.status === "employed" || r.status === "self_employed")) {
      byQualification[label].employed += 1;
    }
  }
  for (const v of Object.values(byQualification)) {
    v.rate = v.total ? Math.round((v.employed / v.total) * 100) : 0;
  }

  const todayStr = localTodayIso();
  let y = Number(todayStr.slice(0, 4));
  let m = Number(todayStr.slice(5, 7));
  const months = [];
  for (let i = 0; i < 12; i++) {
    months.push([y, m]);
    m -= 1;
    if (m === 0) {
      y -= 1;
      m = 12;
    }
  }
  months.reverse();

  const monthCounts = new Map();
  for (const r of records) {
    if (!OUTCOME_STATUSES.has(r.status) || !r.start_date) continue;
    const key = `${r.start_date.slice(0, 4)}-${Number(r.start_date.slice(5, 7))}`;
    monthCounts.set(key, (monthCounts.get(key) || 0) + 1);
  }

  const statusCounts = {};
  for (const [k, v] of statusCountsRaw.entries()) {
    statusCounts[labelFor(EMPLOYMENT_RECORD_STATUSES, k, k)] = v;
  }

  const sectorCounts = Object.fromEntries(
    [...sectorCountsRaw.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)
  );

  const platformPlacements = db.prepare("SELECT COUNT(*) AS c FROM employment_records WHERE source = 'platform'").get().c;
  const recordsTotal = db.prepare("SELECT COUNT(*) AS c FROM employment_records").get().c;
  const recordsUnverified = db.prepare("SELECT COUNT(*) AS c FROM employment_records WHERE verified = 0").get().c;

  return {
    total_seekers: seekersCount,
    total_graduates: totalGrads,
    employed,
    placed,
    employment_rate: totalGrads ? Math.round((employed / totalGrads) * 100) : 0,
    placement_rate: totalGrads ? Math.round((placed / totalGrads) * 100) : 0,
    no_record: totalGrads - latest.size,
    status_counts: statusCounts,
    sector_counts: sectorCounts,
    by_qualification: byQualification,
    monthly_labels: months.map(([yy, mm]) => `${MONTH_NAMES[mm - 1]} ${String(yy).slice(2)}`),
    monthly_values: months.map(([yy, mm]) => monthCounts.get(`${yy}-${mm}`) || 0),
    platform_placements: platformPlacements,
    records_total: recordsTotal,
    records_unverified: recordsUnverified,
  };
}
