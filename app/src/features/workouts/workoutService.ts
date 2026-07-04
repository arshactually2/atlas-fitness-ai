import { supabase } from "../../lib/supabase";
import { todayISODate } from "../../lib/dates";
import type { ParsedWorkout } from "../../types/domain";

export async function parseWorkout(input: string): Promise<ParsedWorkout> {
  const { data, error } = await supabase.functions.invoke<ParsedWorkout>("parse-workout", {
    body: { input }
  });

  if (error) throw error;
  if (!data) throw new Error("Workout parser returned no data.");
  return data;
}

export async function saveWorkoutLog(
  userId: string,
  input: string,
  parsed: ParsedWorkout,
  source: "text" | "voice"
) {
  const { error } = await supabase.from("workout_logs").insert({
    user_id: userId,
    log_date: todayISODate(),
    source,
    raw_input: input,
    parsed_exercises: parsed.exercises
  });

  if (error) throw error;
}
