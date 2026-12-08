import { Navigate, useLocation } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { ForbiddenPage } from "../pages/ErrorPages";

export default function ProtectedRoute({ roles = null, children }) {
  const { user, loading } = useApp();
  const location = useLocation();

  if (loading) {
    return (
      <div className="text-center py-5 text-muted">
        <div className="spinner-border text-primary" role="status" />
      </div>
    );
  }

  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/accounts/login/?next=${next}`} replace />;
  }

  if (roles && roles.length > 0) {
    const ok = roles.includes(user.role) || (roles.includes("admin") && user.is_platform_admin);
    if (!ok) return <ForbiddenPage />;
  }

  return children;
}
