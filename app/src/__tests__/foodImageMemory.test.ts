jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

import { matchFoodMemories } from "../features/demo/atlasPrototypeStore";
import type { FoodImageAnalysis } from "../features/demo/atlasPrototypeTypes";
import {
  foodImageAnalysisToFoodMemory,
  foodImageAnalysisToParsedMeal,
  imageAnalysisNeedsReview
} from "../features/demo/foodImageMemory";

const packageAnalysis: FoodImageAnalysis = {
  mode: "food_package",
  imageUri: "file://bread-package.jpg",
  name: "Sourdough Bread",
  brand: "Atlas Bakery",
  serving: "2 slices",
  calories: 180,
  protein: 7,
  carbs: 34,
  fat: 2,
  confidence: 0.86,
  aliases: ["bread I uploaded"],
  missingFields: []
};

describe("food image memory", () => {
  it("converts image analysis into food memory with useful aliases", () => {
    const memory = foodImageAnalysisToFoodMemory(packageAnalysis);

    expect(memory.name).toBe("sourdough bread");
    expect(memory.calories).toBe(180);
    expect(memory.aliases).toEqual(
      expect.arrayContaining([
        "sourdough bread",
        "atlas bakery",
        "bread i uploaded",
        "sourdough bread uploaded",
        "the sourdough bread i uploaded",
        "sourdough bread package"
      ])
    );
  });

  it("requires review for low confidence, missing name, missing macros, or missing fields", () => {
    expect(imageAnalysisNeedsReview(packageAnalysis)).toBe(false);
    expect(imageAnalysisNeedsReview({ ...packageAnalysis, confidence: 0.2 })).toBe(true);
    expect(imageAnalysisNeedsReview({ ...packageAnalysis, name: "" })).toBe(true);
    expect(imageAnalysisNeedsReview({ ...packageAnalysis, calories: 0, protein: 0, carbs: 0, fat: 0 })).toBe(true);
    expect(imageAnalysisNeedsReview({ ...packageAnalysis, missingFields: ["serving size"] })).toBe(true);
  });

  it("lets later phrases match uploaded food aliases", () => {
    const memory = foodImageAnalysisToFoodMemory(packageAnalysis);

    expect(matchFoodMemories("I ate the bread I uploaded", [memory])).toHaveLength(1);
    expect(matchFoodMemories("Use my Atlas Bakery bread", [memory])).toHaveLength(1);
  });

  it("converts prepared food image analysis into a meal estimate", () => {
    const parsed = foodImageAnalysisToParsedMeal({
      ...packageAnalysis,
      mode: "prepared_food",
      name: "avocado toast",
      serving: "one plate",
      calories: 420,
      protein: 16,
      carbs: 48,
      fat: 18,
      confidence: 0.72
    });

    expect(parsed.calories).toBe(420);
    expect(parsed.foods[0]?.quantity).toBe("one plate");
    expect(parsed.clarificationNeeded).toBe(false);
  });
});
