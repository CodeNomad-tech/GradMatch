import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { apiFetch } from "../api/client";
import { FieldErrors, NonFieldErrors } from "../components/FieldErrors";
import { useApp } from "../context/AppContext";
import { formatDateTime, safeNextUrl, timeSince } from "../utils/format";

function AuthShell({ width = 5, children }) {
  return (
    <div className="row justify-content-center py-3">
      <div className={`col-md-9 col-lg-${width}`}>
        <div className="card">
          <div className="card-body p-4 p-md-5">{children}</div>
        </div>
      </div>
    </div>
  );
}

export function RegisterPage() {
  const { user, choices, addFlash } = useApp();
  const [searchParams] = useSearchParams();
  const initialRole = searchParams.get("role") || "graduate";
  const [form, setForm] = useState({
    role: initialRole,
    organization_name: "",
    first_name: "",
    last_name: "",
    email: "",
    phone: "",
    password1: "",
    password2: "",
    consent: false,
  });
  const [errors, setErrors] = useState({});
  const [detail, setDetail] = useState("");
  const [sentEmail, setSentEmail] = useState("");
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/dashboard/" replace />;

  const isOrg = ["employer", "provider", "institution"].includes(form.role);
  const roles = choices?.signup_roles || [
    { value: "student", label: "Student" },
    { value: "graduate", label: "Graduate" },
    { value: "employer", label: "Employer / Recruiter" },
    { value: "provider", label: "Internship / Apprenticeship Provider" },
    { value: "institution", label: "Training Institution" },
  ];

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    setDetail("");
    try {
      const res = await apiFetch("/auth/register/", { method: "POST", body: form });
      setSentEmail(res.email);
    } catch (err) {
      setErrors(err.errors || {});
      setDetail(err.errors && Object.keys(err.errors).length ? "" : err.message);
    } finally {
      setBusy(false);
    }
  };

  if (sentEmail) {
    return (
      <AuthShell width={6}>
        <div className="text-center">
          <i className="bi bi-envelope-check display-4 text-primary" />
          <h1 className="h4 page-title mt-3">Check your inbox</h1>
          <p className="text-muted">
            We sent a verification link to <strong>{sentEmail}</strong>. It expires in 48 hours. You&apos;ll be able to
            sign in once your email is verified.
          </p>
          <Link className="btn btn-outline-primary" to="/accounts/login/">
            Go to sign in
          </Link>
          <p className="small mt-3">
            <Link to="/accounts/verify-resend/">Didn&apos;t get it? Resend the link</Link>
          </p>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell width={7}>
      <h1 className="h3 page-title mb-1">Create your account</h1>
      <p className="text-muted mb-4">
        Students, graduates, employers, placement providers and training institutions are all welcome.
      </p>
      <form onSubmit={handleSubmit} noValidate>
        <NonFieldErrors errors={errors} detail={detail} />
        <div className="mb-3">
          <label className="form-label fw-semibold" htmlFor="id_role">
            I am registering as
          </label>
          <select
            id="id_role"
            className={`form-select${errors.role ? " is-invalid" : ""}`}
            value={form.role}
            onChange={(e) => setForm({ ...form, role: e.target.value })}
          >
            {roles.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
          <FieldErrors errors={errors} field="role" />
        </div>

        {isOrg && (
          <div className="mb-3">
            <label className="form-label fw-semibold" htmlFor="id_organization_name">
              Organisation name
            </label>
            <input
              id="id_organization_name"
              type="text"
              maxLength={150}
              className={`form-control${errors.organization_name ? " is-invalid" : ""}`}
              value={form.organization_name}
              onChange={(e) => setForm({ ...form, organization_name: e.target.value })}
            />
            <FieldErrors errors={errors} field="organization_name" />
            <div className="form-text">Organisations are verified by an administrator before their listings go public.</div>
          </div>
        )}

        <div className="row">
          <div className="col-sm-6 mb-3">
            <label className="form-label fw-semibold" htmlFor="id_first_name">
              First name
            </label>
            <input
              id="id_first_name"
              type="text"
              className={`form-control${errors.first_name ? " is-invalid" : ""}`}
              value={form.first_name}
              onChange={(e) => setForm({ ...form, first_name: e.target.value })}
              required
            />
            <FieldErrors errors={errors} field="first_name" />
          </div>
          <div className="col-sm-6 mb-3">
            <label className="form-label fw-semibold" htmlFor="id_last_name">
              Last name
            </label>
            <input
              id="id_last_name"
              type="text"
              className={`form-control${errors.last_name ? " is-invalid" : ""}`}
              value={form.last_name}
              onChange={(e) => setForm({ ...form, last_name: e.target.value })}
              required
            />
            <FieldErrors errors={errors} field="last_name" />
          </div>
        </div>

        <div className="row">
          <div className="col-sm-7 mb-3">
            <label className="form-label fw-semibold" htmlFor="id_email">
              Email
            </label>
            <input
              id="id_email"
              type="email"
              autoComplete="email"
              className={`form-control${errors.email ? " is-invalid" : ""}`}
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              required
            />
            <FieldErrors errors={errors} field="email" />
          </div>
          <div className="col-sm-5 mb-3">
            <label className="form-label fw-semibold" htmlFor="id_phone">
              Phone (optional)
            </label>
            <input
              id="id_phone"
              type="text"
              maxLength={20}
              className={`form-control${errors.phone ? " is-invalid" : ""}`}
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
            <FieldErrors errors={errors} field="phone" />
          </div>
        </div>

        <div className="row">
          <div className="col-sm-6 mb-3">
            <label className="form-label fw-semibold" htmlFor="id_password1">
              Password
            </label>
            <input
              id="id_password1"
              type="password"
              autoComplete="new-password"
              className={`form-control${errors.password1 ? " is-invalid" : ""}`}
              value={form.password1}
              onChange={(e) => setForm({ ...form, password1: e.target.value })}
              required
            />
            <FieldErrors errors={errors} field="password1" />
          </div>
          <div className="col-sm-6 mb-3">
            <label className="form-label fw-semibold" htmlFor="id_password2">
              Confirm password
            </label>
            <input
              id="id_password2"
              type="password"
              autoComplete="new-password"
              className={`form-control${errors.password2 ? " is-invalid" : ""}`}
              value={form.password2}
              onChange={(e) => setForm({ ...form, password2: e.target.value })}
              required
            />
            <FieldErrors errors={errors} field="password2" />
          </div>
        </div>
        <div className="form-text mb-3">
          At least 10 characters, with letters, numbers and a symbol. Avoid common passwords.
        </div>

        <div className="form-check mb-4 p-3 ps-5 bg-green-soft rounded">
          <input
            id="id_consent"
            type="checkbox"
            className={`form-check-input${errors.consent ? " is-invalid" : ""}`}
            checked={form.consent}
            onChange={(e) => setForm({ ...form, consent: e.target.checked })}
          />
          <label className="form-check-label small" htmlFor="id_consent">
            I consent to GradMatch Zambia processing my personal information as described in the{" "}
            <Link to="/privacy/" target="_blank" rel="noopener noreferrer">
              Privacy Notice
            </Link>
            , and accept the{" "}
            <Link to="/terms/" target="_blank" rel="noopener noreferrer">
              Terms of Use
            </Link>
            .
          </label>
          <FieldErrors errors={errors} field="consent" />
        </div>

        <button className="btn btn-primary w-100 py-2" disabled={busy}>
          {busy ? "Creating account..." : "Create account"}
        </button>
      </form>
      <p className="text-center small mt-3 mb-0">
        Already registered? <Link to="/accounts/login/">Sign in</Link>
      </p>
    </AuthShell>
  );
}

export function VerifyEmailPage() {
  const { token } = useParams();
  const { addFlash } = useApp();
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    apiFetch(`/auth/verify/${encodeURIComponent(token)}/`, { method: "POST" })
      .then((res) => {
        if (!active) return;
        addFlash("success", res.detail || "Your email address is verified. You can now sign in.");
        navigate("/accounts/login/", { replace: true });
      })
      .catch((err) => {
        if (!active) return;
        addFlash("danger", err.message || "This verification link is invalid.");
        navigate("/accounts/verify-resend/", { replace: true });
      });
    return () => {
      active = false;
    };
  }, [token, addFlash, navigate]);

  return (
    <AuthShell>
      <div className="text-center py-3 text-muted">Verifying your email address...</div>
    </AuthShell>
  );
}

export function ResendVerificationPage() {
  const { addFlash } = useApp();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [errors, setErrors] = useState({});
  const [detail, setDetail] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrors({});
    setDetail("");
    try {
      const res = await apiFetch("/auth/verify-resend/", { method: "POST", body: { email } });
      addFlash("success", res.detail);
      navigate("/accounts/login/");
    } catch (err) {
      setErrors(err.errors || {});
      setDetail(err.message);
    }
  };

  return (
    <AuthShell>
      <h1 className="h4 page-title">Resend verification link</h1>
      <form onSubmit={handleSubmit}>
        <NonFieldErrors errors={errors} detail={detail} />
        <div className="mb-3">
          <label className="form-label fw-semibold" htmlFor="id_resend_email">
            Email
          </label>
          <input
            id="id_resend_email"
            type="email"
            className={`form-control${errors.email ? " is-invalid" : ""}`}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <FieldErrors errors={errors} field="email" />
        </div>
        <button className="btn btn-primary w-100">Send link</button>
      </form>
    </AuthShell>
  );
}

export function LoginPage() {
  const { user, setUser } = useApp();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState({});
  const [detail, setDetail] = useState("");
  const [showResend, setShowResend] = useState(false);
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/dashboard/" replace />;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    setDetail("");
    setShowResend(false);
    try {
      const res = await apiFetch("/auth/login/", { method: "POST", body: { email, password } });
      setUser(res.user);
      navigate(safeNextUrl(searchParams.get("next"), "/dashboard/"), { replace: true });
    } catch (err) {
      setErrors(err.errors || {});
      setDetail(err.data?.detail || err.message);
      setShowResend(Boolean(err.data?.show_resend));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell>
      <h1 className="h3 page-title mb-1">Welcome back</h1>
      <p className="text-muted mb-4">Sign in to your GradMatch Zambia account.</p>
      <form onSubmit={handleSubmit} noValidate>
        <NonFieldErrors errors={errors} detail={detail} />
        <div className="mb-3">
          <label className="form-label fw-semibold" htmlFor="id_email">
            Email
          </label>
          <input
            id="id_email"
            type="email"
            autoComplete="email"
            autoFocus
            className={`form-control${errors.email ? " is-invalid" : ""}`}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <FieldErrors errors={errors} field="email" />
        </div>
        <div className="mb-3">
          <label className="form-label fw-semibold" htmlFor="id_password">
            Password
          </label>
          <input
            id="id_password"
            type="password"
            autoComplete="current-password"
            className={`form-control${errors.password ? " is-invalid" : ""}`}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <FieldErrors errors={errors} field="password" />
        </div>
        <button className="btn btn-primary w-100 py-2" disabled={busy}>
          {busy ? "Signing in..." : "Sign in"}
        </button>
      </form>
      {showResend && (
        <p className="mt-3 small">
          <Link to="/accounts/verify-resend/">Resend verification email</Link>
        </p>
      )}
      <div className="d-flex justify-content-between mt-4 small">
        <Link to="/accounts/password/reset/">Forgot password?</Link>
        <Link to="/accounts/register/">Create an account</Link>
      </div>
    </AuthShell>
  );
}

export function ConsentPage() {
  const { setUser } = useApp();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState({});

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrors({});
    try {
      const res = await apiFetch("/auth/consent/", { method: "POST", body: { consent } });
      setUser(res.user);
      navigate(safeNextUrl(searchParams.get("next"), "/dashboard/"), { replace: true });
    } catch (err) {
      setErrors(err.errors || {});
    }
  };

  return (
    <AuthShell width={6}>
      <h1 className="h4 page-title">Your consent is required</h1>
      <p className="text-muted">
        Before using GradMatch Zambia we need your consent to process your personal information. Please read the{" "}
        <Link to="/privacy/" target="_blank" rel="noopener noreferrer">
          Privacy Notice
        </Link>
        .
      </p>
      <form onSubmit={handleSubmit}>
        <div className="form-check mb-3">
          <input
            id="id_consent_check"
            type="checkbox"
            className={`form-check-input${errors.consent ? " is-invalid" : ""}`}
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
          />
          <label className="form-check-label" htmlFor="id_consent_check">
            I consent to GradMatch Zambia processing my personal information as described in the Privacy Notice.
          </label>
          <FieldErrors errors={errors} field="consent" />
        </div>
        <button className="btn btn-primary">Continue</button>
      </form>
    </AuthShell>
  );
}

export function AccountSettingsPage() {
  const { user, setUser, addFlash } = useApp();
  const [form, setForm] = useState({
    first_name: user?.first_name || "",
    last_name: user?.last_name || "",
    phone: user?.phone || "",
  });
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (user) {
      setForm({ first_name: user.first_name || "", last_name: user.last_name || "", phone: user.phone || "" });
    }
  }, [user]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrors({});
    try {
      const res = await apiFetch("/accounts/settings/", { method: "POST", body: form });
      setUser(res.user);
      addFlash("success", res.detail);
    } catch (err) {
      setErrors(err.errors || {});
    }
  };

  return (
    <>
      <h1 className="h3 page-title mb-4">Account settings</h1>
      <div className="row g-4">
        <div className="col-lg-6">
          <div className="card">
            <div className="card-header">Personal details</div>
            <div className="card-body">
              <p className="small text-muted">
                Email: <strong>{user?.email}</strong> · Role: {user?.role_display}
              </p>
              <form onSubmit={handleSubmit}>
                <div className="mb-3">
                  <label className="form-label fw-semibold" htmlFor="id_first_name">
                    First name
                  </label>
                  <input
                    id="id_first_name"
                    className={`form-control${errors.first_name ? " is-invalid" : ""}`}
                    value={form.first_name}
                    onChange={(e) => setForm({ ...form, first_name: e.target.value })}
                  />
                  <FieldErrors errors={errors} field="first_name" />
                </div>
                <div className="mb-3">
                  <label className="form-label fw-semibold" htmlFor="id_last_name">
                    Last name
                  </label>
                  <input
                    id="id_last_name"
                    className={`form-control${errors.last_name ? " is-invalid" : ""}`}
                    value={form.last_name}
                    onChange={(e) => setForm({ ...form, last_name: e.target.value })}
                  />
                  <FieldErrors errors={errors} field="last_name" />
                </div>
                <div className="mb-3">
                  <label className="form-label fw-semibold" htmlFor="id_phone">
                    Phone
                  </label>
                  <input
                    id="id_phone"
                    className={`form-control${errors.phone ? " is-invalid" : ""}`}
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  />
                  <FieldErrors errors={errors} field="phone" />
                </div>
                <button className="btn btn-primary">Save</button>
              </form>
            </div>
          </div>
        </div>

        <div className="col-lg-6">
          <div className="card mb-4">
            <div className="card-header">Security</div>
            <div className="card-body">
              <Link className="btn btn-outline-primary" to="/accounts/password/change/">
                <i className="bi bi-key" /> Change password
              </Link>
              <p className="small text-muted mt-3 mb-0">
                Sessions expire after 2 hours of inactivity. Last sign-in:{" "}
                {user?.last_login ? formatDateTime(user.last_login) : "—"}
              </p>
            </div>
          </div>
          <div className="card">
            <div className="card-header">Your data &amp; privacy</div>
            <div className="card-body">
              <p className="small">
                Consent given: {user?.consent_given_at ? formatDateTime(user.consent_given_at) : "—"}
              </p>
              <div className="d-flex flex-wrap gap-2">
                <a className="btn btn-outline-secondary btn-sm" href="/api/accounts/export/">
                  <i className="bi bi-download" /> Download my data
                </a>
                <Link className="btn btn-outline-secondary btn-sm" to="/profile/corrections/">
                  <i className="bi bi-pencil-square" /> Request a correction
                </Link>
                {user?.is_seeker && (
                  <Link className="btn btn-outline-secondary btn-sm" to="/profile/privacy/">
                    <i className="bi bi-eye-slash" /> Profile visibility
                  </Link>
                )}
                <Link className="btn btn-outline-danger btn-sm" to="/accounts/delete/">
                  <i className="bi bi-trash" /> Delete account
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

export function PasswordChangePage() {
  const { addFlash } = useApp();
  const navigate = useNavigate();
  const [form, setForm] = useState({ old_password: "", new_password1: "", new_password2: "" });
  const [errors, setErrors] = useState({});

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrors({});
    try {
      const res = await apiFetch("/accounts/password/change/", { method: "POST", body: form });
      addFlash("success", res.detail);
      navigate("/accounts/settings/");
    } catch (err) {
      setErrors(err.errors || {});
    }
  };

  return (
    <AuthShell>
      <h1 className="h4 page-title">Change password</h1>
      <form onSubmit={handleSubmit}>
        <NonFieldErrors errors={errors} />
        <div className="mb-3">
          <label className="form-label fw-semibold" htmlFor="id_old_pw">
            Current password
          </label>
          <input
            id="id_old_pw"
            type="password"
            className={`form-control${errors.old_password ? " is-invalid" : ""}`}
            value={form.old_password}
            onChange={(e) => setForm({ ...form, old_password: e.target.value })}
            required
          />
          <FieldErrors errors={errors} field="old_password" />
        </div>
        <div className="mb-3">
          <label className="form-label fw-semibold" htmlFor="id_new_pw1">
            New password
          </label>
          <input
            id="id_new_pw1"
            type="password"
            className={`form-control${errors.new_password1 ? " is-invalid" : ""}`}
            value={form.new_password1}
            onChange={(e) => setForm({ ...form, new_password1: e.target.value })}
            required
          />
          <FieldErrors errors={errors} field="new_password1" />
        </div>
        <div className="mb-3">
          <label className="form-label fw-semibold" htmlFor="id_new_pw2">
            Confirm new password
          </label>
          <input
            id="id_new_pw2"
            type="password"
            className={`form-control${errors.new_password2 ? " is-invalid" : ""}`}
            value={form.new_password2}
            onChange={(e) => setForm({ ...form, new_password2: e.target.value })}
            required
          />
          <FieldErrors errors={errors} field="new_password2" />
        </div>
        <button className="btn btn-primary w-100">Change password</button>
      </form>
    </AuthShell>
  );
}

export function PasswordResetPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [errors, setErrors] = useState({});
  const [detail, setDetail] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrors({});
    setDetail("");
    try {
      await apiFetch("/accounts/password/reset/", { method: "POST", body: { email } });
      navigate("/accounts/password/reset/sent/");
    } catch (err) {
      setErrors(err.errors || {});
      setDetail(err.message);
    }
  };

  return (
    <AuthShell>
      <h1 className="h4 page-title">Reset your password</h1>
      <p className="text-muted small">Enter your account email. If it exists, we&apos;ll send a reset link valid for 1 hour.</p>
      <form onSubmit={handleSubmit}>
        <NonFieldErrors errors={errors} detail={detail} />
        <div className="mb-3">
          <label className="form-label fw-semibold" htmlFor="id_reset_email">
            Email
          </label>
          <input
            id="id_reset_email"
            type="email"
            className={`form-control${errors.email ? " is-invalid" : ""}`}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <FieldErrors errors={errors} field="email" />
        </div>
        <button className="btn btn-primary w-100">Send reset link</button>
      </form>
    </AuthShell>
  );
}

export function PasswordResetDonePage() {
  return (
    <AuthShell>
      <div className="text-center">
        <i className="bi bi-envelope-paper display-5 text-primary" />
        <h1 className="h4 page-title mt-3">Check your email</h1>
        <p className="text-muted">If an account exists for that email address, a password reset link has been sent.</p>
        <Link to="/accounts/login/">Back to sign in</Link>
      </div>
    </AuthShell>
  );
}

export function PasswordResetConfirmPage() {
  const { uidb64, token } = useParams();
  const navigate = useNavigate();
  const [valid, setValid] = useState(null);
  const [form, setForm] = useState({ new_password1: "", new_password2: "" });
  const [errors, setErrors] = useState({});
  const [detail, setDetail] = useState("");

  useEffect(() => {
    apiFetch(`/accounts/password/reset/validate/${encodeURIComponent(uidb64)}/${encodeURIComponent(token)}/`)
      .then((res) => setValid(res.valid))
      .catch(() => setValid(false));
  }, [uidb64, token]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrors({});
    setDetail("");
    try {
      await apiFetch(`/accounts/password/reset/confirm/${encodeURIComponent(uidb64)}/${encodeURIComponent(token)}/`, {
        method: "POST",
        body: form,
      });
      navigate("/accounts/password/reset/complete/");
    } catch (err) {
      setErrors(err.errors || {});
      setDetail(err.message);
    }
  };

  if (valid === null) {
    return (
      <AuthShell>
        <div className="text-center text-muted">Validating reset link...</div>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      {valid ? (
        <>
          <h1 className="h4 page-title">Choose a new password</h1>
          <form onSubmit={handleSubmit}>
            <NonFieldErrors errors={errors} detail={detail} />
            <div className="mb-3">
              <label className="form-label fw-semibold" htmlFor="id_new_p1">
                New password
              </label>
              <input
                id="id_new_p1"
                type="password"
                className={`form-control${errors.new_password1 ? " is-invalid" : ""}`}
                value={form.new_password1}
                onChange={(e) => setForm({ ...form, new_password1: e.target.value })}
                required
              />
              <FieldErrors errors={errors} field="new_password1" />
            </div>
            <div className="mb-3">
              <label className="form-label fw-semibold" htmlFor="id_new_p2">
                Confirm password
              </label>
              <input
                id="id_new_p2"
                type="password"
                className={`form-control${errors.new_password2 ? " is-invalid" : ""}`}
                value={form.new_password2}
                onChange={(e) => setForm({ ...form, new_password2: e.target.value })}
                required
              />
              <FieldErrors errors={errors} field="new_password2" />
            </div>
            <button className="btn btn-primary w-100">Set password</button>
          </form>
        </>
      ) : (
        <>
          <h1 className="h4 page-title">Link invalid or expired</h1>
          <p>
            Please <Link to="/accounts/password/reset/">request a new reset link</Link>.
          </p>
        </>
      )}
    </AuthShell>
  );
}

export function PasswordResetCompletePage() {
  return (
    <AuthShell>
      <div className="text-center">
        <i className="bi bi-shield-check display-5 text-primary" />
        <h1 className="h4 page-title mt-3">Password updated</h1>
        <Link className="btn btn-primary" to="/accounts/login/">
          Sign in
        </Link>
      </div>
    </AuthShell>
  );
}

export function NotificationsPage() {
  const { refreshSession } = useApp();
  const [items, setItems] = useState([]);

  const load = () => {
    apiFetch("/accounts/notifications/")
      .then((res) => setItems(res.items))
      .catch(() => {});
  };

  useEffect(load, []);

  const markRead = async () => {
    await apiFetch("/accounts/notifications/read/", { method: "POST" });
    await refreshSession();
    load();
  };

  return (
    <>
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1 className="h3 page-title mb-0">Notifications</h1>
        <button type="button" className="btn btn-sm btn-outline-secondary" onClick={markRead}>
          Mark all as read
        </button>
      </div>
      <div className="list-group">
        {items.length > 0 ? (
          items.map((n) => (
            <div
              key={n.id}
              className={`list-group-item d-flex justify-content-between align-items-start${!n.is_read ? " bg-green-soft" : ""}`}
            >
              <div>{n.link ? <Link to={n.link}>{n.message}</Link> : n.message}</div>
              <small className="text-muted text-nowrap ms-3">{timeSince(n.created_at)}</small>
            </div>
          ))
        ) : (
          <div className="list-group-item text-muted">No notifications yet.</div>
        )}
      </div>
    </>
  );
}

export function DeleteAccountPage() {
  const { setUser, addFlash } = useApp();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState({});
  const [detail, setDetail] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!window.confirm("Permanently delete your account?")) return;
    setErrors({});
    setDetail("");
    try {
      const res = await apiFetch("/accounts/delete/", { method: "POST", body: { password } });
      setUser(null);
      addFlash("success", res.detail);
      navigate("/");
    } catch (err) {
      setErrors(err.errors || {});
      setDetail(err.data?.detail || "");
    }
  };

  return (
    <AuthShell>
      <h1 className="h4 page-title text-danger">Delete your account</h1>
      <p className="small">
        This permanently deletes your account, profile, uploaded CV, applications and assessment history. This cannot be
        undone. You may want to <a href="/api/accounts/export/">download your data</a> first.
      </p>
      <form onSubmit={handleSubmit}>
        <NonFieldErrors errors={errors} detail={detail} />
        <div className="mb-3">
          <label className="form-label fw-semibold" htmlFor="id_delete_pw">
            Password
          </label>
          <input
            id="id_delete_pw"
            type="password"
            autoComplete="current-password"
            className={`form-control${errors.password ? " is-invalid" : ""}`}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <div className="form-text">Enter your password to confirm permanent deletion.</div>
          <FieldErrors errors={errors} field="password" />
        </div>
        <button className="btn btn-danger w-100">Delete my account</button>
      </form>
    </AuthShell>
  );
}
