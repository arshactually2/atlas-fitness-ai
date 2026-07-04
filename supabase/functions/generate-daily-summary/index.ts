import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { openAIJson } from "../_shared/openai.ts";

type SummaryResponse = { ai_feedback: string };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const client = createClient(supabaseUrl, serviceRoleKey, {
      global: { headers: { Authorization: authHeader } }
    });

    const { data: userData, error: userError } = await client.auth.getUser();
    if (userError || !userData.user) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    const { date } = await req.json();
    const summaryDate = typeof date === "string" ? date : new Date().toISOString().slice(0, 10);
    const userId = userData.user.id;

    const [profile, meals, workouts] = await Promise.all([
      client.from("onboarding_profiles").select("*").eq("user_id", userId).single(),
      client.from("meal_logs").select("*").eq("user_id", userId).eq("log_date", summaryDate),
      client.from("workout_logs").select("*").eq("user_id", userId).eq("log_date", summaryDate)
    ]);

    if (profile.error) throw profile.error;
    if (meals.error) throw meals.error;
    if (workouts.error) throw workouts.error;

    const totals = (meals.data ?? []).reduce(
      (acc, meal) => ({
        calories: acc.calories + Number(meal.calories || 0),
        protein: acc.protein + Number(meal.protein || 0),
        carbs: acc.carbs + Number(meal.carbs || 0),
        fat: acc.fat + Number(meal.fat || 0)
      }),
      { calories: 0, protein: 0, carbs: 0, fat: 0 }
    );

    const fallback = {
      ai_feedback:
        meals.data?.length || workouts.data?.length
          ? "Nice start today. Keep logging meals and workouts so Atlas can keep the picture clear."
          : "No logs yet today. Start with one meal or workout and keep the streak simple."
    };

    const ai = await openAIJson<SummaryResponse>({
      system:
        "Write one concise daily fitness coaching note. Use only the provided totals and logs. Do not create a meal plan, recipe, weekly review, or adaptive calorie adjustment.",
      user: { profile: profile.data, meals: meals.data, workouts: workouts.data, totals },
      fallback
    });

    const row = {
      user_id: userId,
      summary_date: summaryDate,
      calories: totals.calories,
      protein: totals.protein,
      carbs: totals.carbs,
      fat: totals.fat,
      workout_count: workouts.data?.length ?? 0,
      ai_feedback: ai.ai_feedback || fallback.ai_feedback,
      updated_at: new Date().toISOString()
    };

    const { data, error } = await client
      .from("daily_summaries")
      .upsert(row, { onConflict: "user_id,summary_date" })
      .select()
      .single();

    if (error) throw error;
    return jsonResponse(data);
  } catch (error) {
    return jsonResponse({ error: error instanceof Error ? error.message : "Unknown error" }, 500);
  }
});
