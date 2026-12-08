import { Link } from "react-router-dom";
import { formatDate } from "../utils/format";
import ScoreRing from "./ScoreRing";

export default function OpportunityCard({ opp }) {
  const r = opp.match;
  const kindBadgeClass =
    opp.kind === "job"
      ? "bg-primary"
      : opp.kind === "internship"
        ? "bg-copper-soft text-copper"
        : "bg-dark";

  return (
    <div className="card opp-card h-100">
      <div className="card-body d-flex gap-3">
        {r && <ScoreRing score={r.score} css={r.band_css} />}
        <div className="flex-grow-1 min-w-0">
          <span className={`badge kind-badge ${kindBadgeClass}`}>{opp.kind_display}</span>
          <h3 className="h6 fw-semibold mt-2 mb-1">
            <Link className="stretched-link text-decoration-none text-reset" to={`/opportunities/${opp.id}/`}>
              {opp.title}
            </Link>
          </h3>
          <div className="small text-muted">
            {opp.organization.name} · {opp.province_display}
          </div>
          <div className="small text-muted">
            <i className="bi bi-calendar-event" /> Closes {formatDate(opp.deadline)}
          </div>
          {r && r.missing_required && r.missing_required.length > 0 && (
            <div className="small mt-1 text-copper">
              Missing: {r.missing_required.slice(0, 3).map((m) => m.name).join(", ")}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
