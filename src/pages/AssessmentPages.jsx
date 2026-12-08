import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiFetch } from "../api/client";
import ScoreRing from "../components/ScoreRing";
import { useApp } from "../context/AppContext";
import { formatDateTime, truncate } from "../utils/format";

export function AssessmentListPage() {
  const { addFlash } = useApp();
  const navigate = useNavigate();
  const [rows, setRows] = useState(null);

  useEffect(() => {
    apiFetch("/assessments/")
      .then((res) => setRows(res.rows))
      .catch(() => {});
  }, []);

  const handleStart = async (id) => {
    try {
      const res = await apiFetch(`/assessments/${id}/start/`, { method: "POST" });
      navigate(`/assessments/attempt/${res.attempt_id}/`);
    } catch (err) {
      addFlash("danger", err.message);
    }
  };

  if (!rows) return <div className="text-center py-5 text-muted">Loading assessments...</div>;

  return (
    <>
      <div className="d-flex justify-content-between align-items-end mb-3">
        <div>
          <h1 className="h3 page-title mb-0">Skills assessments</h1>
          <p className="text-muted mb-0">
            Pass an assessment to verify a skill — verified skills count fully in job matching.
          </p>
        </div>
        <Link className="btn btn-outline-primary" to="/assessments/history/">
          <i className="bi bi-clock-history" /> History
        </Link>
      </div>
      <div className="row g-3">
        {rows.length > 0 ? (
          rows.map((a) => (
            <div key={a.id} className="col-md-6 col-xl-4">
              <div className="card h-100">
                <div className="card-body d-flex flex-column">
                  <div className="d-flex justify-content-between">
                    <span className="badge bg-light text-dark">{a.skill_kind_display}</span>
                    {a.on_profile && <span className="badge bg-green-soft text-primary">On your profile</span>}
                  </div>
                  <h2 className="h6 fw-semibold mt-2">{a.title}</h2>
                  <p className="small text-muted flex-grow-1">{truncate(a.description, 140)}</p>
                  <div className="small text-muted mb-2">
                    <i className="bi bi-list-check" /> {a.question_count} questions ·{" "}
                    <i className="bi bi-stopwatch" /> {a.time_limit_minutes} min · pass {a.pass_mark}%
                  </div>
                  {a.best && (
                    <div className="small mb-2">
                      Last result:{" "}
                      <strong className={a.best.passed ? "text-success" : "text-danger"}>
                        {a.best.score}% {a.best.passed ? "passed" : "not passed"}
                      </strong>
                    </div>
                  )}
                  {a.cooldown_until ? (
                    <button type="button" className="btn btn-outline-secondary btn-sm" disabled>
                      Retake after {formatDateTime(a.cooldown_until)}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm w-100"
                      onClick={() => handleStart(a.id)}
                    >
                      {a.best ? "Retake" : "Start"} assessment
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))
        ) : (
          <div className="col-12 text-muted">No assessments available yet.</div>
        )}
      </div>
    </>
  );
}

export function AssessmentTakePage() {
  const { pk } = useParams();
  const navigate = useNavigate();
  const { addFlash } = useApp();
  const [data, setData] = useState(null);
  const [answers, setAnswers] = useState({});
  const [timeLeft, setTimeLeft] = useState("--:--");
  const [lowTime, setLowTime] = useState(false);
  const submittedRef = useRef(false);

  const submitAnswers = useCallback(
    async (currentAnswers) => {
      if (submittedRef.current) return;
      submittedRef.current = true;
      try {
        const res = await apiFetch(`/assessments/attempt/${pk}/`, {
          method: "POST",
          body: { answers: currentAnswers },
        });
        if (res.warning) addFlash("warning", res.warning);
        navigate(`/assessments/attempt/${pk}/result/`, { replace: true });
      } catch (err) {
        submittedRef.current = false;
        addFlash("danger", err.message);
      }
    },
    [pk, navigate, addFlash]
  );

  useEffect(() => {
    apiFetch(`/assessments/attempt/${pk}/`)
      .then((res) => {
        if (res.completed) {
          navigate(`/assessments/attempt/${pk}/result/`, { replace: true });
        } else {
          setData(res);
        }
      })
      .catch(() => navigate("/assessments/", { replace: true }));
  }, [pk, navigate]);

  const answersRef = useRef(answers);
  answersRef.current = answers;

  useEffect(() => {
    if (!data?.deadline_iso) return undefined;
    const deadlineMs = new Date(data.deadline_iso).getTime();
    const tick = () => {
      const left = Math.max(0, Math.floor((deadlineMs - Date.now()) / 1000));
      const m = Math.floor(left / 60);
      const s = left % 60;
      setTimeLeft(`${m}:${s < 10 ? "0" : ""}${s}`);
      setLowTime(left <= 60);
      if (left === 0 && !submittedRef.current) {
        submitAnswers(answersRef.current);
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [data, submitAnswers]);

  if (!data) return <div className="text-center py-5 text-muted">Loading assessment...</div>;

  return (
    <div className="row justify-content-center">
      <div className="col-lg-8">
        <div className="d-flex justify-content-between align-items-center mb-3 position-sticky top-0 bg-body py-2">
          <h1 className="h4 page-title mb-0">{data.assessment.title}</h1>
          <div className="badge bg-dark fs-6">
            <i className="bi bi-stopwatch" />{" "}
            <span className={`timer${lowTime ? " text-danger" : ""}`}>{timeLeft}</span>
          </div>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitAnswers(answers);
          }}
        >
          {data.questions.map((q, idx) => (
            <div key={q.id} className="card mb-3 question-card">
              <div className="card-body">
                <div className="fw-semibold mb-2">
                  {idx + 1}. {q.text}
                </div>
                {q.choices.map((c) => (
                  <div key={c.id} className="form-check">
                    <input
                      className="form-check-input"
                      type="radio"
                      name={`q${q.id}`}
                      id={`c${c.id}`}
                      checked={answers[String(q.id)] === c.id}
                      onChange={() => setAnswers((prev) => ({ ...prev, [String(q.id)]: c.id }))}
                    />
                    <label className="form-check-label w-100" htmlFor={`c${c.id}`}>
                      {c.text}
                    </label>
                  </div>
                ))}
              </div>
            </div>
          ))}
          <button className="btn btn-primary btn-lg w-100">Submit answers</button>
        </form>
      </div>
    </div>
  );
}

export function AssessmentResultPage() {
  const { pk } = useParams();
  const [data, setData] = useState(null);

  useEffect(() => {
    apiFetch(`/assessments/attempt/${pk}/result/`).then(setData).catch(() => {});
  }, [pk]);

  if (!data) return <div className="text-center py-5 text-muted">Loading result...</div>;
  const { attempt, review, cooldown_until } = data;

  return (
    <div className="row justify-content-center">
      <div className="col-lg-7">
        <div className="card text-center mb-4">
          <div className="card-body p-5">
            <div className="d-flex justify-content-center mb-3">
              <ScoreRing score={attempt.score} css={attempt.passed ? "success" : "warning"} big />
            </div>
            {attempt.passed ? (
              <>
                <h1 className="h4 page-title text-success">
                  Passed — {attempt.assessment.skill_name} verified
                </h1>
                <p className="text-muted">
                  This skill is now marked as verified on your profile and counts fully in job matching.
                </p>
              </>
            ) : (
              <>
                <h1 className="h4 page-title">Not passed this time</h1>
                <p className="text-muted">
                  The pass mark is {attempt.assessment.pass_mark}%.{" "}
                  {cooldown_until && <>You can retake after {formatDateTime(cooldown_until)}. </>}
                  See{" "}
                  <Link to={`/training/?skill=${attempt.assessment.skill_id}`}>
                    training for {attempt.assessment.skill_name}
                  </Link>
                  .
                </p>
              </>
            )}
            <div className="d-flex justify-content-center gap-2 flex-wrap">
              <Link className="btn btn-primary" to="/assessments/">
                Back to assessments
              </Link>
              <Link className="btn btn-outline-primary" to="/matching/">
                See my matches
              </Link>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-header">Question summary</div>
          <ul className="list-group list-group-flush small">
            {review.map((r, i) => (
              <li key={i} className="list-group-item d-flex gap-2">
                <i
                  className={`bi ${r.correct ? "bi-check-circle-fill text-success" : "bi-x-circle-fill text-danger"}`}
                />
                {r.question}
              </li>
            ))}
          </ul>
          <div className="card-footer small text-muted">
            Correct answers are not shown so that assessments stay meaningful for retakes.
          </div>
        </div>
      </div>
    </div>
  );
}

export function AssessmentHistoryPage() {
  const [attempts, setAttempts] = useState(null);

  useEffect(() => {
    apiFetch("/assessments/history/")
      .then((res) => setAttempts(res.attempts))
      .catch(() => {});
  }, []);

  if (!attempts) return <div className="text-center py-5 text-muted">Loading history...</div>;

  return (
    <>
      <h1 className="h3 page-title mb-3">Assessment history</h1>
      <div className="card">
        <div className="table-responsive">
          <table className="table mb-0">
            <thead>
              <tr>
                <th>Assessment</th>
                <th>Skill</th>
                <th>Score</th>
                <th>Result</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {attempts.length > 0 ? (
                attempts.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <Link to={`/assessments/attempt/${t.id}/result/`}>{t.assessment_title}</Link>
                    </td>
                    <td>{t.skill_name}</td>
                    <td>{t.score}%</td>
                    <td>
                      {t.passed ? (
                        <span className="badge bg-success">Passed</span>
                      ) : (
                        <span className="badge bg-secondary">Not passed</span>
                      )}
                    </td>
                    <td>{formatDateTime(t.completed_at)}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="5" className="text-center text-muted py-4">
                    No completed assessments yet.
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
