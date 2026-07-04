jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

import { todayISODate } from "../lib/dates";
import {
  addFoodMemoryAlias,
  addMealLog,
  addNutritionLabel,
  deleteWorkoutLogById,
  createDefaultPrototypeState,
  deleteFoodMemoryById,
  matchFoodMemories,
  previousExercisePerformance,
  recentExerciseHistory,
  removeFoodMemoryAlias,
  remainingForDate,
  searchFoodMemories,
  topSetForExercise,
  totalsForDate,
  updateFoodMemoryById,
  updateFoodMemoryNameOrMacros,
  updateUserProfile,
  updateWorkoutLogById,
  workoutSummaryForDate,
  workoutVolumeKg
} from "../features/demo/atlasPrototypeStore";

function dateOffset(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

describe("atlas prototype store", () => {
  it("keeps today totals separate from yesterday logs", () => {
    const today = todayISODate();
    const yesterday = dateOffset(-1);
    let state = createDefaultPrototypeState();

    state = addMealLog(state, {
      id: "today-meal",
      logDate: today,
      source: "text",
      rawInput: "250g skyr",
      coachReply: "Saved.",
      createdAt: new Date().toISOString(),
      parsed: {
        foods: [{ name: "skyr", quantity: "250g", calories: 160, protein: 28, carbs: 10, fat: 1, confidence: 0.9 }],
        calories: 160,
        protein: 28,
        carbs: 10,
        fat: 1,
        confidence: 0.9,
        memoryNames: []
      }
    });

    state = addMealLog(state, {
      id: "yesterday-meal",
      logDate: yesterday,
      source: "text",
      rawInput: "oats",
      coachReply: "Saved.",
      createdAt: new Date().toISOString(),
      parsed: {
        foods: [{ name: "oats", quantity: "80g", calories: 311, protein: 14, carbs: 53, fat: 6, confidence: 0.9 }],
        calories: 311,
        protein: 14,
        carbs: 53,
        fat: 6,
        confidence: 0.9,
        memoryNames: []
      }
    });

    expect(totalsForDate(state, today).calories).toBe(160);
    expect(totalsForDate(state, yesterday).calories).toBe(311);
    expect(remainingForDate(state, today).calories).toBe(1840);
  });

  it("matches food memory by exact name and alias", () => {
    const state = createDefaultPrototypeState();

    expect(matchFoodMemories("I had my usual breakfast", state.foodMemories).map((memory) => memory.name)).toContain("usual breakfast");
    expect(matchFoodMemories("same as yesterday please", state.foodMemories).map((memory) => memory.name)).toContain("usual breakfast");
  });

  it("updates profile and target overrides locally", () => {
    const state = updateUserProfile(createDefaultPrototypeState(), {
      age: 28,
      heightCm: 182,
      weightKg: 84,
      goal: "bulk",
      trainingDays: ["Monday", "Thursday"],
      trainingSplit: "Upper lower",
      dietaryPreferences: "high protein",
      usualFoods: "skyr oats",
      supplements: "creatine",
      targets: {
        calories: 2800,
        protein: 170,
        carbs: 330,
        fat: 80
      }
    });

    expect(state.userProfile.goal).toBe("bulk");
    expect(state.userProfile.trainingDays).toEqual(["Monday", "Thursday"]);
    expect(state.userProfile.targets.calories).toBe(2800);
    expect(remainingForDate(state, todayISODate()).protein).toBe(170);
  });

  it("renames uploaded nutrition labels and food memories together", () => {
    const state = addNutritionLabel(createDefaultPrototypeState(), {
      id: "label-lidl",
      name: "product from lidl",
      aliases: ["lidl", "lidl product"],
      source: "nutrition_label",
      serving: "125 g",
      calories: 78,
      protein: 14,
      carbs: 5,
      fat: 0,
      brand: "Lidl",
      imageUri: "file://label.jpg",
      updatedAt: new Date().toISOString()
    });

    const result = updateFoodMemoryNameOrMacros(state, "Lidl product", {
      name: "Skyr",
      aliases: ["Product from Lidl"]
    });

    expect(result.updated).toBe(true);
    expect(result.state.foodMemories.find((memory) => memory.id === "label-lidl")?.name).toBe("skyr");
    expect(result.state.nutritionLabels.find((label) => label.id === "label-lidl")?.name).toBe("skyr");
    expect(matchFoodMemories("I ate the Lidl product", result.state.foodMemories)).toHaveLength(1);
    expect(matchFoodMemories("I ate skyr", result.state.foodMemories)).toHaveLength(1);
  });

  it("edits uploaded labels by id and preserves uploaded aliases", () => {
    const state = addNutritionLabel(createDefaultPrototypeState(), {
      id: "label-lidl",
      name: "product from lidl",
      aliases: ["lidl", "lidl product"],
      source: "nutrition_label",
      serving: "125 g",
      calories: 78,
      protein: 14,
      carbs: 5,
      fat: 0,
      brand: "Lidl",
      imageUri: "file://label.jpg",
      updatedAt: new Date().toISOString()
    });

    const result = updateFoodMemoryById(state, "label-lidl", {
      name: "Skyr",
      brand: "Lidl",
      serving: "125g",
      calories: 79,
      protein: 14,
      carbs: 5,
      fat: 0,
      aliases: ["the Skyr I uploaded"]
    });

    expect(result.updated).toBe(true);
    expect(result.state.nutritionLabels.find((label) => label.id === "label-lidl")?.name).toBe("skyr");
    expect(result.state.nutritionLabels.find((label) => label.id === "label-lidl")?.brand).toBe("Lidl");
    expect(result.state.foodMemories.find((memory) => memory.id === "label-lidl")?.calories).toBe(79);
    expect(matchFoodMemories("I ate the skyr I uploaded", result.state.foodMemories)).toHaveLength(1);
    expect(matchFoodMemories("I ate the Lidl product", result.state.foodMemories)).toHaveLength(1);
  });

  it("searches memories by alias and supports alias add/remove", () => {
    let state = addNutritionLabel(createDefaultPrototypeState(), {
      id: "label-skyr",
      name: "skyr",
      aliases: ["protein yogurt"],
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

    expect(searchFoodMemories("protein yogurt", state.foodMemories)).toHaveLength(1);

    const added = addFoodMemoryAlias(state, "label-skyr", "blue tub");
    expect(added.updated).toBe(true);
    state = added.state;
    expect(matchFoodMemories("I ate the blue tub", state.foodMemories)).toHaveLength(1);

    const removed = removeFoodMemoryAlias(state, "label-skyr", "blue tub");
    expect(removed.updated).toBe(true);
    expect(matchFoodMemories("I ate the blue tub", removed.state.foodMemories)).toHaveLength(0);
  });

  it("deletes uploaded labels and their paired food memories", () => {
    const state = addNutritionLabel(createDefaultPrototypeState(), {
      id: "label-skyr",
      name: "skyr",
      aliases: ["the skyr i uploaded"],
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

    const result = deleteFoodMemoryById(state, "label-skyr");

    expect(result.deleted).toBe(true);
    expect(result.state.nutritionLabels.find((label) => label.id === "label-skyr")).toBeUndefined();
    expect(result.state.foodMemories.find((memory) => memory.id === "label-skyr")).toBeUndefined();
  });

  it("does not claim a memory update when no local memory matches", () => {
    const result = updateFoodMemoryNameOrMacros(createDefaultPrototypeState(), "missing pasta", { name: "Skyr" });

    expect(result.updated).toBe(false);
    expect(result.state.foodMemories.map((memory) => memory.name)).not.toContain("skyr");
  });

  it("calculates workout volume, sets, and date-scoped summary", () => {
    const today = todayISODate();
    const yesterday = dateOffset(-1);
    let state = createDefaultPrototypeState();

    state = {
      ...state,
      workoutLogs: [
        workoutLog("today-workout", today, "bench press", [
          { reps: 8, weightKg: 60 },
          { reps: 8, weightKg: 60 },
          { reps: 8, weightKg: 60 }
        ]),
        workoutLog("yesterday-workout", yesterday, "squat", [{ reps: 10, weightKg: 80 }])
      ]
    };

    expect(workoutVolumeKg(state.workoutLogs[0]!.parsed)).toBe(1440);
    expect(workoutSummaryForDate(state, today)).toMatchObject({
      workoutCount: 1,
      setCount: 3,
      totalVolumeKg: 1440,
      exerciseCount: 1
    });
    expect(workoutSummaryForDate(state, yesterday).totalVolumeKg).toBe(800);
  });

  it("ignores duration-only workout sets for kg volume", () => {
    const parsed = {
      exercises: [{ name: "swimming", sets: [{ durationMinutes: 30 }] }],
      confidence: 0.8
    };

    expect(workoutVolumeKg(parsed)).toBe(0);
  });

  it("updates a workout log and recalculates the selected day summary", () => {
    const today = todayISODate();
    let state = createDefaultPrototypeState();
    state = {
      ...state,
      workoutLogs: [
        workoutLog("today-workout", today, "bench press", [
          { reps: 8, weightKg: 60 },
          { reps: 8, weightKg: 60 }
        ])
      ]
    };

    const result = updateWorkoutLogById(state, "today-workout", {
      rawInput: "bench press 3x8 at 65kg",
      parsed: {
        confidence: 0.95,
        exercises: [
          {
            name: "bench press",
            normalizedName: "bench press",
            sets: [
              { reps: 8, weightKg: 65 },
              { reps: 8, weightKg: 65 },
              { reps: 8, weightKg: 65 }
            ]
          }
        ]
      }
    });

    expect(result.updated).toBe(true);
    expect(workoutSummaryForDate(result.state, today)).toMatchObject({
      workoutCount: 1,
      setCount: 3,
      totalVolumeKg: 1560,
      exerciseCount: 1
    });
    expect(result.state.workoutLogs[0]?.rawInput).toBe("bench press 3x8 at 65kg");
  });

  it("deletes a workout log and removes it from the selected day summary", () => {
    const today = todayISODate();
    let state = createDefaultPrototypeState();
    state = {
      ...state,
      workoutLogs: [workoutLog("today-workout", today, "bench press", [{ reps: 8, weightKg: 60 }])]
    };

    const result = deleteWorkoutLogById(state, "today-workout");

    expect(result.deleted).toBe(true);
    expect(workoutSummaryForDate(result.state, today)).toMatchObject({
      workoutCount: 0,
      setCount: 0,
      totalVolumeKg: 0,
      exerciseCount: 0
    });
  });

  it("finds top and previous exercise performance", () => {
    const today = todayISODate();
    const yesterday = dateOffset(-1);
    let state = createDefaultPrototypeState();
    state = {
      ...state,
      workoutLogs: [
        workoutLog("today-workout", today, "bench press", [{ reps: 8, weightKg: 62.5 }], "2026-06-30T12:00:00.000Z"),
        workoutLog("previous-workout", yesterday, "bench press", [
          { reps: 8, weightKg: 60 },
          { reps: 10, weightKg: 55 }
        ], "2026-06-29T12:00:00.000Z")
      ]
    };

    const currentExercise = state.workoutLogs[0]!.parsed.exercises[0]!;
    expect(topSetForExercise(state.workoutLogs[1]!.parsed.exercises[0]!)?.weightKg).toBe(60);
    expect(previousExercisePerformance(state, currentExercise, "today-workout", "2026-06-30T12:00:00.000Z")?.topSet?.weightKg).toBe(60);
    expect(recentExerciseHistory(state, 1)[0]?.name).toBe("bench press");
  });
});

function workoutLog(
  id: string,
  logDate: string,
  exerciseName: string,
  sets: Array<{ reps?: number; weightKg?: number; durationMinutes?: number }>,
  createdAt = `${logDate}T12:00:00.000Z`
) {
  return {
    id,
    logDate,
    source: "text" as const,
    rawInput: exerciseName,
    coachReply: "Saved.",
    createdAt,
    parsed: {
      exercises: [{ name: exerciseName, normalizedName: exerciseName, sets }],
      confidence: 0.9
    }
  };
}
