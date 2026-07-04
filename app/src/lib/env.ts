export const env = {
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? "",
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "",
  openAIKey: process.env.EXPO_PUBLIC_OPENAI_API_KEY ?? "",
  exerciseDBBaseUrl: process.env.EXPO_PUBLIC_EXERCISEDB_BASE_URL ?? "https://exercisedb.p.rapidapi.com",
  exerciseDBApiKey: process.env.EXPO_PUBLIC_EXERCISEDB_API_KEY ?? ""
};

export const hasSupabaseConfig = Boolean(env.supabaseUrl && env.supabaseAnonKey);
export const hasOpenAIConfig = Boolean(env.openAIKey);
export const hasExerciseDBConfig = Boolean(env.exerciseDBBaseUrl);
