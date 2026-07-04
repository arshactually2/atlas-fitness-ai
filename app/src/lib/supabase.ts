import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import { env, hasSupabaseConfig } from "./env";

export const supabase = createClient(
  hasSupabaseConfig ? env.supabaseUrl : "http://127.0.0.1:54321",
  hasSupabaseConfig ? env.supabaseAnonKey : "demo-anon-key",
  {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false
  }
  }
);
