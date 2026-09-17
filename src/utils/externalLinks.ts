// Account creation and password recovery now live in the main Doctor Ortho
// product (a sibling frontend, same Firebase project/backend) instead of
// this module — these were never implemented here. `VITE_APP_ENV` mirrors
// the flag that repo already uses to distinguish its own production
// deployment; it must be set to 'production' in this project's own Vercel
// production environment variables (unset here locally and on staging,
// which correctly falls through to the staging URL).
const DOCTOR_ORTHO_PRODUCTION_URL = 'https://doctor-ortho.vercel.app'
const DOCTOR_ORTHO_STAGING_URL =
  'https://doctor-ortho-git-staging-tallesvs-projects.vercel.app'

function getDoctorOrthoBaseUrl(): string {
  return import.meta.env.VITE_APP_ENV === 'production'
    ? DOCTOR_ORTHO_PRODUCTION_URL
    : DOCTOR_ORTHO_STAGING_URL
}

export function getDoctorOrthoSignUpUrl(): string {
  return `${getDoctorOrthoBaseUrl()}/sign-up`
}

export function getDoctorOrthoForgotPasswordUrl(): string {
  return `${getDoctorOrthoBaseUrl()}/forgot-password`
}
