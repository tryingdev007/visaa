/* VISA WORLD — runtime configuration.
   Optional: add your Supabase project credentials to use the live database.
   When empty, the app uses the bundled, sourced open dataset (works offline).
   Never put a service_role key in browser code. */
window.VISA_WORLD_CONFIG = {
  supabaseUrl: "",
  supabaseAnonKey: "",
  datasetRemoteCsv: "https://raw.githubusercontent.com/visualpharm/visa-free-dataset/master/passport-index-tidy-iso2.csv",
  datasetPage: "https://github.com/visualpharm/visa-free-dataset"
};