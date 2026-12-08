import { useEffect } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useApp } from "../context/AppContext";

export function FlashMessages() {
  const { flashes, removeFlash } = useApp();
  if (!flashes.length) return null;
  return (
    <>
      {flashes.map((f) => (
        <div key={f.id} className={`alert alert-${f.type} alert-dismissible fade show`} role="alert">
          {f.text}
          <button
            type="button"
            className="btn-close"
            aria-label="Close"
            onClick={() => removeFlash(f.id)}
          />
        </div>
      ))}
    </>
  );
}

export function Navbar() {
  const { user, logout } = useApp();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  return (
    <>
      <div className="flag-stripe">
        <span />
        <span />
        <span />
        <span />
      </div>
      <nav className="navbar navbar-expand-lg navbar-dark navbar-gm">
        <div className="container">
          <Link className="navbar-brand" to="/">
            <span className="brand-mark">G</span>GradMatch <span className="text-copper">Zambia</span>
          </Link>
          <button
            className="navbar-toggler"
            type="button"
            data-bs-toggle="collapse"
            data-bs-target="#nav"
            aria-controls="nav"
            aria-expanded="false"
            aria-label="Toggle navigation"
          >
            <span className="navbar-toggler-icon" />
          </button>
          <div className="collapse navbar-collapse" id="nav">
            <ul className="navbar-nav me-auto">
              <li className="nav-item">
                <NavLink className="nav-link" to="/opportunities/">
                  Opportunities
                </NavLink>
              </li>
              <li className="nav-item">
                <NavLink className="nav-link" to="/training/">
                  Training
                </NavLink>
              </li>
              {user ? (
                <>
                  {user.is_seeker && (
                    <>
                      <li className="nav-item">
                        <NavLink className="nav-link" to="/matching/">
                          My matches
                        </NavLink>
                      </li>
                      <li className="nav-item">
                        <NavLink className="nav-link" to="/matching/skills-gap/">
                          Skills gap
                        </NavLink>
                      </li>
                      <li className="nav-item">
                        <NavLink className="nav-link" to="/assessments/">
                          Assessments
                        </NavLink>
                      </li>
                    </>
                  )}
                  {user.is_publisher && (
                    <>
                      <li className="nav-item">
                        <NavLink className="nav-link" to="/opportunities/manage/">
                          My listings
                        </NavLink>
                      </li>
                      <li className="nav-item">
                        <NavLink className="nav-link" to="/opportunities/candidates/">
                          Find candidates
                        </NavLink>
                      </li>
                    </>
                  )}
                  {user.is_institution && (
                    <li className="nav-item">
                      <NavLink className="nav-link" to="/training/manage/">
                        My programmes
                      </NavLink>
                    </li>
                  )}
                  {user.is_platform_admin && (
                    <li className="nav-item">
                      <NavLink className="nav-link" to="/dashboard/admin/">
                        Administration
                      </NavLink>
                    </li>
                  )}
                </>
              ) : (
                <li className="nav-item">
                  <NavLink className="nav-link" to="/matching/how-it-works/">
                    How matching works
                  </NavLink>
                </li>
              )}
            </ul>
            <ul className="navbar-nav align-items-lg-center">
              {user ? (
                <>
                  <li className="nav-item position-relative me-lg-2">
                    <Link className="nav-link" to="/accounts/notifications/" aria-label="Notifications">
                      <i className="bi bi-bell fs-5" />
                      {user.unread_notifications > 0 && (
                        <span className="notif-dot">{user.unread_notifications}</span>
                      )}
                    </Link>
                  </li>
                  <li className="nav-item dropdown">
                    <a
                      className="nav-link dropdown-toggle"
                      href="#user-menu"
                      role="button"
                      data-bs-toggle="dropdown"
                      aria-expanded="false"
                      onClick={(e) => e.preventDefault()}
                    >
                      <i className="bi bi-person-circle" /> {user.first_name || user.email}
                    </a>
                    <ul className="dropdown-menu dropdown-menu-end">
                      <li>
                        <Link className="dropdown-item" to="/dashboard/">
                          <i className="bi bi-speedometer2 me-2" />
                          Dashboard
                        </Link>
                      </li>
                      {user.is_seeker && (
                        <>
                          <li>
                            <Link className="dropdown-item" to="/profile/">
                              <i className="bi bi-person-vcard me-2" />
                              My profile &amp; CV
                            </Link>
                          </li>
                          <li>
                            <Link className="dropdown-item" to="/opportunities/my-applications/">
                              <i className="bi bi-send me-2" />
                              My applications
                            </Link>
                          </li>
                          <li>
                            <Link className="dropdown-item" to="/tracking/">
                              <i className="bi bi-briefcase me-2" />
                              Employment status
                            </Link>
                          </li>
                          <li>
                            <Link className="dropdown-item" to="/profile/privacy/">
                              <i className="bi bi-shield-lock me-2" />
                              Privacy
                            </Link>
                          </li>
                        </>
                      )}
                      {user.is_org && (
                        <li>
                          <Link className="dropdown-item" to="/profile/organisation/">
                            <i className="bi bi-building me-2" />
                            Organisation profile
                          </Link>
                        </li>
                      )}
                      <li>
                        <Link className="dropdown-item" to="/accounts/settings/">
                          <i className="bi bi-gear me-2" />
                          Account settings
                        </Link>
                      </li>
                      <li>
                        <hr className="dropdown-divider" />
                      </li>
                      <li>
                        <button type="button" className="dropdown-item" onClick={handleLogout}>
                          <i className="bi bi-box-arrow-right me-2" />
                          Sign out
                        </button>
                      </li>
                    </ul>
                  </li>
                </>
              ) : (
                <>
                  <li className="nav-item">
                    <Link className="nav-link" to="/accounts/login/">
                      Sign in
                    </Link>
                  </li>
                  <li className="nav-item ms-lg-2">
                    <Link className="btn btn-copper btn-sm px-3" to="/accounts/register/">
                      Create account
                    </Link>
                  </li>
                </>
              )}
            </ul>
          </div>
        </div>
      </nav>
    </>
  );
}

export function Footer() {
  return (
    <footer className="footer py-4 mt-5">
      <div className="container d-flex flex-column flex-md-row justify-content-between gap-2 small">
        <div>
          <strong className="text-white">GradMatch Zambia</strong> — connecting graduates, employers and training
          institutions.
        </div>
        <div className="d-flex gap-3">
          <Link to="/matching/how-it-works/">How matching works</Link>
          <Link to="/privacy/">Privacy notice</Link>
          <Link to="/terms/">Terms</Link>
        </div>
      </div>
    </footer>
  );
}

export function PageShell({ full = false, children }) {
  const { user, loading } = useApp();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (loading || !user || user.consent_given_at) return;
    const exempt = ["/accounts/", "/privacy/", "/terms/"];
    if (!exempt.some((p) => location.pathname.startsWith(p))) {
      navigate(`/accounts/consent/?next=${encodeURIComponent(location.pathname + location.search)}`, { replace: true });
    }
  }, [user, loading, location, navigate]);

  return (
    <>
      <Navbar />
      <main>
        {full ? (
          children || <Outlet />
        ) : (
          <div className="container py-4">
            <FlashMessages />
            {children || <Outlet />}
          </div>
        )}
      </main>
      <Footer />
    </>
  );
}
