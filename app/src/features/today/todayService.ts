import { supabase } from "../../lib/supabase";
import { todayISODate } from "../../lib/dates";

export async function fetchToday(userId: string) {
  const date = todayISODate();
  const [profile, meals, workouts, summary] = await Promise.all([
    supabase.from("onboarding_profiles").select("*").eq("user_id", userId).single(),
    supabase.from("meal_logs").select("*").eq("user_id", userId).eq("log_date", date).order("created_at"),
    supabase.from("workout_logs").select("*").eq("user_id", userId).eq("log_date", date).order("created_at"),
    supabase.from("daily_summaries").select("*").eq("user_id", userId).eq("summary_date", date).maybeSingle()
  ]);

  if (profile.error) throw profile.error;
  if (meals.error) throw meals.error;
  if (workouts.error) throw workouts.error;
  if (summary.error) throw summary.error;

  const mealRows = meals.data ?? [];
  const totals = mealRows.reduce(
    (acc, meal) => ({
      calories: acc.calories + Number(meal.calories),
      protein: acc.protein + Number(meal.protein),
      carbs: acc.carbs + Number(meal.carbs),
      fat: acc.fat + Number(meal.fat)
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 }
  );

  return {
    date,
    profile: profile.data,
    meals: mealRows,
    workouts: workouts.data ?? [],
    summary: summary.data,
    totals
  };
}

export async function generateDailySummary() {
  const { data, error } = await supabase.functions.invoke("generate-daily-summary", {
    body: { date: todayISODate() }
  });
  if (error) throw error;
  return data;
}
