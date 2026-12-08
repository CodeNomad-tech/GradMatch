# Technical documentation

## Architecture
A server-rendered Django application (MVT pattern). Each scope module is a Django app with its own models, views, URLs and templates. All business rules run on the server; JavaScript is used only for progressive enhancement (charts, assessment timer, confirmations).

| Scope module | App / key files |
|---|---|
| 2.1 Registration & authentication | `accounts/` (`models.User`, `views.register/login_view/verify_email`, Django password reset) |
| 2.2 Profile & digital CV | `profiles/` (`GraduateProfile`, `Education`, `Experience`, `Certification`, `Achievement`, `GraduateSkill`; `digital_cv` view; private CV upload) |
| 2.3 Skills assessment | `assessments/` (`Assessment`, `Question`, `Choice`, `Attempt`) |
| 2.4 Intelligent job matching | `matching/engine.py`, `matching/services.py` |
| 2.5 Internships & apprenticeships | `opportunities/` (`Opportunity.kind`, `Application`, `ApplicationStatusHistory`) |
| 2.6 Employer recruitment dashboard | `opportunities/views.py` (manage, applicants, application_detail, candidates), `dashboard/views.home` |
| 2.7 Skills gap identification | `matching/engine.py` (`missing`, priority), `matching/views.skills_gap` |
| 2.8 Career & training recommendations | `training/`, `matching/services.recommend_trainings/recommend_career_paths` |
| 2.9 Employment tracking | `tracking/` (`EmploymentRecord`, `stats.employment_summary`) |
| 2.10 Administration | `dashboard/views.admin_*` + Django admin at `DJANGO_ADMIN_URL` for catalogue data |

## Roles
`student`, `graduate` (seekers) · `employer`, `provider` (publishers) · `institution` · `admin`. Access is enforced with the `role_required` decorators (`accounts/decorators.py`) and object-level checks (queries are always filtered by the owner, e.g. `get_object_or_404(Application, pk=pk, opportunity__organization=request.user.organization)`).

## Matching algorithm (`matching/engine.py`)
```
score = Σ(component_score × weight) / Σ(weights of components that apply) × 100 × required_skills_adjustment
```
| Component | Default weight | Rule |
|---|---|---|
| Academic qualification | 20 | Level ≥ minimum → 1.0; one level below → 0.5; else 0. If fields of study are specified: 0.6 × level + 0.4 × field relevance (exact 1.0, shared keyword 0.7, none 0). |
| Technical skills | 35 | Σ(importance × weight × credit) / Σ(importance × weight). Importance: required 2, preferred 1. Weight 1–3. Credit: assessment-verified 1.0; self-declared Beginner 0.6, Intermediate 0.8, Advanced 0.9, Expert 1.0. |
| Professional skills | 15 | As above, for professional/soft skills. |
| Work experience | 15 | min(1, years ÷ required years). |
| Certifications | 15 | Requested certifications held ÷ requested. |

Components with no requirement are skipped and the weights rescaled. **Required-skills adjustment:** the total is multiplied by `0.5 + 0.5 × coverage of required skill weight`, so missing core skills cannot be hidden by other factors.

**Gap prioritisation:** required & weight ≥ 2 → High; required & weight 1 or preferred & weight 3 → Medium; otherwise Low. Missing skills are sorted by priority, then weight.

**Training recommendation:** active trainings from verified providers are ranked by Σ priority points (High 3, Medium 2, Low 1) of the missing skills they cover.

**Career paths:** skills coverage of each path + 10 for a preferred sector + 15 if a career interest appears in the path text.

## Data model (main entities)
User 1–1 GraduateProfile 1–n {Education, Experience, Certification, Achievement, GraduateSkill→Skill}
User 1–1 OrganizationProfile 1–n Opportunity 1–n {OpportunitySkill→Skill, Application 1–n ApplicationStatusHistory}
Skill n–1 SkillCategory(kind) · Assessment→Skill 1–n Question 1–n Choice · Attempt(User, Assessment)
TrainingOpportunity n–n Skill · CareerPath n–n Skill (through CareerPathSkill) · EmploymentRecord(User)
AuditLog, Notification, CorrectionRequest, ContentReport.

## Management commands
- `seed_catalogue` — idempotent reference data (15 sectors, 50 skills, 10 assessments, 8 career paths, 17 trainings). Safe in production; it runs in `build.sh`.
- `seed_demo --password X` — fictional demo organisations, users, listings and applications.

## Configuration
Every environment-specific value comes from environment variables (see `.env.example`). Key settings: `DATABASE_URL`, `DJANGO_SECRET_KEY`, `DJANGO_DEBUG`, `DJANGO_ALLOWED_HOSTS`, `DJANGO_CSRF_TRUSTED_ORIGINS`, `SITE_URL`, `DJANGO_ADMIN_URL`, `EMAIL_*`, `PRIVATE_MEDIA_ROOT`, `TRUSTED_PROXY_COUNT`, `LOGIN_MAX_ATTEMPTS`, `LOGIN_LOCKOUT_SECONDS`.
