export type TargetInput = {
  goal: string;
  weightKg: number;
  heightCm: number;
  birthYear: number;
  activityLevel: string;
};

const activityMultipliers: Record<string, number> = {
  sedentary: 1.2,
  lightly_active: 1.375,
  moderately_active: 1.55,
  very_active: 1.725
};

export function calculateTargets(input: TargetInput) {
  const age = Math.max(18, new Date().getFullYear() - input.birthYear);
  const bmr = 10 * input.weightKg + 6.25 * input.heightCm - 5 * age + 5;
  const maintenance = bmr * (activityMultipliers[input.activityLevel] ?? 1.375);
  const goalAdjustment = input.goal === "cut" ? -350 : input.goal === "bulk" ? 250 : 0;
  const calories = Math.round((maintenance + goalAdjustment) / 10) * 10;
  const protein = Math.round(input.weightKg * 1.8);
  const fat = Math.round((calories * 0.25) / 9);
  const carbs = Math.max(0, Math.round((calories - protein * 4 - fat * 9) / 4));

  return { calories, protein, carbs, fat };
}
