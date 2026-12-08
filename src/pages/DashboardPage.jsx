import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { apiFetch } from "../api/client";
import ChartCanvas from "../components/ChartCanvas";
import ProgressBar from "../components/ProgressBar";
import ScoreRing from "../components/ScoreRing";
import { useApp } from "../context/AppContext";
import { formatDateShort, scoreCss, statusCss } from "../utils/format";

export default function DashboardPage() {
  const { user } = useApp();
  const [data, setData] = useState(null);

  useEffect(() => {
    apiFetch("/dashboard/").then(setData).catch(() => {});
  }, []);

  if (!data) return <div className="text-center py-5 text-muted">Loading dashboard...</div>;
  if (data.kind === "admin") return <Navigate to="/dashboard/admin/" replace />;

  if (data.kind === "seeker") {
    const { profile: p, recs, apps, attempts, app_counts: counts, notifications, latest_record } = data;
    return (
      <>
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
          <div>
            <h1 className="h3 page-title mb-0">Hello, {user?.first_name}</h1>
            <div className="text-muted">
              {p.status_display}
              {p.field_of_study ? ` · ${p.field_of_study}` : ""}
            </div>
          </div>
          <Link className="btn btn-primary" to="/matching/">
            <i className="bi bi-cpu" /> See all my matches
          </Link>
        </div>

        <div className="row g-3 mb-4">
          <div className="col-6 col-lg-3">
            <div className="card stat card-body">
              <div className="stat-value">{p.completeness}%</div>
              <div className="stat-label">Profile complete</div>
            </div>
          </div>
          <div className="col-6 col-lg-3">
            <div className="card stat copper card-body">
              <div className="stat-value">{counts.verified_skills}</div>
              <div className="stat-label">Verified skills</div>
            </div>
          </div>
          <div className="col-6 col-lg-3">
            <div className="card stat red card-body">
              <div className="stat-value">{counts.active}</div>
              <div className="stat-label">Active applications</div>
            </div>
          </div>
          <div className="col-6 col-lg-3">
            <div className="card stat ink card-body">
              <div className="stat-value">{recs.length}</div>
              <div className="stat-label">Top matches</div>
            </div>
          </div>
        </div>

        {p.completeness < 70 && (
          <div className="alert alert-light border d-flex align-items-center gap-3">
            <i className="bi bi-rocket-takeoff fs-3 text-copper" />
            <div className="flex-grow-1">
              <strong>Boost your matches.</strong> Add your qualification, at least 3 skills, education and experience.
              <ProgressBar pct={p.completeness} className="mt-2" />
            </div>
            <Link className="btn btn-sm btn-primary" to="/profile/">
              Complete profile
            </Link>
          </div>
        )}

        <div className="row g-4">
          <div className="col-lg-7">
            <div className="card mb-4">
              <div className="card-header d-flex justify-content-between">
                <span>
                  <i className="bi bi-stars" /> Top matches for you
                </span>
                <Link className="small" to="/matching/">
                  All
                </Link>
              </div>
              <ul className="list-group list-group-flush">
                {recs.length > 0 ? (
                  recs.map((o) => {
                    const r = o.match;
                    return (
                      <li key={o.id} className="list-group-item d-flex gap-3 align-items-center">
                        <ScoreRing score={r.score} css={r.band_css} />
                        <div className="flex-grow-1">
                          <Link className="fw-semibold" to={`/opportunities/${o.id}/`}>
                            {o.title}
                          </Link>
                          <div className="small text-muted">
                            {o.organization.name} · {o.kind_display} · closes {formatDateShort(o.deadline)}
                          </div>
                          {r.missing_required.length > 0 && (
                            <div className="small text-copper">
                              Missing: {r.missing_required.slice(0, 3).map((m) => m.name).join(", ")}
                            </div>
                          )}
                        </div>
                      </li>
                    );
                  })
                ) : (
                  <li className="list-group-item text-muted">No open opportunities yet.</li>
                )}
              </ul>
            </div>

            <div className="card">
              <div className="card-header d-flex justify-content-between">
                <span>
                  <i className="bi bi-send" /> Recent applications
                </span>
                <Link className="small" to="/opportunities/my-applications/">
                  All
                </Link>
              </div>
              <ul className="list-group list-group-flush">
                {apps.length > 0 ? (
                  apps.map((a) => (
                    <li key={a.id} className="list-group-item d-flex justify-content-between">
                      <span>
                        <Link to={`/opportunities/${a.opportunity_id}/`}>{a.opportunity_title}</Link>{" "}
                        <small className="text-muted">· {a.organization_name}</small>
                      </span>
                      <span className={`badge bg-${statusCss(a.status)}`}>{a.status_display}</span>
                    </li>
                  ))
                ) : (
                  <li className="list-group-item text-muted small">No applications yet.</li>
                )}
              </ul>
            </div>
          </div>

          <div className="col-lg-5">
            <div className="card mb-4">
              <div className="card-header">
                <i className="bi bi-lightning" /> Quick actions
              </div>
              <div className="list-group list-group-flush">
                <Link className="list-group-item list-group-item-action" to="/profile/">
                  <i className="bi bi-person-vcard me-2" />
                  Update profile &amp; CV
                </Link>
                <Link className="list-group-item list-group-item-action" to="/assessments/">
                  <i className="bi bi-patch-check me-2" />
                  Take a skills assessment
                </Link>
                <Link className="list-group-item list-group-item-action" to="/matching/skills-gap/">
                  <i className="bi bi-bar-chart-steps me-2" />
                  Analyse my skills gap
                </Link>
                <Link className="list-group-item list-group-item-action" to="/matching/career-paths/">
                  <i className="bi bi-signpost-split me-2" />
                  Explore career paths
                </Link>
                <Link className="list-group-item list-group-item-action" to="/tracking/">
                  <i className="bi bi-briefcase me-2" />
                  Update employment status
                  {latest_record && <small className="text-muted"> (now: {latest_record.status_display})</small>}
                </Link>
              </div>
            </div>

            <div className="card mb-4">
              <div className="card-header">
                <i className="bi bi-bell" /> Notifications
              </div>
              <ul className="list-group list-group-flush small">
                {notifications.length > 0 ? (
                  notifications.map((n) => (
                    <li key={n.id} className="list-group-item">
                      {n.link ? <Link to={n.link}>{n.message}</Link> : n.message}
                    </li>
                  ))
                ) : (
                  <li className="list-group-item text-muted">You&apos;re all caught up.</li>
                )}
              </ul>
            </div>

            <div className="card">
              <div className="card-header">
                <i className="bi bi-clipboard-check" /> Recent assessments
              </div>
              <ul className="list-group list-group-flush small">
                {attempts.length > 0 ? (
                  attempts.map((t) => (
                    <li key={t.id} className="list-group-item d-flex justify-content-between">
                      <span>{t.assessment_title}</span>
                      <span className={t.passed ? "text-success" : "text-muted"}>{t.score}%</span>
                    </li>
                  ))
                ) : (
                  <li className="list-group-item text-muted">None yet.</li>
                )}
              </ul>
            </div>
          </div>
        </div>
      </>
    );
  }

  if (data.kind === "institution") {
    const { org, trainings } = data;
    return (
      <>
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
          <div>
            <h1 className="h3 page-title mb-0">{org.name}</h1>
            <div className="text-muted">Training institution</div>
          </div>
          <Link className="btn btn-primary" to="/training/manage/new/">
            <i className="bi bi-plus-lg" /> Add programme
          </Link>
        </div>
        {!org.is_verified && (
          <div className="alert alert-warning">
            <i className="bi bi-hourglass-split" /> Awaiting verification. Programmes will be recommended to graduates
            once your institution is verified. <Link to="/profile/organisation/">Complete your profile</Link>.
          </div>
        )}
        <div className="card">
          <div className="card-header d-flex justify-content-between">
            <span>Your programmes</span>
            <Link className="small" to="/training/manage/">
              Manage
            </Link>
          </div>
          <ul className="list-group list-group-flush">
            {trainings.length > 0 ? (
              trainings.map((t) => (
                <li key={t.id} className="list-group-item">
                  <Link to={`/training/manage/${t.id}/edit/`}>{t.title}</Link>{" "}
                  <small className="text-muted">· {t.kind_display}</small>
                  <div className="small">
                    {t.skills.map((s) => (
                      <span key={s.id} className="skill-chip">
                        {s.name}
                      </span>
                    ))}
                  </div>
                </li>
              ))
            ) : (
              <li className="list-group-item text-muted">
                No programmes yet. Programmes are matched to graduates&apos; skills gaps automatically.
              </li>
            )}
          </ul>
        </div>
      </>
    );
  }

  if (data.kind === "employer") {
    const { org, opps, recent, counts, chart } = data;
    return (
      <>
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
          <div>
            <h1 className="h3 page-title mb-0">{org.name}</h1>
            <div className="text-muted">{org.kind_display} · Recruitment dashboard</div>
          </div>
          <div className="d-flex gap-2">
            <Link className="btn btn-outline-primary" to="/opportunities/candidates/">
              <i className="bi bi-search" /> Find candidates
            </Link>
            <Link className="btn btn-primary" to="/opportunities/manage/new/">
              <i className="bi bi-plus-lg" /> New opportunity
            </Link>
          </div>
        </div>
        {!org.is_verified && (
          <div className="alert alert-warning">
            <i className="bi bi-hourglass-split" /> <strong>Verification pending.</strong> Complete your{" "}
            <Link to="/profile/organisation/">organisation profile</Link>. Listings become public, and graduate profiles
            become visible to you, once an administrator verifies your organisation.
          </div>
        )}
        <div className="row g-3 mb-4">
          <div className="col-6 col-lg-3">
            <div className="card stat card-body">
              <div className="stat-value">{counts.open}</div>
              <div className="stat-label">Open listings</div>
            </div>
          </div>
          <div className="col-6 col-lg-3">
            <div className="card stat copper card-body">
              <div className="stat-value">{counts.apps}</div>
              <div className="stat-label">Applications</div>
            </div>
          </div>
          <div className="col-6 col-lg-3">
            <div className="card stat red card-body">
              <div className="stat-value">{counts.shortlisted}</div>
              <div className="stat-label">In progress</div>
            </div>
          </div>
          <div className="col-6 col-lg-3">
            <div className="card stat ink card-body">
              <div className="stat-value">{counts.hired}</div>
              <div className="stat-label">Hired / placed</div>
            </div>
          </div>
        </div>

        <div className="row g-4">
          <div className="col-lg-7">
            <div className="card mb-4">
              <div className="card-header d-flex justify-content-between">
                <span>Your listings</span>
                <Link className="small" to="/opportunities/manage/">
                  Manage all
                </Link>
              </div>
              <div className="table-responsive">
                <table className="table mb-0">
                  <tbody>
                    {opps.length > 0 ? (
                      opps.map((o) => (
                        <tr key={o.id}>
                          <td>
                            <Link to={`/opportunities/${o.id}/`}>{o.title}</Link>
                            <div className="small text-muted">
                              {o.kind_display} · closes {formatDateShort(o.deadline)}
                            </div>
                          </td>
                          <td>
                            <span className={`badge bg-${statusCss(o.status)}`}>{o.status_display}</span>
                          </td>
                          <td className="text-end">
                            <Link className="btn btn-sm btn-outline-primary" to={`/opportunities/manage/${o.id}/applicants/`}>
                              {o.n_apps} applicant{o.n_apps === 1 ? "" : "s"}
                            </Link>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td className="text-muted text-center py-4">
                          No listings yet. <Link to="/opportunities/manage/new/">Create one</Link>.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="card">
              <div className="card-header">Recent applications</div>
              <ul className="list-group list-group-flush">
                {recent.length > 0 ? (
                  recent.map((a) => (
                    <li key={a.id} className="list-group-item d-flex justify-content-between align-items-center">
                      <span>
                        <Link to={`/opportunities/manage/application/${a.id}/`}>{a.applicant_name}</Link>{" "}
                        <small className="text-muted">→ {a.opportunity_title}</small>
                      </span>
                      <span>
                        <span className={`badge bg-${scoreCss(a.match_score)} me-1`}>{a.match_score}%</span>
                        <span className={`badge bg-${statusCss(a.status)}`}>{a.status_display}</span>
                      </span>
                    </li>
                  ))
                ) : (
                  <li className="list-group-item text-muted small">No applications yet.</li>
                )}
              </ul>
            </div>
          </div>

          <div className="col-lg-5">
            <div className="card">
              <div className="card-header">Application pipeline</div>
              <div className="card-body">
                {chart.values.length > 0 ? (
                  <ChartCanvas type="doughnut" data={chart} ariaLabel="Applications by status" />
                ) : (
                  <p className="text-muted small mb-0">The pipeline chart appears once you receive applications.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      </>
    );
  }

  return <Navigate to="/" replace />;
}
