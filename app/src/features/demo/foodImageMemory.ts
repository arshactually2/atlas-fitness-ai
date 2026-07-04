import type { ParsedMeal } from "../../types/domain";
import type { FoodImageAnalysis, FoodMemory, NutritionLabelMemory } from "./atlasPrototypeTypes";

export function foodImageAnalysisToFoodMemory(analysis: FoodImageAnalysis, source: FoodMemory["source"] = "nutrition_label"): FoodMemory {
  const now = new Date().toISOString();
  return {
    id: `memory-${normalizeId(analysis.name)}-${Date.now()}`,
    name: analysis.name.toLowerCase(),
    aliases: buildFoodImageAliases(analysis),
    source,
    serving: analysis.serving,
    calories: safeNumber(analysis.calories),
    protein: safeNumber(analysis.protein),
    carbs: safeNumber(analysis.carbs),
    fat: safeNumber(analysis.fat),
    updatedAt: now
  };
}

export function foodImageAnalysisToNutritionLabel(analysis: FoodImageAnalysis): NutritionLabelMemory {
  return {
    ...foodImageAnalysisToFoodMemory(analysis, "nutrition_label"),
    id: `label-${normalizeId(analysis.name)}-${Date.now()}`,
    brand: analysis.brand,
    imageUri: analysis.imageUri
  };
}

export function foodImageAnalysisToParsedMeal(analysis: FoodImageAnalysis): ParsedMeal {
  return {
    foods: [
      {
        name: analysis.name,
        quantity: analysis.serving ?? "image estimate",
        calories: safeNumber(analysis.calories),
        protein: safeNumber(analysis.protein),
        carbs: safeNumber(analysis.carbs),
        fat: safeNumber(analysis.fat),
        confidence: analysis.confidence
      }
    ],
    calories: safeNumber(analysis.calories),
    protein: safeNumber(analysis.protein),
    carbs: safeNumber(analysis.carbs),
    fat: safeNumber(analysis.fat),
    confidence: analysis.confidence,
    memoryNames: [],
    usedMemory: [],
    clarificationNeeded: imageAnalysisNeedsReview(analysis),
    clarificationQuestion: imageAnalysisNeedsReview(analysis)
      ? "I could not read all of that clearly. What should I correct before saving?"
      : undefined
  };
}

export function imageAnalysisNeedsReview(analysis: FoodImageAnalysis) {
  const hasMacros = analysis.calories > 0 || analysis.protein > 0 || analysis.carbs > 0 || analysis.fat > 0;
  return analysis.confidence < 0.55 || !analysis.name.trim() || !hasMacros || analysis.missingFields.length > 0;
}

export function buildFoodImageAliases(analysis: FoodImageAnalysis) {
  const candidates = [
    analysis.name,
    analysis.brand,
    ...analysis.aliases,
    `${analysis.name} uploaded`,
    `${analysis.name} i uploaded`,
    `the ${analysis.name} i uploaded`,
    `uploaded ${analysis.name}`,
    analysis.mode === "food_package" ? `${analysis.name} package` : undefined,
    analysis.mode === "nutrition_label" ? `${analysis.name} label` : undefined,
    analysis.mode === "prepared_food" ? `${analysis.name} photo` : undefined
  ];
  return Array.from(
    new Set(
      candidates
        .filter((value): value is string => Boolean(value?.trim()))
        .map((value) => value.toLowerCase().trim())
    )
  );
}

function normalizeId(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "food-image";
}

function safeNumber(value: unknown) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}
