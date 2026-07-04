import type { MacroTotals, ParsedMeal, ParsedWorkout } from "../../types/domain";

export type AtlasIntent =
  | "meal_log"
  | "workout_log"
  | "coach_question"
  | "food_memory_update"
  | "nutrition_label_upload"
  | "correction";

export type FoodMemorySource = "confirmed_log" | "nutrition_label" | "manual";

export type PrototypeUserProfile = {
  displayName: string;
  goal: "cut" | "maintain" | "bulk";
  age?: number;
  heightCm?: number;
  weightKg?: number;
  activityLevel?: string;
  trainingExperience?: string;
  trainingDays?: string[];
  trainingSplit?: string;
  dietaryPreferences?: string;
  usualFoods?: string;
  supplements?: string;
  targets: MacroTotals;
};

export type FoodMemory = MacroTotals & {
  id: string;
  name: string;
  aliases: string[];
  source: FoodMemorySource;
  serving?: string;
  updatedAt: string;
};

export type NutritionLabelMemory = FoodMemory & {
  imageUri?: string;
  brand?: string;
};

export type UsedMemoryDetail = MacroTotals & {
  id: string;
  name: string;
  source: FoodMemorySource;
  serving?: string;
};

export type ExerciseCatalogItem = {
  id: string;
  name: string;
  aliases: string[];
  bodyPart?: string;
  target?: string;
  equipment?: string;
  imageUrl?: string;
  source: "exercisedb" | "manual";
  updatedAt: string;
};

export type ExerciseMemory = ExerciseCatalogItem & {
  lastUsedAt?: string;
  totalSessions: number;
};

export type ExerciseSearchResult = ExerciseCatalogItem & {
  confidence: number;
};

export type WorkoutDaySummary = {
  logDate: string;
  workoutCount: number;
  setCount: number;
  totalVolumeKg: number;
  exerciseCount: number;
  exerciseNames: string[];
};

export type FoodImageMode = "nutrition_label" | "food_package" | "prepared_food";

export type FoodImageAnalysis = MacroTotals & {
  mode: FoodImageMode;
  imageUri: string;
  name: string;
  brand?: string;
  serving?: string;
  confidence: number;
  aliases: string[];
  missingFields: string[];
  notes?: string;
  perServing?: boolean;
};

export type PrototypeMealLog = {
  id: string;
  logDate: string;
  source: "text" | "voice" | "image";
  rawInput: string;
  parsed: ParsedMeal;
  coachReply: string;
  createdAt: string;
};

export type PrototypeWorkoutLog = {
  id: string;
  logDate: string;
  source: "text" | "voice";
  rawInput: string;
  parsed: ParsedWorkout;
  coachReply: string;
  startedAt?: string;
  endedAt?: string;
  durationSeconds?: number;
  createdAt: string;
};

export type CoachMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
};

export type DailySummary = MacroTotals & {
  logDate: string;
  workoutCount: number;
  aiFeedback: string;
  updatedAt: string;
};

export type AtlasPrototypeState = {
  version: 1;
  userProfile: PrototypeUserProfile;
  foodMemories: FoodMemory[];
  nutritionLabels: NutritionLabelMemory[];
  exerciseMemories: ExerciseMemory[];
  mealLogs: PrototypeMealLog[];
  workoutLogs: PrototypeWorkoutLog[];
  coachMessages: CoachMessage[];
  dailySummaries: DailySummary[];
};

export type AtlasParsedResult = {
  intent: AtlasIntent;
  rawInput: string;
  transcript?: string;
  confidence: number;
  clarificationNeeded: boolean;
  clarificationQuestion?: string;
  coachReply: string;
  usedMemory: string[];
  usedMemoryDetails?: UsedMemoryDetail[];
  meal?: ParsedMeal;
  workout?: ParsedWorkout;
};
