import { BrowserRouter, Route, Routes } from "react-router-dom";
import { PageShell } from "./components/Layout";
import ProtectedRoute from "./components/ProtectedRoute";
import { AppProvider } from "./context/AppContext";
import {
  AdminActivityPage,
  AdminCataloguePage,
  AdminCorrectionsPage,
  AdminEmploymentPage,
  AdminOpportunitiesPage,
  AdminOrgsPage,
  AdminOverviewPage,
  AdminReportsPage,
  AdminSystemReportsPage,
  AdminUsersPage,
} from "./pages/AdminPages";
import {
  AssessmentHistoryPage,
  AssessmentListPage,
  AssessmentResultPage,
  AssessmentTakePage,
} from "./pages/AssessmentPages";
import {
  AccountSettingsPage,
  ConsentPage,
  DeleteAccountPage,
  LoginPage,
  NotificationsPage,
  PasswordChangePage,
  PasswordResetCompletePage,
  PasswordResetConfirmPage,
  PasswordResetDonePage,
  PasswordResetPage,
  RegisterPage,
  ResendVerificationPage,
  VerifyEmailPage,
} from "./pages/AuthPages";
import DashboardPage from "./pages/DashboardPage";
import { NotFoundPage } from "./pages/ErrorPages";
import { CareerPathsPage, HowItWorksPage, RecommendationsPage, SkillsGapPage } from "./pages/MatchingPages";
import {
  ApplicantsPage,
  ApplicationDetailPage,
  CandidatesPage,
  ManageOpportunitiesPage,
  ManageOpportunityEditPage,
  MyApplicationsPage,
  OpportunityDetailPage,
  OpportunityListPage,
} from "./pages/OpportunityPages";
import {
  CorrectionsPage,
  DigitalCvPage,
  EditProfilePage,
  GraduateDetailPage,
  MyProfilePage,
  OrgDetailPage,
  OrgEditPage,
  ProfileItemFormPage,
  ProfilePrivacyPage,
} from "./pages/ProfilePages";
import { LandingPage, PrivacyPage, TermsPage } from "./pages/PublicPages";
import {
  CareerPathDetailPage,
  TrackingEditPage,
  TrackingListPage,
  TrainingDetailPage,
  TrainingEditPage,
  TrainingListPage,
  TrainingManagePage,
} from "./pages/TrainingTrackingPages";

const SEEKER = ["student", "graduate"];
const PUBLISHER = ["employer", "provider"];
const ORG = ["employer", "provider", "institution"];
const INSTITUTION_OR_ADMIN = ["institution", "admin"];
const ADMIN = ["admin"];

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Routes>
          <Route
            path="/"
            element={
              <PageShell full>
                <LandingPage />
              </PageShell>
            }
          />
          <Route element={<PageShell />}>
            {/* Public */}
            <Route path="/privacy/" element={<PrivacyPage />} />
            <Route path="/terms/" element={<TermsPage />} />
            <Route path="/matching/how-it-works/" element={<HowItWorksPage />} />

            {/* Accounts & Auth */}
            <Route path="/accounts/register/" element={<RegisterPage />} />
            <Route path="/accounts/verify/:token/" element={<VerifyEmailPage />} />
            <Route path="/accounts/verify-resend/" element={<ResendVerificationPage />} />
            <Route path="/accounts/login/" element={<LoginPage />} />
            <Route path="/accounts/password/reset/" element={<PasswordResetPage />} />
            <Route path="/accounts/password/reset/sent/" element={<PasswordResetDonePage />} />
            <Route path="/accounts/password/reset/:uidb64/:token/" element={<PasswordResetConfirmPage />} />
            <Route path="/accounts/password/reset/complete/" element={<PasswordResetCompletePage />} />

            <Route path="/accounts/consent/" element={<ProtectedRoute><ConsentPage /></ProtectedRoute>} />
            <Route path="/accounts/settings/" element={<ProtectedRoute><AccountSettingsPage /></ProtectedRoute>} />
            <Route path="/accounts/password/change/" element={<ProtectedRoute><PasswordChangePage /></ProtectedRoute>} />
            <Route path="/accounts/notifications/" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />
            <Route path="/accounts/delete/" element={<ProtectedRoute><DeleteAccountPage /></ProtectedRoute>} />

            {/* Dashboard */}
            <Route path="/dashboard/" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />

            {/* Profiles */}
            <Route path="/profile/" element={<ProtectedRoute roles={SEEKER}><MyProfilePage /></ProtectedRoute>} />
            <Route path="/profile/edit/" element={<ProtectedRoute roles={SEEKER}><EditProfilePage /></ProtectedRoute>} />
            <Route path="/profile/privacy/" element={<ProtectedRoute roles={SEEKER}><ProfilePrivacyPage /></ProtectedRoute>} />
            <Route path="/profile/item/:kind/add/" element={<ProtectedRoute roles={SEEKER}><ProfileItemFormPage /></ProtectedRoute>} />
            <Route path="/profile/item/:kind/:pk/edit/" element={<ProtectedRoute roles={SEEKER}><ProfileItemFormPage /></ProtectedRoute>} />
            <Route path="/profile/cv/digital/" element={<ProtectedRoute roles={SEEKER}><DigitalCvPage /></ProtectedRoute>} />
            <Route path="/profile/cv/digital/:profileId/" element={<ProtectedRoute><DigitalCvPage /></ProtectedRoute>} />
            <Route path="/profile/graduate/:profileId/" element={<ProtectedRoute><GraduateDetailPage /></ProtectedRoute>} />
            <Route path="/profile/organisation/" element={<ProtectedRoute roles={ORG}><OrgEditPage /></ProtectedRoute>} />
            <Route path="/profile/organisation/:pk/" element={<OrgDetailPage />} />
            <Route path="/profile/corrections/" element={<ProtectedRoute><CorrectionsPage /></ProtectedRoute>} />

            {/* Assessments */}
            <Route path="/assessments/" element={<ProtectedRoute roles={SEEKER}><AssessmentListPage /></ProtectedRoute>} />
            <Route path="/assessments/history/" element={<ProtectedRoute roles={SEEKER}><AssessmentHistoryPage /></ProtectedRoute>} />
            <Route path="/assessments/attempt/:pk/" element={<ProtectedRoute roles={SEEKER}><AssessmentTakePage /></ProtectedRoute>} />
            <Route path="/assessments/attempt/:pk/result/" element={<ProtectedRoute roles={SEEKER}><AssessmentResultPage /></ProtectedRoute>} />

            {/* Opportunities & Recruitment */}
            <Route path="/opportunities/" element={<OpportunityListPage />} />
            <Route path="/opportunities/my-applications/" element={<ProtectedRoute roles={SEEKER}><MyApplicationsPage /></ProtectedRoute>} />
            <Route path="/opportunities/manage/" element={<ProtectedRoute roles={PUBLISHER}><ManageOpportunitiesPage /></ProtectedRoute>} />
            <Route path="/opportunities/manage/new/" element={<ProtectedRoute roles={PUBLISHER}><ManageOpportunityEditPage /></ProtectedRoute>} />
            <Route path="/opportunities/manage/:pk/edit/" element={<ProtectedRoute roles={PUBLISHER}><ManageOpportunityEditPage /></ProtectedRoute>} />
            <Route path="/opportunities/manage/:pk/applicants/" element={<ProtectedRoute roles={PUBLISHER}><ApplicantsPage /></ProtectedRoute>} />
            <Route path="/opportunities/manage/application/:pk/" element={<ProtectedRoute roles={PUBLISHER}><ApplicationDetailPage /></ProtectedRoute>} />
            <Route path="/opportunities/candidates/" element={<ProtectedRoute roles={PUBLISHER}><CandidatesPage /></ProtectedRoute>} />
            <Route path="/opportunities/:pk/" element={<OpportunityDetailPage />} />

            {/* Matching */}
            <Route path="/matching/" element={<ProtectedRoute roles={SEEKER}><RecommendationsPage /></ProtectedRoute>} />
            <Route path="/matching/skills-gap/" element={<ProtectedRoute roles={SEEKER}><SkillsGapPage /></ProtectedRoute>} />
            <Route path="/matching/career-paths/" element={<ProtectedRoute roles={SEEKER}><CareerPathsPage /></ProtectedRoute>} />

            {/* Training */}
            <Route path="/training/" element={<TrainingListPage />} />
            <Route path="/training/career-path/:pk/" element={<CareerPathDetailPage />} />
            <Route path="/training/manage/" element={<ProtectedRoute roles={INSTITUTION_OR_ADMIN}><TrainingManagePage /></ProtectedRoute>} />
            <Route path="/training/manage/new/" element={<ProtectedRoute roles={INSTITUTION_OR_ADMIN}><TrainingEditPage /></ProtectedRoute>} />
            <Route path="/training/manage/:pk/edit/" element={<ProtectedRoute roles={INSTITUTION_OR_ADMIN}><TrainingEditPage /></ProtectedRoute>} />
            <Route path="/training/:pk/" element={<TrainingDetailPage />} />

            {/* Tracking */}
            <Route path="/tracking/" element={<ProtectedRoute roles={SEEKER}><TrackingListPage /></ProtectedRoute>} />
            <Route path="/tracking/add/" element={<ProtectedRoute roles={SEEKER}><TrackingEditPage /></ProtectedRoute>} />
            <Route path="/tracking/:pk/edit/" element={<ProtectedRoute roles={SEEKER}><TrackingEditPage /></ProtectedRoute>} />

            {/* Administration */}
            <Route path="/dashboard/admin/" element={<ProtectedRoute roles={ADMIN}><AdminOverviewPage /></ProtectedRoute>} />
            <Route path="/dashboard/admin/users/" element={<ProtectedRoute roles={ADMIN}><AdminUsersPage /></ProtectedRoute>} />
            <Route path="/dashboard/admin/organisations/" element={<ProtectedRoute roles={ADMIN}><AdminOrgsPage /></ProtectedRoute>} />
            <Route path="/dashboard/admin/opportunities/" element={<ProtectedRoute roles={ADMIN}><AdminOpportunitiesPage /></ProtectedRoute>} />
            <Route path="/dashboard/admin/reports/" element={<ProtectedRoute roles={ADMIN}><AdminReportsPage /></ProtectedRoute>} />
            <Route path="/dashboard/admin/corrections/" element={<ProtectedRoute roles={ADMIN}><AdminCorrectionsPage /></ProtectedRoute>} />
            <Route path="/dashboard/admin/activity/" element={<ProtectedRoute roles={ADMIN}><AdminActivityPage /></ProtectedRoute>} />
            <Route path="/dashboard/admin/employment/" element={<ProtectedRoute roles={ADMIN}><AdminEmploymentPage /></ProtectedRoute>} />
            <Route path="/dashboard/admin/system-reports/" element={<ProtectedRoute roles={ADMIN}><AdminSystemReportsPage /></ProtectedRoute>} />
            <Route path="/dashboard/admin/catalogue/" element={<ProtectedRoute roles={ADMIN}><AdminCataloguePage /></ProtectedRoute>} />

            {/* Fallback */}
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AppProvider>
  );
}
