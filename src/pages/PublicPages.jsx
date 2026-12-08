import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch } from "../api/client";
import { FlashMessages } from "../components/Layout";
import OpportunityCard from "../components/OpportunityCard";
import ScoreRing from "../components/ScoreRing";

export function LandingPage() {
  const [data, setData] = useState({ featured: [], stats: { opportunities: 0, employers: 0, graduates: 0, trainings: 0 } });

  useEffect(() => {
    apiFetch("/public/landing/").then(setData).catch(() => {});
  }, []);

  return (
    <>
      <section className="hero py-5">
        <div className="container py-lg-4">
          <FlashMessages />
          <div className="row align-items-center g-5">
            <div className="col-lg-7">
              <span className="badge bg-copper-soft text-copper mb-3">Built for Zambia&apos;s graduates &amp; employers</span>
              <h1 className="display-5 mb-3">
                Match your qualifications to real opportunities — and close the skills gap.
              </h1>
              <p className="lead mb-4">
                GradMatch Zambia compares your degree, skills and experience with what employers actually need, shows
                you exactly what&apos;s missing, and points you to training that fills the gap.
              </p>
              <div className="d-flex flex-wrap gap-2">
                <Link to="/accounts/register/?role=graduate" className="btn btn-copper btn-lg px-4">
                  I&apos;m a student / graduate
                </Link>
                <Link to="/accounts/register/?role=employer" className="btn btn-outline-light btn-lg px-4">
                  I&apos;m hiring
                </Link>
              </div>
            </div>
            <div className="col-lg-5">
              <div className="hero-card p-4">
                <div className="small text-uppercase opacity-75 mb-2">Example match</div>
                <div className="d-flex align-items-center gap-3 mb-3">
                  <ScoreRing score={36} css="warning" darkText />
                  <div>
                    <div className="fw-semibold">Junior Full-Stack Developer</div>
                    <div className="small opacity-75">Lusaka · Job</div>
                  </div>
                </div>
                <div className="small mb-1 opacity-75">You have</div>
                <div className="mb-2">
                  <span className="skill-chip have">SQL</span>
                  <span className="skill-chip have">Java</span>
                  <span className="skill-chip have">Python</span>
                </div>
                <div className="small mb-1 opacity-75">Missing (high priority)</div>
                <div>
                  <span className="skill-chip miss">JavaScript</span>
                  <span className="skill-chip miss">React</span>
                  <span className="skill-chip miss">Node.js</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="container py-5">
        <div className="row g-3 mb-5 text-center">
          <div className="col-6 col-md-3">
            <div className="card stat card-body">
              <div className="stat-value">{data.stats.opportunities}</div>
              <div className="stat-label">Open opportunities</div>
            </div>
          </div>
          <div className="col-6 col-md-3">
            <div className="card stat copper card-body">
              <div className="stat-value">{data.stats.employers}</div>
              <div className="stat-label">Verified employers</div>
            </div>
          </div>
          <div className="col-6 col-md-3">
            <div className="card stat red card-body">
              <div className="stat-value">{data.stats.graduates}</div>
              <div className="stat-label">Students &amp; graduates</div>
            </div>
          </div>
          <div className="col-6 col-md-3">
            <div className="card stat ink card-body">
              <div className="stat-value">{data.stats.trainings}</div>
              <div className="stat-label">Training programmes</div>
            </div>
          </div>
        </div>

        <h2 className="h3 page-title text-center mb-4">How it works</h2>
        <div className="row g-4 mb-5">
          <div className="col-md-3">
            <span className="step-num">1</span>
            <h3 className="h6 fw-semibold mt-2">Build your digital CV</h3>
            <p className="small text-muted">Qualifications, skills, experience and certifications — in one profile you control.</p>
          </div>
          <div className="col-md-3">
            <span className="step-num">2</span>
            <h3 className="h6 fw-semibold mt-2">Verify your skills</h3>
            <p className="small text-muted">Short multiple-choice assessments turn claimed skills into verified competencies.</p>
          </div>
          <div className="col-md-3">
            <span className="step-num">3</span>
            <h3 className="h6 fw-semibold mt-2">Get matched</h3>
            <p className="small text-muted">A transparent weighted algorithm scores every job, internship and apprenticeship against your profile.</p>
          </div>
          <div className="col-md-3">
            <span className="step-num">4</span>
            <h3 className="h6 fw-semibold mt-2">Close the gap</h3>
            <p className="small text-muted">See missing skills in priority order and the courses that teach them.</p>
          </div>
        </div>

        {data.featured.length > 0 && (
          <>
            <div className="d-flex justify-content-between align-items-end mb-3">
              <h2 className="h4 page-title mb-0">Latest opportunities</h2>
              <Link to="/opportunities/">View all →</Link>
            </div>
            <div className="row g-3">
              {data.featured.map((o) => (
                <div key={o.id} className="col-md-6 col-lg-4">
                  <OpportunityCard opp={o} />
                </div>
              ))}
            </div>
          </>
        )}

        <div className="row g-4 mt-4">
          <div className="col-md-6">
            <div className="card h-100 bg-green-soft border-0">
              <div className="card-body p-4">
                <h3 className="h5 fw-semibold">For employers &amp; placement providers</h3>
                <p className="small">
                  Post vacancies, internships and apprenticeships with the exact skills you need. Applicants arrive
                  ranked by match, with verified skills highlighted.
                </p>
                <Link to="/accounts/register/?role=employer" className="btn btn-primary btn-sm">
                  Start recruiting
                </Link>
              </div>
            </div>
          </div>
          <div className="col-md-6">
            <div className="card h-100 bg-copper-soft border-0">
              <div className="card-body p-4">
                <h3 className="h5 fw-semibold">For training institutions</h3>
                <p className="small">
                  List courses and certifications. GradMatch recommends them to graduates whose skills gaps they close.
                </p>
                <Link to="/accounts/register/?role=institution" className="btn btn-copper btn-sm">
                  List your programmes
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

export function PrivacyPage() {
  return (
    <div className="row justify-content-center">
      <div className="col-lg-9">
        <div className="card">
          <div className="card-body p-4 p-md-5">
            <h1 className="h3 page-title">Privacy notice</h1>
            <p className="text-muted small">
              This notice explains how GradMatch Zambia handles personal information. It is written with the Zambian Data
              Protection Act No. 3 of 2021 in mind, but it is an academic prototype notice and not a substitute for a
              formal legal compliance assessment.
            </p>
            <h2 className="h5 mt-4">What we collect</h2>
            <p>
              Only what the platform needs to work: your name, email, optional phone number, role; for students and
              graduates, the education, skills, experience, certifications, career interests and CV you choose to add;
              for organisations, organisation details; and records of applications, assessments and employment updates. We
              do not collect national registration numbers, biometric data or payment information.
            </p>
            <h2 className="h5 mt-4">Why we use it</h2>
            <ul>
              <li>To match graduates with opportunities and calculate compatibility scores.</li>
              <li>To identify skills gaps and recommend training.</li>
              <li>To let employers you apply to (or, if you allow it, verified employers) review your profile.</li>
              <li>To produce anonymised graduate-employment statistics.</li>
              <li>To keep the platform secure (sign-in records and an audit log).</li>
            </ul>
            <h2 className="h5 mt-4">Your consent and control</h2>
            <p>
              We process your information on the basis of the consent you give at registration. You control your profile
              visibility (private, only employers you apply to, or all verified employers) and whether employers may
              download your CV. You can download your data, request corrections and delete your account at any time from
              Account settings.
            </p>
            <h2 className="h5 mt-4">Who can see what</h2>
            <p>
              Uploaded CVs are stored outside the public web folder and are only delivered after a permission check.
              Employers must be verified by an administrator before they can see any graduate data, and each profile view
              and CV download is logged. Administrators access data only to run and secure the platform.
            </p>
            <h2 className="h5 mt-4">Security</h2>
            <p>
              Passwords are hashed with Argon2; connections are encrypted with HTTPS; sessions expire after inactivity;
              inputs are validated on the server; and repeated failed sign-ins are temporarily blocked.
            </p>
            <h2 className="h5 mt-4">Retention</h2>
            <p>
              We keep your data while your account is active. Deleting your account permanently removes your profile, CV,
              applications and assessment history.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function TermsPage() {
  return (
    <div className="row justify-content-center">
      <div className="col-lg-9">
        <div className="card">
          <div className="card-body p-4 p-md-5">
            <h1 className="h3 page-title">Terms of use</h1>
            <ol className="mt-3">
              <li className="mb-2">
                GradMatch Zambia recommends opportunities and training. It does not employ or place graduates, and it
                cannot guarantee employment.
              </li>
              <li className="mb-2">
                The platform does not process salaries, recruitment fees or any other payments. Employers must never ask
                applicants to pay to apply — please report any listing that does.
              </li>
              <li className="mb-2">
                Users are responsible for the accuracy of the information they provide. Academic qualifications are
                self-reported and are not automatically verified with institutions.
              </li>
              <li className="mb-2">
                Organisations are verified by administrators based on the details provided; the platform does not conduct
                background investigations.
              </li>
              <li className="mb-2">
                Do not post false, discriminatory or misleading content, attempt to access other users&apos; data, or
                interfere with the platform&apos;s security. Accounts that do may be suspended.
              </li>
              <li className="mb-2">Skills assessments must be completed by the account holder without assistance.</li>
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}
