/* PAHUNCH configuration.
   Leave both Supabase values empty to run in DEMO mode (data saved only in the visitor's browser).
   To go LIVE: create a free Supabase project, run supabase/schema.sql, then paste its
   Project URL and the "anon / public" key below (Project Settings → API). The anon key is safe to publish. */
window.PAHUNCH_CONFIG = {
  SUPABASE_URL: "https://supabase.com",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Indub2pwZnlodmRrdmVkaG9ybXpkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY2MTk5MjIsImV4cCI6MjExMjE5NTkyMn0.z-LJDzdGFlT_bJxuTKxXVIdo4bh2bmIhprnCbVGChrg",
  AREAS: ["Dharamshala", "McLeodganj", "Bhagsu", "Dari", "Sidhbari", "Other nearby area"]
};
