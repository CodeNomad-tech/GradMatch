# Security and privacy implementation (Scope §4)

## 4.1 Authentication security
- **Password hashing:** Argon2id (`PASSWORD_HASHERS`), with PBKDF2 fallback for legacy hashes.
- **Password policy:** minimum 10 characters, not common, not numeric-only, not similar to the user's details, must mix letters, numbers and a symbol (`accounts/validators.py`).
- **Email verification:** signed, time-limited (48 h) tokens (`django.core.signing`); sign-in is blocked until the email is verified.
- **Password reset:** Django's one-time token (1 h expiry). The response is identical whether or not the account exists, and requests are rate-limited per IP.
- **Brute-force protection:** 5 failed attempts per email (15 per IP) → 15-minute lockout (HTTP 429), all logged.
- **Sessions:** HttpOnly + SameSite=Lax cookies, `Secure` in production, 2-hour sliding expiry, session key rotated at sign-in (prevents session fixation). Logout only accepts POST (CSRF-protected).

## 4.2 Authorisation and access control
- Role-based decorators on every protected view; admin pages require the admin role.
- Object-level checks: every query for owned data is filtered by the current user or organisation, so guessing IDs returns 404 (no IDOR).
- Employers can only see graduate data after an administrator verifies their organisation.
- Users cannot self-register as administrators.
- The Django admin lives at a configurable, non-default path (`DJANGO_ADMIN_URL`).

## 4.3 Data protection
- **SQL injection:** Django ORM only, with parameterised queries throughout and no raw SQL.
- **XSS:** template auto-escaping (no `|safe` on user content); a strict **Content-Security-Policy** (`script-src 'self'`, no inline scripts or styles) blocks injected scripts even if one slipped through. Bootstrap, icons and Chart.js are self-hosted, so no third-party script origins are needed.
- **CSRF:** Django CSRF middleware on all POST forms.
- **Clickjacking:** `X-Frame-Options: DENY` + CSP `frame-ancestors 'none'`.
- **Other headers:** HSTS (1 year), `X-Content-Type-Options: nosniff`, strict Referrer-Policy, Cross-Origin-Opener/Resource-Policy, Permissions-Policy. `Cache-Control: no-store` on authenticated pages.
- **Secure file upload:** PDF only, max 5 MB, extension + `%PDF-` magic-byte check, PDFs containing JavaScript/auto-actions/embedded files rejected, random UUID filenames.
- **Restricted documents:** CVs are stored in `PRIVATE_MEDIA_ROOT`, outside any web-served folder, with **no public URL**. They are streamed only through `cv_download`, which checks permission (owner, admin, or a verified employer the graduate applied to with CV sharing allowed) and logs each download.
- **Input validation:** Django forms validate all input server-side (dates, ranges, URLs limited to http/https, choice fields), and assessment answers are only accepted if the choice belongs to that question.
- **Open-redirect protection:** `next`/`back` parameters are validated with `url_has_allowed_host_and_scheme`.
- **CSV-injection protection** in admin exports.
- **HTTPS:** `SECURE_SSL_REDIRECT`, secure cookies and HSTS when `DEBUG=False`; `SECURE_PROXY_SSL_HEADER` is set for reverse proxies.
- **Host-header protection:** `ALLOWED_HOSTS`.
- **Secrets:** loaded only from environment variables, and the app refuses to start without `DJANGO_SECRET_KEY` in production.

## 4.4 Privacy protection
- **Consent:** a required checkbox at registration (timestamp stored); `ConsentRequiredMiddleware` stops any account without consent from using the platform.
- **Visibility control:** private / only employers I apply to / all verified employers, plus a separate CV-sharing switch per application.
- **No public access to sensitive documents** (see above).
- **Correction requests** go to administrators, and users are notified of the outcome.
- **Data minimisation:** no NRC, date of birth, gender, photos or payment data are collected.
- **Data subject rights:** JSON export of all personal data; self-service permanent account deletion (CV file removed too).
- **Audit log:** sign-ins (successful, failed, locked), profile views and CV downloads by employers, denied access attempts, admin actions.

> Written with the Zambian Data Protection Act No. 3 of 2021 in mind; as the scope notes, this is not a formal legal compliance assessment.

## Verification
`python manage.py check --deploy` reports no issues (HSTS preload is intentionally opt-in), and `python manage.py test` includes security tests: lockout, Argon2, forged tokens, open redirects, XSS escaping, upload rejection, CV/profile access rules, IDOR, CSV injection and CSP headers.
