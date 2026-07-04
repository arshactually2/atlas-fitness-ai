jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

jest.mock("expo-file-system/legacy", () => ({
  cacheDirectory: "",
  EncodingType: { Base64: "base64" },
  readAsStringAsync: jest.fn(),
  writeAsStringAsync: jest.fn()
}));

import { classifyAtlasIntent, createAtlasParsedResult, mealClarification, workoutClarification } from "../features/demo/atlasOrchestrator";
import { addNutritionLabel, createDefaultPrototypeState } from "../features/demo/atlasPrototypeStore";

describe("atlas orchestrator", () => {
  it("classifies meal, workout, and coach question intents", () => {
    expect(classifyAtlasIntent("I had 250g skyr and 80g oats")).toBe("meal_log");
    expect(classifyAtlasIntent("I did 3 sets of curls for 12 reps")).toBe("workout_log");
    expect(classifyAtlasIntent("How much protein do I have left?")).toBe("coach_question");
  });

  it("does not classify triceps as rice", () => {
    expect(classifyAtlasIntent("Log my workout biceps and triceps")).toBe("workout_log");
    expect(classifyAtlasIntent("I did bicep curls and tricep extensions")).toBe("workout_log");
    expect(classifyAtlasIntent("I ate rice and chicken")).toBe("meal_log");
  });

  it("routes workout advice to coach instead of logging", () => {
    expect(classifyAtlasIntent("What should I train today?")).toBe("coach_question");
    expect(classifyAtlasIntent("Can you suggest a workout today?")).toBe("coach_question");
  });

  it("classifies simple food memory rename commands", () => {
    expect(classifyAtlasIntent("change Lidl product to Skyr")).toBe("food_memory_update");
    expect(classifyAtlasIntent("rename product from lidl as skyr")).toBe("food_memory_update");
  });

  it("requires clarification for low confidence or missing meal macros", () => {
    const result = mealClarification("I had the pasta", {
      foods: [{ name: "pasta", quantity: "estimated serving", calories: 0, protein: 0, carbs: 0, fat: 0, confidence: 0.2 }],
      calories: 0,
      protein: 0,
      carbs: 0,
      fat: 0,
      confidence: 0.2,
      memoryNames: []
    });

    expect(result.needed).toBe(true);
    expect(result.question).toContain("quantity");
  });

  it("allows high-confidence meal confirmation without auto-saving", () => {
    const result = mealClarification("I had 250g skyr", {
      foods: [{ name: "skyr", quantity: "250g", calories: 160, protein: 28, carbs: 10, fat: 1, confidence: 0.9 }],
      calories: 160,
      protein: 28,
      carbs: 10,
      fat: 1,
      confidence: 0.9,
      memoryNames: []
    });

    expect(result.needed).toBe(false);
  });

  it("requires workout detail before saving unclear workouts", () => {
    const result = workoutClarification({
      exercises: [{ name: "bicep curls", sets: [], notes: "missing sets" }],
      confidence: 0.3
    });

    expect(result.needed).toBe(true);
    expect(result.question).toContain("sets");
  });

  it("keeps workout clarification on the workout parser when intent is forced", async () => {
    const result = await createAtlasParsedResult({
      input: "Log my workout. Clarification: bicep curls and tricep extensions. Clarification: 3 sets of 12 each",
      state: createDefaultPrototypeState(),
      forcedIntent: "workout_log"
    });

    expect(result.intent).toBe("workout_log");
    expect(result.workout).toBeDefined();
    expect(result.meal).toBeUndefined();
  });

  it("keeps meal clarification on the meal parser when intent is forced", async () => {
    const result = await createAtlasParsedResult({
      input: "I ate rice and chicken. Clarification: 200 grams chicken and 150 grams rice",
      state: createDefaultPrototypeState(),
      forcedIntent: "meal_log"
    });

    expect(result.intent).toBe("meal_log");
    expect(result.meal).toBeDefined();
    expect(result.workout).toBeUndefined();
  });

  it("surfaces uploaded label memory details when logging remembered food", async () => {
    const state = addNutritionLabel(createDefaultPrototypeState(), {
      id: "label-skyr",
      name: "skyr",
      aliases: ["the skyr i uploaded", "skyr uploaded"],
      source: "nutrition_label",
      serving: "125g",
      calories: 78,
      protein: 14,
      carbs: 5,
      fat: 0,
      brand: "Lidl",
      imageUri: "file://label.jpg",
      updatedAt: new Date().toISOString()
    });

    const result = await createAtlasParsedResult({
      input: "I ate the skyr I uploaded",
      state,
      forcedIntent: "meal_log"
    });

    expect(result.usedMemory).toContain("skyr");
    expect(result.meal?.calories).toBe(78);
    expect(result.meal?.protein).toBe(14);
    expect(result.usedMemoryDetails?.[0]).toMatchObject({
      id: "label-skyr",
      name: "skyr",
      source: "nutrition_label",
      serving: "125g",
      calories: 78
    });
  });

  it("enriches workout logs with structured sets and exercise metadata without blocking on ExerciseDB", async () => {
    const result = await createAtlasParsedResult({
      input: "I did bench press 3 sets of 8 at 60kg",
      state: createDefaultPrototypeState(),
      forcedIntent: "workout_log"
    });

    expect(result.workout?.exercises[0]).toMatchObject({
      normalizedName: "bench press",
      matchSource: "manual"
    });
    expect(result.workout?.exercises[0]?.sets).toHaveLength(3);
    expect(result.workout?.exercises[0]?.sets[0]).toMatchObject({
      reps: 8,
      weightKg: 60
    });
  });
});
