import { supabase } from "../../lib/supabase";
import { todayISODate } from "../../lib/dates";
import type { ParsedMeal } from "../../types/domain";
import { fetchFoodMemory, upsertFoodMemory } from "../food-memory/foodMemoryService";

export async function parseMeal(userId: string, input: string): Promise<ParsedMeal> {
  const memory = await fetchFoodMemory(userId);
  const { data, error } = await supabase.functions.invoke<ParsedMeal>("parse-meal", {
    body: { input, memory }
  });

  if (error) throw error;
  if (!data) throw new Error("Meal parser returned no data.");
  return data;
}

export async function saveMealLog(userId: string, input: string, parsed: ParsedMeal, source: "text" | "voice") {
  const { error } = await supabase.from("meal_logs").insert({
    user_id: userId,
    log_date: todayISODate(),
    source,
    raw_input: input,
    parsed_foods: parsed.foods,
    calories: parsed.calories,
    protein: parsed.protein,
    carbs: parsed.carbs,
    fat: parsed.fat
  });

  if (error) throw error;
  await upsertFoodMemory(userId, parsed.foods);
}
