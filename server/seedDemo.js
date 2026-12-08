import { pathToFileURL } from "node:url";
import { openDatabase, withTransaction } from "./db.js";
import { loadProfileMatchContext, matchProfileToOpportunity } from "./matching.js";
import { seedCatalogue } from "./seedCatalogue.js";
import { hashPassword, validatePasswordStrength } from "./security.js";

const DOMAIN = "demo.gradmatch.test";

const ORGS = [
  ["hr.kafuedigital", "Mwansa", "Lungu", "employer", "Kafue Digital Solutions Ltd", "Information & Communication Technology", "lusaka", 1, "A Lusaka software house building fintech and e-government systems."],
  ["careers.luanshyaridge", "Peter", "Mulenga", "employer", "Luanshya Ridge Mining Services", "Mining & Minerals", "copperbelt", 1, "Contract mining, surveying and engineering services across the Copperbelt."],
  ["talent.mwelubank", "Grace", "Zulu", "employer", "Mwelu Community Bank", "Banking & Financial Services", "lusaka", 1, "A community bank serving SMEs and households in Lusaka, Central and Southern provinces."],
  ["placements.youthapprentice", "Joseph", "Sakala", "provider", "Lusaka Youth Apprenticeship Network", "Construction & Engineering", "lusaka", 1, "Connects young people with paid apprenticeships in construction, energy and manufacturing."],
  ["info.greenfieldagri", "Ruth", "Daka", "employer", "Greenfield Agri-Ventures", "Agriculture & Agribusiness", "central", 1, "Agro-processing and outgrower schemes in Central Province."],
  ["admin.pendingventures", "Brian", "Chileshe", "employer", "Pending Ventures Ltd", "Retail & Trade", "southern", 0, "Newly registered retail distributor awaiting verification."],
  ["courses.mosidigital", "Linda", "Kapembwa", "institution", "Mosi Digital Academy", "Education", "lusaka", 1, "Practical digital skills training for graduates and professionals."],
];

const OPPS = [
  [0, "Junior Full-Stack Developer", "job", "full_time", "lusaka", 3, "Computer Science, Software Engineering, Information Technology", 0, "", "K9,000 – K12,000 per month", [["JavaScript", "required", 3], ["React", "required", 3], ["Node.js", "required", 2], ["SQL", "required", 2], ["Git", "preferred", 1], ["Teamwork", "preferred", 1]], "Join our product team building payment and e-government platforms used across Zambia. You'll work on React front-ends and Node.js services."],
  [0, "Software Engineering Intern", "internship", "temporary", "lusaka", 0, "Computer Science, Software Engineering", 0, "", "Monthly stipend", [["Python", "required", 2], ["Git", "preferred", 1], ["HTML & CSS", "preferred", 1], ["Problem Solving", "required", 2], ["Communication", "preferred", 1]], "A 6-month paid internship for final-year students and recent graduates. Mentorship, real projects and a chance of permanent placement."],
  [0, "IT Support & Network Officer", "job", "full_time", "lusaka", 2, "Information Technology, Computer Science", 1, "CCNA", "", [["Computer Networking", "required", 3], ["IT Support", "required", 2], ["Linux Administration", "preferred", 2], ["Cybersecurity", "preferred", 1], ["Customer Service", "required", 1]], "Support 120 staff across two offices: network, devices, user accounts and helpdesk."],
  [1, "Graduate Mine Surveyor", "job", "full_time", "copperbelt", 3, "Mining Engineering, Geomatics, Surveying", 0, "", "", [["Mine Surveying", "required", 3], ["AutoCAD", "required", 2], ["Health & Safety (SHEQ)", "required", 3], ["Geology & GIS", "preferred", 2], ["Teamwork", "required", 1]], "Two-year graduate programme on open-pit and underground operations in Luanshya and Chingola."],
  [1, "Mechanical Maintenance Apprentice", "apprenticeship", "full_time", "copperbelt", 1, "Mechanical Engineering", 0, "", "Apprentice allowance", [["Mechanical Maintenance", "required", 3], ["Health & Safety (SHEQ)", "required", 2], ["Teamwork", "preferred", 1]], "An 18-month apprenticeship in plant and heavy-equipment maintenance."],
  [2, "Graduate Trainee – Finance", "job", "full_time", "lusaka", 3, "Accounting, Finance, Economics", 0, "", "", [["Accounting", "required", 3], ["Financial Reporting (IFRS)", "required", 2], ["Microsoft Excel", "required", 2], ["Taxation (ZRA)", "preferred", 1], ["Report Writing", "preferred", 1]], "A 12-month rotational programme across finance, credit and treasury."],
  [2, "Data Analyst", "job", "full_time", "lusaka", 3, "Statistics, Economics, Computer Science", 1, "", "", [["SQL", "required", 3], ["Data Analysis", "required", 3], ["Power BI", "required", 2], ["Microsoft Excel", "required", 2], ["Python", "preferred", 2], ["Report Writing", "required", 1]], "Analyse customer and loan data and build dashboards for management."],
  [3, "Electrical Installation Apprenticeship", "apprenticeship", "full_time", "lusaka", 1, "Electrical Engineering", 0, "", "Apprentice allowance", [["Electrical Installation", "required", 3], ["Health & Safety (SHEQ)", "required", 2], ["Teamwork", "preferred", 1]], "Work alongside licensed electricians on residential and commercial projects."],
  [3, "Construction Site Internship", "internship", "temporary", "lusaka", 2, "Civil Engineering, Construction", 0, "", "", [["AutoCAD", "preferred", 2], ["Health & Safety (SHEQ)", "required", 2], ["Project Management", "preferred", 1], ["Communication", "required", 1]], "Three-month site internship for civil engineering students."],
  [4, "Agribusiness Field Officer", "job", "full_time", "central", 2, "Agriculture, Agribusiness", 1, "", "", [["Agronomy", "required", 3], ["Farm Management", "required", 2], ["Communication", "required", 2], ["Data Analysis", "preferred", 1]], "Support 400 outgrower farmers in Mkushi and Kabwe with agronomy and record-keeping."],
  [5, "Sales Representative", "job", "full_time", "southern", 2, "", 0, "", "", [["Customer Service", "required", 2], ["Communication", "required", 2]], "Field sales for a new distributor (listing hidden until the organisation is verified)."],
];

const GRADS = [
  ["chanda", "Chanda", "Mwila", "graduate", 3, "Software Engineering", "University of Zambia", 2025, "lusaka", "Software Engineering graduate | Java · Python · SQL", [["Java", 3, null], ["Python", 3, 88], ["SQL", 3, 75], ["Git", 2, null], ["Problem Solving", 3, null], ["Teamwork", 3, null]], [["Software Development Intern", "Copperstone Systems", "internship", 14, 8]], [], "employers"],
  ["natasha", "Natasha", "Phiri", "student", 3, "Computer Science", "Copperbelt University", 2026, "copperbelt", "Final-year Computer Science student", [["Python", 2, null], ["HTML & CSS", 3, null], ["JavaScript", 2, null], ["Communication", 3, 83]], [], [], "applied"],
  ["mutale", "Mutale", "Banda", "graduate", 3, "Accounting", "University of Zambia", 2024, "lusaka", "BAcc graduate | ZICA candidate", [["Accounting", 4, 92], ["Microsoft Excel", 3, 83], ["Financial Reporting (IFRS)", 2, null], ["Taxation (ZRA)", 2, null], ["Report Writing", 3, null]], [["Accounts Assistant", "Kabwata Traders", "job", 18, null]], [["ZICA Technician", "ZICA", 2024]], "employers"],
  ["bwalya", "Bwalya", "Tembo", "graduate", 3, "Mining Engineering", "Copperbelt University", 2024, "copperbelt", "Mining Engineering graduate", [["Mine Surveying", 3, null], ["AutoCAD", 3, null], ["Health & Safety (SHEQ)", 2, null], ["Geology & GIS", 2, null]], [], [], "employers"],
  ["thandiwe", "Thandiwe", "Ngoma", "graduate", 3, "Statistics", "Mulungushi University", 2023, "central", "Statistician | Data & M&E", [["SQL", 3, 88], ["Data Analysis", 3, null], ["Microsoft Excel", 4, null], ["Statistics", 4, null], ["Power BI", 2, null]], [["M&E Assistant", "Rural Futures Trust", "job", 26, 4]], [], "employers"],
];

const EXTRA_GRADS = [
  ["kelvin", "Kelvin", "Mbewe", 3, "Civil Engineering", "employed", "Construction & Engineering", "Lusaka Builders Ltd", "Site Engineer"],
  ["memory", "Memory", "Chirwa", 2, "Nursing", "employed", "Health", "Ndola Clinic", "Registered Nurse"],
  ["john", "John", "Musonda", 3, "Economics", "seeking", null, "", ""],
  ["agnes", "Agnes", "Kalaba", 3, "Education", "employed", "Education", "Kabwe Secondary School", "Teacher"],
  ["moses", "Moses", "Siame", 2, "Information Technology", "internship", "Information & Communication Technology", "Kafue Digital Solutions Ltd", "IT Intern"],
  ["esther", "Esther", "Mumba", 5, "Public Health", "further_study", "Health", "University of Zambia", "MPH student"],
  ["patrick", "Patrick", "Bwale", 3, "Agriculture", "self_employed", "Agriculture & Agribusiness", "Bwale Farms", "Owner"],
  ["ireen", "Ireen", "Lubinda", 3, "Accounting", "seeking", null, "", ""],
];

function daysFromNow(days) {
  return new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
}

export function seedDemo(db, password, adminEmail = `admin@${DOMAIN}`) {
  const pwErrors = validatePasswordStrength(password);
  if (pwErrors.length) throw new Error(`Choose a stronger demo password: ${pwErrors.join(" ")}`);

  seedCatalogue(db);
  const now = new Date().toISOString();
  const pwHash = hashPassword(password);
  const sk = Object.fromEntries(db.prepare("SELECT id, name FROM skills").all().map((r) => [r.name, r.id]));
  const sectors = Object.fromEntries(db.prepare("SELECT id, name FROM sectors").all().map((r) => [r.name, r.id]));

  withTransaction(db, () => {
    const mkUser = (local, first, last, role, extra = {}) => {
      const email = `${local}@${DOMAIN}`;
      const existing = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
      if (existing) return [existing, false];
      const res = db
        .prepare(
          "INSERT INTO users (email, password_hash, first_name, last_name, role, email_verified, consent_given_at, is_staff, is_superuser, date_joined) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?)"
        )
        .run(email, pwHash, first, last, role, now, extra.is_staff ? 1 : 0, extra.is_superuser ? 1 : 0, now);
      return [db.prepare("SELECT * FROM users WHERE id = ?").get(Number(res.lastInsertRowid)), true];
    };

    if (!db.prepare("SELECT 1 FROM users WHERE email = ?").get(adminEmail)) {
      db.prepare(
        "INSERT INTO users (email, password_hash, first_name, last_name, role, email_verified, consent_given_at, is_staff, is_superuser, date_joined) VALUES (?, ?, 'Platform', 'Administrator', 'admin', 1, ?, 1, 1, ?)"
      ).run(adminEmail, pwHash, now, now);
    }

    const orgs = [];
    for (let idx = 0; idx < ORGS.length; idx++) {
      const [local, first, last, role, name, sector, prov, verified, desc] = ORGS[idx];
      const [u] = mkUser(local, first, last, role);
      let org = db.prepare("SELECT * FROM organization_profiles WHERE user_id = ?").get(u.id);
      if (!org) {
        const res = db
          .prepare(
            "INSERT INTO organization_profiles (user_id, name, kind, sector_id, province, is_verified, verified_at, description, website, registration_number, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
          )
          .run(u.id, name, role, sectors[sector], prov, verified, verified ? now : null, desc, `https://www.${local.split(".")[1]}.example`, `PACRA-${100000 + idx * 11111}`, now);
        org = db.prepare("SELECT * FROM organization_profiles WHERE id = ?").get(Number(res.lastInsertRowid));
      }
      orgs.push(org);
    }

    const inst = orgs[6];
    db.prepare("UPDATE training_opportunities SET institution_id = ? WHERE provider_name = 'Mosi Digital Academy' AND institution_id IS NULL").run(inst.id);

    const opps = [];
    for (let i = 0; i < OPPS.length; i++) {
      const [oi, title, kind, etype, prov, minq, fields, exp, certs, salary, reqs, desc] = OPPS[i];
      const org = orgs[oi];
      let opp = db.prepare("SELECT * FROM opportunities WHERE organization_id = ? AND title = ?").get(org.id, title);
      if (!opp) {
        const res = db
          .prepare(
            "INSERT INTO opportunities (organization_id, posted_by_id, title, kind, employment_type, sector_id, province, min_qualification, fields_of_study, min_experience_years, required_certifications, salary_info, description, responsibilities, eligibility, deadline, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
          )
          .run(
            org.id, org.user_id, title, kind, etype, org.sector_id, prov, minq, fields, exp, certs, salary, desc,
            "• Deliver assigned work to agreed standards\n• Collaborate with the wider team\n• Learn continuously and share knowledge",
            "Open to Zambian graduates and final-year students as indicated.",
            daysFromNow(20 + i * 3), now, now
          );
        opp = db.prepare("SELECT * FROM opportunities WHERE id = ?").get(Number(res.lastInsertRowid));
        for (const [sName, imp, w] of reqs) {
          db.prepare("INSERT INTO opportunity_skills (opportunity_id, skill_id, importance, weight) VALUES (?, ?, ?, ?)").run(opp.id, sk[sName], imp, w);
        }
      }
      opps.push(opp);
    }

    const grads = {};
    for (const [local, first, last, role, q, field, instName, year, prov, headline, skills, exps, certs, vis] of GRADS) {
      const [u, created] = mkUser(local, first, last, role);
      grads[local] = u;
      let p = db.prepare("SELECT * FROM graduate_profiles WHERE user_id = ?").get(u.id);
      if (!p) {
        const res = db.prepare("INSERT INTO graduate_profiles (user_id, updated_at) VALUES (?, ?)").run(u.id, now);
        p = db.prepare("SELECT * FROM graduate_profiles WHERE id = ?").get(Number(res.lastInsertRowid));
      }
      if (!created) continue;
      const interests = {
        "Software Engineering": "software development, backend development, fintech",
        "Computer Science": "web development, software development",
        Accounting: "audit, financial reporting, banking",
        "Mining Engineering": "mine planning, surveying",
        Statistics: "data analysis, monitoring and evaluation",
      }[field] || "";
      db.prepare(
        "UPDATE graduate_profiles SET headline = ?, status = ?, highest_qualification = ?, field_of_study = ?, institution_name = ?, graduation_year = ?, province = ?, visibility = ?, bio = ?, career_interests = ? WHERE id = ?"
      ).run(headline, role === "student" ? "student" : "graduate", q, field, instName, year, prov, vis, `${headline}. Motivated, reliable and eager to contribute to Zambia's growing ${field.toLowerCase()} sector.`, interests, p.id);
      db.prepare("INSERT INTO educations (profile_id, institution, qualification, programme, start_year, end_year) VALUES (?, ?, ?, ?, ?, ?)").run(p.id, instName, q, `Bachelor of ${field}`, year - 4, role === "graduate" ? year : null);
      for (const [sName, level, score] of skills) {
        db.prepare("INSERT INTO graduate_skills (profile_id, skill_id, level, verified_by_assessment, assessment_score) VALUES (?, ?, ?, ?, ?)").run(p.id, sk[sName], level, score ? 1 : 0, score);
      }
      for (const [title, orgName, kind, startM, endM] of exps) {
        db.prepare("INSERT INTO experiences (profile_id, title, organisation, kind, start_date, end_date, description) VALUES (?, ?, ?, ?, ?, ?, ?)").run(p.id, title, orgName, kind, daysFromNow(-30 * startM), endM ? daysFromNow(-30 * endM) : null, "Contributed to day-to-day operations and team projects.");
      }
      for (const [cName, issuer, y] of certs) {
        db.prepare("INSERT INTO certifications (profile_id, name, issuer, year) VALUES (?, ?, ?, ?)").run(p.id, cName, issuer, y);
      }
    }

    const flow = [
      ["chanda", 0, "shortlisted"], ["chanda", 1, "reviewing"], ["natasha", 1, "submitted"],
      ["mutale", 5, "interview"], ["thandiwe", 6, "offered"], ["bwalya", 3, "hired"], ["mutale", 6, "rejected"],
    ];
    const pathSteps = ["submitted", "reviewing", "shortlisted", "interview", "offered", "hired"];
    for (const [local, oi, status] of flow) {
      const u = grads[local];
      const opp = opps[oi];
      if (db.prepare("SELECT 1 FROM applications WHERE applicant_id = ? AND opportunity_id = ?").get(u.id, opp.id)) continue;
      const p = db.prepare("SELECT * FROM graduate_profiles WHERE user_id = ?").get(u.id);
      const r = matchProfileToOpportunity(db, loadProfileMatchContext(db, p), opp);
      const res = db
        .prepare("INSERT INTO applications (opportunity_id, applicant_id, match_score, status, cover_letter, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .run(opp.id, u.id, r.score, status, "I am excited to apply for this role and believe my skills are a strong fit.", now, now);
      const appId = Number(res.lastInsertRowid);
      const orgRow = orgs.find((o) => o.id === opp.organization_id);
      const steps = pathSteps.includes(status) ? pathSteps.slice(0, pathSteps.indexOf(status) + 1) : ["submitted", "reviewing", status];
      for (const st of steps) {
        db.prepare("INSERT INTO application_status_history (application_id, status, changed_by_id, changed_at) VALUES (?, ?, ?, ?)").run(appId, st, st === "submitted" ? u.id : orgRow.user_id, now);
      }
      if (status === "hired") {
        db.prepare("INSERT INTO employment_records (user_id, status, organisation, job_title, sector_id, start_date, source, opportunity_id, verified, recorded_by_id, created_at) VALUES (?, 'employed', ?, ?, ?, ?, 'platform', ?, 1, ?, ?)").run(u.id, orgRow.name, opp.title, opp.sector_id, daysFromNow(-20), opp.id, orgRow.user_id, now);
      }
    }

    if (!db.prepare("SELECT 1 FROM employment_records WHERE user_id = ? AND organisation = 'Kabwata Traders'").get(grads.mutale.id)) {
      db.prepare("INSERT INTO employment_records (user_id, status, organisation, job_title, sector_id, start_date, source, created_at) VALUES (?, 'employed', 'Kabwata Traders', 'Accounts Assistant', ?, ?, 'graduate', ?)").run(grads.mutale.id, sectors["Retail & Trade"], daysFromNow(-540), now);
    }
    for (let i = 0; i < EXTRA_GRADS.length; i++) {
      const [local, first, last, q, field, status, sector, orgName, title] = EXTRA_GRADS[i];
      const [u, created] = mkUser(local, first, last, "graduate");
      if (created) {
        db.prepare("INSERT INTO graduate_profiles (user_id, highest_qualification, field_of_study, visibility, updated_at) VALUES (?, ?, ?, 'private', ?)").run(u.id, q, field, now);
        db.prepare("INSERT INTO employment_records (user_id, status, organisation, job_title, sector_id, start_date, verified, source, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").run(u.id, status, orgName, title, sector ? sectors[sector] : null, daysFromNow(-(30 + i * 35)), i % 2, i % 2 ? "graduate" : "admin", now);
      }
    }

    if (!db.prepare("SELECT 1 FROM content_reports").get()) {
      db.prepare("INSERT INTO content_reports (reporter_id, opportunity_id, reason, details, created_at) VALUES (?, ?, 'misleading', ?, ?)").run(grads.natasha.id, opps[4].id, "The allowance amount is not stated anywhere — please confirm it is paid.", now);
    }
    if (!db.prepare("SELECT 1 FROM correction_requests").get()) {
      db.prepare("INSERT INTO correction_requests (user_id, subject, details, created_at) VALUES (?, 'Update my graduation year', 'My graduation year should be 2023, not 2022, on my verified education record.', ?)").run(grads.thandiwe.id, now);
    }
  });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pwIdx = process.argv.indexOf("--password");
  const pw = pwIdx !== -1 ? process.argv[pwIdx + 1] : process.env.DEMO_PASSWORD || "Demo#2026pass";
  const db = openDatabase();
  seedDemo(db, pw);
  console.log(`Demo data ready (admin: admin@${DOMAIN}, graduate: chanda@${DOMAIN}, employer: hr.kafuedigital@${DOMAIN}, password: ${pw})`);
  db.close();
}
