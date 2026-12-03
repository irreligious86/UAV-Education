/*
 * Multi-user backend switch (docs/MULTIUSER-PLAN.md, section 8 "Going live").
 * enabled: false  → the site works exactly as before (progress only in this browser).
 * enabled: true   → accounts, server progress, admin page. Put the Supabase Project URL and the
 *                   *anon* public key here. Never the service_role key: it bypasses all access rules.
 */
window.UAV_BACKEND = window.UAV_BACKEND || {
  enabled: true,
  url: "https://learn.voron-cloud.uk",   // self-hosted Supabase core on Alex's VPS (docs/DEPLOY-VPS.md)
  // public anon key: safe to publish, every table is protected by row level security
  anonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImlzcyI6InVhdi1lZHVjYXRpb24iLCJpYXQiOjE3OTYzMjUxNjQsImV4cCI6MjExMTY4NTE2NH0.gleTS-zOuax2jB63tS40dw6oFEXsUEqie1dM_vxVx4k",
  signupOpen: false   // true once SMTP works (tools/vps/backend/set-smtp.sh); until then the sign-up form is hidden
};
