import { Link } from "react-router-dom";
import ProgressBar from "./ProgressBar";
import ScoreRing from "./ScoreRing";

export default function MatchBreakdown({ result }) {
  if (!result) return null;

  return (
    <>
      <div className="d-flex align-items-center gap-3 mb-3">
        <ScoreRing score={result.score} css={result.band_css} big />
        <div>
          <div className="h5 mb-1">{result.band}</div>
          <div className="small text-muted">
            Weighted, rule-based compatibility score.{" "}
            <Link to="/matching/how-it-works/">How is this calculated?</Link>
          </div>
        </div>
      </div>

      <table className="table table-sm small mb-3">
        <thead>
          <tr>
            <th>Factor</th>
            <th className="text-end">Weight</th>
            <th className="w-25">Score</th>
            <th className="text-end">Points</th>
          </tr>
        </thead>
        <tbody>
          {result.components.map((c) => (
            <tr key={c.key}>
              <td>
                <div className="fw-semibold">{c.label}</div>
                <div className="text-muted">{c.detail}</div>
              </td>
              <td className="text-end">{c.weight}</td>
              <td>
                <ProgressBar pct={c.percent} />
                <span className="text-muted">{c.percent}%</span>
              </td>
              <td className="text-end">{c.points}</td>
            </tr>
          ))}
        </tbody>
        <tfoot className="small">
          <tr>
            <td colSpan="3">Weighted total</td>
            <td className="text-end">{result.base_score}%</td>
          </tr>
          {result.adjustment_pct < 100 && (
            <tr>
              <td colSpan="3">Required-skills adjustment</td>
              <td className="text-end">×{Number(result.adjustment).toFixed(2)}</td>
            </tr>
          )}
          <tr className="fw-semibold">
            <td colSpan="3">Match score</td>
            <td className="text-end">{result.score}%</td>
          </tr>
        </tfoot>
      </table>

      {result.reasons.length > 0 && (
        <>
          <h6 className="fw-semibold">
            <i className="bi bi-check-circle text-success" /> Why this matches
          </h6>
          <ul className="small">
            {result.reasons.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </>
      )}

      {result.concerns.length > 0 && (
        <>
          <h6 className="fw-semibold">
            <i className="bi bi-exclamation-triangle text-copper" /> What&apos;s holding the score back
          </h6>
          <ul className="small">
            {result.concerns.map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ul>
        </>
      )}

      <div className="mb-2">
        {result.matched.map((m) => (
          <span
            key={`m-${m.skill_id}`}
            className={`skill-chip have${m.evidence.includes("verified") ? " verified" : ""}`}
            title={m.evidence}
          >
            {m.name}
          </span>
        ))}
        {result.missing.map((m) => (
          <span
            key={`x-${m.skill_id}`}
            className="skill-chip miss"
            title={`${m.importance} · priority ${m.priority}`}
          >
            <i className="bi bi-x-circle" />
            {m.name}
          </span>
        ))}
      </div>
    </>
  );
}
