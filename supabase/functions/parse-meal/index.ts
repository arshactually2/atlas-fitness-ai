import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { openAIJson } from "../_shared/openai.ts";

type ParsedMeal = {
  foods: Array<{
    name: string;
    quantity?: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    confidence?: number;
  }>;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  confidence: number;
  memoryNames: string[];
  usedMemory?: string[];
  clarificationNeeded?: boolean;
  clarificationQuestion?: string;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const { input, memory = [], usedMemory = [], profile = {} } = await req.json();
    if (!input || typeof input !== "string") {
      return jsonResponse({ error: "input is required" }, 400);
    }

    const fallback = fallbackMeal(input);
    const parsed = await openAIJson<ParsedMeal>({
      system:
        "Parse a natural language meal log into JSON only. Estimate nutrition conservatively. Use supplied memory first when the user references remembered foods. Use profile/preferences as context but do not silently change the log. Return foods, calories, protein, carbs, fat, confidence, memoryNames, usedMemory, clarificationNeeded, clarificationQuestion.",
      user: { input, memory, usedMemory, profile },
      fallback
    });

    const normalized = normalizeMeal(parsed, fallback);
    return jsonResponse({
      parsed: normalized,
      coachReply: `${Math.round(normalized.calories)} calories logged for review.`
    });
  } catch (error) {
    return jsonResponse({ error: error instanceof Error ? error.message : "Unknown error" }, 500);
  }
});

function fallbackMeal(input: string): ParsedMeal {
  return {
    foods: [
      {
        name: input.slice(0, 80),
        quantity: "unspecified",
        calories: 0,
        protein: 0,
        carbs: 0,
        fat: 0,
        confidence: 0.2
      }
    ],
    calories: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
    confidence: 0.2,
    memoryNames: [],
    usedMemory: [],
    clarificationNeeded: true,
    clarificationQuestion: "What quantity or serving size should I use?"
  };
}

function normalizeMeal(parsed: ParsedMeal, fallback: ParsedMeal): ParsedMeal {
  const foodsSource = Array.isArray(parsed.foods) && parsed.foods.length ? parsed.foods : fallback.foods;
  const foods = foodsSource.map((food) => ({
    name: typeof food.name === "string" && food.name.trim() ? food.name.trim() : "Meal",
    quantity: typeof food.quantity === "string" && food.quantity.trim() ? food.quantity.trim() : "estimated serving",
    calories: Number(food.calories || 0),
    protein: Number(food.protein || 0),
    carbs: Number(food.carbs || 0),
    fat: Number(food.fat || 0),
    confidence: Number(food.confidence || parsed.confidence || fallback.confidence)
  }));
  const totals = foods.reduce(
    (acc, food) => ({
      calories: acc.calories + food.calories,
      protein: acc.protein + food.protein,
      carbs: acc.carbs + food.carbs,
      fat: acc.fat + food.fat
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 }
  );

  return {
    foods,
    calories: Number(parsed.calories || totals.calories),
    protein: Number(parsed.protein || totals.protein),
    carbs: Number(parsed.carbs || totals.carbs),
    fat: Number(parsed.fat || totals.fat),
    confidence: Number(parsed.confidence || fallback.confidence),
    memoryNames: Array.isArray(parsed.memoryNames) ? parsed.memoryNames : [],
    usedMemory: Array.isArray(parsed.usedMemory) ? parsed.usedMemory : [],
    clarificationNeeded: Boolean(parsed.clarificationNeeded),
    clarificationQuestion: typeof parsed.clarificationQuestion === "string" ? parsed.clarificationQuestion : undefined
  };
}
