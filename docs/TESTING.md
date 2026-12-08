# System testing and evaluation

## Automated tests
Run with `python manage.py test`. **46 tests, all passing.**

| Suite | What is verified |
|---|---|
| `matching/tests.py` (10) | The scope's worked example (Java/Python/SQL vs JavaScript/React/Node.js/SQL → JavaScript, React, Node.js flagged missing); 100% for a full match; verified skills beat self-declared; required gaps ranked High before preferred; unspecified factors skipped; qualification below minimum lowers the score; experience and certifications raise it; field-of-study relevance; required-skills adjustment; explanations generated |
| `accounts/tests.py` (14) | Consent required; weak passwords rejected; Argon2 hashing; email lowercased; register → verify → login flow; forged verification token rejected; organisation name required; no self-registration as admin; brute-force lockout (429); login open-redirect blocked; logout POST-only; password reset doesn't reveal accounts; CSP/X-Frame/nosniff headers; consent middleware; data export and account deletion |
| `profiles/tests.py` (10) | Valid PDF stored in private storage; fake PDF, wrong extension and PDF-with-JavaScript rejected; CV access matrix (not applied → 403, applied → 200, other employer → 403, anonymous → login); CV opt-out respected; profile visibility (applied / employers / private); unverified employer blocked; IDOR on another user's education (404); XSS escaped |
| `assessments/tests.py` (4) | Pass verifies the skill and sets its level; retake cooldown; choices from another question not accepted; correct answers never sent to the browser; other users can't open an attempt |
| `opportunities/tests.py` (5) | Apply → employer notified → no duplicates → status "hired" → applicant notified → employment record created; another employer can't access applications or edit listings; unverified organisation's listings hidden; closed listings reject applications; seekers can't post jobs |
| `dashboard/tests.py` (3) | Admin pages restricted; organisation verification and open-redirect guard; CSV formula injection neutralised |

## Integration and deployment testing performed
- Every page crawled as anonymous, graduate, student, employer, unverified employer, institution and admin: all return 200, and the access-control negatives return 403/404.
- Production mode (`DEBUG=False`, Gunicorn, WhiteNoise): static files served with hashed names; 404 page; bad Host header → 400; POST without CSRF token → 403; the private media folder is not reachable.
- Headless-browser run through the real login form for each role, with no JavaScript or CSP console errors, plus desktop (1366 px) and mobile (390 px) layouts checked.
- `manage.py check --deploy` passes.

## Suggested user-acceptance test script (for evaluation)
1. Register as a graduate, open the verification link (printed in the console locally), sign in.
2. Add a qualification, 3+ skills, education and experience; upload a PDF CV; view the digital CV and print to PDF.
3. Take the Python assessment; confirm the skill shows as verified.
4. Open **My matches** and a listing; check the score breakdown, reasons and missing skills.
5. Open **Skills gap** for that listing; confirm prioritised missing skills and recommended training.
6. Apply. Sign in as the employer, filter applicants, open the application, download the CV, change status to *Shortlisted*.
7. Back as the graduate: confirm the notification and status timeline; set privacy to *Private* and confirm the employer can no longer open the profile.
8. As admin: verify a pending organisation, handle a report, resolve a correction request, view system reports, export CSV.
