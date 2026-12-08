import { Link } from "react-router-dom";

export function ForbiddenPage() {
  return (
    <div className="text-center py-5">
      <i className="bi bi-shield-lock display-3 text-copper" />
      <h1 className="h3 mt-3">Access denied</h1>
      <p className="text-muted">You don&apos;t have permission to view this page.</p>
      <Link className="btn btn-primary" to="/">
        Go home
      </Link>
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className="text-center py-5">
      <i className="bi bi-compass display-3 text-copper" />
      <h1 className="h3 mt-3">Page not found</h1>
      <p className="text-muted">The page you&apos;re looking for doesn&apos;t exist or has moved.</p>
      <Link className="btn btn-primary" to="/">
        Go home
      </Link>
    </div>
  );
}

export function UnavailableOpportunityPage() {
  return (
    <div className="text-center py-5">
      <i className="bi bi-hourglass-bottom display-4 text-muted" />
      <h1 className="h4 mt-3">This opportunity is no longer available</h1>
      <p className="text-muted">It may have closed or been removed.</p>
      <Link className="btn btn-primary" to="/opportunities/">
        Browse open opportunities
      </Link>
    </div>
  );
}
