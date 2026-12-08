import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { apiFetch } from "../api/client";
import MatchBreakdown from "../components/MatchBreakdown";
import ScoreRing from "../components/ScoreRing";
import { formatDateShort, truncate } from "../utils/format";

function RecommendedTrainings({ trainings }) {
  return (
    <div className="card">
      <div className="card-header">
        <i className="bi bi-mortarboard" /> Recommended training
      </div>
      <ul className="list-group list-group-flush">
        {trainings && trainings.length > 0 ? (
          trainings.map((t) => (
            <li key={t.id} className="list-group-item">
              <Link className="fw-semibold" to={`/training/${t.id}/`}>
                {t.title}
              </Link>
              <div className="small text-muted">
                {t.provider} · {t.kind_display} · {t.mode_display}
                {t.duration ? ` · ${t.duration}` : ""}
              </div>
              <div className="small">
                Covers:{" "}
                {(t.covered_skills || []).map((s) => (
                  <span key={s.id} className="skill-chip">
                    {s.name}
                  </span>
                ))}
              </div>
            </li>
          ))
        ) : (
          <li className="list-group-item small text-muted">
            No matching training listed yet. <Link to="/training/">Browse all training</Link>.
          </li>
        )}
      </ul>
    </div>
  );
}

export function RecommendationsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const kind = searchParams.get("kind") || "";
  const [data, setData] = useState(null);

  useEffect(() => {
    const qs = kind ? `?kind=${encodeURIComponent(kind)}` : "";
    apiFetch(`/matching/recommendations/${qs}`).then(setData).catch(() => {});
  }, [kind]);

  if (!data) return <div className="text-center py-5 text-muted">Loading matches...</div>;

  return (
    <>
      <div className="d-flex flex-wrap justify-content-between align-items-end gap-2 mb-3">
        <div>
          <h1 className="h3 page-title mb-0">Recommended for you</h1>
          <p className="text-muted mb-0">
            Ranked by the weighted matching algorithm against your profile.{" "}
            <Link to="/matching/how-it-works/">How it works</Link>
          </p>
        </div>
        <div className="btn-group">
          {[
            ["", "All"],
            ["job", "Jobs"],
            ["internship", "Internships"],
            ["apprenticeship", "Apprenticeships"],
          ].map(([val, label]) => (
            <button
              key={val}
              type="button"
              className={`btn btn-sm ${kind === val ? "btn-primary" : "btn-outline-primary"}`}
              onClick={() => setSearchParams(val ? { kind: val } : {})}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {data.completeness < 60 && (
        <div className="alert alert-warning">
          <i className="bi bi-info-circle" /> Your profile is {data.completeness}% complete.{" "}
          <Link to="/profile/">Add skills, education and experience</Link> for better matches.
        </div>
      )}

      {data.results.length > 0 ? (
        data.results.map((o) => {
          const r = o.match;
          return (
            <div key={o.id} className="card mb-3">
              <div className="card-body">
                <div className="d-flex gap-3 align-items-start">
                  <ScoreRing score={r.score} css={r.band_css} />
                  <div className="flex-grow-1">
                    <div className="d-flex flex-wrap justify-content-between gap-2">
                      <div>
                        <Link className="h6 fw-semibold text-decoration-none" to={`/opportunities/${o.id}/`}>
                          {o.title}
                        </Link>
                        <div className="small text-muted">
                          {o.organization.name} · {o.kind_display} · {o.province_display} · closes{" "}
                          {formatDateShort(o.deadline)}
                        </div>
                      </div>
                      <span className={`badge bg-${r.band_css} align-self-start`}>{r.band}</span>
                    </div>
                    <div className="mt-2">
                      {r.matched.map((m) => (
                        <span
                          key={`m-${m.skill_id}`}
                          className={`skill-chip have${m.evidence.includes("verified") ? " verified" : ""}`}
                        >
                          {m.name}
                        </span>
                      ))}
                      {r.missing.map((m) => (
                        <span key={`x-${m.skill_id}`} className="skill-chip miss">
                          {m.name}
                        </span>
                      ))}
                    </div>
                    {r.reasons.length > 0 && (
                      <div className="small">
                        <i className="bi bi-check2 text-success" /> {r.reasons[0]}
                      </div>
                    )}
                    <div className="mt-2 d-flex gap-2">
                      <Link className="btn btn-sm btn-primary" to={`/opportunities/${o.id}/`}>
                        View &amp; apply
                      </Link>
                      <Link className="btn btn-sm btn-outline-primary" to={`/matching/skills-gap/?opportunity=${o.id}`}>
                        Skills gap
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })
      ) : (
        <div className="card card-body text-center text-muted py-5">
          No open opportunities right now. Check back soon.
        </div>
      )}
    </>
  );
}

export function SkillsGapPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const oppParam = searchParams.get("opportunity") || "";
  const pathParam = searchParams.get("path") || "";
  const [selectedOpp, setSelectedOpp] = useState(oppParam);
  const [selectedPath, setSelectedPath] = useState(pathParam);
  const [data, setData] = useState(null);

  useEffect(() => {
    setSelectedOpp(oppParam);
    setSelectedPath(pathParam);
    const params = new URLSearchParams();
    if (oppParam) params.set("opportunity", oppParam);
    else if (pathParam) params.set("path", pathParam);
    const qs = params.toString() ? `?${params.toString()}` : "";
    apiFetch(`/matching/skills-gap/${qs}`).then(setData).catch(() => {});
  }, [oppParam, pathParam]);

  const handleAnalyse = (e) => {
    e.preventDefault();
    if (selectedOpp) setSearchParams({ opportunity: selectedOpp });
    else if (selectedPath) setSearchParams({ path: selectedPath });
    else setSearchParams({});
  };

  if (!data) return <div className="text-center py-5 text-muted">Loading skills gap analysis...</div>;

  return (
    <>
      <h1 className="h3 page-title mb-1">Skills gap analysis</h1>
      <p className="text-muted">
        Compare your competencies with a vacancy or career pathway, see what&apos;s missing in priority order, and find
        training to close the gap.
      </p>

      <form onSubmit={handleAnalyse} className="card card-body mb-4">
        <div className="row g-2 align-items-end">
          <div className="col-md-5">
            <label className="form-label small" htmlFor="gap-opp">
              Against an opportunity
            </label>
            <select
              id="gap-opp"
              className="form-select"
              value={selectedOpp}
              onChange={(e) => {
                setSelectedOpp(e.target.value);
                if (e.target.value) setSelectedPath("");
              }}
            >
              <option value="">Choose…</option>
              {data.opp_choices.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.title} — {o.organization_name}
                </option>
              ))}
            </select>
          </div>
          <div className="col-md-1 text-center text-muted small pb-2">or</div>
          <div className="col-md-4">
            <label className="form-label small" htmlFor="gap-path">
              Against a career path
            </label>
            <select
              id="gap-path"
              className="form-select"
              value={selectedPath}
              onChange={(e) => {
                setSelectedPath(e.target.value);
                if (e.target.value) setSelectedOpp("");
              }}
            >
              <option value="">Choose…</option>
              {data.path_choices.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="col-md-2">
            <button className="btn btn-primary w-100">Analyse</button>
          </div>
        </div>
      </form>

      {data.result ? (
        <div className="row g-4">
          <div className="col-lg-7">
            <div className="card mb-4">
              <div className="card-header">
                Report:{" "}
                {data.target_type === "opportunity" ? (
                  <Link to={`/opportunities/${data.target.id}/`}>{data.target.title}</Link>
                ) : (
                  `${data.target.name} career path`
                )}
              </div>
              <div className="card-body">
                {data.target_type === "opportunity" ? (
                  <MatchBreakdown result={data.result} />
                ) : (
                  <>
                    <div className="d-flex align-items-center gap-3 mb-3">
                      <ScoreRing score={data.result.score} css={data.result.band_css} big />
                      <div>
                        <div className="h5 mb-0">{data.result.score}% skills coverage</div>
                        <div className="small text-muted">for the {data.target.name} pathway</div>
                      </div>
                    </div>
                    <div>
                      {data.result.matched.map((m) => (
                        <span
                          key={m.skill_id}
                          className={`skill-chip have${m.evidence.includes("verified") ? " verified" : ""}`}
                        >
                          {m.name}
                        </span>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="col-lg-5">
            <div className="card mb-4">
              <div className="card-header">
                <i className="bi bi-flag" /> Missing competencies (prioritised)
              </div>
              <ul className="list-group list-group-flush">
                {data.result.missing.length > 0 ? (
                  data.result.missing.map((m) => (
                    <li key={m.skill_id} className="list-group-item d-flex justify-content-between align-items-center">
                      <span>
                        {m.name} <small className="text-muted">· {m.kind}</small>
                      </span>
                      <span
                        className={`badge ${
                          m.priority === "High"
                            ? "bg-danger"
                            : m.priority === "Medium"
                              ? "bg-warning text-dark"
                              : "bg-secondary"
                        }`}
                      >
                        {m.priority}
                      </span>
                    </li>
                  ))
                ) : (
                  <li className="list-group-item text-success">
                    <i className="bi bi-check-circle" /> No skills gap — you hold every listed skill.
                  </li>
                )}
              </ul>
              {data.result.missing.length > 0 && (
                <div className="card-footer small text-muted">
                  High = required &amp; heavily weighted. Tip: once you&apos;ve learnt a skill, add it to your profile
                  and verify it with an assessment.
                </div>
              )}
            </div>
            <RecommendedTrainings trainings={data.trainings} />
          </div>
        </div>
      ) : (
        <div className="row g-4">
          <div className="col-lg-7">
            <div className="card">
              <div className="card-header">Most in-demand skills you&apos;re missing</div>
              <div className="card-body">
                <p className="small text-muted">Aggregated across your top-matching open opportunities.</p>
                {data.overview.length > 0 ? (
                  data.overview.map((row) => (
                    <div key={row.skill.skill_id} className="d-flex justify-content-between border-bottom py-2">
                      <span>
                        {row.skill.name} <small className="text-muted">· {row.skill.kind}</small>
                      </span>
                      <span className="small text-muted">gap score {row.gap_score}</span>
                    </div>
                  ))
                ) : (
                  <p className="text-muted mb-0">
                    No gaps found against current opportunities — great work, or add more to your profile.
                  </p>
                )}
              </div>
            </div>
          </div>
          <div className="col-lg-5">
            <RecommendedTrainings trainings={data.overview_trainings} />
            <Link className="btn btn-outline-primary w-100 mt-3" to="/matching/career-paths/">
              <i className="bi bi-signpost-split" /> Explore suggested career paths
            </Link>
          </div>
        </div>
      )}
    </>
  );
}

export function CareerPathsPage() {
  const [recs, setRecs] = useState(null);

  useEffect(() => {
    apiFetch("/matching/career-paths/")
      .then((res) => setRecs(res.recs))
      .catch(() => {});
  }, []);

  if (!recs) return <div className="text-center py-5 text-muted">Loading career paths...</div>;

  return (
    <>
      <h1 className="h3 page-title mb-1">Suggested career paths</h1>
      <p className="text-muted">Ranked by your current skills coverage, career interests and preferred sectors.</p>
      <div className="row g-3">
        {recs.length > 0 ? (
          recs.map(({ career_path: cp, result: r }) => (
            <div key={cp.id} className="col-md-6">
              <div className="card h-100">
                <div className="card-body d-flex gap-3">
                  <ScoreRing score={r.score} css={r.band_css} />
                  <div>
                    <Link className="h6 fw-semibold" to={`/training/career-path/${cp.id}/`}>
                      {cp.name}
                    </Link>
                    <div className="small text-muted">
                      {cp.sector || ""}
                      {cp.typical_roles ? ` · ${cp.typical_roles}` : ""}
                    </div>
                    <p className="small mt-1 mb-1">{truncate(cp.description, 150)}</p>
                    {r.missing.length > 0 && (
                      <div className="small text-copper">
                        Next skills: {r.missing.slice(0, 4).map((m) => m.name).join(", ")}
                      </div>
                    )}
                    <Link className="small" to={`/matching/skills-gap/?path=${cp.id}`}>
                      Full gap report →
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          ))
        ) : (
          <div className="col-12 text-muted">No career paths defined yet.</div>
        )}
      </div>
    </>
  );
}

export function HowItWorksPage() {
  const [weights, setWeights] = useState({
    qualification: 20,
    technical: 35,
    professional: 15,
    experience: 15,
    certifications: 15,
  });

  useEffect(() => {
    apiFetch("/matching/how-it-works/")
      .then((res) => setWeights(res.weights))
      .catch(() => {});
  }, []);

  return (
    <div className="row justify-content-center">
      <div className="col-lg-9">
        <h1 className="h3 page-title">How the intelligent matching works</h1>
        <p className="lead">
          GradMatch uses a transparent, weighted, rule-based algorithm — every score comes with the factors that
          produced it.
        </p>
        <div className="card mb-4">
          <div className="card-header">Matching factors and weights</div>
          <div className="table-responsive">
            <table className="table mb-0">
              <thead>
                <tr>
                  <th>Factor</th>
                  <th>Weight</th>
                  <th>How it&apos;s scored</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Academic qualification</td>
                  <td>{weights.qualification}</td>
                  <td>
                    Full credit if your highest qualification meets the minimum, half if one level below. If the
                    employer lists fields of study, 40% of this factor comes from field relevance (exact 100%, related
                    70%).
                  </td>
                </tr>
                <tr>
                  <td>Technical skills</td>
                  <td>{weights.technical}</td>
                  <td rowSpan="2">
                    Each required skill counts double a preferred one, multiplied by its weight (1–3).
                    Assessment-verified skills earn 100% credit; self-declared skills earn 60–100% by declared level.
                  </td>
                </tr>
                <tr>
                  <td>Professional skills</td>
                  <td>{weights.professional}</td>
                </tr>
                <tr>
                  <td>Work experience</td>
                  <td>{weights.experience}</td>
                  <td>Your total years of experience divided by the years requested (capped at 100%).</td>
                </tr>
                <tr>
                  <td>Certifications</td>
                  <td>{weights.certifications}</td>
                  <td>Share of the requested certifications on your profile.</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="card-footer small text-muted">
            Factors the employer did not specify are skipped and the remaining weights are rescaled, so you are never
            penalised for requirements that don&apos;t exist.
          </div>
        </div>

        <div className="card mb-4">
          <div className="card-header">Required-skills adjustment</div>
          <div className="card-body small">
            The weighted total is multiplied by{" "}
            <code>0.5 + 0.5 × (share of required-skill weight you hold)</code>. If you hold every required skill nothing
            changes; if you hold none, the score is halved. This stops strong qualifications or soft skills from hiding
            a missing core competency.
          </div>
        </div>

        <h2 className="h5">The eight-step matching process</h2>
        <ol className="mb-4">
          <li>You build a profile with qualifications and skills.</li>
          <li>An employer creates a vacancy with required qualifications and competencies.</li>
          <li>The system retrieves both records.</li>
          <li>The algorithm compares your profile against each requirement.</li>
          <li>A compatibility score is calculated.</li>
          <li>Missing skills and qualifications are identified and prioritised.</li>
          <li>Relevant jobs and training are recommended.</li>
          <li>Results are presented with the reasons behind them.</li>
        </ol>

        <div className="card bg-copper-soft border-0">
          <div className="card-body small">
            <strong>Example:</strong> a Software Engineering graduate has Java, Python and SQL. A vacancy requires
            JavaScript, React, Node.js and SQL. The system recognises SQL as a match, flags JavaScript, React and
            Node.js as missing competencies, calculates the compatibility score and recommends training that covers those
            three skills.
          </div>
        </div>
        <p className="small text-muted mt-3">
          The platform recommends opportunities; it does not place graduates or guarantee employment.
        </p>
      </div>
    </div>
  );
}
