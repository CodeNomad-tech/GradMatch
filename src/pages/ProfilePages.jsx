import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiFetch } from "../api/client";
import { FieldErrors, NonFieldErrors } from "../components/FieldErrors";
import ProgressBar from "../components/ProgressBar";
import { useApp } from "../context/AppContext";
import { formatDate, formatDateShort, formatMonthYear, formatTodayFull } from "../utils/format";

function CvBody({ p }) {
  return (
    <>
      {p.bio && (
        <>
          <h2>Profile</h2>
          <p style={{ whiteSpace: "pre-line" }}>{p.bio}</p>
        </>
      )}
      <h2>Education</h2>
      {p.educations.length > 0 ? (
        p.educations.map((e) => (
          <div key={e.id} className="mb-2">
            <div className="d-flex justify-content-between">
              <strong>{e.programme}</strong>
              <span className="text-muted small">
                {e.start_year} – {e.end_year || "present"}
              </span>
            </div>
            <div>
              {e.institution} · {e.qualification_display}
              {e.grade ? ` · ${e.grade}` : ""}
            </div>
          </div>
        ))
      ) : (
        <p className="text-muted small">No education added.</p>
      )}

      <h2>Experience</h2>
      {p.experiences.length > 0 ? (
        p.experiences.map((x) => (
          <div key={x.id} className="mb-2">
            <div className="d-flex justify-content-between">
              <strong>{x.title}</strong>
              <span className="text-muted small">
                {formatMonthYear(x.start_date)} – {x.end_date ? formatMonthYear(x.end_date) : "present"}
              </span>
            </div>
            <div>
              {x.organisation} · {x.kind_display}
            </div>
            {x.description && (
              <div className="small" style={{ whiteSpace: "pre-line" }}>
                {x.description}
              </div>
            )}
          </div>
        ))
      ) : (
        <p className="text-muted small">No experience added.</p>
      )}

      <h2>Skills</h2>
      <div>
        {p.skills.length > 0 ? (
          p.skills.map((s) => (
            <span key={s.id} className={`skill-chip${s.verified_by_assessment ? " have verified" : ""}`}>
              {s.name} · {s.level_display}
            </span>
          ))
        ) : (
          <span className="text-muted small">No skills added.</span>
        )}
      </div>

      {p.certifications.length > 0 && (
        <>
          <h2>Certifications</h2>
          <ul>
            {p.certifications.map((c) => (
              <li key={c.id}>
                {c.name}
                {c.issuer ? ` — ${c.issuer}` : ""}
                {c.year ? ` (${c.year})` : ""}
              </li>
            ))}
          </ul>
        </>
      )}

      {p.achievements.length > 0 && (
        <>
          <h2>Achievements</h2>
          <ul>
            {p.achievements.map((a) => (
              <li key={a.id}>
                <strong>{a.title}</strong>
                {a.year ? ` (${a.year})` : ""}
                {a.description ? ` — ${a.description}` : ""}
              </li>
            ))}
          </ul>
        </>
      )}

      {p.career_interests && (
        <>
          <h2>Career interests</h2>
          <p>{p.career_interests}</p>
        </>
      )}
    </>
  );
}

function ProfileSection({ kind, label, icon, items, onDelete }) {
  return (
    <div className="card mb-4">
      <div className="card-header d-flex justify-content-between align-items-center">
        <span>
          <i className={`bi bi-${icon}`} /> {label}
        </span>
        <Link className="btn btn-sm btn-outline-primary" to={`/profile/item/${kind}/add/`}>
          <i className="bi bi-plus" /> Add
        </Link>
      </div>
      <ul className="list-group list-group-flush">
        {items.length > 0 ? (
          items.map((it) => (
            <li key={it.id} className="list-group-item d-flex justify-content-between align-items-start">
              <div>
                {kind === "education" && (
                  <>
                    <div className="fw-semibold">{it.programme}</div>
                    <div className="small text-muted">
                      {it.institution} · {it.qualification_display} · {it.start_year}–{it.end_year || "present"}
                      {it.grade ? ` · ${it.grade}` : ""}
                    </div>
                  </>
                )}
                {kind === "experience" && (
                  <>
                    <div className="fw-semibold">{it.title}</div>
                    <div className="small text-muted">
                      {it.organisation} · {it.kind_display} · {formatMonthYear(it.start_date)} –{" "}
                      {it.end_date ? formatMonthYear(it.end_date) : "present"}
                    </div>
                  </>
                )}
                {kind === "certification" && (
                  <>
                    <div className="fw-semibold">{it.name}</div>
                    <div className="small text-muted">
                      {it.issuer}
                      {it.year ? ` · ${it.year}` : ""}
                    </div>
                  </>
                )}
                {kind === "achievement" && (
                  <>
                    <div className="fw-semibold">{it.title}</div>
                    <div className="small text-muted">
                      {it.description}
                      {it.year ? ` · ${it.year}` : ""}
                    </div>
                  </>
                )}
              </div>
              <div className="d-flex gap-1">
                <Link className="btn btn-sm btn-link" to={`/profile/item/${kind}/${it.id}/edit/`} aria-label="Edit">
                  <i className="bi bi-pencil" />
                </Link>
                <button
                  type="button"
                  className="btn btn-sm btn-link text-danger"
                  aria-label="Delete"
                  onClick={() => onDelete(kind, it.id)}
                >
                  <i className="bi bi-trash" />
                </button>
              </div>
            </li>
          ))
        ) : (
          <li className="list-group-item text-muted small">Nothing added yet.</li>
        )}
      </ul>
    </div>
  );
}

export function MyProfilePage() {
  const { choices, addFlash } = useApp();
  const [data, setData] = useState(null);
  const [skillId, setSkillId] = useState("");
  const [skillLevel, setSkillLevel] = useState(2);
  const [cvFile, setCvFile] = useState(null);

  const load = () => {
    apiFetch("/profiles/me/")
      .then((res) => {
        setData(res);
        if (res.available_skills?.length) {
          setSkillId((prev) => prev || String(res.available_skills[0].id));
        } else {
          setSkillId("");
        }
      })
      .catch(() => {});
  };

  useEffect(load, []);

  const handleSkillAdd = async (e) => {
    e.preventDefault();
    if (!skillId) return;
    try {
      const res = await apiFetch("/profiles/skills/", {
        method: "POST",
        body: { skill: Number(skillId), level: Number(skillLevel) },
      });
      setData({ profile: res.profile, available_skills: res.available_skills });
      setSkillId(res.available_skills[0] ? String(res.available_skills[0].id) : "");
      addFlash("success", res.detail);
    } catch (err) {
      addFlash("danger", err.message);
    }
  };

  const handleSkillRemove = async (pk) => {
    const res = await apiFetch(`/profiles/skills/${pk}/remove/`, { method: "POST" });
    setData({ profile: res.profile, available_skills: res.available_skills });
    addFlash("success", res.detail);
  };

  const handleCvUpload = async (e) => {
    e.preventDefault();
    if (!cvFile) return;
    const fd = new FormData();
    fd.append("cv", cvFile);
    try {
      const res = await apiFetch("/profiles/cv/upload/", { method: "POST", body: fd });
      setData((prev) => ({ ...prev, profile: res.profile }));
      setCvFile(null);
      e.target.reset();
      addFlash("success", res.detail);
    } catch (err) {
      addFlash("danger", err.message);
    }
  };

  const handleCvDelete = async () => {
    if (!window.confirm("Delete your uploaded CV?")) return;
    const res = await apiFetch("/profiles/cv/delete/", { method: "POST" });
    setData((prev) => ({ ...prev, profile: res.profile }));
    addFlash("success", res.detail);
  };

  const handleItemDelete = async (kind, pk) => {
    if (!window.confirm("Remove this entry?")) return;
    const res = await apiFetch(`/profiles/item/${kind}/${pk}/`, { method: "DELETE" });
    setData((prev) => ({ ...prev, profile: res.profile }));
    addFlash("success", res.detail);
  };

  if (!data) return <div className="text-center py-5 text-muted">Loading profile...</div>;
  const p = data.profile;
  const levels = choices?.skill_levels || [
    { value: 1, label: "Beginner" },
    { value: 2, label: "Intermediate" },
    { value: 3, label: "Advanced" },
    { value: 4, label: "Expert" },
  ];

  return (
    <>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
        <div>
          <h1 className="h3 page-title mb-0">{p.user.full_name}</h1>
          <div className="text-muted">{p.headline || "Add a headline so employers know what you do"}</div>
        </div>
        <div className="d-flex gap-2">
          <Link className="btn btn-outline-primary" to="/profile/cv/digital/">
            <i className="bi bi-file-earmark-person" /> View digital CV
          </Link>
          <Link className="btn btn-primary" to="/profile/edit/">
            <i className="bi bi-pencil" /> Edit profile
          </Link>
        </div>
      </div>

      <div className="row g-4">
        <div className="col-lg-4">
          <div className="card mb-4">
            <div className="card-body">
              <div className="d-flex justify-content-between small mb-1">
                <span className="fw-semibold">Profile completeness</span>
                <span>{p.completeness}%</span>
              </div>
              <ProgressBar pct={p.completeness} className="mb-3" />
              <dl className="small mb-0">
                <dt>Status</dt>
                <dd>{p.status_display}</dd>
                <dt>Highest qualification</dt>
                <dd>
                  {p.highest_qualification_display}
                  {p.field_of_study ? ` · ${p.field_of_study}` : ""}
                </dd>
                <dt>Institution</dt>
                <dd>
                  {p.institution_name || "—"}
                  {p.graduation_year ? ` (${p.graduation_year})` : ""}
                </dd>
                <dt>Location</dt>
                <dd>
                  {p.town}
                  {p.town && p.province_display ? ", " : ""}
                  {p.province_display || "—"}
                </dd>
                <dt>Experience</dt>
                <dd>{p.years_experience} years</dd>
                <dt>Looking for</dt>
                <dd>{p.open_to_display}</dd>
                <dt>Preferred sectors</dt>
                <dd>{p.preferred_sectors.length ? p.preferred_sectors.map((s) => s.name).join(", ") : "—"}</dd>
                <dt>Visibility</dt>
                <dd>
                  <Link to="/profile/privacy/">{p.visibility_display}</Link>
                </dd>
              </dl>
            </div>
          </div>

          <div className="card mb-4">
            <div className="card-header">
              <i className="bi bi-file-earmark-pdf" /> Uploaded CV
            </div>
            <div className="card-body">
              {p.has_cv && (
                <>
                  <p className="small mb-2">
                    Uploaded {formatDate(p.cv_uploaded_at)}. Stored privately — never publicly accessible.
                  </p>
                  <div className="d-flex gap-2 mb-3">
                    <a className="btn btn-sm btn-outline-primary" href={`/api/profiles/cv/${p.id}/download/`}>
                      <i className="bi bi-download" /> Download
                    </a>
                    <button type="button" className="btn btn-sm btn-outline-danger" onClick={handleCvDelete}>
                      Delete
                    </button>
                  </div>
                </>
              )}
              <form onSubmit={handleCvUpload}>
                <div className="mb-3">
                  <label className="form-label fw-semibold" htmlFor="id_cv_upload">
                    CV (PDF, max 5 MB)
                  </label>
                  <input
                    id="id_cv_upload"
                    type="file"
                    accept="application/pdf"
                    className="form-control"
                    onChange={(e) => setCvFile(e.target.files[0] || null)}
                    required
                  />
                </div>
                <button className="btn btn-sm btn-primary">{p.has_cv ? "Replace" : "Upload"} CV</button>
              </form>
            </div>
          </div>
        </div>

        <div className="col-lg-8">
          <div className="card mb-4">
            <div className="card-header d-flex justify-content-between align-items-center">
              <span>
                <i className="bi bi-stars" /> Skills
              </span>
              <Link className="small" to="/assessments/">
                Verify with an assessment
              </Link>
            </div>
            <div className="card-body">
              <div className="mb-3">
                {p.skills.length > 0 ? (
                  p.skills.map((s) => (
                    <span
                      key={s.id}
                      className={`skill-chip${s.verified_by_assessment ? " have verified" : ""}`}
                      title={s.category}
                    >
                      {s.name} · {s.level_display}
                      <button
                        type="button"
                        className="btn btn-link btn-sm p-0 text-muted"
                        aria-label={`Remove ${s.name}`}
                        onClick={() => handleSkillRemove(s.id)}
                      >
                        <i className="bi bi-x" />
                      </button>
                    </span>
                  ))
                ) : (
                  <p className="text-muted small">Add at least 3 skills — they drive your job matches.</p>
                )}
              </div>
              <form onSubmit={handleSkillAdd} className="row g-2 align-items-end">
                <div className="col-md-6">
                  <label className="form-label small" htmlFor="id_skill">
                    Skill
                  </label>
                  <select
                    id="id_skill"
                    className="form-select"
                    value={skillId}
                    onChange={(e) => setSkillId(e.target.value)}
                  >
                    {data.available_skills.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} · {s.category}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-md-4">
                  <label className="form-label small" htmlFor="id_level">
                    Level
                  </label>
                  <select
                    id="id_level"
                    className="form-select"
                    value={skillLevel}
                    onChange={(e) => setSkillLevel(e.target.value)}
                  >
                    {levels.map((l) => (
                      <option key={l.value} value={l.value}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-md-2">
                  <button className="btn btn-primary w-100" disabled={!skillId}>
                    Add
                  </button>
                </div>
              </form>
              <p className="small text-muted mt-2 mb-0">
                <i className="bi bi-patch-check-fill text-primary" /> Verified skills (passed assessments) count fully in
                job matching.
              </p>
            </div>
          </div>

          <ProfileSection kind="education" label="Education" icon="mortarboard" items={p.educations} onDelete={handleItemDelete} />
          <ProfileSection kind="experience" label="Work experience" icon="briefcase" items={p.experiences} onDelete={handleItemDelete} />
          <ProfileSection kind="certification" label="Certifications" icon="award" items={p.certifications} onDelete={handleItemDelete} />
          <ProfileSection kind="achievement" label="Achievements" icon="trophy" items={p.achievements} onDelete={handleItemDelete} />
        </div>
      </div>
    </>
  );
}

export function EditProfilePage() {
  const { choices, addFlash } = useApp();
  const navigate = useNavigate();
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    apiFetch("/profiles/me/")
      .then((res) => {
        const p = res.profile;
        setForm({
          headline: p.headline || "",
          bio: p.bio || "",
          status: p.status || "graduate",
          province: p.province || "",
          town: p.town || "",
          highest_qualification: p.highest_qualification ?? 0,
          field_of_study: p.field_of_study || "",
          institution_name: p.institution_name || "",
          graduation_year: p.graduation_year || "",
          career_interests: p.career_interests || "",
          preferred_sectors: p.preferred_sector_ids || [],
          open_to: p.open_to || "all",
        });
      })
      .catch(() => {});
  }, []);

  if (!form || !choices) return <div className="text-center py-5 text-muted">Loading...</div>;

  const toggleSector = (id) => {
    setForm((prev) => ({
      ...prev,
      preferred_sectors: prev.preferred_sectors.includes(id)
        ? prev.preferred_sectors.filter((x) => x !== id)
        : [...prev.preferred_sectors, id],
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrors({});
    try {
      const payload = {
        ...form,
        highest_qualification: Number(form.highest_qualification),
        graduation_year: form.graduation_year ? Number(form.graduation_year) : null,
      };
      const res = await apiFetch("/profiles/me/", { method: "POST", body: payload });
      addFlash("success", res.detail);
      navigate("/profile/");
    } catch (err) {
      setErrors(err.errors || {});
    }
  };

  return (
    <div className="row justify-content-center">
      <div className="col-lg-8">
        <Link className="small text-decoration-none" to="/profile/">
          <i className="bi bi-arrow-left" /> Back
        </Link>
        <h1 className="h3 page-title my-3">Edit profile</h1>
        <div className="card">
          <div className="card-body p-4">
            <form onSubmit={handleSubmit}>
              <NonFieldErrors errors={errors} />
              <div className="mb-3">
                <label className="form-label fw-semibold" htmlFor="p_headline">Headline</label>
                <input id="p_headline" className="form-control" maxLength={120} value={form.headline} onChange={(e) => setForm({ ...form, headline: e.target.value })} />
                <div className="form-text">e.g. Software Engineering graduate | Python &amp; Django</div>
                <FieldErrors errors={errors} field="headline" />
              </div>
              <div className="mb-3">
                <label className="form-label fw-semibold" htmlFor="p_bio">Professional summary</label>
                <textarea id="p_bio" rows={4} className="form-control" maxLength={1500} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} />
                <FieldErrors errors={errors} field="bio" />
              </div>
              <div className="row">
                <div className="col-md-4 mb-3">
                  <label className="form-label fw-semibold" htmlFor="p_status">Status</label>
                  <select id="p_status" className="form-select" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                    {choices.profile_statuses.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </div>
                <div className="col-md-4 mb-3">
                  <label className="form-label fw-semibold" htmlFor="p_province">Province</label>
                  <select id="p_province" className="form-select" value={form.province} onChange={(e) => setForm({ ...form, province: e.target.value })}>
                    <option value="">---------</option>
                    {choices.provinces.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </div>
                <div className="col-md-4 mb-3">
                  <label className="form-label fw-semibold" htmlFor="p_town">Town</label>
                  <input id="p_town" className="form-control" maxLength={60} value={form.town} onChange={(e) => setForm({ ...form, town: e.target.value })} />
                </div>
              </div>
              <div className="row">
                <div className="col-md-6 mb-3">
                  <label className="form-label fw-semibold" htmlFor="p_qual">Highest qualification</label>
                  <select id="p_qual" className="form-select" value={form.highest_qualification} onChange={(e) => setForm({ ...form, highest_qualification: e.target.value })}>
                    {choices.qualifications.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </div>
                <div className="col-md-6 mb-3">
                  <label className="form-label fw-semibold" htmlFor="p_field">Field of study</label>
                  <input id="p_field" className="form-control" maxLength={120} value={form.field_of_study} onChange={(e) => setForm({ ...form, field_of_study: e.target.value })} />
                  <div className="form-text">e.g. Computer Science</div>
                </div>
              </div>
              <div className="row">
                <div className="col-md-8 mb-3">
                  <label className="form-label fw-semibold" htmlFor="p_inst">University / college</label>
                  <input id="p_inst" className="form-control" maxLength={120} value={form.institution_name} onChange={(e) => setForm({ ...form, institution_name: e.target.value })} />
                </div>
                <div className="col-md-4 mb-3">
                  <label className="form-label fw-semibold" htmlFor="p_year">Graduation year</label>
                  <input id="p_year" type="number" className="form-control" value={form.graduation_year} onChange={(e) => setForm({ ...form, graduation_year: e.target.value })} />
                  <FieldErrors errors={errors} field="graduation_year" />
                </div>
              </div>
              <div className="mb-3">
                <label className="form-label fw-semibold" htmlFor="p_interests">Career interests</label>
                <input id="p_interests" className="form-control" maxLength={300} value={form.career_interests} onChange={(e) => setForm({ ...form, career_interests: e.target.value })} />
                <div className="form-text">Comma-separated, e.g. backend development, data analysis</div>
              </div>
              <div className="mb-3">
                <label className="form-label fw-semibold">Preferred sectors</label>
                <div className="multi-check">
                  <div>
                    {choices.sectors.map((s) => (
                      <label key={s.id}>
                        <input type="checkbox" checked={form.preferred_sectors.includes(s.id)} onChange={() => toggleSector(s.id)} />
                        {s.name}
                      </label>
                    ))}
                  </div>
                </div>
              </div>
              <div className="mb-4">
                <label className="form-label fw-semibold" htmlFor="p_open_to">I am looking for</label>
                <select id="p_open_to" className="form-select" value={form.open_to} onChange={(e) => setForm({ ...form, open_to: e.target.value })}>
                  {choices.open_to_choices.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>
              <button className="btn btn-primary">Save</button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ProfilePrivacyPage() {
  const { choices, addFlash } = useApp();
  const [form, setForm] = useState(null);

  useEffect(() => {
    apiFetch("/profiles/privacy/").then(setForm).catch(() => {});
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const res = await apiFetch("/profiles/privacy/", { method: "POST", body: form });
    addFlash("success", res.detail);
  };

  if (!form || !choices) return <div className="text-center py-5 text-muted">Loading...</div>;

  return (
    <div className="row justify-content-center">
      <div className="col-lg-8">
        <h1 className="h3 page-title mb-3">Privacy settings</h1>
        <div className="card mb-4">
          <div className="card-body p-4">
            <form onSubmit={handleSubmit}>
              <div className="mb-3">
                <label className="form-label fw-semibold">Who can view my profile?</label>
                {choices.visibility_choices.map((v) => (
                  <div key={v.value} className="form-check">
                    <input
                      id={`vis_${v.value}`}
                      type="radio"
                      name="visibility"
                      className="form-check-input"
                      checked={form.visibility === v.value}
                      onChange={() => setForm({ ...form, visibility: v.value })}
                    />
                    <label className="form-check-label" htmlFor={`vis_${v.value}`}>
                      {v.label}
                    </label>
                  </div>
                ))}
              </div>
              <div className="form-check mb-4">
                <input
                  id="share_cv"
                  type="checkbox"
                  className="form-check-input"
                  checked={form.share_cv_with_applied}
                  onChange={(e) => setForm({ ...form, share_cv_with_applied: e.target.checked })}
                />
                <label className="form-check-label" htmlFor="share_cv">
                  Allow employers I apply to to download my uploaded CV
                </label>
              </div>
              <button className="btn btn-primary">Save settings</button>
            </form>
          </div>
        </div>

        <div className="card bg-green-soft border-0">
          <div className="card-body small">
            <h2 className="h6 fw-semibold">How your information is protected</h2>
            <ul className="mb-0">
              <li>
                Your uploaded CV is never publicly accessible; it is streamed only to you, administrators, and (if you
                allow it) verified employers you have applied to.
              </li>
              <li>Only verified organisations can view graduate profiles, and only within your visibility setting.</li>
              <li>Every profile view and CV download by an employer is logged.</li>
              <li>
                You can <a href="/api/accounts/export/">download your data</a>,{" "}
                <Link to="/profile/corrections/">request corrections</Link> or{" "}
                <Link to="/accounts/delete/">delete your account</Link> at any time.
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

const ITEM_LABELS = {
  education: "education",
  experience: "work experience",
  certification: "certification",
  achievement: "achievement",
};

export function ProfileItemFormPage() {
  const { kind, pk } = useParams();
  const { choices, addFlash } = useApp();
  const navigate = useNavigate();
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    const empty = {
      education: { institution: "", qualification: 3, programme: "", start_year: "", end_year: "", grade: "" },
      experience: { title: "", organisation: "", kind: "job", start_date: "", end_date: "", description: "" },
      certification: { name: "", issuer: "", year: "" },
      achievement: { title: "", year: "", description: "" },
    }[kind];

    if (!pk) {
      setForm(empty);
      return;
    }
    apiFetch(`/profiles/item/${kind}/${pk}/`)
      .then((res) => {
        const it = res.item || {};
        const clean = { ...empty };
        Object.keys(clean).forEach((k) => {
          clean[k] = it[k] ?? "";
        });
        setForm(clean);
      })
      .catch(() => navigate("/profile/", { replace: true }));
  }, [kind, pk, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrors({});
    const payload = { ...form };
    ["qualification", "start_year", "end_year", "year"].forEach((k) => {
      if (k in payload) {
        payload[k] = payload[k] === "" ? null : Number(payload[k]);
      }
    });
    if ("end_date" in payload && payload.end_date === "") payload.end_date = null;
    try {
      const url = pk ? `/profiles/item/${kind}/${pk}/` : `/profiles/item/${kind}/`;
      const res = await apiFetch(url, { method: "POST", body: payload });
      addFlash("success", res.detail);
      navigate("/profile/");
    } catch (err) {
      setErrors(err.errors || {});
    }
  };

  if (!form || !choices) return <div className="text-center py-5 text-muted">Loading...</div>;

  return (
    <div className="row justify-content-center">
      <div className="col-lg-8">
        <Link className="small text-decoration-none" to="/profile/">
          <i className="bi bi-arrow-left" /> Back
        </Link>
        <h1 className="h3 page-title my-3">
          {pk ? "Edit " : "Add "}
          {ITEM_LABELS[kind] || kind}
        </h1>
        <div className="card">
          <div className="card-body p-4">
            <form onSubmit={handleSubmit}>
              <NonFieldErrors errors={errors} />
              {kind === "education" && (
                <>
                  <div className="mb-3">
                    <label className="form-label fw-semibold">Institution</label>
                    <input className="form-control" value={form.institution} onChange={(e) => setForm({ ...form, institution: e.target.value })} required />
                    <FieldErrors errors={errors} field="institution" />
                  </div>
                  <div className="mb-3">
                    <label className="form-label fw-semibold">Qualification</label>
                    <select className="form-select" value={form.qualification} onChange={(e) => setForm({ ...form, qualification: e.target.value })}>
                      {choices.qualifications.slice(1).map((q) => <option key={q.value} value={q.value}>{q.label}</option>)}
                    </select>
                  </div>
                  <div className="mb-3">
                    <label className="form-label fw-semibold">Programme</label>
                    <input className="form-control" value={form.programme} onChange={(e) => setForm({ ...form, programme: e.target.value })} required />
                    <div className="form-text">e.g. BSc Computer Science</div>
                  </div>
                  <div className="row">
                    <div className="col-md-4 mb-3">
                      <label className="form-label fw-semibold">Start year</label>
                      <input type="number" className="form-control" value={form.start_year} onChange={(e) => setForm({ ...form, start_year: e.target.value })} required />
                      <FieldErrors errors={errors} field="start_year" />
                    </div>
                    <div className="col-md-4 mb-3">
                      <label className="form-label fw-semibold">End year</label>
                      <input type="number" className="form-control" value={form.end_year} onChange={(e) => setForm({ ...form, end_year: e.target.value })} />
                      <FieldErrors errors={errors} field="end_year" />
                    </div>
                    <div className="col-md-4 mb-3">
                      <label className="form-label fw-semibold">Grade</label>
                      <input className="form-control" value={form.grade} onChange={(e) => setForm({ ...form, grade: e.target.value })} />
                    </div>
                  </div>
                </>
              )}

              {kind === "experience" && (
                <>
                  <div className="mb-3">
                    <label className="form-label fw-semibold">Title</label>
                    <input className="form-control" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
                  </div>
                  <div className="mb-3">
                    <label className="form-label fw-semibold">Organisation</label>
                    <input className="form-control" value={form.organisation} onChange={(e) => setForm({ ...form, organisation: e.target.value })} required />
                  </div>
                  <div className="mb-3">
                    <label className="form-label fw-semibold">Kind</label>
                    <select className="form-select" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
                      {choices.experience_kinds.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
                    </select>
                  </div>
                  <div className="row">
                    <div className="col-md-6 mb-3">
                      <label className="form-label fw-semibold">Start date</label>
                      <input type="date" className="form-control" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} required />
                      <FieldErrors errors={errors} field="start_date" />
                    </div>
                    <div className="col-md-6 mb-3">
                      <label className="form-label fw-semibold">End date</label>
                      <input type="date" className="form-control" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} />
                      <div className="form-text">Leave blank if current</div>
                      <FieldErrors errors={errors} field="end_date" />
                    </div>
                  </div>
                  <div className="mb-3">
                    <label className="form-label fw-semibold">Description</label>
                    <textarea rows={3} className="form-control" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                  </div>
                </>
              )}

              {kind === "certification" && (
                <>
                  <div className="mb-3">
                    <label className="form-label fw-semibold">Name</label>
                    <input className="form-control" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
                  </div>
                  <div className="row">
                    <div className="col-md-8 mb-3">
                      <label className="form-label fw-semibold">Issuer</label>
                      <input className="form-control" value={form.issuer} onChange={(e) => setForm({ ...form, issuer: e.target.value })} />
                    </div>
                    <div className="col-md-4 mb-3">
                      <label className="form-label fw-semibold">Year</label>
                      <input type="number" className="form-control" value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value })} />
                    </div>
                  </div>
                </>
              )}

              {kind === "achievement" && (
                <>
                  <div className="mb-3">
                    <label className="form-label fw-semibold">Title</label>
                    <input className="form-control" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
                  </div>
                  <div className="mb-3">
                    <label className="form-label fw-semibold">Year</label>
                    <input type="number" className="form-control" value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value })} />
                  </div>
                  <div className="mb-3">
                    <label className="form-label fw-semibold">Description</label>
                    <input className="form-control" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                  </div>
                </>
              )}

              <button className="btn btn-primary">Save</button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

export function DigitalCvPage() {
  const { profileId } = useParams();
  const [data, setData] = useState(null);
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    const url = profileId ? `/profiles/digital-cv/${profileId}/` : "/profiles/digital-cv/";
    apiFetch(url).then(setData).catch(() => setDenied(true));
  }, [profileId]);

  if (denied) return <div className="alert alert-danger">You do not have permission to view this CV.</div>;
  if (!data) return <div className="text-center py-5 text-muted">Loading digital CV...</div>;
  const { profile: p, is_owner, show_contact } = data;

  return (
    <>
      <div className="d-flex justify-content-between mb-3 no-print">
        <Link className="small" to={is_owner ? "/profile/" : `/profile/graduate/${p.id}/`}>
          <i className="bi bi-arrow-left" /> Back
        </Link>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => window.print()}>
          <i className="bi bi-printer" /> Print / Save as PDF
        </button>
      </div>
      <div className="cv-sheet">
        <h1>{p.user.full_name}</h1>
        <div className="text-copper fw-semibold">{p.headline}</div>
        <div className="small text-muted mt-1">
          {show_contact && (
            <>
              {p.user.email}
              {p.user.phone ? ` · ${p.user.phone}` : ""} ·{" "}
            </>
          )}
          {p.town}
          {p.town && p.province_display ? ", " : ""}
          {p.province_display}, Zambia
        </div>
        <CvBody p={p} />
        <p className="small text-muted mt-4 mb-0">
          Generated by GradMatch Zambia on {formatTodayFull()}. Skills marked ✓ were verified through platform
          assessments.
        </p>
      </div>
    </>
  );
}

export function GraduateDetailPage() {
  const { profileId } = useParams();
  const [data, setData] = useState(null);
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    apiFetch(`/profiles/graduate/${profileId}/`).then(setData).catch(() => setDenied(true));
  }, [profileId]);

  if (denied) return <div className="alert alert-danger">Access denied.</div>;
  if (!data) return <div className="text-center py-5 text-muted">Loading profile...</div>;
  const { profile: p, can_cv } = data;

  return (
    <>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div>
          <h1 className="h3 page-title mb-0">{p.user.full_name}</h1>
          <div className="text-muted">{p.headline}</div>
        </div>
        <div className="d-flex gap-2">
          <Link className="btn btn-outline-primary btn-sm" to={`/profile/cv/digital/${p.id}/`}>
            <i className="bi bi-file-earmark-person" /> Digital CV
          </Link>
          {can_cv && (
            <a className="btn btn-primary btn-sm" href={`/api/profiles/cv/${p.id}/download/`}>
              <i className="bi bi-download" /> Uploaded CV
            </a>
          )}
        </div>
      </div>
      <div className="alert alert-light border small">
        <i className="bi bi-shield-lock" /> You are viewing this profile under the graduate&apos;s privacy settings.
        Access is logged.
      </div>
      <div className="cv-sheet">
        <CvBody p={p} />
      </div>
    </>
  );
}

export function OrgEditPage() {
  const { choices, addFlash } = useApp();
  const [org, setOrg] = useState(null);
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    apiFetch("/profiles/organisation/")
      .then((res) => {
        setOrg(res.org);
        setForm({
          name: res.org.name || "",
          sector: res.org.sector || "",
          registration_number: res.org.registration_number || "",
          website: res.org.website || "",
          province: res.org.province || "",
          address: res.org.address || "",
          description: res.org.description || "",
        });
      })
      .catch(() => {});
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrors({});
    try {
      const payload = { ...form, sector: form.sector || null };
      const res = await apiFetch("/profiles/organisation/", { method: "POST", body: payload });
      setOrg(res.org);
      addFlash("success", res.detail);
    } catch (err) {
      setErrors(err.errors || {});
    }
  };

  if (!form || !choices) return <div className="text-center py-5 text-muted">Loading...</div>;

  return (
    <div className="row justify-content-center">
      <div className="col-lg-8">
        <h1 className="h3 page-title mb-3">Organisation profile</h1>
        {org.is_verified ? (
          <div className="alert alert-success">
            <i className="bi bi-patch-check-fill" /> Verified organisation
            {org.verified_at ? ` since ${formatDate(org.verified_at)}` : ""}.{" "}
            <Link to={`/profile/organisation/${org.id}/`}>View public page</Link>
          </div>
        ) : (
          <div className="alert alert-warning">
            <i className="bi bi-hourglass-split" /> Awaiting verification by an administrator. Complete your details
            (registration number and website help) — your listings become public once verified.
          </div>
        )}
        <div className="card">
          <div className="card-body p-4">
            <form onSubmit={handleSubmit}>
              <NonFieldErrors errors={errors} />
              <div className="mb-3">
                <label className="form-label fw-semibold">Name</label>
                <input className="form-control" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
                <FieldErrors errors={errors} field="name" />
              </div>
              <div className="row">
                <div className="col-md-6 mb-3">
                  <label className="form-label fw-semibold">Sector</label>
                  <select className="form-select" value={form.sector} onChange={(e) => setForm({ ...form, sector: e.target.value })}>
                    <option value="">---------</option>
                    {choices.sectors.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
                <div className="col-md-6 mb-3">
                  <label className="form-label fw-semibold">Registration number</label>
                  <input className="form-control" value={form.registration_number} onChange={(e) => setForm({ ...form, registration_number: e.target.value })} />
                  <div className="form-text">PACRA / HEA / TEVETA registration number (optional)</div>
                </div>
              </div>
              <div className="row">
                <div className="col-md-6 mb-3">
                  <label className="form-label fw-semibold">Website</label>
                  <input type="url" className="form-control" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} />
                  <FieldErrors errors={errors} field="website" />
                </div>
                <div className="col-md-6 mb-3">
                  <label className="form-label fw-semibold">Province</label>
                  <select className="form-select" value={form.province} onChange={(e) => setForm({ ...form, province: e.target.value })}>
                    <option value="">---------</option>
                    {choices.provinces.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
                  </select>
                </div>
              </div>
              <div className="mb-3">
                <label className="form-label fw-semibold">Address</label>
                <input className="form-control" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
              </div>
              <div className="mb-3">
                <label className="form-label fw-semibold">Description</label>
                <textarea rows={4} className="form-control" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </div>
              <button className="btn btn-primary">Save</button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

export function OrgDetailPage() {
  const { pk } = useParams();
  const [data, setData] = useState(null);

  useEffect(() => {
    apiFetch(`/profiles/organisation/${pk}/`).then(setData).catch(() => {});
  }, [pk]);

  if (!data) return <div className="text-center py-5 text-muted">Loading organisation...</div>;
  const { org, opportunities, trainings } = data;

  return (
    <>
      <div className="card mb-4">
        <div className="card-body p-4">
          <h1 className="h3 page-title mb-1">
            {org.name} <i className="bi bi-patch-check-fill text-primary" title="Verified" />
          </h1>
          <div className="text-muted mb-2">
            {org.kind_display}
            {org.sector_name ? ` · ${org.sector_name}` : ""}
            {org.province_display ? ` · ${org.province_display}` : ""}
          </div>
          {org.website && (
            <a href={org.website} target="_blank" rel="noopener noreferrer nofollow">
              {org.website}
            </a>
          )}
          {org.description && (
            <p className="mt-3 mb-0" style={{ whiteSpace: "pre-line" }}>
              {org.description}
            </p>
          )}
        </div>
      </div>
      {opportunities.length > 0 && (
        <>
          <h2 className="h5">Open opportunities</h2>
          <div className="list-group mb-4">
            {opportunities.map((o) => (
              <Link key={o.id} className="list-group-item list-group-item-action" to={`/opportunities/${o.id}/`}>
                {o.title} <span className="badge bg-light text-dark">{o.kind_display}</span>{" "}
                <small className="text-muted">closes {formatDateShort(o.deadline)}</small>
              </Link>
            ))}
          </div>
        </>
      )}
      {trainings.length > 0 && (
        <>
          <h2 className="h5">Training offered</h2>
          <div className="list-group">
            {trainings.map((t) => (
              <Link key={t.id} className="list-group-item list-group-item-action" to={`/training/${t.id}/`}>
                {t.title}
              </Link>
            ))}
          </div>
        </>
      )}
    </>
  );
}

export function CorrectionsPage() {
  const { addFlash } = useApp();
  const [items, setItems] = useState([]);
  const [subject, setSubject] = useState("");
  const [details, setDetails] = useState("");
  const [errors, setErrors] = useState({});

  const load = () => {
    apiFetch("/profiles/corrections/").then((res) => setItems(res.items)).catch(() => {});
  };
  useEffect(load, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrors({});
    try {
      const res = await apiFetch("/profiles/corrections/", { method: "POST", body: { subject, details } });
      setSubject("");
      setDetails("");
      addFlash("success", res.detail);
      load();
    } catch (err) {
      setErrors(err.errors || {});
    }
  };

  return (
    <>
      <h1 className="h3 page-title mb-3">Request a correction</h1>
      <div className="row g-4">
        <div className="col-lg-6">
          <div className="card">
            <div className="card-body">
              <p className="small text-muted">
                You can edit most of your profile yourself. Use this form for information you can&apos;t change —
                verified employment records, assessment results, or account details.
              </p>
              <form onSubmit={handleSubmit}>
                <div className="mb-3">
                  <label className="form-label fw-semibold">Subject</label>
                  <input className="form-control" maxLength={120} value={subject} onChange={(e) => setSubject(e.target.value)} required />
                  <FieldErrors errors={errors} field="subject" />
                </div>
                <div className="mb-3">
                  <label className="form-label fw-semibold">Details</label>
                  <textarea rows={4} className="form-control" maxLength={1500} value={details} onChange={(e) => setDetails(e.target.value)} required />
                  <div className="form-text">
                    Describe what is incorrect (e.g. a verified skill, an employment record or assessment result) and
                    what it should say.
                  </div>
                  <FieldErrors errors={errors} field="details" />
                </div>
                <button className="btn btn-primary">Submit request</button>
              </form>
            </div>
          </div>
        </div>
        <div className="col-lg-6">
          <div className="card">
            <div className="card-header">Your requests</div>
            <ul className="list-group list-group-flush">
              {items.length > 0 ? (
                items.map((c) => (
                  <li key={c.id} className="list-group-item">
                    <div className="d-flex justify-content-between">
                      <strong>{c.subject}</strong>
                      <span
                        className={`badge bg-${
                          c.status === "open" ? "warning text-dark" : c.status === "resolved" ? "success" : "secondary"
                        }`}
                      >
                        {c.status_display}
                      </span>
                    </div>
                    <div className="small text-muted">
                      {formatDate(c.created_at)}
                      {c.admin_note ? ` · Admin: ${c.admin_note}` : ""}
                    </div>
                  </li>
                ))
              ) : (
                <li className="list-group-item text-muted small">No requests yet.</li>
              )}
            </ul>
          </div>
        </div>
      </div>
    </>
  );
}
