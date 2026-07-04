export type MacroTotals = {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
};

export type MealFood = MacroTotals & {
  name: string;
  quantity?: string;
  confidence?: number;
};

export type ParsedMeal = MacroTotals & {
  foods: MealFood[];
  confidence: number;
  memoryNames: string[];
  usedMemory?: string[];
  clarificationNeeded?: boolean;
  clarificationQuestion?: string;
};

export type WorkoutSet = {
  reps?: number;
  weightKg?: number;
  durationMinutes?: number;
  completed?: boolean;
};

export type WorkoutExercise = {
  id?: string;
  catalogExerciseId?: string;
  name: string;
  normalizedName?: string;
  bodyPart?: string;
  target?: string;
  equipment?: string;
  matchSource?: "exercisedb" | "manual" | "memory";
  sets: WorkoutSet[];
  notes?: string;
};

export type ParsedWorkout = {
  exercises: WorkoutExercise[];
  confidence: number;
  notes?: string;
  usedMemory?: string[];
  clarificationNeeded?: boolean;
  clarificationQuestion?: string;
};
