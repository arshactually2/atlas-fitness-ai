import { calculateTargets } from "../lib/targets";

describe("calculateTargets", () => {
  it("creates positive macro targets for an MVP onboarding profile", () => {
    const targets = calculateTargets({
      goal: "cut",
      heightCm: 180,
      weightKg: 80,
      birthYear: 2000,
      activityLevel: "lightly_active"
    });

    expect(targets.calories).toBeGreaterThan(1000);
    expect(targets.protein).toBe(144);
    expect(targets.carbs).toBeGreaterThan(0);
    expect(targets.fat).toBeGreaterThan(0);
  });

  it("raises calories for bulk compared with cut", () => {
    const base = {
      heightCm: 180,
      weightKg: 80,
      birthYear: 2000,
      activityLevel: "lightly_active"
    };

    expect(calculateTargets({ ...base, goal: "bulk" }).calories).toBeGreaterThan(
      calculateTargets({ ...base, goal: "cut" }).calories
    );
  });
});
