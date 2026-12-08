import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { apiFetch } from "../api/client";
import { FieldErrors, NonFieldErrors } from "../components/FieldErrors";
import Pagination from "../components/Pagination";
import { useApp } from "../context/AppContext";
import { formatMonthYear } from "../utils/format";

export function TrainingListPage() {
  const { choices } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [q, setQ] = useState(searchParams.get("q") || "");
  const [skill, setSkill] = useState(searchParams.get("skill") || "");

  useEffect(() => {
    const qs = searchParams.toString();
    apiFetch(`/training/${qs ? `?${qs}` : ""}`).then(setData).catch(() => {});
  }, [searchParams]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const p = {};
    if (q) p.q = q;
    if (skill) p.skill = skill;
    setSearchParams(p);
  };

  if (!data || !choices) return <div className="text-center py-5 text-muted">Loading training...</div>;

  return (
    <>
      <h1 className="h3 page-title mb-1">Training &amp; certifications</h1>
      <p className="text-muted">
        Courses and programmes from training institutions and partners. GradMatch links to providers — courses are
        delivered by them.
      </p>
      <form onSubmit={handleSubmit} className="card card-body mb-4">
        <div className="row g-2">
          <div className="col-md-6">
            <input
              className="form-control"
              placeholder="Search courses or providers"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <div className="col-md-4">
            <select className="form-select" value={skill} onChange={(e) => setSkill(e.target.value)}>
              <option value="">Any skill</option>
              {choices.skills.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div className="col-md-2">
            <button className="btn btn-primary w-100">Search</button>
          </div>
        </div>
      </form>

      <div className="row g-3">
        {data.results.length > 0 ? (
          data.results.map((t) => (
            <div key={t.id} className="col-md-6 col-xl-4">
              <div className="card h-100 opp-card">
                <div className="card-body">
                  <span className="badge bg-copper-soft text-copper kind-badge">{t.kind_display}</span>
                  <h2 className="h6 fw-semibold mt-2">
                    <Link className="stretched-link text-reset text-decoration-none" to={`/training/${t.id}/`}>
                      {t.title}
                    </Link>
                  </h2>
                  <div className="small text-muted">
                    {t.provider} · {t.mode_display}
                    {t.duration ? ` · ${t.duration}` : ""}
                  </div>
                  <div className="mt-2">
                    {t.skills.slice(0, 5).map((s) => (
                      <span key={s.id} className="skill-chip">
                        {s.name}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ))
        ) : (
          <div className="col-12 text-muted">No training found.</div>
        )}
      </div>

      <Pagination
        pagination={data.pagination}
        onPage={(page) => {
          const next = new URLSearchParams(searchParams);
          next.set("page", String(page));
          setSearchParams(next);
        }}
      />
    </>
  );
}

export function TrainingDetailPage() {
  const { pk } = useParams();
  const [t, setT] = useState(null);

  useEffect(() => {
    apiFetch(`/training/${pk}/`)
      .then((res) => setT(res.training))
      .catch(() => {});
  }, [pk]);

  if (!t) return <div className="text-center py-5 text-muted">Loading training...</div>;

  return (
    <>
      <Link to="/training/" className="small text-decoration-none">
        <i className="bi bi-arrow-left" /> All training
      </Link>
      <div className="card mt-3">
        <div className="card-body p-4">
          <span className="badge bg-copper-soft text-copper kind-badge">{t.kind_display}</span>
          <h1 className="h3 page-title mt-2">{t.title}</h1>
          <div className="text-muted mb-3">
            {t.institution_id ? (
              <Link to={`/profile/organisation/${t.institution_id}/`}>{t.provider}</Link>
            ) : (
              t.provider
            )}{" "}
            · {t.mode_display} · {t.province_display}
          </div>
          <div className="row small mb-3">
            <div className="col-sm-4">
              <strong>Duration:</strong> {t.duration || "—"}
            </div>
            <div className="col-sm-4">
              <strong>Cost:</strong> {t.cost || "Contact provider"}
            </div>
          </div>
          <p style={{ whiteSpace: "pre-line" }}>{t.description}</p>
          <h2 className="h6 fw-semibold">Skills you&apos;ll build</h2>
          <div className="mb-3">
            {t.skills.map((s) => (
              <span key={s.id} className="skill-chip">
                {s.name}
              </span>
            ))}
          </div>
          {t.url && (
            <a className="btn btn-primary" href={t.url} target="_blank" rel="noopener noreferrer nofollow">
              Visit provider <i className="bi bi-box-arrow-up-right" />
            </a>
          )}
          <p className="small text-muted mt-3 mb-0">
            Information is supplied by the provider. Fees, if any, are paid directly to the provider — GradMatch does not
            process payments.
          </p>
        </div>
      </div>
    </>
  );
}

export function CareerPathDetailPage() {
  const { pk } = useParams();
  const [data, setData] = useState(null);

  useEffect(() => {
    apiFetch(`/training/career-path/${pk}/`).then(setData).catch(() => {});
  }, [pk]);

  if (!data) return <div className="text-center py-5 text-muted">Loading career path...</div>;
  const { career_path: cp, reqs, result, trainings } = data;
  const matchedIds = new Set((result?.matched || []).map((m) => m.skill_id));

  return (
    <>
      <h1 className="h3 page-title mb-1">{cp.name}</h1>
      <div className="text-muted mb-3">
        {cp.sector || ""}
        {cp.typical_roles ? ` · Typical roles: ${cp.typical_roles}` : ""}
      </div>
      <div className="row g-4">
        <div className="col-lg-7">
          <div className="card">
            <div className="card-body">
              <p style={{ whiteSpace: "pre-line" }}>{cp.description}</p>
              <h2 className="h6 fw-semibold">Skills on this path</h2>
              <div>
                {reqs.map((r) => (
                  <span key={r.id} className={`skill-chip${matchedIds.has(r.skill_id) ? " have" : ""}`}>
                    {r.skill_name} <small className="text-muted">· {r.importance_display}</small>
                  </span>
                ))}
              </div>
              {result && (
                <p className="mt-3 mb-0">
                  Your coverage: <strong>{result.score}%</strong>.{" "}
                  <Link to={`/matching/skills-gap/?path=${cp.id}`}>See prioritised gap report</Link>
                </p>
              )}
            </div>
          </div>
        </div>
        <div className="col-lg-5">
          <div className="card">
            <div className="card-header">Training for this path</div>
            <ul className="list-group list-group-flush">
              {trainings.length > 0 ? (
                trainings.map((t) => (
                  <li key={t.id} className="list-group-item">
                    <Link to={`/training/${t.id}/`}>{t.title}</Link>
                    <div className="small text-muted">{t.provider}</div>
                  </li>
                ))
              ) : (
                <li className="list-group-item small text-muted">None listed yet.</li>
              )}
            </ul>
          </div>
        </div>
      </div>
    </>
  );
}

export function TrainingManagePage() {
  const [data, setData] = useState(null);

  useEffect(() => {
    apiFetch("/training/manage/").then(setData).catch(() => {});
  }, []);

  if (!data) return <div className="text-center py-5 text-muted">Loading programmes...</div>;

  return (
    <>
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1 className="h3 page-title mb-0">Training programmes</h1>
        <Link className="btn btn-primary" to="/training/manage/new/">
          <i className="bi bi-plus-lg" /> Add programme
        </Link>
      </div>
      {!data.org_verified && (
        <div className="alert alert-warning">
          Your institution is awaiting verification. Programmes will be listed publicly once verified.
        </div>
      )}
      <div className="card">
        <div className="table-responsive">
          <table className="table mb-0">
            <thead>
              <tr>
                <th>Title</th>
                <th>Provider</th>
                <th>Type</th>
                <th>Skills</th>
                <th>Active</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.items.length > 0 ? (
                data.items.map((t) => (
                  <tr key={t.id}>
                    <td>{t.title}</td>
                    <td>{t.provider}</td>
                    <td>{t.kind_display}</td>
                    <td className="small">
                      {t.skills
                        .slice(0, 4)
                        .map((s) => s.name)
                        .join(", ")}
                    </td>
                    <td>{t.is_active ? "Yes" : "No"}</td>
                    <td className="text-end">
                      <Link className="btn btn-sm btn-outline-secondary" to={`/training/manage/${t.id}/edit/`}>
                        Edit
                      </Link>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="6" className="text-center text-muted py-4">
                    No programmes yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

export function TrainingEditPage() {
  const { pk } = useParams();
  const { choices, addFlash } = useApp();
  const navigate = useNavigate();
  const [form, setForm] = useState(null);
  const [adminMode, setAdminMode] = useState(false);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    const empty = {
      title: "",
      provider_name: "",
      kind: "course",
      mode: "blended",
      province: "lusaka",
      skills: [],
      description: "",
      duration: "",
      cost: "",
      url: "",
      is_active: true,
    };
    const url = pk ? `/training/manage/${pk}/edit/` : "/training/manage/new/";
    apiFetch(url)
      .then((res) => {
        setAdminMode(res.admin_mode);
        if (!res.training) {
          setForm(empty);
        } else {
          const t = res.training;
          setForm({
            title: t.title,
            provider_name: t.provider_name || "",
            kind: t.kind,
            mode: t.mode,
            province: t.province,
            skills: t.skill_ids || [],
            description: t.description || "",
            duration: t.duration || "",
            cost: t.cost || "",
            url: t.url || "",
            is_active: t.is_active,
          });
        }
      })
      .catch(() => navigate("/training/manage/", { replace: true }));
  }, [pk, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrors({});
    try {
      const url = pk ? `/training/manage/${pk}/edit/` : "/training/manage/new/";
      const res = await apiFetch(url, { method: "POST", body: form });
      addFlash("success", res.detail);
      navigate("/training/manage/");
    } catch (err) {
      setErrors(err.errors || {});
    }
  };

  if (!form || !choices) return <div className="text-center py-5 text-muted">Loading...</div>;

  return (
    <div className="row justify-content-center">
      <div className="col-lg-8">
        <Link to="/training/manage/" className="small text-decoration-none">
          <i className="bi bi-arrow-left" /> Programmes
        </Link>
        <h1 className="h3 page-title my-3">{pk ? "Edit" : "Add"} training programme</h1>
        <div className="card">
          <div className="card-body p-4">
            <form onSubmit={handleSubmit} noValidate>
              <NonFieldErrors errors={errors} />
              <div className="mb-3">
                <label className="form-label fw-semibold">Title</label>
                <input className="form-control" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
                <FieldErrors errors={errors} field="title" />
              </div>
              {adminMode && (
                <div className="mb-3">
                  <label className="form-label fw-semibold">Provider name</label>
                  <input className="form-control" value={form.provider_name} onChange={(e) => setForm({ ...form, provider_name: e.target.value })} required />
                  <FieldErrors errors={errors} field="provider_name" />
                </div>
              )}
              <div className="row">
                <div className="col-md-4 mb-3">
                  <label className="form-label fw-semibold">Kind</label>
                  <select className="form-select" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
                    {choices.training_kinds.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
                  </select>
                </div>
                <div className="col-md-4 mb-3">
                  <label className="form-label fw-semibold">Mode</label>
                  <select className="form-select" value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })}>
                    {choices.training_modes.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                  </select>
                </div>
                <div className="col-md-4 mb-3">
                  <label className="form-label fw-semibold">Province</label>
                  <select className="form-select" value={form.province} onChange={(e) => setForm({ ...form, province: e.target.value })}>
                    {choices.provinces.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
                  </select>
                </div>
              </div>
              <div className="mb-3">
                <label className="form-label fw-semibold">Skills</label>
                <select
                  multiple
                  size={10}
                  className="form-control"
                  value={form.skills.map(String)}
                  onChange={(e) =>
                    setForm({ ...form, skills: Array.from(e.target.selectedOptions, (o) => Number(o.value)) })
                  }
                >
                  {choices.skills.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <div className="form-text">Hold Ctrl (Cmd on Mac) to select several skills.</div>
                <FieldErrors errors={errors} field="skills" />
              </div>
              <div className="mb-3">
                <label className="form-label fw-semibold">Description</label>
                <textarea rows={4} className="form-control" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </div>
              <div className="row">
                <div className="col-md-4 mb-3">
                  <label className="form-label fw-semibold">Duration</label>
                  <input className="form-control" value={form.duration} onChange={(e) => setForm({ ...form, duration: e.target.value })} />
                </div>
                <div className="col-md-4 mb-3">
                  <label className="form-label fw-semibold">Cost</label>
                  <input className="form-control" value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} />
                </div>
                <div className="col-md-4 mb-3">
                  <label className="form-label fw-semibold">URL</label>
                  <input type="url" className="form-control" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} />
                  <FieldErrors errors={errors} field="url" />
                </div>
              </div>
              <div className="form-check mb-4">
                <input id="tr_active" type="checkbox" className="form-check-input" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
                <label className="form-check-label" htmlFor="tr_active">Active</label>
              </div>
              <button className="btn btn-primary">Save</button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

export function TrackingListPage() {
  const { addFlash } = useApp();
  const [records, setRecords] = useState(null);

  const load = () => {
    apiFetch("/tracking/")
      .then((res) => setRecords(res.records))
      .catch(() => {});
  };
  useEffect(load, []);

  const handleDelete = async (pk) => {
    if (!window.confirm("Delete this record?")) return;
    const res = await apiFetch(`/tracking/${pk}/delete/`, { method: "POST" });
    addFlash("success", res.detail);
    load();
  };

  if (!records) return <div className="text-center py-5 text-muted">Loading records...</div>;

  return (
    <>
      <div className="d-flex justify-content-between align-items-center mb-3">
        <div>
          <h1 className="h3 page-title mb-0">Employment status</h1>
          <p className="text-muted mb-0">
            Keep this up to date — it helps measure graduate employment outcomes in Zambia.
          </p>
        </div>
        <Link className="btn btn-primary" to="/tracking/add/">
          <i className="bi bi-plus-lg" /> Add update
        </Link>
      </div>
      <div className="card">
        <div className="table-responsive">
          <table className="table mb-0">
            <thead>
              <tr>
                <th>Status</th>
                <th>Organisation</th>
                <th>Role</th>
                <th>From</th>
                <th>To</th>
                <th>Source</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {records.length > 0 ? (
                records.map((r) => (
                  <tr key={r.id}>
                    <td>{r.status_display}</td>
                    <td>{r.organisation || "—"}</td>
                    <td>{r.job_title || "—"}</td>
                    <td>{formatMonthYear(r.start_date)}</td>
                    <td>{r.end_date ? formatMonthYear(r.end_date) : "Current"}</td>
                    <td className="small">
                      {r.source_display}
                      {r.verified && <i className="bi bi-patch-check-fill text-primary ms-1" title="Verified" />}
                    </td>
                    <td className="text-end text-nowrap">
                      {!r.verified ? (
                        <>
                          <Link className="btn btn-sm btn-link" to={`/tracking/${r.id}/edit/`}>
                            Edit
                          </Link>
                          <button
                            type="button"
                            className="btn btn-sm btn-link text-danger"
                            onClick={() => handleDelete(r.id)}
                          >
                            Delete
                          </button>
                        </>
                      ) : (
                        <Link className="small" to="/profile/corrections/">
                          Request correction
                        </Link>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="7" className="text-center text-muted py-4">
                    No records yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

export function TrackingEditPage() {
  const { pk } = useParams();
  const { choices, addFlash } = useApp();
  const navigate = useNavigate();
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    const empty = { status: "employed", organisation: "", job_title: "", sector: "", start_date: "", end_date: "" };
    if (!pk) {
      setForm(empty);
      return;
    }
    apiFetch(`/tracking/${pk}/edit/`)
      .then((res) => {
        const r = res.record;
        setForm({
          status: r.status,
          organisation: r.organisation || "",
          job_title: r.job_title || "",
          sector: r.sector || "",
          start_date: r.start_date,
          end_date: r.end_date || "",
        });
      })
      .catch((err) => {
        addFlash("danger", err.message);
        navigate("/tracking/", { replace: true });
      });
  }, [pk, addFlash, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrors({});
    try {
      const payload = { ...form, sector: form.sector || null, end_date: form.end_date || null };
      const url = pk ? `/tracking/${pk}/edit/` : "/tracking/add/";
      const res = await apiFetch(url, { method: "POST", body: payload });
      addFlash("success", res.detail);
      navigate("/tracking/");
    } catch (err) {
      setErrors(err.errors || {});
    }
  };

  if (!form || !choices) return <div className="text-center py-5 text-muted">Loading...</div>;

  return (
    <div className="row justify-content-center">
      <div className="col-lg-8">
        <Link className="small text-decoration-none" to="/tracking/">
          <i className="bi bi-arrow-left" /> Back
        </Link>
        <h1 className="h3 page-title my-3">Update employment status</h1>
        <div className="card">
          <div className="card-body p-4">
            <form onSubmit={handleSubmit}>
              <NonFieldErrors errors={errors} />
              <div className="mb-3">
                <label className="form-label fw-semibold">Status</label>
                <select className="form-select" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                  {choices.employment_record_statuses.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </div>
              <div className="mb-3">
                <label className="form-label fw-semibold">Organisation / institution</label>
                <input className="form-control" value={form.organisation} onChange={(e) => setForm({ ...form, organisation: e.target.value })} />
                <FieldErrors errors={errors} field="organisation" />
              </div>
              <div className="row">
                <div className="col-md-6 mb-3">
                  <label className="form-label fw-semibold">Role / programme</label>
                  <input className="form-control" value={form.job_title} onChange={(e) => setForm({ ...form, job_title: e.target.value })} />
                </div>
                <div className="col-md-6 mb-3">
                  <label className="form-label fw-semibold">Sector</label>
                  <select className="form-select" value={form.sector} onChange={(e) => setForm({ ...form, sector: e.target.value })}>
                    <option value="">---------</option>
                    {choices.sectors.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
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
                  <FieldErrors errors={errors} field="end_date" />
                </div>
              </div>
              <button className="btn btn-primary">Save</button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
