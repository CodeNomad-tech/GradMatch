import { useCallback, useEffect, useState } from "react";
import { Link, NavLink, useSearchParams } from "react-router-dom";
import { apiFetch } from "../api/client";
import ChartCanvas from "../components/ChartCanvas";
import { FieldErrors, NonFieldErrors } from "../components/FieldErrors";
import Pagination from "../components/Pagination";
import { useApp } from "../context/AppContext";
import {
  formatDate,
  formatDateTime,
  formatDateTimeSec,
  formatMonthYear,
  statusCss,
  truncate,
} from "../utils/format";

function AdminShell({ children }) {
  const nav = [
    ["/dashboard/admin/", "speedometer2", "Overview", true],
    ["/dashboard/admin/users/", "people", "Users", false],
    ["/dashboard/admin/organisations/", "building-check", "Verification", false],
    ["/dashboard/admin/opportunities/", "briefcase", "Listings", false],
    ["/dashboard/admin/reports/", "flag", "Reported content", false],
    ["/dashboard/admin/corrections/", "pencil-square", "Corrections", false],
    ["/dashboard/admin/employment/", "graph-up-arrow", "Employment", false],
    ["/dashboard/admin/system-reports/", "file-earmark-bar-graph", "System reports", false],
    ["/dashboard/admin/activity/", "activity", "Activity log", false],
    ["/dashboard/admin/catalogue/", "collection", "Catalogue", false],
  ];

  return (
    <div className="row g-4">
      <div className="col-lg-3 col-xl-2">
        <div className="list-group sidebar small position-sticky top-0">
          {nav.map(([to, icon, label, end]) => (
            <NavLink
              key={to}
              end={end}
              to={to}
              className={({ isActive }) => `list-group-item list-group-item-action${isActive ? " active" : ""}`}
            >
              <i className={`bi bi-${icon} me-2`} />
              {label}
            </NavLink>
          ))}
        </div>
      </div>
      <div className="col-lg-9 col-xl-10">{children}</div>
    </div>
  );
}

export function AdminOverviewPage() {
  const [data, setData] = useState(null);

  useEffect(() => {
    apiFetch("/admin/overview/").then(setData).catch(() => {});
  }, []);

  if (!data) return <AdminShell><div className="text-center py-5 text-muted">Loading overview...</div></AdminShell>;
  const { s, counts, role_chart, recent_activity, top_skills } = data;

  return (
    <AdminShell>
      <h1 className="h3 page-title mb-3">Platform overview</h1>
      <div className="row g-3 mb-4">
        <div className="col-6 col-xl-3">
          <Link className="text-reset text-decoration-none" to="/dashboard/admin/users/">
            <div className="card stat card-body">
              <div className="stat-value">{counts.users}</div>
              <div className="stat-label">Users</div>
            </div>
          </Link>
        </div>
        <div className="col-6 col-xl-3">
          <Link className="text-reset text-decoration-none" to="/dashboard/admin/organisations/">
            <div className="card stat copper card-body">
              <div className="stat-value">{counts.pending_orgs}</div>
              <div className="stat-label">Pending verifications</div>
            </div>
          </Link>
        </div>
        <div className="col-6 col-xl-3">
          <Link className="text-reset text-decoration-none" to="/dashboard/admin/reports/">
            <div className="card stat red card-body">
              <div className="stat-value">{counts.open_reports}</div>
              <div className="stat-label">Open reports</div>
            </div>
          </Link>
        </div>
        <div className="col-6 col-xl-3">
          <Link className="text-reset text-decoration-none" to="/dashboard/admin/corrections/">
            <div className="card stat ink card-body">
              <div className="stat-value">{counts.open_corrections}</div>
              <div className="stat-label">Correction requests</div>
            </div>
          </Link>
        </div>
        <div className="col-6 col-xl-3">
          <div className="card stat card-body">
            <div className="stat-value">{counts.opportunities}</div>
            <div className="stat-label">Open listings</div>
          </div>
        </div>
        <div className="col-6 col-xl-3">
          <div className="card stat copper card-body">
            <div className="stat-value">{counts.applications}</div>
            <div className="stat-label">Applications</div>
          </div>
        </div>
        <div className="col-6 col-xl-3">
          <div className="card stat red card-body">
            <div className="stat-value">{s.employment_rate}%</div>
            <div className="stat-label">Graduate employment rate</div>
          </div>
        </div>
        <div className="col-6 col-xl-3">
          <div className="card stat ink card-body">
            <div className="stat-value">{counts.attempts}</div>
            <div className="stat-label">Assessments taken</div>
          </div>
        </div>
      </div>

      <div className="row g-4 mb-4">
        <div className="col-lg-5">
          <div className="card h-100">
            <div className="card-header">Users by role</div>
            <div className="card-body">
              <ChartCanvas type="doughnut" data={role_chart} ariaLabel="Users by role" />
            </div>
          </div>
        </div>
        <div className="col-lg-7">
          <div className="card h-100">
            <div className="card-header">Most demanded skills (listings)</div>
            <ul className="list-group list-group-flush small">
              {top_skills.length > 0 ? (
                top_skills.map((sk) => (
                  <li key={sk.name} className="list-group-item d-flex justify-content-between">
                    <span>{sk.name}</span>
                    <span className="badge bg-primary">{sk.n}</span>
                  </li>
                ))
              ) : (
                <li className="list-group-item text-muted">No data yet.</li>
              )}
            </ul>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header d-flex justify-content-between">
          <span>Recent activity</span>
          <Link className="small" to="/dashboard/admin/activity/">
            Full log
          </Link>
        </div>
        <div className="table-responsive">
          <table className="table table-sm small mb-0">
            <tbody>
              {recent_activity.map((e) => (
                <tr key={e.id}>
                  <td className="text-nowrap">{formatDateTime(e.created_at)}</td>
                  <td>
                    <code>{e.action}</code>
                  </td>
                  <td>{e.user || "—"}</td>
                  <td className="text-muted">{truncate(e.detail, 60)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AdminShell>
  );
}

export function AdminUsersPage() {
  const { user: currentUser, choices, addFlash } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [q, setQ] = useState(searchParams.get("q") || "");
  const [role, setRole] = useState(searchParams.get("role") || "");
  const [state, setState] = useState(searchParams.get("state") || "");

  const load = useCallback(() => {
    const qs = searchParams.toString();
    apiFetch(`/admin/users/${qs ? `?${qs}` : ""}`).then(setData).catch(() => {});
  }, [searchParams]);

  useEffect(load, [load]);

  const handleFilter = (e) => {
    e.preventDefault();
    const p = {};
    if (q) p.q = q;
    if (role) p.role = role;
    if (state) p.state = state;
    setSearchParams(p);
  };

  const handleToggle = async (u) => {
    if (!window.confirm(`${u.is_active ? "Deactivate" : "Reactivate"} ${u.email}?`)) return;
    try {
      const res = await apiFetch(`/admin/users/${u.id}/toggle/`, { method: "POST" });
      addFlash("success", res.detail);
      load();
    } catch (err) {
      addFlash("danger", err.message);
    }
  };

  return (
    <AdminShell>
      <h1 className="h3 page-title mb-3">User accounts</h1>
      <form onSubmit={handleFilter} className="card card-body mb-3">
        <div className="row g-2">
          <div className="col-md-5">
            <input className="form-control" placeholder="Search name or email" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="col-md-3">
            <select className="form-select" value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="">All roles</option>
              {(choices?.user_roles || []).map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
          <div className="col-md-2">
            <select className="form-select" value={state} onChange={(e) => setState(e.target.value)}>
              <option value="">Any state</option>
              <option value="inactive">Deactivated</option>
              <option value="unverified">Email unverified</option>
            </select>
          </div>
          <div className="col-md-2">
            <button className="btn btn-primary w-100">Filter</button>
          </div>
        </div>
      </form>

      {data && (
        <>
          <div className="card">
            <div className="table-responsive">
              <table className="table mb-0 small">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Email</th>
                    <th>Joined</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.users.length > 0 ? (
                    data.users.map((u) => (
                      <tr key={u.id}>
                        <td>{u.full_name || "—"}</td>
                        <td>{u.email}</td>
                        <td>{u.role_display}</td>
                        <td>
                          {u.email_verified ? (
                            <i className="bi bi-check-circle text-success" title="Verified" />
                          ) : (
                            <i className="bi bi-dash-circle text-muted" title="Unverified" />
                          )}
                        </td>
                        <td>{formatDate(u.date_joined)}</td>
                        <td>
                          {u.is_active ? (
                            <span className="badge bg-success">Active</span>
                          ) : (
                            <span className="badge bg-secondary">Deactivated</span>
                          )}
                        </td>
                        <td className="text-end">
                          {u.id !== currentUser?.id && !u.is_superuser && (
                            <button
                              type="button"
                              className={`btn btn-sm ${u.is_active ? "btn-outline-danger" : "btn-outline-success"}`}
                              onClick={() => handleToggle(u)}
                            >
                              {u.is_active ? "Deactivate" : "Reactivate"}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan="7" className="text-center text-muted py-4">
                        No users found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
          <Pagination
            pagination={data.pagination}
            onPage={(p) => {
              const next = new URLSearchParams(searchParams);
              next.set("page", String(p));
              setSearchParams(next);
            }}
          />
        </>
      )}
    </AdminShell>
  );
}

export function AdminOrgsPage() {
  const { choices, addFlash } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const state = searchParams.get("state") || "pending";
  const kind = searchParams.get("kind") || "";
  const [orgs, setOrgs] = useState(null);

  const load = useCallback(() => {
    apiFetch(`/admin/organisations/?state=${encodeURIComponent(state)}&kind=${encodeURIComponent(kind)}`)
      .then((res) => setOrgs(res.orgs))
      .catch(() => {});
  }, [state, kind]);

  useEffect(load, [load]);

  const handleAction = async (id, action) => {
    const res = await apiFetch(`/admin/organisations/${id}/verify/`, { method: "POST", body: { action } });
    addFlash("success", res.detail);
    load();
  };

  return (
    <AdminShell>
      <h1 className="h3 page-title mb-3">Organisation verification</h1>
      <div className="d-flex flex-wrap gap-2 mb-3">
        <div className="btn-group">
          {[
            ["pending", "Pending"],
            ["verified", "Verified"],
            ["all", "All"],
          ].map(([s, l]) => (
            <button
              key={s}
              type="button"
              className={`btn btn-sm ${state === s ? "btn-primary" : "btn-outline-primary"}`}
              onClick={() => setSearchParams({ state: s, ...(kind ? { kind } : {}) })}
            >
              {l}
            </button>
          ))}
        </div>
        <div className="btn-group">
          <button
            type="button"
            className={`btn btn-sm ${!kind ? "btn-dark" : "btn-outline-dark"}`}
            onClick={() => setSearchParams({ state })}
          >
            All types
          </button>
          {(choices?.org_kinds || []).map((k) => (
            <button
              key={k.value}
              type="button"
              className={`btn btn-sm ${kind === k.value ? "btn-dark" : "btn-outline-dark"}`}
              onClick={() => setSearchParams({ state, kind: k.value })}
            >
              {k.label}
            </button>
          ))}
        </div>
      </div>

      {orgs && (
        <div className="row g-3">
          {orgs.length > 0 ? (
            orgs.map((o) => (
              <div key={o.id} className="col-xl-6">
                <div className="card h-100">
                  <div className="card-body">
                    <div className="d-flex justify-content-between">
                      <div>
                        <strong>{o.name}</strong>{" "}
                        {o.is_verified && <i className="bi bi-patch-check-fill text-primary" />}
                        <div className="small text-muted">
                          {o.kind_display}
                          {o.sector_name ? ` · ${o.sector_name}` : ""} · joined {formatDate(o.created_at)}
                        </div>
                      </div>
                      <span className="badge bg-light text-dark align-self-start">{o.n_opps} listings</span>
                    </div>
                    <dl className="row small mt-2 mb-2">
                      <dt className="col-4">Contact</dt>
                      <dd className="col-8">
                        {o.contact_name} · {o.contact_email}{" "}
                        {!o.contact_email_verified && <span className="text-danger">(unverified email)</span>}
                      </dd>
                      <dt className="col-4">Reg. number</dt>
                      <dd className="col-8">{o.registration_number || "—"}</dd>
                      <dt className="col-4">Website</dt>
                      <dd className="col-8">
                        {o.website ? (
                          <a href={o.website} target="_blank" rel="noopener noreferrer nofollow">
                            {o.website}
                          </a>
                        ) : (
                          "—"
                        )}
                      </dd>
                      <dt className="col-4">Address</dt>
                      <dd className="col-8">
                        {o.address || "—"}
                        {o.province_display ? `, ${o.province_display}` : ""}
                      </dd>
                    </dl>
                    {o.description && <p className="small text-muted">{truncate(o.description, 200)}</p>}
                    {o.is_verified ? (
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-danger"
                        onClick={() => handleAction(o.id, "unverify")}
                      >
                        Revoke verification
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => handleAction(o.id, "verify")}
                      >
                        <i className="bi bi-check2" /> Verify organisation
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))
          ) : (
            <div className="col-12">
              <div className="card card-body text-center text-muted py-5">Nothing here.</div>
            </div>
          )}
        </div>
      )}
    </AdminShell>
  );
}

export function AdminOpportunitiesPage() {
  const { choices, addFlash } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [q, setQ] = useState(searchParams.get("q") || "");
  const [status, setStatus] = useState(searchParams.get("status") || "");

  const load = useCallback(() => {
    const qs = searchParams.toString();
    apiFetch(`/admin/opportunities/${qs ? `?${qs}` : ""}`).then(setData).catch(() => {});
  }, [searchParams]);

  useEffect(load, [load]);

  const handleFilter = (e) => {
    e.preventDefault();
    const p = {};
    if (q) p.q = q;
    if (status) p.status = status;
    setSearchParams(p);
  };

  const handleModerate = async (id, action) => {
    if (!window.confirm("Change this listing's status?")) return;
    const res = await apiFetch(`/admin/opportunities/${id}/moderate/`, { method: "POST", body: { action } });
    addFlash("success", res.detail);
    load();
  };

  return (
    <AdminShell>
      <h1 className="h3 page-title mb-3">Job advertisement monitoring</h1>
      <form onSubmit={handleFilter} className="card card-body mb-3">
        <div className="row g-2">
          <div className="col-md-6">
            <input className="form-control" placeholder="Title or organisation" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="col-md-4">
            <select className="form-select" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">All statuses</option>
              {(choices?.all_opportunity_statuses || []).map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          <div className="col-md-2">
            <button className="btn btn-primary w-100">Filter</button>
          </div>
        </div>
      </form>

      {data && (
        <>
          <div className="card">
            <div className="table-responsive">
              <table className="table mb-0 small">
                <thead>
                  <tr>
                    <th>Title</th>
                    <th>Organisation</th>
                    <th>Type</th>
                    <th>Status</th>
                    <th>Apps</th>
                    <th>Reports</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.opportunities.length > 0 ? (
                    data.opportunities.map((o) => (
                      <tr key={o.id}>
                        <td>
                          <Link to={`/opportunities/${o.id}/`}>{o.title}</Link>
                          <div className="text-muted">
                            posted {formatDate(o.created_at)} · closes {formatDate(o.deadline)}
                          </div>
                        </td>
                        <td>
                          {o.organization_name}{" "}
                          {!o.organization_verified && <span className="badge bg-warning text-dark">unverified</span>}
                        </td>
                        <td>{o.kind_display}</td>
                        <td>
                          <span className={`badge bg-${statusCss(o.status)}`}>{o.status_display}</span>
                        </td>
                        <td>{o.n_apps}</td>
                        <td>{o.n_reports ? <span className="badge bg-danger">{o.n_reports}</span> : 0}</td>
                        <td className="text-end">
                          {o.status === "removed" ? (
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-success"
                              onClick={() => handleModerate(o.id, "restore")}
                            >
                              Restore
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-danger"
                              onClick={() => handleModerate(o.id, "remove")}
                            >
                              Remove
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan="7" className="text-center text-muted py-4">
                        No listings.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
          <Pagination
            pagination={data.pagination}
            onPage={(p) => {
              const next = new URLSearchParams(searchParams);
              next.set("page", String(p));
              setSearchParams(next);
            }}
          />
        </>
      )}
    </AdminShell>
  );
}

export function AdminReportsPage() {
  const { addFlash } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const state = searchParams.get("state") || "open";
  const [reports, setReports] = useState(null);

  const load = useCallback(() => {
    apiFetch(`/admin/reports/?state=${encodeURIComponent(state)}`)
      .then((res) => setReports(res.reports))
      .catch(() => {});
  }, [state]);

  useEffect(load, [load]);

  const handleAction = async (id, action) => {
    const res = await apiFetch(`/admin/reports/${id}/action/`, { method: "POST", body: { action } });
    addFlash("success", res.detail);
    load();
  };

  return (
    <AdminShell>
      <h1 className="h3 page-title mb-3">Reported content</h1>
      <div className="btn-group mb-3">
        {[
          ["open", "Open"],
          ["actioned", "Actioned"],
          ["dismissed", "Dismissed"],
          ["all", "All"],
        ].map(([s, l]) => (
          <button
            key={s}
            type="button"
            className={`btn btn-sm ${state === s ? "btn-primary" : "btn-outline-primary"}`}
            onClick={() => setSearchParams({ state: s })}
          >
            {l}
          </button>
        ))}
      </div>
      {reports &&
        (reports.length > 0 ? (
          reports.map((r) => (
            <div key={r.id} className="card mb-3">
              <div className="card-body">
                <div className="d-flex justify-content-between">
                  <div>
                    <strong>{r.reason_display}</strong> —{" "}
                    <Link to={`/opportunities/${r.opportunity.id}/`}>{r.opportunity.title}</Link>{" "}
                    <small className="text-muted">({r.opportunity.organization_name})</small>
                  </div>
                  <span className="small text-muted">{formatDateTime(r.created_at)}</span>
                </div>
                {r.details && <p className="small mb-2 mt-2">{r.details}</p>}
                <div className="small text-muted mb-2">
                  Reported by {r.reporter_email} · Listing status: {r.opportunity.status_display}
                </div>
                {r.status === "open" ? (
                  <div className="d-flex gap-2">
                    <button
                      type="button"
                      className="btn btn-sm btn-danger"
                      onClick={() => handleAction(r.id, "remove")}
                    >
                      Remove listing
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-secondary"
                      onClick={() => handleAction(r.id, "dismiss")}
                    >
                      Dismiss
                    </button>
                  </div>
                ) : (
                  <span className="badge bg-secondary">{r.status_display}</span>
                )}
              </div>
            </div>
          ))
        ) : (
          <div className="card card-body text-center text-muted py-5">No reports.</div>
        ))}
    </AdminShell>
  );
}

export function AdminCorrectionsPage() {
  const { addFlash } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const state = searchParams.get("state") || "open";
  const [items, setItems] = useState(null);
  const [notes, setNotes] = useState({});

  const load = useCallback(() => {
    apiFetch(`/admin/corrections/?state=${encodeURIComponent(state)}`)
      .then((res) => setItems(res.items))
      .catch(() => {});
  }, [state]);

  useEffect(load, [load]);

  const handleAction = async (id, action) => {
    const res = await apiFetch(`/admin/corrections/${id}/action/`, {
      method: "POST",
      body: { action, note: notes[id] || "" },
    });
    addFlash("success", res.detail);
    load();
  };

  return (
    <AdminShell>
      <h1 className="h3 page-title mb-3">Profile correction requests</h1>
      <div className="btn-group mb-3">
        {[
          ["open", "Open"],
          ["resolved", "Resolved"],
          ["rejected", "Rejected"],
          ["all", "All"],
        ].map(([s, l]) => (
          <button
            key={s}
            type="button"
            className={`btn btn-sm ${state === s ? "btn-primary" : "btn-outline-primary"}`}
            onClick={() => setSearchParams({ state: s })}
          >
            {l}
          </button>
        ))}
      </div>
      {items &&
        (items.length > 0 ? (
          items.map((c) => (
            <div key={c.id} className="card mb-3">
              <div className="card-body">
                <div className="d-flex justify-content-between">
                  <strong>{c.subject}</strong>
                  <span className="small text-muted">{formatDate(c.created_at)}</span>
                </div>
                <div className="small text-muted mb-2">
                  {c.user_name} · {c.user_email} · {c.user_role_display}
                </div>
                <p className="small" style={{ whiteSpace: "pre-line" }}>
                  {c.details}
                </p>
                {c.status === "open" ? (
                  <>
                    <div className="row g-2">
                      <div className="col-md-7">
                        <input
                          maxLength={300}
                          className="form-control form-control-sm"
                          placeholder="Note to user (optional)"
                          value={notes[c.id] || ""}
                          onChange={(e) => setNotes({ ...notes, [c.id]: e.target.value })}
                        />
                      </div>
                      <div className="col-md-5 d-flex gap-2">
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() => handleAction(c.id, "resolve")}
                        >
                          Mark resolved
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-secondary"
                          onClick={() => handleAction(c.id, "reject")}
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <span className="badge bg-secondary me-2">{c.status_display}</span>
                    <span className="small">{c.admin_note}</span>
                  </>
                )}
              </div>
            </div>
          ))
        ) : (
          <div className="card card-body text-center text-muted py-5">No requests.</div>
        ))}
    </AdminShell>
  );
}

export function AdminActivityPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const action = searchParams.get("action") || "";
  const [data, setData] = useState(null);

  useEffect(() => {
    const qs = searchParams.toString();
    apiFetch(`/admin/activity/${qs ? `?${qs}` : ""}`).then(setData).catch(() => {});
  }, [searchParams]);

  return (
    <AdminShell>
      <h1 className="h3 page-title mb-3">Platform activity monitoring</h1>
      {data && (
        <>
          <div className={`alert ${data.security > 20 ? "alert-danger" : "alert-light border"} small`}>
            <i className="bi bi-shield-exclamation" /> {data.security} security events (failed/locked sign-ins, denied
            data access) in the last 7 days.
          </div>
          <div className="mb-3 d-flex gap-2">
            <select
              className="form-select w-auto"
              value={action}
              onChange={(e) => setSearchParams(e.target.value ? { action: e.target.value } : {})}
            >
              <option value="">All actions</option>
              {data.actions.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>
          <div className="card">
            <div className="table-responsive">
              <table className="table table-sm small mb-0">
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Action</th>
                    <th>User</th>
                    <th>IP</th>
                    <th>Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((e) => (
                    <tr key={e.id}>
                      <td className="text-nowrap">{formatDateTimeSec(e.created_at)}</td>
                      <td>
                        <code>{e.action}</code>
                      </td>
                      <td>{e.user_email || "—"}</td>
                      <td>{e.ip_address || "—"}</td>
                      <td className="text-muted">{e.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <Pagination
            pagination={data.pagination}
            onPage={(p) => {
              const next = new URLSearchParams(searchParams);
              next.set("page", String(p));
              setSearchParams(next);
            }}
          />
        </>
      )}
    </AdminShell>
  );
}

export function AdminEmploymentPage() {
  const { choices, addFlash } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [form, setForm] = useState({
    user_email: "",
    status: "employed",
    organisation: "",
    job_title: "",
    sector: "",
    start_date: "",
    end_date: "",
    verified: false,
  });
  const [errors, setErrors] = useState({});

  const load = useCallback(() => {
    const qs = searchParams.toString();
    apiFetch(`/admin/employment/${qs ? `?${qs}` : ""}`).then(setData).catch(() => {});
  }, [searchParams]);

  useEffect(load, [load]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrors({});
    try {
      const payload = { ...form, sector: form.sector || null, end_date: form.end_date || null };
      const res = await apiFetch("/admin/employment/", { method: "POST", body: payload });
      addFlash("success", res.detail);
      setForm({
        user_email: "",
        status: "employed",
        organisation: "",
        job_title: "",
        sector: "",
        start_date: "",
        end_date: "",
        verified: false,
      });
      load();
    } catch (err) {
      setErrors(err.errors || {});
    }
  };

  const toggleVerify = async (id) => {
    await apiFetch(`/admin/employment/${id}/verify/`, { method: "POST" });
    load();
  };

  return (
    <AdminShell>
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1 className="h3 page-title mb-0">Graduate employment tracking</h1>
        <a className="btn btn-sm btn-outline-primary" href="/api/admin/export/employment/">
          <i className="bi bi-download" /> Export CSV
        </a>
      </div>
      {data && (
        <>
          <div className="row g-3 mb-4">
            <div className="col-6 col-xl-3">
              <div className="card stat card-body">
                <div className="stat-value">{data.s.total_graduates}</div>
                <div className="stat-label">Graduates</div>
              </div>
            </div>
            <div className="col-6 col-xl-3">
              <div className="card stat copper card-body">
                <div className="stat-value">{data.s.employment_rate}%</div>
                <div className="stat-label">Employed</div>
              </div>
            </div>
            <div className="col-6 col-xl-3">
              <div className="card stat red card-body">
                <div className="stat-value">{data.s.platform_placements}</div>
                <div className="stat-label">Platform placements</div>
              </div>
            </div>
            <div className="col-6 col-xl-3">
              <div className="card stat ink card-body">
                <div className="stat-value">{data.s.records_unverified}</div>
                <div className="stat-label">Unverified records</div>
              </div>
            </div>
          </div>

          <div className="row g-4">
            <div className="col-xl-8">
              <div className="card">
                <div className="card-header d-flex justify-content-between">
                  <span>Records</span>
                  <button
                    type="button"
                    className="btn btn-link btn-sm p-0"
                    onClick={() =>
                      setSearchParams(searchParams.get("state") === "unverified" ? {} : { state: "unverified" })
                    }
                  >
                    {searchParams.get("state") === "unverified" ? "Show all" : "Show unverified only"}
                  </button>
                </div>
                <div className="table-responsive">
                  <table className="table table-sm small mb-0">
                    <thead>
                      <tr>
                        <th>Graduate</th>
                        <th>Status</th>
                        <th>Organisation</th>
                        <th>Start</th>
                        <th>Source</th>
                        <th>Verified</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.records.length > 0 ? (
                        data.records.map((r) => (
                          <tr key={r.id}>
                            <td>{r.user_name}</td>
                            <td>{r.status_display}</td>
                            <td>{r.organisation || "—"}</td>
                            <td>{formatMonthYear(r.start_date)}</td>
                            <td>{r.source_display}</td>
                            <td>
                              <button
                                type="button"
                                className={`btn btn-sm ${r.verified ? "btn-success" : "btn-outline-secondary"}`}
                                onClick={() => toggleVerify(r.id)}
                              >
                                {r.verified ? (
                                  <>
                                    <i className="bi bi-check2" /> Verified
                                  </>
                                ) : (
                                  "Verify"
                                )}
                              </button>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan="6" className="text-center text-muted py-4">
                            No records.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
              <Pagination
                pagination={data.pagination}
                onPage={(p) => {
                  const next = new URLSearchParams(searchParams);
                  next.set("page", String(p));
                  setSearchParams(next);
                }}
              />
            </div>

            <div className="col-xl-4">
              <div className="card">
                <div className="card-header">Add administrative record</div>
                <div className="card-body">
                  <form onSubmit={handleSubmit}>
                    <NonFieldErrors errors={errors} />
                    <div className="mb-2">
                      <label className="form-label fw-semibold small">Graduate&apos;s account email</label>
                      <input type="email" className="form-control" value={form.user_email} onChange={(e) => setForm({ ...form, user_email: e.target.value })} required />
                      <FieldErrors errors={errors} field="user_email" />
                    </div>
                    <div className="mb-2">
                      <label className="form-label fw-semibold small">Status</label>
                      <select className="form-select" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                        {(choices?.employment_record_statuses || []).map((s) => (
                          <option key={s.value} value={s.value}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="mb-2">
                      <label className="form-label fw-semibold small">Organisation / institution</label>
                      <input className="form-control" value={form.organisation} onChange={(e) => setForm({ ...form, organisation: e.target.value })} />
                      <FieldErrors errors={errors} field="organisation" />
                    </div>
                    <div className="mb-2">
                      <label className="form-label fw-semibold small">Role / programme</label>
                      <input className="form-control" value={form.job_title} onChange={(e) => setForm({ ...form, job_title: e.target.value })} />
                    </div>
                    <div className="mb-2">
                      <label className="form-label fw-semibold small">Sector</label>
                      <select className="form-select" value={form.sector} onChange={(e) => setForm({ ...form, sector: e.target.value })}>
                        <option value="">---------</option>
                        {(choices?.sectors || []).map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="mb-2">
                      <label className="form-label fw-semibold small">Start date</label>
                      <input type="date" className="form-control" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} required />
                      <FieldErrors errors={errors} field="start_date" />
                    </div>
                    <div className="mb-2">
                      <label className="form-label fw-semibold small">End date</label>
                      <input type="date" className="form-control" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} />
                      <FieldErrors errors={errors} field="end_date" />
                    </div>
                    <div className="form-check mb-3">
                      <input id="admin_emp_verified" type="checkbox" className="form-check-input" checked={form.verified} onChange={(e) => setForm({ ...form, verified: e.target.checked })} />
                      <label className="form-check-label small" htmlFor="admin_emp_verified">
                        Verified
                      </label>
                    </div>
                    <button className="btn btn-primary btn-sm">Add record</button>
                  </form>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </AdminShell>
  );
}

export function AdminSystemReportsPage() {
  const [data, setData] = useState(null);

  useEffect(() => {
    apiFetch("/admin/system-reports/").then(setData).catch(() => {});
  }, []);

  if (!data) return <AdminShell><div className="text-center py-5 text-muted">Loading system reports...</div></AdminShell>;
  const { s, apps_chart, demand_chart, monthly_chart, status_chart, sector_chart, assess, attempt_total, attempt_pass } = data;
  const passRate = attempt_total ? Math.round((attempt_pass / attempt_total) * 100) : 0;

  return (
    <AdminShell>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <h1 className="h3 page-title mb-0">System reports</h1>
        <div className="btn-group btn-group-sm">
          <a className="btn btn-outline-primary" href="/api/admin/export/employment/">
            Employment CSV
          </a>
          <a className="btn btn-outline-primary" href="/api/admin/export/applications/">
            Applications CSV
          </a>
          <a className="btn btn-outline-primary" href="/api/admin/export/opportunities/">
            Listings CSV
          </a>
        </div>
      </div>

      <div className="row g-3 mb-4">
        <div className="col-6 col-xl-3">
          <div className="card stat card-body">
            <div className="stat-value">{s.employment_rate}%</div>
            <div className="stat-label">Employment rate</div>
          </div>
        </div>
        <div className="col-6 col-xl-3">
          <div className="card stat copper card-body">
            <div className="stat-value">{s.placement_rate}%</div>
            <div className="stat-label">Employed or placed</div>
          </div>
        </div>
        <div className="col-6 col-xl-3">
          <div className="card stat red card-body">
            <div className="stat-value">{s.no_record}</div>
            <div className="stat-label">Graduates with no status</div>
          </div>
        </div>
        <div className="col-6 col-xl-3">
          <div className="card stat ink card-body">
            <div className="stat-value">{passRate}%</div>
            <div className="stat-label">Assessment pass rate</div>
          </div>
        </div>
      </div>

      <div className="row g-4">
        <div className="col-lg-8">
          <div className="card">
            <div className="card-header">Employment &amp; placement outcomes started (last 12 months)</div>
            <div className="card-body">
              <ChartCanvas type="line" data={monthly_chart} label="Outcomes" />
            </div>
          </div>
        </div>
        <div className="col-lg-4">
          <div className="card h-100">
            <div className="card-header">Current graduate status</div>
            <div className="card-body">
              <ChartCanvas type="doughnut" data={status_chart} />
            </div>
          </div>
        </div>
        <div className="col-lg-6">
          <div className="card">
            <div className="card-header">Placements by sector</div>
            <div className="card-body">
              <ChartCanvas type="bar" axis="y" data={sector_chart} color="#d9731e" />
            </div>
          </div>
        </div>
        <div className="col-lg-6">
          <div className="card">
            <div className="card-header">Most demanded skills</div>
            <div className="card-body">
              <ChartCanvas type="bar" axis="y" data={demand_chart} />
            </div>
          </div>
        </div>
        <div className="col-lg-6">
          <div className="card">
            <div className="card-header">Applications by status</div>
            <div className="card-body">
              <ChartCanvas type="bar" data={apps_chart} />
            </div>
          </div>
        </div>
        <div className="col-lg-6">
          <div className="card">
            <div className="card-header">Employment by qualification</div>
            <div className="table-responsive">
              <table className="table table-sm small mb-0">
                <thead>
                  <tr>
                    <th>Qualification</th>
                    <th>Graduates</th>
                    <th>Employed</th>
                    <th>Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.keys(s.by_qualification).length > 0 ? (
                    Object.entries(s.by_qualification).map(([k, v]) => (
                      <tr key={k}>
                        <td>{k}</td>
                        <td>{v.total}</td>
                        <td>{v.employed}</td>
                        <td>{v.rate}%</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan="4" className="text-muted">
                        No data.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="card-header border-top">Assessment results</div>
            <div className="table-responsive">
              <table className="table table-sm small mb-0">
                <thead>
                  <tr>
                    <th>Assessment</th>
                    <th>Attempts</th>
                    <th>Passed</th>
                  </tr>
                </thead>
                <tbody>
                  {assess.length > 0 ? (
                    assess.map((a) => (
                      <tr key={a.id}>
                        <td>{a.title}</td>
                        <td>{a.n}</td>
                        <td>{a.p}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan="3" className="text-muted">
                        No attempts yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </AdminShell>
  );
}

export function AdminCataloguePage() {
  const [data, setData] = useState(null);
  const [tab, setTab] = useState("skills");

  useEffect(() => {
    apiFetch("/admin/catalogue/").then(setData).catch(() => {});
  }, []);

  if (!data) return <AdminShell><div className="text-center py-5 text-muted">Loading catalogue...</div></AdminShell>;

  return (
    <AdminShell>
      <h1 className="h3 page-title mb-3">Catalogue management</h1>
      <p className="text-muted">Reference catalogue of skills, assessments, training opportunities, career paths, and sectors.</p>
      <div className="row g-3 mb-4">
        <div className="col-md-6 col-xl-3">
          <div className="card h-100">
            <div className="card-body">
              <i className="bi bi-tags fs-3 text-primary" />
              <h2 className="h6 mt-2">Skills &amp; categories</h2>
              <p className="small text-muted">{data.n_skills} skills</p>
              <button type="button" className="btn btn-sm btn-primary" onClick={() => setTab("skills")}>
                View skills
              </button>
            </div>
          </div>
        </div>
        <div className="col-md-6 col-xl-3">
          <div className="card h-100">
            <div className="card-body">
              <i className="bi bi-ui-checks fs-3 text-primary" />
              <h2 className="h6 mt-2">Assessments</h2>
              <p className="small text-muted">{data.n_assess} assessments</p>
              <button type="button" className="btn btn-sm btn-primary" onClick={() => setTab("assessments")}>
                View assessments
              </button>
            </div>
          </div>
        </div>
        <div className="col-md-6 col-xl-3">
          <div className="card h-100">
            <div className="card-body">
              <i className="bi bi-mortarboard fs-3 text-primary" />
              <h2 className="h6 mt-2">Training opportunities</h2>
              <p className="small text-muted">{data.n_train} programmes</p>
              <Link className="btn btn-sm btn-primary" to="/training/manage/">
                Manage
              </Link>
            </div>
          </div>
        </div>
        <div className="col-md-6 col-xl-3">
          <div className="card h-100">
            <div className="card-body">
              <i className="bi bi-signpost-split fs-3 text-primary" />
              <h2 className="h6 mt-2">Career paths &amp; sectors</h2>
              <p className="small text-muted">{data.n_paths} paths · {data.sectors?.length || 0} sectors</p>
              <button type="button" className="btn btn-sm btn-primary me-1" onClick={() => setTab("paths")}>
                Paths
              </button>
              <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => setTab("sectors")}>
                Sectors
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header text-capitalize">{tab}</div>
        <div className="table-responsive">
          {tab === "skills" && (
            <table className="table table-sm small mb-0">
              <thead><tr><th>Skill</th><th>Category</th><th>Kind</th></tr></thead>
              <tbody>
                {(data.skills || []).map((s) => (
                  <tr key={s.id}><td>{s.name}</td><td>{s.category}</td><td>{s.kind}</td></tr>
                ))}
              </tbody>
            </table>
          )}
          {tab === "assessments" && (
            <table className="table table-sm small mb-0">
              <thead><tr><th>Title</th><th>Skill</th><th>Pass mark</th><th>Time limit</th></tr></thead>
              <tbody>
                {(data.assessments || []).map((a) => (
                  <tr key={a.id}><td>{a.title}</td><td>{a.skill_name}</td><td>{a.pass_mark}%</td><td>{a.time_limit_minutes} min</td></tr>
                ))}
              </tbody>
            </table>
          )}
          {tab === "paths" && (
            <table className="table table-sm small mb-0">
              <thead><tr><th>Career path</th><th>Sector</th><th>Typical roles</th></tr></thead>
              <tbody>
                {(data.career_paths || []).map((cp) => (
                  <tr key={cp.id}><td>{cp.name}</td><td>{cp.sector_name || "—"}</td><td>{cp.typical_roles}</td></tr>
                ))}
              </tbody>
            </table>
          )}
          {tab === "sectors" && (
            <table className="table table-sm small mb-0">
              <thead><tr><th>Sector</th></tr></thead>
              <tbody>
                {(data.sectors || []).map((s) => (
                  <tr key={s.id}><td>{s.name}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </AdminShell>
  );
}
