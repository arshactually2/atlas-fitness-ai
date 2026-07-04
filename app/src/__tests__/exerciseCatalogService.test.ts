jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

import { normalizeExerciseCatalogItem, searchExercises } from "../features/demo/exerciseCatalogService";

describe("exercise catalog service", () => {
  it("normalizes ExerciseDB-like responses into the local exercise shape", () => {
    const item = normalizeExerciseCatalogItem({
      id: "0025",
      name: "Barbell Bench Press",
      bodyPart: "chest",
      target: "pectorals",
      equipment: "barbell",
      gifUrl: "https://example.com/bench.gif",
      secondaryMuscles: ["triceps", "front delts"]
    });

    expect(item).toMatchObject({
      id: "0025",
      name: "barbell bench press",
      bodyPart: "chest",
      target: "pectorals",
      equipment: "barbell",
      imageUrl: "https://example.com/bench.gif",
      source: "exercisedb"
    });
    expect(item.aliases).toEqual(expect.arrayContaining(["barbell bench press", "triceps"]));
  });

  it("returns local matches without requiring ExerciseDB network access", async () => {
    const results = await searchExercises("bench press");

    expect(results[0]).toMatchObject({
      name: "bench press",
      confidence: expect.any(Number)
    });
  });
});
