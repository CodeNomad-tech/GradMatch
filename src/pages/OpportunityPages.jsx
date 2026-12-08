import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { apiFetch } from "../api/client";
import { FieldErrors, NonFieldErrors } from "../components/FieldErrors";
import MatchBreakdown from "../components/MatchBreakdown";
import OpportunityCard from "../components/OpportunityCard";
import Pagination from "../components/Pagination";
import ScoreRing from "../components/ScoreRing";
import { useApp } from "../context/AppContext";
import { formatDate, formatDateShort, formatDateTime, scoreCss, statusCss, truncate } from "../utils/format";
import { UnavailableOpportunityPage } from "./ErrorPages";

export function OpportunityListPage() {
  const { user, choices } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [filters, setFilters] = useState({
    q: searchParams.get("q") || "",
    kind: searchParams.get("kind") || "",
    province: searchParams.get("province") || "",
    sector: searchParams.get("sector") || "",
    sort: searchParams.get("sort") || "",
  });

  useEffect(() => {
    const qs = searchParams.toString();
    apiFetch(`/opportunities/${qs ? `?${qs}` : ""}`).then(setData).catch(() => {});
  }, [searchParams]);

  const applyFilters = (e) => {
    e.preventDefault();
    const p = {};
    Object.entries(filters).forEach(([k, v]) => {
      if (v) p[k] = v;
    });
    setSearchParams(p);
  };

  const goPage = (pageNum) => {
    const next = new URLSearchParams(searchParams);
    next.set("page", String(pageNum));
    setSearchParams(next);
  };

  if (!data || !choices) return <div className="text-center py-5 text-muted">Loading opportunities...</div>;
  const count = data.pagination.count;

  return (
    <>
      <div className="d-flex justify-content-between align-items-end mb-3">
        <div>
          <h1 className="h3 page-title mb-0">Jobs, internships &amp; apprenticeships</h1>
          <p className="text-muted mb-0">
            {count} open opportunit{count === 1 ? "y" : "ies"} from verified Zambian organisations.
          </p>
        </div>
      </div>

      <form onSubmit={applyFilters} className="card card-body mb-4">
        <div className="row g-2">
          <div className="col-md-4">
            <input
              className="form-control"
              placeholder="Keywords"
              value={filters.q}
              onChange={(e) => setFilters({ ...filters, q: e.target.value })}
            />
          </div>
          <div className="col-6 col-md-2">
            <select
              className="form-select"
              value={filters.kind}
              onChange={(e) => setFilters({ ...filters, kind: e.target.value })}
            >
              <option value="">All types</option>
              {choices.opportunity_kinds.map((k) => (
                <option key={k.value} value={k.value}>
                  {k.label}
                </option>
              ))}
            </select>
          </div>
          <div className="col-6 col-md-2">
            <select
              className="form-select"
              value={filters.province}
              onChange={(e) => setFilters({ ...filters, province: e.target.value })}
            >
              <option value="">All provinces</option>
              {choices.provinces.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
          <div className="col-6 col-md-2">
            <select
              className="form-select"
              value={filters.sector}
              onChange={(e) => setFilters({ ...filters, sector: e.target.value })}
            >
              <option value="">All sectors</option>
              {choices.sectors.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div className="col-6 col-md-1">
            <select
              className="form-select"
              value={filters.sort || data.sort}
              onChange={(e) => setFilters({ ...filters, sort: e.target.value })}
            >
              <option value="match">Best match</option>
              <option value="new">Newest</option>
              <option value="deadline">Closing soon</option>
            </select>
          </div>
          <div className="col-md-1">
            <button className="btn btn-primary w-100" aria-label="Search">
              <i className="bi bi-search" />
            </button>
          </div>
        </div>
      </form>

      {!user && (
        <div className="alert alert-light border small">
          <i className="bi bi-lightbulb text-copper" />{" "}
          <Link to="/accounts/register/">Create a free account</Link> to see your match percentage for each opportunity
          and which skills you&apos;re missing.
        </div>
      )}

      <div className="row g-3">
        {data.results.length > 0 ? (
          data.results.map((o) => (
            <div key={o.id} className="col-md-6 col-xl-4">
              <OpportunityCard opp={o} />
            </div>
          ))
        ) : (
          <div className="col-12">
            <div className="card card-body text-center text-muted py-5">No opportunities match your search.</div>
          </div>
        )}
      </div>

      <Pagination pagination={data.pagination} onPage={goPage} />
    </>
  );
}

export function OpportunityDetailPage() {
  const { pk } = useParams();
  const { user, choices, addFlash } = useApp();
  const location = useLocation();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [unavailable, setUnavailable] = useState(false);
  const [coverLetter, setCoverLetter] = useState("");
  const [shareCv, setShareCv] = useState(true);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportForm, setReportForm] = useState({ reason: "scam", details: "" });

  const load = useCallback(() => {
    apiFetch(`/opportunities/${pk}/`)
      .then((res) => {
        setData(res);
        setShareCv(res.default_share_cv);
      })
      .catch((err) => {
        if (err.status === 404) setUnavailable(true);
      });
  }, [pk]);

  useEffect(load, [load]);

  const handleApply = async (e) => {
    e.preventDefault();
    try {
      const res = await apiFetch(`/opportunities/${pk}/apply/`, {
        method: "POST",
        body: { cover_letter: coverLetter, share_cv: shareCv },
      });
      addFlash("success", res.detail);
      navigate("/opportunities/my-applications/");
    } catch (err) {
      addFlash("danger", err.message);
    }
  };

  const handleReport = async (e) => {
    e.preventDefault();
    try {
      const res = await apiFetch(`/opportunities/${pk}/report/`, {
        method: "POST",
        body: reportForm,
      });
      setReportOpen(false);
      setReportForm({ reason: "scam", details: "" });
      addFlash("success", res.detail);
    } catch (err) {
      addFlash("danger", err.message);
    }
  };

  if (unavailable) return <UnavailableOpportunityPage />;
  if (!data) return <div className="text-center py-5 text-muted">Loading opportunity...</div>;

  const { opp, match: result, application, is_owner } = data;
  const reasons = choices?.report_reasons || [];

  return (
    <>
      <Link to="/opportunities/" className="small text-decoration-none">
        <i className="bi bi-arrow-left" /> All opportunities
      </Link>
      <div className="row g-4 mt-1">
        <div className="col-lg-7">
          <div className="card mb-4">
            <div className="card-body p-4">
              <span className="badge kind-badge bg-primary me-1">{opp.kind_display}</span>
              <span className={`badge bg-${statusCss(opp.status)}`}>{opp.status_display}</span>
              <h1 className="h3 page-title mt-2 mb-1">{opp.title}</h1>
              <div className="text-muted mb-3">
                {opp.organization.is_verified ? (
                  <>
                    <Link to={`/profile/organisation/${opp.organization.id}/`}>{opp.organization.name}</Link>{" "}
                    <i className="bi bi-patch-check-fill text-primary" title="Verified organisation" />
                  </>
                ) : (
                  opp.organization.name
                )}
              </div>

              <div className="row small g-2 mb-3">
                <div className="col-6 col-md-4">
                  <i className="bi bi-geo-alt" /> {opp.town}
                  {opp.town ? ", " : ""}
                  {opp.province_display}
                </div>
                <div className="col-6 col-md-4">
                  <i className="bi bi-clock" /> {opp.employment_type_display}
                </div>
                <div className="col-6 col-md-4">
                  <i className="bi bi-calendar-event" /> Closes {formatDate(opp.deadline)}
                </div>
                <div className="col-6 col-md-4">
                  <i className="bi bi-mortarboard" /> {opp.min_qualification_display}
                </div>
                <div className="col-6 col-md-4">
                  <i className="bi bi-briefcase" /> {opp.min_experience_years}+ yrs experience
                </div>
                {opp.salary_info && (
                  <div className="col-6 col-md-4">
                    <i className="bi bi-cash" /> {opp.salary_info}
                  </div>
                )}
              </div>

              <h2 className="h6 fw-semibold">About the role</h2>
              <p style={{ whiteSpace: "pre-line" }}>{opp.description}</p>
              {opp.responsibilities && (
                <>
                  <h2 className="h6 fw-semibold">Responsibilities</h2>
                  <p style={{ whiteSpace: "pre-line" }}>{opp.responsibilities}</p>
                </>
              )}
              {opp.eligibility && (
                <>
                  <h2 className="h6 fw-semibold">Eligibility</h2>
                  <p style={{ whiteSpace: "pre-line" }}>{opp.eligibility}</p>
                </>
              )}
              {opp.field_list.length > 0 && (
                <>
                  <h2 className="h6 fw-semibold">Preferred fields of study</h2>
                  <p>{opp.fields_of_study}</p>
                </>
              )}
              {opp.cert_list.length > 0 && (
                <>
                  <h2 className="h6 fw-semibold">Certifications</h2>
                  <p>{opp.required_certifications}</p>
                </>
              )}
              <h2 className="h6 fw-semibold">Skills</h2>
              <div>
                {opp.requirements.map((r) => (
                  <span key={r.id} className="skill-chip">
                    {r.skill_name} <small className="text-muted">· {r.importance_display}</small>
                  </span>
                ))}
              </div>
              <hr />
              <p className="small text-muted mb-0">
                <i className="bi bi-shield-exclamation" /> Genuine employers never ask for payment to apply.{" "}
                {user && !is_owner && (
                  <a
                    href="#report"
                    onClick={(e) => {
                      e.preventDefault();
                      setReportOpen((v) => !v);
                    }}
                  >
                    Report this listing
                  </a>
                )}
              </p>
              {user && !is_owner && reportOpen && (
                <form onSubmit={handleReport} className="border rounded p-3 mt-3">
                  <div className="mb-2">
                    <label className="form-label fw-semibold small">Reason</label>
                    <select
                      className="form-select"
                      value={reportForm.reason}
                      onChange={(e) => setReportForm({ ...reportForm, reason: e.target.value })}
                    >
                      {reasons.map((r) => (
                        <option key={r.value} value={r.value}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="mb-2">
                    <label className="form-label fw-semibold small">Details</label>
                    <textarea
                      rows={3}
                      className="form-control"
                      value={reportForm.details}
                      onChange={(e) => setReportForm({ ...reportForm, details: e.target.value })}
                    />
                  </div>
                  <button className="btn btn-sm btn-outline-danger">Submit report</button>
                </form>
              )}
            </div>
          </div>
        </div>

        <div className="col-lg-5">
          {result ? (
            <>
              <div className="card mb-4">
                <div className="card-header">
                  <i className="bi bi-cpu" /> Your match
                </div>
                <div className="card-body">
                  <MatchBreakdown result={result} />
                  <Link className="btn btn-sm btn-outline-primary" to={`/matching/skills-gap/?opportunity=${opp.id}`}>
                    Full skills-gap report &amp; training
                  </Link>
                </div>
              </div>
              <div className="card">
                <div className="card-header">Apply</div>
                <div className="card-body">
                  {application ? (
                    <>
                      <p className="mb-2">You applied on {formatDate(application.created_at)}.</p>
                      <span className={`badge bg-${statusCss(application.status)} fs-6`}>
                        {application.status_display}
                      </span>
                      <Link className="d-block mt-3 small" to="/opportunities/my-applications/">
                        Track your applications
                      </Link>
                    </>
                  ) : opp.is_accepting ? (
                    <>
                      <form onSubmit={handleApply}>
                        <div className="mb-3">
                          <label className="form-label fw-semibold">Cover letter</label>
                          <textarea
                            rows={6}
                            className="form-control"
                            placeholder="Briefly explain why you are a good fit (optional)."
                            value={coverLetter}
                            onChange={(e) => setCoverLetter(e.target.value)}
                          />
                        </div>
                        <div className="form-check mb-3">
                          <input
                            id="id_share_cv"
                            type="checkbox"
                            className="form-check-input"
                            checked={shareCv}
                            onChange={(e) => setShareCv(e.target.checked)}
                          />
                          <label className="form-check-label" htmlFor="id_share_cv">
                            Allow this employer to download my uploaded CV
                          </label>
                        </div>
                        <button className="btn btn-primary w-100">Submit application</button>
                      </form>
                      <p className="small text-muted mt-2 mb-0">
                        The employer will see your profile and match score. Your profile visibility settings still
                        apply.
                      </p>
                    </>
                  ) : (
                    <p className="text-muted mb-0">This opportunity is not accepting applications.</p>
                  )}
                </div>
              </div>
            </>
          ) : is_owner ? (
            <div className="card card-body">
              <Link className="btn btn-primary mb-2" to={`/opportunities/manage/${opp.id}/applicants/`}>
                View applicants
              </Link>
              <Link className="btn btn-outline-primary" to={`/opportunities/manage/${opp.id}/edit/`}>
                Edit listing
              </Link>
            </div>
          ) : !user ? (
            <div className="card card-body text-center">
              <p>Sign in as a student or graduate to see your match score and apply.</p>
              <Link className="btn btn-primary mb-2" to={`/accounts/login/?next=${encodeURIComponent(location.pathname)}`}>
                Sign in
              </Link>
              <Link className="btn btn-outline-primary" to="/accounts/register/">
                Create account
              </Link>
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}

export function MyApplicationsPage() {
  const { addFlash } = useApp();
  const [apps, setApps] = useState(null);

  const load = () => {
    apiFetch("/opportunities/my-applications/")
      .then((res) => setApps(res.apps))
      .catch(() => {});
  };
  useEffect(load, []);

  const withdraw = async (id) => {
    if (!window.confirm("Withdraw this application?")) return;
    const res = await apiFetch(`/opportunities/applications/${id}/withdraw/`, { method: "POST" });
    addFlash("success", res.detail);
    load();
  };

  if (!apps) return <div className="text-center py-5 text-muted">Loading applications...</div>;

  return (
    <>
      <h1 className="h3 page-title mb-3">My applications</h1>
      {apps.length > 0 ? (
        apps.map((a) => (
          <div key={a.id} className="card mb-3">
            <div className="card-body">
              <div className="d-flex flex-wrap justify-content-between gap-2">
                <div>
                  <Link className="fw-semibold" to={`/opportunities/${a.opportunity.id}/`}>
                    {a.opportunity.title}
                  </Link>
                  <div className="small text-muted">
                    {a.opportunity.organization_name} · {a.opportunity.kind_display} · applied{" "}
                    {formatDate(a.created_at)} · {a.match_score}% match at application
                  </div>
                </div>
                <div className="text-end">
                  <span className={`badge bg-${statusCss(a.status)} fs-6`}>{a.status_display}</span>
                  {!["withdrawn", "hired", "rejected"].includes(a.status) && (
                    <div className="mt-2">
                      <button
                        type="button"
                        className="btn btn-sm btn-link text-danger p-0"
                        onClick={() => withdraw(a.id)}
                      >
                        Withdraw
                      </button>
                    </div>
                  )}
                </div>
              </div>
              <div className="timeline mt-3 small">
                {a.history.map((h) => (
                  <div key={h.id} className="t-item">
                    <strong>{h.status_display}</strong>{" "}
                    <span className="text-muted">· {formatDateTime(h.changed_at)}</span>
                    {h.note && <div>{h.note}</div>}
                  </div>
                ))}
              </div>
            </div>
          </div>
        ))
      ) : (
        <div className="card card-body text-center text-muted py-5">
          You haven&apos;t applied for anything yet.{" "}
          <Link to="/matching/">See your recommended matches</Link>.
        </div>
      )}
    </>
  );
}

export function ManageOpportunitiesPage() {
  const [data, setData] = useState(null);

  useEffect(() => {
    apiFetch("/opportunities/manage/").then(setData).catch(() => {});
  }, []);

  if (!data) return <div className="text-center py-5 text-muted">Loading listings...</div>;

  return (
    <>
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1 className="h3 page-title mb-0">My listings</h1>
        <Link className="btn btn-primary" to="/opportunities/manage/new/">
          <i className="bi bi-plus-lg" /> New opportunity
        </Link>
      </div>
      {!data.org_verified && (
        <div className="alert alert-warning">
          <i className="bi bi-hourglass-split" /> Your organisation is awaiting verification. Listings will be
          publicly visible once an administrator verifies it.
        </div>
      )}
      <div className="card">
        <div className="table-responsive">
          <table className="table mb-0">
            <thead>
              <tr>
                <th>Title</th>
                <th>Type</th>
                <th>Status</th>
                <th>Deadline</th>
                <th className="text-end">Applicants</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.opps.length > 0 ? (
                data.opps.map((o) => (
                  <tr key={o.id}>
                    <td>
                      <Link to={`/opportunities/${o.id}/`}>{o.title}</Link>
                    </td>
                    <td>{o.kind_display}</td>
                    <td>
                      <span className={`badge bg-${statusCss(o.status)}`}>{o.status_display}</span>
                    </td>
                    <td>{formatDate(o.deadline)}</td>
                    <td className="text-end">{o.n_apps}</td>
                    <td className="text-end text-nowrap">
                      <Link className="btn btn-sm btn-primary me-1" to={`/opportunities/manage/${o.id}/applicants/`}>
                        Applicants
                      </Link>
                      {o.status !== "removed" && (
                        <Link className="btn btn-sm btn-outline-secondary" to={`/opportunities/manage/${o.id}/edit/`}>
                          Edit
                        </Link>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="6" className="text-center text-muted py-4">
                    No listings yet.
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

export function ManageOpportunityEditPage() {
  const { pk } = useParams();
  const { choices, addFlash } = useApp();
  const navigate = useNavigate();
  const [form, setForm] = useState(null);
  const [reqs, setReqs] = useState([]);
  const [errors, setErrors] = useState({});
  const [detail, setDetail] = useState("");

  useEffect(() => {
    const empty = {
      title: "",
      kind: "job",
      employment_type: "full_time",
      sector: "",
      province: "lusaka",
      town: "",
      positions: 1,
      deadline: "",
      description: "",
      responsibilities: "",
      eligibility: "",
      min_qualification: 0,
      fields_of_study: "",
      min_experience_years: 0,
      required_certifications: "",
      salary_info: "",
      status: "open",
    };

    const url = pk ? `/opportunities/manage/${pk}/edit/` : "/opportunities/manage/new/";
    apiFetch(url)
      .then((res) => {
        if (!res.opp) {
          setForm(empty);
          setReqs([{ skill_id: "", importance: "required", weight: 2 }]);
        } else {
          const o = res.opp;
          setForm({
            title: o.title,
            kind: o.kind,
            employment_type: o.employment_type,
            sector: o.sector || "",
            province: o.province,
            town: o.town || "",
            positions: o.positions,
            deadline: o.deadline,
            description: o.description,
            responsibilities: o.responsibilities || "",
            eligibility: o.eligibility || "",
            min_qualification: o.min_qualification,
            fields_of_study: o.fields_of_study || "",
            min_experience_years: o.min_experience_years,
            required_certifications: o.required_certifications || "",
            salary_info: o.salary_info || "",
            status: o.status,
          });
          const mapped = o.requirements.map((r) => ({
            skill_id: String(r.skill_id),
            importance: r.importance,
            weight: r.weight,
          }));
          setReqs(mapped.length ? mapped : [{ skill_id: "", importance: "required", weight: 2 }]);
        }
      })
      .catch((err) => {
        addFlash("danger", err.message);
        navigate("/opportunities/manage/", { replace: true });
      });
  }, [pk, addFlash, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrors({});
    setDetail("");
    try {
      const payload = {
        ...form,
        sector: form.sector || null,
        positions: Number(form.positions),
        min_qualification: Number(form.min_qualification),
        min_experience_years: form.min_experience_years,
        requirements: reqs.filter((r) => r.skill_id),
      };
      const url = pk ? `/opportunities/manage/${pk}/edit/` : "/opportunities/manage/new/";
      const res = await apiFetch(url, { method: "POST", body: payload });
      addFlash("success", res.detail);
      navigate("/opportunities/manage/");
    } catch (err) {
      setErrors(err.errors || {});
      setDetail(err.data?.detail || "");
    }
  };

  if (!form || !choices) return <div className="text-center py-5 text-muted">Loading...</div>;

  return (
    <>
      <Link to="/opportunities/manage/" className="small text-decoration-none">
        <i className="bi bi-arrow-left" /> My listings
      </Link>
      <h1 className="h3 page-title my-3">{pk ? "Edit opportunity" : "Advertise an opportunity"}</h1>
      <form onSubmit={handleSubmit} noValidate>
        <NonFieldErrors errors={errors} detail={detail} />
        <div className="row g-4">
          <div className="col-lg-7">
            <div className="card">
              <div className="card-body p-4">
                <div className="mb-3">
                  <label className="form-label fw-semibold">Title</label>
                  <input className={`form-control${errors.title ? " is-invalid" : ""}`} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
                  <FieldErrors errors={errors} field="title" />
                </div>
                <div className="row">
                  <div className="col-md-4 mb-3">
                    <label className="form-label fw-semibold">Kind</label>
                    <select className="form-select" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
                      {choices.opportunity_kinds.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
                    </select>
                  </div>
                  <div className="col-md-4 mb-3">
                    <label className="form-label fw-semibold">Employment type</label>
                    <select className="form-select" value={form.employment_type} onChange={(e) => setForm({ ...form, employment_type: e.target.value })}>
                      {choices.employment_types.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
                    </select>
                  </div>
                  <div className="col-md-4 mb-3">
                    <label className="form-label fw-semibold">Sector</label>
                    <select className="form-select" value={form.sector} onChange={(e) => setForm({ ...form, sector: e.target.value })}>
                      <option value="">---------</option>
                      {choices.sectors.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                  </div>
                </div>
                <div className="row">
                  <div className="col-md-4 mb-3">
                    <label className="form-label fw-semibold">Province</label>
                    <select className="form-select" value={form.province} onChange={(e) => setForm({ ...form, province: e.target.value })}>
                      {choices.provinces.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
                    </select>
                  </div>
                  <div className="col-md-4 mb-3">
                    <label className="form-label fw-semibold">Town</label>
                    <input className="form-control" value={form.town} onChange={(e) => setForm({ ...form, town: e.target.value })} />
                  </div>
                  <div className="col-md-4 mb-3">
                    <label className="form-label fw-semibold">Positions</label>
                    <input type="number" min="1" className="form-control" value={form.positions} onChange={(e) => setForm({ ...form, positions: e.target.value })} />
                  </div>
                </div>
                <div className="row">
                  <div className="col-md-6 mb-3">
                    <label className="form-label fw-semibold">Deadline</label>
                    <input type="date" className={`form-control${errors.deadline ? " is-invalid" : ""}`} value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} required />
                    <FieldErrors errors={errors} field="deadline" />
                  </div>
                  <div className="col-md-6 mb-3">
                    <label className="form-label fw-semibold">Status</label>
                    <select className="form-select" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                      {choices.opportunity_statuses.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                    </select>
                  </div>
                </div>
                <div className="mb-3">
                  <label className="form-label fw-semibold">Description</label>
                  <textarea rows={5} className={`form-control${errors.description ? " is-invalid" : ""}`} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} required />
                  <FieldErrors errors={errors} field="description" />
                </div>
                <div className="mb-3">
                  <label className="form-label fw-semibold">Responsibilities</label>
                  <textarea rows={4} className="form-control" value={form.responsibilities} onChange={(e) => setForm({ ...form, responsibilities: e.target.value })} />
                </div>
                <div className="mb-3">
                  <label className="form-label fw-semibold">Eligibility</label>
                  <textarea rows={3} className="form-control" value={form.eligibility} onChange={(e) => setForm({ ...form, eligibility: e.target.value })} />
                </div>
                <div className="row">
                  <div className="col-md-6 mb-3">
                    <label className="form-label fw-semibold">Minimum qualification</label>
                    <select className="form-select" value={form.min_qualification} onChange={(e) => setForm({ ...form, min_qualification: e.target.value })}>
                      {choices.qualifications.map((q) => <option key={q.value} value={q.value}>{q.label}</option>)}
                    </select>
                  </div>
                  <div className="col-md-6 mb-3">
                    <label className="form-label fw-semibold">Minimum experience (years)</label>
                    <input type="number" step="0.5" min="0" max="40" className="form-control" value={form.min_experience_years} onChange={(e) => setForm({ ...form, min_experience_years: e.target.value })} />
                    <FieldErrors errors={errors} field="min_experience_years" />
                  </div>
                </div>
                <div className="mb-3">
                  <label className="form-label fw-semibold">Fields of study</label>
                  <input className="form-control" value={form.fields_of_study} onChange={(e) => setForm({ ...form, fields_of_study: e.target.value })} />
                  <div className="form-text">Comma-separated, e.g. Computer Science, Information Technology</div>
                </div>
                <div className="mb-3">
                  <label className="form-label fw-semibold">Required certifications</label>
                  <input className="form-control" value={form.required_certifications} onChange={(e) => setForm({ ...form, required_certifications: e.target.value })} />
                </div>
                <div className="mb-3">
                  <label className="form-label fw-semibold">Salary info</label>
                  <input className="form-control" value={form.salary_info} onChange={(e) => setForm({ ...form, salary_info: e.target.value })} />
                  <div className="form-text">Display only — the platform does not process payments</div>
                </div>
              </div>
            </div>
          </div>

          <div className="col-lg-5">
            <div className="card position-sticky top-0">
              <div className="card-header d-flex justify-content-between align-items-center">
                <span>Required &amp; preferred skills</span>
                {reqs.length < 25 && (
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-primary"
                    onClick={() => setReqs([...reqs, { skill_id: "", importance: "required", weight: 2 }])}
                  >
                    + Add skill
                  </button>
                )}
              </div>
              <div className="card-body">
                <p className="small text-muted">
                  These drive the matching algorithm. <strong>Required</strong> skills count double; weight sets relative
                  importance.
                </p>
                {reqs.map((r, idx) => (
                  <div key={idx} className="border rounded p-2 mb-2">
                    <div className="row g-1">
                      <div className="col-12">
                        <select
                          className="form-select"
                          value={r.skill_id}
                          onChange={(e) =>
                            setReqs(reqs.map((it, i) => (i === idx ? { ...it, skill_id: e.target.value } : it)))
                          }
                        >
                          <option value="">---------</option>
                          {choices.skills.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} ({s.kind_display})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="col-5">
                        <select
                          className="form-select"
                          value={r.importance}
                          onChange={(e) =>
                            setReqs(reqs.map((it, i) => (i === idx ? { ...it, importance: e.target.value } : it)))
                          }
                        >
                          <option value="required">Required</option>
                          <option value="preferred">Preferred</option>
                        </select>
                      </div>
                      <div className="col-4">
                        <select
                          className="form-select"
                          value={r.weight}
                          onChange={(e) =>
                            setReqs(reqs.map((it, i) => (i === idx ? { ...it, weight: Number(e.target.value) } : it)))
                          }
                        >
                          <option value={1}>Low</option>
                          <option value={2}>Medium</option>
                          <option value={3}>High</option>
                        </select>
                      </div>
                      <div className="col-3 d-flex align-items-center justify-content-end">
                        <button
                          type="button"
                          className="btn btn-sm btn-link text-danger"
                          onClick={() => setReqs(reqs.filter((_, i) => i !== idx))}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
        <div className="mt-4">
          <button className="btn btn-primary btn-lg">Save opportunity</button>
        </div>
      </form>
    </>
  );
}

export function ApplicantsPage() {
  const { pk } = useParams();
  const { choices } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const [data, setData] = useState(null);
  const status = searchParams.get("status") || "";
  const minScore = searchParams.get("min") || "0";
  const sort = searchParams.get("sort") || "match";
  const [minInput, setMinInput] = useState(minScore);

  useEffect(() => {
    const qs = searchParams.toString();
    apiFetch(`/opportunities/manage/${pk}/applicants/${qs ? `?${qs}` : ""}`).then(setData).catch(() => {});
  }, [pk, searchParams]);

  const updateParam = (k, v) => {
    const next = new URLSearchParams(searchParams);
    if (v) next.set(k, v);
    else next.delete(k);
    setSearchParams(next);
  };

  if (!data || !choices) return <div className="text-center py-5 text-muted">Loading applicants...</div>;

  return (
    <>
      <Link to="/opportunities/manage/" className="small text-decoration-none">
        <i className="bi bi-arrow-left" /> My listings
      </Link>
      <h1 className="h3 page-title mt-2 mb-1">Applicants</h1>
      <p className="text-muted">
        {data.opp.title} · {data.apps.length} shown
      </p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          updateParam("min", minInput);
        }}
        className="card card-body mb-3"
      >
        <div className="row g-2 align-items-end">
          <div className="col-md-4">
            <label className="form-label small">Status</label>
            <select className="form-select" value={status} onChange={(e) => updateParam("status", e.target.value)}>
              <option value="">All statuses</option>
              {choices.application_statuses
                .filter((s) => s.value !== "withdrawn")
                .map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
            </select>
          </div>
          <div className="col-md-3">
            <label className="form-label small">Minimum match %</label>
            <input
              type="number"
              min="0"
              max="100"
              className="form-control"
              value={minInput}
              onChange={(e) => setMinInput(e.target.value)}
            />
          </div>
          <div className="col-md-3">
            <label className="form-label small">Sort by</label>
            <select className="form-select" value={sort} onChange={(e) => updateParam("sort", e.target.value)}>
              <option value="match">Best match</option>
              <option value="new">Newest</option>
              <option value="old">Oldest</option>
            </select>
          </div>
          <div className="col-md-2">
            <button className="btn btn-primary w-100">Filter</button>
          </div>
        </div>
      </form>

      <div className="card">
        <div className="table-responsive">
          <table className="table mb-0">
            <thead>
              <tr>
                <th>Applicant</th>
                <th>Qualification</th>
                <th>Match</th>
                <th>Status</th>
                <th>Applied</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.apps.length > 0 ? (
                data.apps.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <div className="fw-semibold">{a.applicant_name}</div>
                      <div className="small text-muted">{truncate(a.headline, 60)}</div>
                    </td>
                    <td className="small">
                      {a.qualification_display}
                      <br />
                      <span className="text-muted">{a.field_of_study}</span>
                    </td>
                    <td>
                      <span className={`badge bg-${scoreCss(a.match_score)} fs-6`}>{a.match_score}%</span>
                    </td>
                    <td>
                      <span className={`badge bg-${statusCss(a.status)}`}>{a.status_display}</span>
                    </td>
                    <td className="small">{formatDate(a.created_at)}</td>
                    <td className="text-end">
                      <Link className="btn btn-sm btn-primary" to={`/opportunities/manage/application/${a.id}/`}>
                        Review
                      </Link>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="6" className="text-center text-muted py-4">
                    No applicants match these filters.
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

export function ApplicationDetailPage() {
  const { pk } = useParams();
  const { choices, addFlash } = useApp();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [newStatus, setNewStatus] = useState("");
  const [note, setNote] = useState("");
  const [employerNotes, setEmployerNotes] = useState("");

  const load = useCallback(() => {
    apiFetch(`/opportunities/manage/application/${pk}/`)
      .then((res) => {
        setData(res);
        setNewStatus(res.app.status);
        setEmployerNotes(res.app.employer_notes || "");
      })
      .catch((err) => {
        if (err.data?.withdrawn) {
          addFlash("info", err.message);
          navigate(`/opportunities/manage/${err.data.opportunity_id}/applicants/`, { replace: true });
        }
      });
  }, [pk, addFlash, navigate]);

  useEffect(load, [load]);

  const handleStatusSubmit = async (e) => {
    e.preventDefault();
    try {
      const res = await apiFetch(`/opportunities/manage/application/${pk}/`, {
        method: "POST",
        body: { action: "status", status: newStatus, note },
      });
      addFlash("success", res.detail);
      setNote("");
      load();
    } catch (err) {
      addFlash("danger", err.message);
    }
  };

  const handleNotesSubmit = async (e) => {
    e.preventDefault();
    try {
      const res = await apiFetch(`/opportunities/manage/application/${pk}/`, {
        method: "POST",
        body: { action: "notes", employer_notes: employerNotes },
      });
      addFlash("success", res.detail);
      load();
    } catch (err) {
      addFlash("danger", err.message);
    }
  };

  if (!data || !choices) return <div className="text-center py-5 text-muted">Loading application...</div>;
  const { app, profile: p, match: result, can_cv } = data;

  return (
    <>
      <Link to={`/opportunities/manage/${app.opportunity_id}/applicants/`} className="small text-decoration-none">
        <i className="bi bi-arrow-left" /> Applicants for {app.opportunity_title}
      </Link>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 my-3">
        <div>
          <h1 className="h3 page-title mb-0">{p.user.full_name}</h1>
          <div className="text-muted">{p.headline}</div>
        </div>
        <div className="d-flex gap-2">
          <Link className="btn btn-outline-primary btn-sm" to={`/profile/cv/digital/${p.id}/`}>
            <i className="bi bi-file-earmark-person" /> Digital CV
          </Link>
          {can_cv ? (
            <a className="btn btn-primary btn-sm" href={`/api/profiles/cv/${p.id}/download/`}>
              <i className="bi bi-download" /> Uploaded CV
            </a>
          ) : (
            <span className="small text-muted align-self-center">
              <i className="bi bi-lock" /> CV not shared
            </span>
          )}
        </div>
      </div>

      <div className="row g-4">
        <div className="col-lg-7">
          {app.cover_letter && (
            <div className="card mb-4">
              <div className="card-header">Cover letter</div>
              <div className="card-body" style={{ whiteSpace: "pre-line" }}>
                {app.cover_letter}
              </div>
            </div>
          )}
          <div className="card mb-4">
            <div className="card-body">
              <dl className="row small mb-0">
                <dt className="col-sm-4">Qualification</dt>
                <dd className="col-sm-8">
                  {p.highest_qualification_display} · {p.field_of_study}
                </dd>
                <dt className="col-sm-4">Institution</dt>
                <dd className="col-sm-8">{p.institution_name || "—"}</dd>
                <dt className="col-sm-4">Experience</dt>
                <dd className="col-sm-8">{p.years_experience} years</dd>
                <dt className="col-sm-4">Location</dt>
                <dd className="col-sm-8">{p.province_display || "—"}</dd>
              </dl>
              <hr />
              <div>
                {p.skills.map((s) => (
                  <span key={s.id} className={`skill-chip${s.verified_by_assessment ? " have verified" : ""}`}>
                    {s.name} · {s.level_display}
                  </span>
                ))}
              </div>
            </div>
          </div>
          <div className="card">
            <div className="card-header">Match analysis</div>
            <div className="card-body">
              <MatchBreakdown result={result} />
            </div>
          </div>
        </div>

        <div className="col-lg-5">
          <div className="card mb-4">
            <div className="card-header">Update status</div>
            <div className="card-body">
              <p>
                Current: <span className={`badge bg-${statusCss(app.status)}`}>{app.status_display}</span>
              </p>
              <form onSubmit={handleStatusSubmit}>
                <div className="mb-3">
                  <label className="form-label fw-semibold">Status</label>
                  <select className="form-select" value={newStatus} onChange={(e) => setNewStatus(e.target.value)}>
                    {choices.employer_statuses.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="mb-3">
                  <label className="form-label fw-semibold">Note</label>
                  <input
                    className="form-control"
                    maxLength={300}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                  <div className="form-text">Optional message shared with the applicant.</div>
                </div>
                <button className="btn btn-primary w-100">Update &amp; notify applicant</button>
              </form>
            </div>
          </div>

          <div className="card mb-4">
            <div className="card-header">Private notes</div>
            <div className="card-body">
              <form onSubmit={handleNotesSubmit}>
                <div className="mb-3">
                  <label className="form-label fw-semibold">Private recruiter notes</label>
                  <textarea
                    rows={3}
                    className="form-control"
                    value={employerNotes}
                    onChange={(e) => setEmployerNotes(e.target.value)}
                  />
                </div>
                <button className="btn btn-outline-primary btn-sm">Save notes</button>
              </form>
            </div>
          </div>

          <div className="card">
            <div className="card-header">History</div>
            <div className="card-body">
              <div className="timeline small">
                {app.history.map((h) => (
                  <div key={h.id} className="t-item">
                    <strong>{h.status_display}</strong> ·{" "}
                    <span className="text-muted">{formatDateTime(h.changed_at)}</span>
                    {h.note && <div>{h.note}</div>}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

export function CandidatesPage() {
  const { addFlash } = useApp();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [q, setQ] = useState(searchParams.get("q") || "");
  const [opp, setOpp] = useState(searchParams.get("opp") || "");

  useEffect(() => {
    const qs = searchParams.toString();
    apiFetch(`/opportunities/candidates/${qs ? `?${qs}` : ""}`)
      .then(setData)
      .catch((err) => {
        if (err.status === 403) {
          addFlash("info", err.message);
          navigate("/dashboard/", { replace: true });
        }
      });
  }, [searchParams, addFlash, navigate]);

  const handleSearch = (e) => {
    e.preventDefault();
    const next = {};
    if (q) next.q = q;
    if (opp) next.opp = opp;
    setSearchParams(next);
  };

  if (!data) return <div className="text-center py-5 text-muted">Loading candidates...</div>;

  return (
    <>
      <h1 className="h3 page-title mb-1">Find candidates</h1>
      <p className="text-muted">
        Graduates who chose to make their profile visible to verified employers. Select one of your listings to rank
        them by match.
      </p>
      <form onSubmit={handleSearch} className="card card-body mb-4">
        <div className="row g-2">
          <div className="col-md-5">
            <input
              className="form-control"
              placeholder="Skill, field of study or headline"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <div className="col-md-5">
            <select className="form-select" value={opp} onChange={(e) => setOpp(e.target.value)}>
              <option value="">Rank against… (optional)</option>
              {data.opps.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.title}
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
        {data.rows.length > 0 ? (
          data.rows.map(({ profile: p, match: r }) => (
            <div key={p.id} className="col-md-6">
              <div className="card h-100">
                <div className="card-body d-flex gap-3">
                  {r && <ScoreRing score={r.score} css={r.band_css} />}
                  <div className="flex-grow-1">
                    <Link className="fw-semibold" to={`/profile/graduate/${p.id}/`}>
                      {p.full_name}
                    </Link>
                    <div className="small text-muted">{p.headline || p.field_of_study}</div>
                    <div className="small text-muted">
                      {p.highest_qualification_display} · {p.province_display || "—"}
                    </div>
                    <div className="mt-1">
                      {p.skills.map((s) => (
                        <span key={s.id} className={`skill-chip${s.verified ? " have verified" : ""}`}>
                          {s.name}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))
        ) : (
          <div className="col-12">
            <div className="card card-body text-muted text-center py-5">No visible candidates match.</div>
          </div>
        )}
      </div>
    </>
  );
}
