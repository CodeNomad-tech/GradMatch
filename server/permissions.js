import { ORG_ROLES, PUBLISHER_ROLES, SEEKER_ROLES } from "./constants.js";

export function isSeeker(user) {
  return Boolean(user && SEEKER_ROLES.has(user.role));
}

export function isOrg(user) {
  return Boolean(user && ORG_ROLES.has(user.role));
}

export function isPublisher(user) {
  return Boolean(user && PUBLISHER_ROLES.has(user.role));
}

export function isPlatformAdmin(user) {
  return Boolean(user && (user.role === "admin" || user.is_superuser));
}

function hasActiveApplication(db, viewer, profile) {
  if (!viewer || !isPublisher(viewer)) return false;
  const org = db.prepare("SELECT id FROM organization_profiles WHERE user_id = ?").get(viewer.id);
  if (!org) return false;
  return Boolean(
    db
      .prepare(
        `SELECT 1 FROM applications a
         JOIN opportunities o ON o.id = a.opportunity_id
         WHERE a.applicant_id = ? AND o.organization_id = ? AND a.status != 'withdrawn'
         LIMIT 1`
      )
      .get(profile.user_id, org.id)
  );
}

export function canViewProfile(db, viewer, profile) {
  if (!viewer) return false;
  if (viewer.id === profile.user_id || isPlatformAdmin(viewer)) return true;
  if (!isPublisher(viewer)) return false;
  const org = db.prepare("SELECT id, is_verified FROM organization_profiles WHERE user_id = ?").get(viewer.id);
  if (!org || !org.is_verified) return false;
  if (profile.visibility === "employers") return true;
  if (profile.visibility === "applied") return hasActiveApplication(db, viewer, profile);
  return false;
}

export function canDownloadCv(db, viewer, profile) {
  if (!viewer || !profile.cv_file) return false;
  if (viewer.id === profile.user_id || isPlatformAdmin(viewer)) return true;
  if (!isPublisher(viewer)) return false;
  const org = db.prepare("SELECT id, is_verified FROM organization_profiles WHERE user_id = ?").get(viewer.id);
  if (!org || !org.is_verified) return false;
  if (!profile.share_cv_with_applied) return false;
  return Boolean(
    db
      .prepare(
        `SELECT 1 FROM applications a
         JOIN opportunities o ON o.id = a.opportunity_id
         WHERE a.applicant_id = ? AND o.organization_id = ? AND a.status != 'withdrawn' AND a.share_cv = 1
         LIMIT 1`
      )
      .get(profile.user_id, org.id)
  );
}
