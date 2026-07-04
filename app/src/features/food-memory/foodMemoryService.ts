import { supabase } from "../../lib/supabase";
import type { MealFood } from "../../types/domain";

export async function fetchFoodMemory(userId: string) {
  const { data, error } = await supabase
    .from("food_memories")
    .select("*")
    .eq("user_id", userId)
    .order("last_used_at", { ascending: false })
    .limit(20);

  if (error) throw error;
  return data ?? [];
}

export async function upsertFoodMemory(userId: string, foods: MealFood[]) {
  const rows = foods.map((food) => ({
    user_id: userId,
    name: food.name.toLowerCase(),
    default_serving: food.quantity ?? null,
    calories: food.calories,
    protein: food.protein,
    carbs: food.carbs,
    fat: food.fat,
    last_used_at: new Date().toISOString()
  }));

  if (rows.length === 0) return;

  const { error } = await supabase.from("food_memories").upsert(rows, {
    onConflict: "user_id,name"
  });
  if (error) throw error;
}
