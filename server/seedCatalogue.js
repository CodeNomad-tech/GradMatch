import { pathToFileURL } from "node:url";
import { openDatabase, withTransaction } from "./db.js";

export const SECTORS = [
  "Information & Communication Technology",
  "Mining & Minerals",
  "Banking & Financial Services",
  "Agriculture & Agribusiness",
  "Health",
  "Education",
  "Energy & Utilities",
  "Construction & Engineering",
  "Manufacturing",
  "Tourism & Hospitality",
  "Public Sector & NGOs",
  "Telecommunications",
  "Transport & Logistics",
  "Retail & Trade",
  "Media & Creative",
];

export const SKILLS = [
  ["Programming & Software", "technical", ["Python", "Java", "JavaScript", "TypeScript", "C#", "PHP", "React", "Node.js", "Django", "HTML & CSS", "Git", "REST APIs", "Android Development"]],
  ["Data & Analytics", "technical", ["SQL", "Data Analysis", "Microsoft Excel", "Power BI", "Statistics", "Machine Learning"]],
  ["Networks & Infrastructure", "technical", ["Computer Networking", "Linux Administration", "Cybersecurity", "Cloud Computing (AWS/Azure)", "IT Support"]],
  ["Engineering & Technical", "technical", ["AutoCAD", "Electrical Installation", "Mine Surveying", "Mechanical Maintenance", "Health & Safety (SHEQ)", "Geology & GIS"]],
  ["Business & Finance", "technical", ["Accounting", "Financial Reporting (IFRS)", "Bookkeeping & Pastel", "Taxation (ZRA)", "Procurement", "Digital Marketing", "Project Management"]],
  ["Agriculture & Health", "technical", ["Agronomy", "Farm Management", "Clinical Care", "Public Health"]],
  ["Professional Skills", "professional", ["Communication", "Teamwork", "Problem Solving", "Time Management", "Leadership", "Customer Service", "Report Writing", "Critical Thinking", "Adaptability"]],
];

export const ASSESSMENTS = [
  ["Python", "Python Fundamentals", "Core Python syntax, data types, control flow and functions.", [
    ["What is the output of len([1, 2, [3, 4]])?", ["4", "3", "2", "Error"], 1],
    ["Which keyword defines a function in Python?", ["func", "define", "def", "function"], 2],
    ["Which data type is immutable?", ["list", "dict", "set", "tuple"], 3],
    ["What does `x = [i*2 for i in range(3)]` produce?", ["[0, 2, 4]", "[2, 4, 6]", "[0, 1, 2]", "[1, 2, 3]"], 0],
    ["How do you handle an exception?", ["try/except", "catch/throw", "do/rescue", "if/error"], 0],
    ["Which method adds an item to the end of a list?", ["add()", "push()", "append()", "insert_end()"], 2],
    ["What is `3 // 2` in Python 3?", ["1.5", "1", "2", "0"], 1],
    ["Which statement imports only `sqrt` from math?", ["import math.sqrt", "from math import sqrt", "include math.sqrt", "using math.sqrt"], 1],
  ]],
  ["SQL", "SQL & Relational Databases", "Querying, joins, aggregation and keys.", [
    ["Which clause filters rows after aggregation?", ["WHERE", "HAVING", "GROUP BY", "ORDER BY"], 1],
    ["Which JOIN returns only matching rows from both tables?", ["LEFT JOIN", "FULL JOIN", "INNER JOIN", "CROSS JOIN"], 2],
    ["A primary key must be…", ["Unique and not null", "Text only", "Nullable", "Duplicated"], 0],
    ["Which function counts rows?", ["SUM()", "COUNT()", "TOTAL()", "NUM()"], 1],
    ["Which statement removes a table entirely?", ["DELETE TABLE", "REMOVE TABLE", "DROP TABLE", "TRUNCATE ROWS"], 2],
    ["What prevents SQL injection in application code?", ["String concatenation", "Parameterised queries", "Using SELECT *", "Disabling indexes"], 1],
    ["Which keyword sorts results?", ["SORT BY", "ORDER BY", "ARRANGE", "GROUP BY"], 1],
    ["A foreign key…", ["References a key in another table", "Is always text", "Must be the first column", "Encrypts data"], 0],
  ]],
  ["JavaScript", "JavaScript Essentials", "Variables, functions, arrays and the DOM.", [
    ["Which declares a block-scoped variable that cannot be reassigned?", ["var", "let", "const", "static"], 2],
    ["What does `===` check?", ["Value only", "Type only", "Value and type", "Reference only"], 2],
    ["Which method creates a new array with transformed items?", ["forEach", "map", "push", "splice"], 1],
    ["What is the result of `typeof null`?", ["'null'", "'object'", "'undefined'", "'number'"], 1],
    ["How do you select an element by id?", ["document.getElementById()", "document.id()", "window.find()", "dom.select()"], 0],
    ["Which keyword waits for a Promise inside an async function?", ["yield", "wait", "await", "then"], 2],
    ["JSON.parse() does what?", ["Converts object to string", "Converts JSON string to object", "Validates HTML", "Encrypts data"], 1],
  ]],
  ["Microsoft Excel", "Microsoft Excel for Work", "Formulas, references and data tools.", [
    ["Which function adds a range of cells?", ["ADD()", "SUM()", "TOTAL()", "PLUS()"], 1],
    ["What does $A$1 represent?", ["Relative reference", "Absolute reference", "Named range", "Error"], 1],
    ["Which function looks up a value in the first column of a table?", ["HLOOKUP", "VLOOKUP", "INDEXOF", "FIND"], 1],
    ["Which tool summarises large datasets interactively?", ["PivotTable", "Freeze Panes", "Format Painter", "Spell Check"], 0],
    ['=IF(A1>50,"Pass","Fail") returns what when A1 is 50?', ["Pass", "Fail", "Error", "50"], 1],
    ["Which function counts non-empty cells?", ["COUNT", "COUNTA", "COUNTBLANK", "SUMIF"], 1],
  ]],
  ["Accounting", "Accounting Principles", "Double entry, financial statements and basic ratios.", [
    ["The accounting equation is…", ["Assets = Liabilities + Equity", "Assets = Revenue − Expenses", "Equity = Assets + Liabilities", "Profit = Assets − Equity"], 0],
    ["A debit to an asset account…", ["Decreases it", "Increases it", "Has no effect", "Closes it"], 1],
    ["Which statement shows financial position at a point in time?", ["Income statement", "Cash flow statement", "Statement of financial position", "Budget"], 2],
    ["Depreciation is…", ["A cash outflow", "Allocation of an asset's cost over its useful life", "A liability", "Revenue"], 1],
    ["The current ratio is…", ["Current assets ÷ current liabilities", "Profit ÷ sales", "Debt ÷ equity", "Sales ÷ assets"], 0],
    ["Accrual accounting records revenue when…", ["Cash is received", "It is earned", "The year ends", "Tax is paid"], 1],
  ]],
  ["Computer Networking", "Networking Fundamentals", "OSI model, IP addressing and protocols.", [
    ["Which OSI layer handles routing?", ["Data Link", "Network", "Transport", "Session"], 1],
    ["Default port for HTTPS?", ["80", "21", "443", "25"], 2],
    ["Which protocol assigns IP addresses automatically?", ["DNS", "DHCP", "FTP", "ARP"], 1],
    ["How many usable hosts in a /24 subnet?", ["256", "254", "255", "128"], 1],
    ["TCP differs from UDP because TCP is…", ["Connectionless", "Connection-oriented and reliable", "Faster always", "Only for video"], 1],
    ["DNS translates…", ["MAC to IP", "Domain names to IP addresses", "IP to ports", "Files to packets"], 1],
  ]],
  ["Cybersecurity", "Cybersecurity Awareness", "Threats, controls and good practice.", [
    ["Phishing is…", ["A firewall type", "Tricking users into revealing information", "A backup method", "Encryption"], 1],
    ["Which is the strongest authentication?", ["Password only", "Security question", "Multi-factor authentication", "Username only"], 2],
    ["Hashing passwords is used to…", ["Make them reversible", "Store them so they can't be read back", "Compress them", "Share them"], 1],
    ["The principle of least privilege means…", ["Everyone is an admin", "Users get only the access they need", "No passwords", "Shared accounts"], 1],
    ["XSS attacks inject…", ["SQL into databases", "Malicious scripts into web pages", "Viruses into USBs", "Packets into routers"], 1],
    ["HTTPS protects data…", ["At rest on disk", "In transit", "In printouts", "In memory only"], 1],
  ]],
  ["Project Management", "Project Management Basics", "Scope, scheduling and stakeholders.", [
    ["The triple constraint is…", ["Scope, time, cost", "People, process, tools", "Plan, do, check", "Risk, issue, change"], 0],
    ["A Gantt chart shows…", ["Budgets", "Task schedule over time", "Org structure", "Risks"], 1],
    ["The critical path is…", ["The cheapest path", "The longest sequence of dependent tasks", "Optional tasks", "The first milestone"], 1],
    ["In Scrum, a sprint is…", ["A fixed time-box of work", "A meeting", "A document", "A role"], 0],
    ["A stakeholder is…", ["Only the sponsor", "Anyone affected by or affecting the project", "Only the team", "The customer only"], 1],
    ["Scope creep is…", ["Planned change", "Uncontrolled growth in scope", "A risk register", "Delay in funding"], 1],
  ]],
  ["Communication", "Workplace Communication", "Professional written and verbal communication.", [
    ["The best subject line for a job application email is…", ["Hi", "Application: Junior Accountant – Jane Banda", "URGENT!!!", "(no subject)"], 1],
    ["Active listening involves…", ["Interrupting with solutions", "Paraphrasing and asking clarifying questions", "Checking your phone", "Waiting to speak"], 1],
    ["A professional report should start with…", ["An executive summary", "Appendices", "Jokes", "References"], 0],
    ["When you disagree with a manager you should…", ["Ignore the instruction", "Raise it respectfully with reasons", "Complain to colleagues", "Post online"], 1],
    ["Feedback is most useful when it is…", ["Vague", "Specific and timely", "Delayed by months", "Personal"], 1],
    ["In a presentation, slides should…", ["Contain full paragraphs", "Support key points concisely", "Be read word for word", "Use many fonts"], 1],
  ]],
  ["Problem Solving", "Problem Solving & Reasoning", "Logical reasoning and structured problem solving.", [
    ["The first step in solving a problem is to…", ["Implement a fix", "Define the problem clearly", "Blame someone", "Skip analysis"], 1],
    ["If all A are B and all B are C, then…", ["All C are A", "All A are C", "No A are C", "Some C are not B"], 1],
    ["Root cause analysis aims to…", ["Fix symptoms quickly", "Find the underlying cause", "Assign blame", "Document only"], 1],
    ["Next number: 2, 6, 12, 20, 30, …", ["40", "42", "36", "44"], 1],
    ["A good way to compare options is…", ["Choose the first", "Use criteria and weigh pros/cons", "Ask randomly", "Avoid deciding"], 1],
    ["Brainstorming works best when…", ["Ideas are judged immediately", "Judgement is deferred", "Only seniors speak", "It's done alone"], 1],
  ]],
];

export const CAREER_PATHS = [
  ["Software Developer", "Information & Communication Technology", "Design, build and maintain web and mobile applications for Zambian businesses and institutions.", "Junior developer, Full-stack developer, Mobile developer", [
    ["JavaScript", "required", 3], ["Python", "required", 2], ["SQL", "required", 2], ["Git", "required", 2], ["React", "preferred", 2], ["REST APIs", "preferred", 2], ["Problem Solving", "required", 2], ["Teamwork", "preferred", 1],
  ]],
  ["Data Analyst", "Banking & Financial Services", "Turn data into insight for banks, telecoms, NGOs and government.", "Data analyst, BI analyst, M&E officer", [
    ["SQL", "required", 3], ["Microsoft Excel", "required", 3], ["Data Analysis", "required", 3], ["Power BI", "preferred", 2], ["Statistics", "required", 2], ["Python", "preferred", 2], ["Report Writing", "required", 2],
  ]],
  ["Network & Systems Administrator", "Telecommunications", "Keep networks, servers and cloud services running securely.", "IT support officer, Network engineer, Systems administrator", [
    ["Computer Networking", "required", 3], ["Linux Administration", "required", 2], ["Cybersecurity", "required", 2], ["IT Support", "required", 2], ["Cloud Computing (AWS/Azure)", "preferred", 2], ["Problem Solving", "required", 1],
  ]],
  ["Cybersecurity Analyst", "Information & Communication Technology", "Protect organisations against cyber threats and respond to incidents.", "SOC analyst, Security officer", [
    ["Cybersecurity", "required", 3], ["Computer Networking", "required", 2], ["Linux Administration", "required", 2], ["Python", "preferred", 1], ["Critical Thinking", "required", 2], ["Report Writing", "preferred", 1],
  ]],
  ["Accountant", "Banking & Financial Services", "Prepare and analyse financial information; work towards ZICA professional qualifications.", "Accounts assistant, Auditor, Financial accountant", [
    ["Accounting", "required", 3], ["Financial Reporting (IFRS)", "required", 2], ["Microsoft Excel", "required", 2], ["Taxation (ZRA)", "preferred", 2], ["Bookkeeping & Pastel", "preferred", 2], ["Report Writing", "required", 1],
  ]],
  ["Mining Engineer / Technician", "Mining & Minerals", "Plan and support safe, efficient mining operations on the Copperbelt and North-Western Province.", "Graduate mining engineer, Mine surveyor, Shift supervisor", [
    ["Mine Surveying", "required", 3], ["AutoCAD", "required", 2], ["Health & Safety (SHEQ)", "required", 3], ["Geology & GIS", "preferred", 2], ["Leadership", "preferred", 1], ["Teamwork", "required", 1],
  ]],
  ["Agribusiness Officer", "Agriculture & Agribusiness", "Support farmers, cooperatives and agro-processors to grow productivity and market access.", "Extension officer, Farm manager, Agribusiness analyst", [
    ["Agronomy", "required", 3], ["Farm Management", "required", 2], ["Data Analysis", "preferred", 1], ["Communication", "required", 2], ["Project Management", "preferred", 1],
  ]],
  ["Digital Marketer", "Media & Creative", "Grow brands online through content, social media and analytics.", "Social media officer, Digital marketing assistant", [
    ["Digital Marketing", "required", 3], ["Communication", "required", 2], ["Data Analysis", "preferred", 1], ["HTML & CSS", "preferred", 1], ["Customer Service", "preferred", 1], ["Critical Thinking", "required", 1],
  ]],
];

export const TRAININGS = [
  ["Full-Stack JavaScript Bootcamp", "Mosi Digital Academy", "workshop", "blended", "lusaka", "12 weeks", "K6,500", ["JavaScript", "React", "Node.js", "Git", "REST APIs"], "An intensive, project-based bootcamp covering modern JavaScript, React front-ends and Node.js APIs."],
  ["Python for Data Analysis", "Mosi Digital Academy", "course", "online", "remote", "6 weeks", "K2,200", ["Python", "Data Analysis", "Statistics"], "Learn pandas, visualisation and basic statistics using Zambian public datasets."],
  ["SQL & Database Design", "Kafue Tech Institute", "course", "in_person", "lusaka", "4 weeks", "K1,800", ["SQL"], "Relational design, normalisation and practical querying with PostgreSQL and MySQL."],
  ["Power BI Dashboards for Business", "Kafue Tech Institute", "course", "blended", "copperbelt", "3 weeks", "K1,500", ["Power BI", "Data Analysis", "Microsoft Excel"], "Build interactive dashboards and reports from Excel and SQL sources."],
  ["Advanced Excel for the Workplace", "Zambezi Professional Skills Centre", "course", "in_person", "lusaka", "2 weeks", "K950", ["Microsoft Excel"], "PivotTables, lookups, dashboards and automation for office professionals."],
  ["Networking Essentials (CCNA-aligned)", "Copperbelt ICT Training Centre", "certification", "in_person", "copperbelt", "10 weeks", "K4,000", ["Computer Networking", "IT Support"], "Prepares learners for an entry-level networking certification."],
  ["Linux & Cloud Foundations", "Copperbelt ICT Training Centre", "course", "online", "remote", "6 weeks", "K2,500", ["Linux Administration", "Cloud Computing (AWS/Azure)"], "Command line, server administration and core cloud services."],
  ["Cybersecurity Fundamentals", "Copperbelt ICT Training Centre", "certification", "blended", "copperbelt", "8 weeks", "K3,800", ["Cybersecurity", "Computer Networking"], "Threats, controls, incident response and secure configuration."],
  ["IFRS & Financial Reporting Short Course", "Zambezi Professional Skills Centre", "course", "in_person", "lusaka", "5 days", "K2,000", ["Financial Reporting (IFRS)", "Accounting"], "Practical IFRS for graduate accountants preparing for professional exams."],
  ["Pastel & Practical Bookkeeping", "Zambezi Professional Skills Centre", "course", "in_person", "southern", "3 weeks", "K1,200", ["Bookkeeping & Pastel", "Accounting", "Taxation (ZRA)"], "Hands-on bookkeeping, payroll basics and ZRA tax returns."],
  ["Mine Safety & SHEQ Certificate", "Northern Mining Skills Institute", "certification", "in_person", "north_western", "4 weeks", "K3,000", ["Health & Safety (SHEQ)", "Mine Surveying"], "Safety, health, environment and quality management for mining operations."],
  ["AutoCAD for Engineers", "Northern Mining Skills Institute", "course", "in_person", "copperbelt", "4 weeks", "K2,400", ["AutoCAD"], "2D drafting and 3D modelling for mining and civil engineering."],
  ["Project Management Fundamentals", "Zambezi Professional Skills Centre", "course", "online", "remote", "6 weeks", "K1,600", ["Project Management", "Leadership", "Time Management"], "Plan, schedule and deliver projects using traditional and agile methods."],
  ["Workplace Communication & Report Writing", "Zambezi Professional Skills Centre", "workshop", "in_person", "lusaka", "3 days", "K600", ["Communication", "Report Writing", "Teamwork"], "Emails, reports, presentations and professional etiquette."],
  ["Digital Marketing Professional", "Mosi Digital Academy", "certification", "online", "remote", "8 weeks", "K2,000", ["Digital Marketing", "Data Analysis", "Communication"], "Social media, SEO, content and analytics for growing brands."],
  ["Conservation Agriculture & Farm Business", "Chongwe Agricultural Training Centre", "course", "in_person", "lusaka", "6 weeks", "K1,000", ["Agronomy", "Farm Management"], "Climate-smart farming practices and farm business planning."],
  ["Free: Git & GitHub Crash Course", "Open learning resource", "online", "online", "remote", "Self-paced", "Free", ["Git"], "Version control fundamentals with practical exercises."],
];

export function seedCatalogue(db) {
  const now = new Date().toISOString();
  return withTransaction(db, () => {
    for (const s of SECTORS) {
      db.prepare("INSERT OR IGNORE INTO sectors (name) VALUES (?)").run(s);
    }
    for (const [cat, kind, names] of SKILLS) {
      db.prepare("INSERT OR IGNORE INTO skill_categories (name, kind) VALUES (?, ?)").run(cat, kind);
      const catRow = db.prepare("SELECT id FROM skill_categories WHERE name = ?").get(cat);
      for (const n of names) {
        db.prepare("INSERT OR IGNORE INTO skills (name, category_id) VALUES (?, ?)").run(n, catRow.id);
      }
    }
    const sk = Object.fromEntries(db.prepare("SELECT id, name FROM skills").all().map((r) => [r.name, r.id]));
    const sec = Object.fromEntries(db.prepare("SELECT id, name FROM sectors").all().map((r) => [r.name, r.id]));

    for (const [skill, title, desc, qs] of ASSESSMENTS) {
      const existing = db.prepare("SELECT id FROM assessments WHERE title = ?").get(title);
      if (!existing) {
        const res = db
          .prepare("INSERT INTO assessments (title, skill_id, description, created_at) VALUES (?, ?, ?, ?)")
          .run(title, sk[skill], desc, now);
        const aid = Number(res.lastInsertRowid);
        qs.forEach(([text, choices, correctIdx], i) => {
          const qRes = db
            .prepare("INSERT INTO questions (assessment_id, text, sort_order) VALUES (?, ?, ?)")
            .run(aid, text, i);
          const qid = Number(qRes.lastInsertRowid);
          choices.forEach((ch, j) => {
            db.prepare("INSERT INTO choices (question_id, text, is_correct) VALUES (?, ?, ?)").run(
              qid,
              ch,
              j === correctIdx ? 1 : 0
            );
          });
        });
      }
    }

    for (const [name, sectorName, desc, roles, reqs] of CAREER_PATHS) {
      const existing = db.prepare("SELECT id FROM career_paths WHERE name = ?").get(name);
      if (!existing) {
        const res = db
          .prepare("INSERT INTO career_paths (name, sector_id, description, typical_roles) VALUES (?, ?, ?, ?)")
          .run(name, sec[sectorName] || null, desc, roles);
        const cpid = Number(res.lastInsertRowid);
        for (const [skillName, imp, w] of reqs) {
          db.prepare("INSERT INTO career_path_skills (career_path_id, skill_id, importance, weight) VALUES (?, ?, ?, ?)").run(
            cpid,
            sk[skillName],
            imp,
            w
          );
        }
      }
    }

    for (const [title, provider, kind, mode, prov, dur, cost, skills, desc] of TRAININGS) {
      const existing = db.prepare("SELECT id FROM training_opportunities WHERE title = ?").get(title);
      if (!existing) {
        const res = db
          .prepare(
            "INSERT INTO training_opportunities (provider_name, title, kind, mode, province, duration, cost, description, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
          )
          .run(provider, title, kind, mode, prov, dur, cost, desc, now);
        const tid = Number(res.lastInsertRowid);
        for (const sName of skills) {
          db.prepare("INSERT OR IGNORE INTO training_skills (training_id, skill_id) VALUES (?, ?)").run(tid, sk[sName]);
        }
      }
    }

    return {
      sectors: db.prepare("SELECT COUNT(*) AS c FROM sectors").get().c,
      skills: db.prepare("SELECT COUNT(*) AS c FROM skills").get().c,
      assessments: db.prepare("SELECT COUNT(*) AS c FROM assessments").get().c,
      careerPaths: db.prepare("SELECT COUNT(*) AS c FROM career_paths").get().c,
      trainings: db.prepare("SELECT COUNT(*) AS c FROM training_opportunities").get().c,
    };
  });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const db = openDatabase();
  const counts = seedCatalogue(db);
  console.log(
    `Catalogue ready: ${counts.sectors} sectors, ${counts.skills} skills, ${counts.assessments} assessments, ${counts.careerPaths} career paths, ${counts.trainings} trainings.`
  );
  db.close();
}
