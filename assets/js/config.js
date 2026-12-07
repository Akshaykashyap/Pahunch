/* PAHUNCH configuration.
   Leave both Supabase values empty to run in DEMO mode (data saved only in the visitor's browser).
   To go LIVE: create a free Supabase project, run supabase/schema.sql, then paste its
   Project URL and the "anon / public" key below (Project Settings → API). The anon key is safe to publish. */
window.PAHUNCH_CONFIG = {
  SUPABASE_URL: "",
  SUPABASE_ANON_KEY: "",
  // Social profile URLs — leave "" until the pages exist (the icon then shows a "coming soon" note).
  SOCIAL: { instagram: "", facebook: "", linkedin: "" },
  // App store links — leave "" until the app is published (the Download App button then shows "we're on our way").
  APP: { android: "", ios: "" },
  // Paste your real profile links to activate the footer social icons (leave "" until they exist).
  SOCIAL: { instagram: "", facebook: "", linkedin: "" },
  AREAS: ["Dharamshala", "McLeodganj", "Bhagsu", "Dari", "Sidhbari", "Other nearby area"]
};
