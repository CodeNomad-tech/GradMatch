export const PROVINCES = [
  { value: "central", label: "Central" },
  { value: "copperbelt", label: "Copperbelt" },
  { value: "eastern", label: "Eastern" },
  { value: "luapula", label: "Luapula" },
  { value: "lusaka", label: "Lusaka" },
  { value: "muchinga", label: "Muchinga" },
  { value: "northern", label: "Northern" },
  { value: "north_western", label: "North-Western" },
  { value: "southern", label: "Southern" },
  { value: "western", label: "Western" },
  { value: "remote", label: "Remote / Any" },
];

export const QUALIFICATIONS = [
  { value: 0, label: "No minimum" },
  { value: 1, label: "Certificate" },
  { value: 2, label: "Diploma" },
  { value: 3, label: "Bachelor's Degree" },
  { value: 4, label: "Postgraduate Diploma / Honours" },
  { value: 5, label: "Master's Degree" },
  { value: 6, label: "Doctorate (PhD)" },
];

export const SKILL_LEVELS = [
  { value: 1, label: "Beginner" },
  { value: 2, label: "Intermediate" },
  { value: 3, label: "Advanced" },
  { value: 4, label: "Expert" },
];

export const PROFILE_STATUSES = [
  { value: "student", label: "Currently studying" },
  { value: "graduate", label: "Graduated" },
];

export const OPEN_TO_CHOICES = [
  { value: "all", label: "Jobs, internships & apprenticeships" },
  { value: "jobs", label: "Jobs only" },
  { value: "placements", label: "Internships & apprenticeships only" },
];

export const VISIBILITY_CHOICES = [
  { value: "employers", label: "Visible to verified employers" },
  { value: "applied", label: "Only employers I apply to" },
  { value: "private", label: "Private (only me)" },
];

export const EXPERIENCE_KINDS = [
  { value: "job", label: "Employment" },
  { value: "internship", label: "Internship" },
  { value: "apprenticeship", label: "Apprenticeship" },
  { value: "volunteer", label: "Volunteer" },
  { value: "attachment", label: "Industrial attachment" },
];

export const OPPORTUNITY_KINDS = [
  { value: "job", label: "Job" },
  { value: "internship", label: "Internship" },
  { value: "apprenticeship", label: "Apprenticeship" },
];

export const EMPLOYMENT_TYPES = [
  { value: "full_time", label: "Full-time" },
  { value: "part_time", label: "Part-time" },
  { value: "contract", label: "Contract" },
  { value: "temporary", label: "Temporary / Fixed-term" },
];

export const ALL_OPPORTUNITY_STATUSES = [
  { value: "draft", label: "Draft" },
  { value: "open", label: "Open" },
  { value: "closed", label: "Closed" },
  { value: "removed", label: "Removed by admin" },
];

export const OPPORTUNITY_STATUSES = ALL_OPPORTUNITY_STATUSES.filter((s) => s.value !== "removed");

export const APPLICATION_STATUSES = [
  { value: "submitted", label: "Submitted" },
  { value: "reviewing", label: "Under review" },
  { value: "shortlisted", label: "Shortlisted" },
  { value: "interview", label: "Interview" },
  { value: "offered", label: "Offer made" },
  { value: "hired", label: "Hired / Placed" },
  { value: "rejected", label: "Not successful" },
  { value: "withdrawn", label: "Withdrawn" },
];

export const EMPLOYER_STATUSES = APPLICATION_STATUSES.filter((s) =>
  ["reviewing", "shortlisted", "interview", "offered", "hired", "rejected"].includes(s.value)
);

export const REPORT_REASONS = [
  { value: "scam", label: "Suspected scam / fraud" },
  { value: "payment", label: "Asks applicants for payment" },
  { value: "misleading", label: "Misleading or inaccurate" },
  { value: "offensive", label: "Offensive or discriminatory" },
  { value: "other", label: "Other" },
];

export const TRAINING_KINDS = [
  { value: "course", label: "Short course" },
  { value: "certification", label: "Professional certification" },
  { value: "diploma", label: "Diploma / Programme" },
  { value: "workshop", label: "Workshop / Bootcamp" },
  { value: "online", label: "Online learning resource" },
];

export const TRAINING_MODES = [
  { value: "in_person", label: "In person" },
  { value: "online", label: "Online" },
  { value: "blended", label: "Blended" },
];

export const EMPLOYMENT_RECORD_STATUSES = [
  { value: "employed", label: "Employed" },
  { value: "self_employed", label: "Self-employed" },
  { value: "internship", label: "Internship placement" },
  { value: "apprenticeship", label: "Apprenticeship placement" },
  { value: "further_study", label: "Further study" },
  { value: "seeking", label: "Seeking opportunities" },
];

export const EMPLOYMENT_SOURCES = [
  { value: "graduate", label: "Graduate update" },
  { value: "platform", label: "Platform placement" },
  { value: "admin", label: "Administrative record" },
];

export const USER_ROLES = [
  { value: "student", label: "Student" },
  { value: "graduate", label: "Graduate" },
  { value: "employer", label: "Employer / Recruiter" },
  { value: "provider", label: "Internship / Apprenticeship Provider" },
  { value: "institution", label: "Training Institution" },
  { value: "admin", label: "Administrator" },
];

export const SIGNUP_ROLES = USER_ROLES.filter((r) => r.value !== "admin");

export const ORG_KINDS = [
  { value: "employer", label: "Employer / Recruiter" },
  { value: "provider", label: "Internship / Apprenticeship Provider" },
  { value: "institution", label: "Training Institution" },
];

export const CORRECTION_STATUSES = [
  { value: "open", label: "Open" },
  { value: "resolved", label: "Resolved" },
  { value: "rejected", label: "Rejected" },
];

export const REPORT_STATUSES = [
  { value: "open", label: "Open" },
  { value: "actioned", label: "Actioned" },
  { value: "dismissed", label: "Dismissed" },
];

export const DEFAULT_WEIGHTS = {
  qualification: 20,
  technical: 35,
  professional: 15,
  experience: 15,
  certifications: 15,
};

export const SEEKER_ROLES = new Set(["student", "graduate"]);
export const ORG_ROLES = new Set(["employer", "provider", "institution"]);
export const PUBLISHER_ROLES = new Set(["employer", "provider"]);

export function labelFor(list, value, fallback = "") {
  const found = list.find((item) => String(item.value) === String(value));
  return found ? found.label : fallback;
}
