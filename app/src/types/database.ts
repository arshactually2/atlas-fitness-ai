import type { Json } from "./json";

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: { id: string; display_name: string | null; created_at: string; updated_at: string };
        Insert: { id: string; display_name?: string | null; created_at?: string; updated_at?: string };
        Update: { display_name?: string | null; updated_at?: string };
      };
      onboarding_profiles: {
        Row: {
          user_id: string;
          goal: string;
          height_cm: number;
          weight_kg: number;
          birth_year: number;
          activity_level: string;
          training_experience: string;
          diet_preferences: string | null;
          preferred_foods: string | null;
          supplements: string | null;
          calorie_target: number;
          protein_target: number;
          carbs_target: number;
          fat_target: number;
          completed_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["onboarding_profiles"]["Row"]> & { user_id: string };
        Update: Partial<Database["public"]["Tables"]["onboarding_profiles"]["Row"]>;
      };
      food_memories: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          aliases: string[];
          default_serving: string | null;
          calories: number;
          protein: number;
          carbs: number;
          fat: number;
          last_used_at: string;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["food_memories"]["Row"]> & { user_id: string; name: string };
        Update: Partial<Database["public"]["Tables"]["food_memories"]["Row"]>;
      };
      meal_logs: {
        Row: {
          id: string;
          user_id: string;
          log_date: string;
          source: "text" | "voice";
          raw_input: string;
          parsed_foods: Json;
          calories: number;
          protein: number;
          carbs: number;
          fat: number;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["meal_logs"]["Row"]> & {
          user_id: string;
          log_date: string;
          source: "text" | "voice";
          raw_input: string;
        };
        Update: Partial<Database["public"]["Tables"]["meal_logs"]["Row"]>;
      };
      workout_logs: {
        Row: {
          id: string;
          user_id: string;
          log_date: string;
          source: "text" | "voice";
          raw_input: string;
          parsed_exercises: Json;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["workout_logs"]["Row"]> & {
          user_id: string;
          log_date: string;
          source: "text" | "voice";
          raw_input: string;
        };
        Update: Partial<Database["public"]["Tables"]["workout_logs"]["Row"]>;
      };
      daily_summaries: {
        Row: {
          user_id: string;
          summary_date: string;
          calories: number;
          protein: number;
          carbs: number;
          fat: number;
          workout_count: number;
          ai_feedback: string;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["daily_summaries"]["Row"]> & {
          user_id: string;
          summary_date: string;
        };
        Update: Partial<Database["public"]["Tables"]["daily_summaries"]["Row"]>;
      };
    };
  };
};
