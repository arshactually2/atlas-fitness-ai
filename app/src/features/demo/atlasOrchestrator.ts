import { todayISODate } from "../../lib/dates";
import type { ParsedMeal, ParsedWorkout, WorkoutExercise } from "../../types/domain";
import type { AtlasIntent, AtlasParsedResult, AtlasPrototypeState, FoodMemory, UsedMemoryDetail } from "./atlasPrototypeTypes";
import { atlasAIClient } from "./atlasAIClient";
import type { CoachChatMessage } from "./demoAI";
import { matchExerciseMemory, matchFoodMemories, remainingForDate } from "./atlasPrototypeStore";
import { searchExercises } from "./exerciseCatalogService";

type CreateAtlasParsedResultParams = {
  input: string;
  state: AtlasPrototypeState;
  source?: "text" | "voice" | "image";
  forcedIntent?: AtlasIntent;
};

export function classifyAtlasIntent(input: string): AtlasIntent {
  const normalized = normalize(input);
  const tokens = tokenize(normalized);

  if (/\b(change|rename|update)\b.+\b(to|as)\b/.test(normalized)) {
    return "food_memory_update";
  }

  if (hasAnyPhrase(normalized, ["correct that", "change that", "actually", "edit my", "fix that"])) {
    return "correction";
  }

  if (hasAnyPhrase(normalized, ["nutrition label", "barcode", "uploaded label", "photo of label"])) {
    return "nutrition_label_upload";
  }

  if (hasAnyPhrase(normalized, ["remember this", "save this food", "usual", "my go to", "my pasta", "my breakfast"])) {
    return "food_memory_update";
  }

  if (looksLikeAdviceQuestion(normalized, tokens)) {
    return "coach_question";
  }

  if (looksLikeWorkoutLog(normalized, tokens)) {
    return "workout_log";
  }

  if (looksLikeMealLog(normalized, tokens)) {
    return "meal_log";
  }

  if (looksLikeQuestion(normalized)) {
    return "coach_question";
  }

  return "coach_question";
}

export async function createAtlasParsedResult({
  forcedIntent,
  input,
  source,
  state
}: CreateAtlasParsedResultParams): Promise<AtlasParsedResult> {
  const rawInput = input.trim();
  const intent = forcedIntent ?? classifyAtlasIntent(rawInput);
  const relevantMemories = relevantFoodMemories(rawInput, state);
  const usedMemory = relevantMemories.map((memory) => memory.name);
  const usedMemoryDetails = relevantMemories.map(toUsedMemoryDetail);

  if (intent === "meal_log" || intent === "food_memory_update") {
    const result = await atlasAIClient.parseMeal(rawInput, { foodMemories: relevantMemories, usedMemory, profile: profileContext(state) });
    const meal = applyExplicitMemoryMeal(rawInput, result.parsed as ParsedMeal, relevantMemories, usedMemory);
    if (zeroMacroMealLooksLikeWorkout(rawInput, meal) && !forcedIntent) {
      return createAtlasParsedResult({ input: rawInput, state, source, forcedIntent: "workout_log" });
    }
    const clarification = mealClarification(rawInput, meal);
    return {
      intent,
      rawInput,
      transcript: source === "voice" ? rawInput : undefined,
      confidence: meal.confidence,
      clarificationNeeded: clarification.needed,
      clarificationQuestion: clarification.question,
      coachReply: result.coachReply,
      usedMemory,
      usedMemoryDetails,
      meal: {
        ...meal,
        usedMemory,
        clarificationNeeded: clarification.needed,
        clarificationQuestion: clarification.question
      }
    };
  }

  if (intent === "workout_log") {
    const result = await atlasAIClient.parseWorkout(rawInput, { usedMemory, profile: profileContext(state) });
    const workout = await enrichWorkoutExercises(result.parsed as ParsedWorkout, state);
    const clarification = workoutClarification(workout);
    return {
      intent,
      rawInput,
      transcript: source === "voice" ? rawInput : undefined,
      confidence: workout.confidence,
      clarificationNeeded: clarification.needed,
      clarificationQuestion: clarification.question,
      coachReply: result.coachReply,
      usedMemory,
      usedMemoryDetails,
      workout: {
        ...workout,
        usedMemory,
        clarificationNeeded: clarification.needed,
        clarificationQuestion: clarification.question
      }
    };
  }

  const localReply = localCoachReply(rawInput, state);
  const coachReply =
    localReply ??
    (await atlasAIClient.askCoach(rawInput, toCoachMessages(state), {
      today: todayISODate(),
      profile: profileContext(state),
      targets: state.userProfile.targets,
      remaining: remainingForDate(state, todayISODate()),
      mealLogs: state.mealLogs.slice(0, 10),
      workoutLogs: state.workoutLogs.slice(0, 10),
      foodMemories: state.foodMemories.slice(0, 12)
    }));

  return {
    intent,
    rawInput,
    transcript: source === "voice" ? rawInput : undefined,
    confidence: 0.95,
    clarificationNeeded: false,
    coachReply,
    usedMemory,
    usedMemoryDetails
  };
}

function profileContext(state: AtlasPrototypeState) {
  return {
    displayName: state.userProfile.displayName,
    goal: state.userProfile.goal,
    age: state.userProfile.age,
    heightCm: state.userProfile.heightCm,
    weightKg: state.userProfile.weightKg,
    activityLevel: state.userProfile.activityLevel,
    trainingExperience: state.userProfile.trainingExperience,
    trainingDays: state.userProfile.trainingDays,
    trainingSplit: state.userProfile.trainingSplit,
    dietaryPreferences: state.userProfile.dietaryPreferences,
    usualFoods: state.userProfile.usualFoods,
    supplements: state.userProfile.supplements,
    targets: state.userProfile.targets
  };
}

async function enrichWorkoutExercises(workout: ParsedWorkout, state: AtlasPrototypeState): Promise<ParsedWorkout> {
  const exercises = await Promise.all(workout.exercises.map((exercise) => enrichWorkoutExercise(exercise, state)));
  return {
    ...workout,
    exercises
  };
}

async function enrichWorkoutExercise(exercise: WorkoutExercise, state: AtlasPrototypeState): Promise<WorkoutExercise> {
  const localMemory = matchExerciseMemory(exercise.normalizedName ?? exercise.name, state.exerciseMemories);
  if (localMemory) {
    return {
      ...exercise,
      catalogExerciseId: localMemory.id,
      normalizedName: localMemory.name,
      bodyPart: localMemory.bodyPart,
      target: localMemory.target,
      equipment: localMemory.equipment,
      matchSource: localMemory.source === "exercisedb" ? "exercisedb" : "memory"
    };
  }

  const matches = await searchExercises(exercise.name);
  const best = matches[0];
  if (best && best.confidence >= 0.78) {
    return {
      ...exercise,
      catalogExerciseId: best.id,
      normalizedName: best.name,
      bodyPart: best.bodyPart,
      target: best.target,
      equipment: best.equipment,
      matchSource: best.source === "exercisedb" ? "exercisedb" : "manual"
    };
  }

  return {
    ...exercise,
    normalizedName: exercise.normalizedName ?? exercise.name,
    matchSource: "manual"
  };
}

function applyExplicitMemoryMeal(input: string, meal: ParsedMeal, memories: FoodMemory[], usedMemory: string[]): ParsedMeal {
  if (!memories.length) return meal;
  const normalized = normalize(input);
  const explicitlyReferencesUpload = hasAnyPhrase(normalized, ["i uploaded", "uploaded", "label", "package", "remembered"]);
  if (!explicitlyReferencesUpload) return meal;

  const foods = memories.map((memory) => ({
    name: memory.name,
    quantity: memory.serving ?? "remembered serving",
    calories: memory.calories,
    protein: memory.protein,
    carbs: memory.carbs,
    fat: memory.fat,
    confidence: Math.max(meal.confidence, 0.82)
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
    ...meal,
    foods,
    ...totals,
    confidence: Math.max(meal.confidence, 0.82),
    memoryNames: usedMemory,
    usedMemory,
    clarificationNeeded: false,
    clarificationQuestion: undefined
  };
}

function toUsedMemoryDetail(memory: FoodMemory): UsedMemoryDetail {
  return {
    id: memory.id,
    name: memory.name,
    source: memory.source,
    serving: memory.serving,
    calories: memory.calories,
    protein: memory.protein,
    carbs: memory.carbs,
    fat: memory.fat
  };
}

export function mealClarification(input: string, meal: ParsedMeal) {
  const macrosKnown = meal.calories > 0 || meal.protein > 0 || meal.carbs > 0 || meal.fat > 0;
  const noQuantity =
    meal.foods.length > 0 &&
    meal.foods.every((food) => {
      const quantity = typeof food.quantity === "string" ? food.quantity.toLowerCase() : "";
      return !quantity || ["estimated serving", "demo estimate", "serving"].includes(quantity);
    });
  const normalized = normalize(input);
  const wantsToLog = looksLikeMealLog(normalized, tokenize(normalized));
  const needed = Boolean(meal.clarificationNeeded || meal.confidence < 0.45 || !macrosKnown || (wantsToLog && noQuantity && meal.confidence < 0.7));

  return {
    needed,
    question:
      meal.clarificationQuestion ??
      (needed ? "I need one detail before saving: what quantity or serving size should I use?" : undefined)
  };
}

export function workoutClarification(workout: ParsedWorkout) {
  const hasExercise = workout.exercises.some((exercise) => exercise.name.trim());
  const hasSetDetails = workout.exercises.some((exercise) =>
    safeWorkoutSets(exercise).some((set) => set.reps || set.weightKg || set.durationMinutes)
  );
  const needed = Boolean(workout.clarificationNeeded || workout.confidence < 0.45 || !hasExercise || !hasSetDetails);

  return {
    needed,
    question:
      workout.clarificationQuestion ??
      (needed ? "What sets, reps, weight, or duration should I save for this workout?" : undefined)
  };
}

function safeWorkoutSets(exercise: WorkoutExercise) {
  return Array.isArray(exercise.sets) ? exercise.sets : [];
}

function relevantFoodMemories(input: string, state: AtlasPrototypeState): FoodMemory[] {
  const directMatches = matchFoodMemories(input, state.foodMemories);
  if (directMatches.length) return directMatches;

  if (normalize(input).includes("same as yesterday")) {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayDate = yesterday.toISOString().slice(0, 10);
    const log = state.mealLogs.find((item) => item.logDate === yesterdayDate);
    if (log) {
      return [
        {
          id: `memory-yesterday-${log.id}`,
          name: "same as yesterday",
          aliases: ["yesterday meal"],
          source: "confirmed_log",
          serving: log.rawInput,
          calories: log.parsed.calories,
          protein: log.parsed.protein,
          carbs: log.parsed.carbs,
          fat: log.parsed.fat,
          updatedAt: log.createdAt
        }
      ];
    }
  }

  return [];
}

function localCoachReply(input: string, state: AtlasPrototypeState) {
  const normalized = normalize(input);
  const remaining = remainingForDate(state, todayISODate());

  if (hasAnyPhrase(normalized, ["protein left", "remaining protein"])) {
    return `You have about ${Math.round(remaining.protein)} grams of protein left today.`;
  }

  if (hasAnyPhrase(normalized, ["calories left", "calorie left", "cals left", "remaining calories"])) {
    return `You have about ${Math.round(remaining.calories)} calories left today.`;
  }

  if (hasAnyPhrase(normalized, ["macros left", "macro left"])) {
    return `Left today: ${Math.round(remaining.calories)} calories, ${Math.round(remaining.protein)} grams protein, ${Math.round(remaining.carbs)} grams carbs, and ${Math.round(remaining.fat)} grams fat.`;
  }

  return undefined;
}

function toCoachMessages(state: AtlasPrototypeState): CoachChatMessage[] {
  return state.coachMessages
    .filter((message) => message.role === "user" || message.role === "assistant")
    .slice(-10)
    .map((message) => ({ role: message.role, content: message.content }));
}

function looksLikeMealLog(normalized: string, tokens = tokenize(normalized)) {
  return hasAnyWord(tokens, [
    "ate",
    "eaten",
    "had",
    "breakfast",
    "lunch",
    "dinner",
    "snack",
    "meal",
    "log food",
    "log meal",
    "consumed",
    "skyr",
    "skyer",
    "oats",
    "milk",
    "pasta",
    "chicken",
    "rice",
    "sandwich",
    "avocado"
  ]) || hasAnyPhrase(normalized, ["log food", "log meal"]);
}

function looksLikeWorkoutLog(normalized: string, tokens = tokenize(normalized)) {
  return hasAnyWord(tokens, [
    "workout",
    "trained",
    "train",
    "training",
    "exercise",
    "exercises",
    "sets",
    "set",
    "reps",
    "rep",
    "bench",
    "squat",
    "deadlift",
    "curl",
    "curls",
    "row",
    "press",
    "run",
    "swim",
    "swimming",
    "swam",
    "cardio",
    "walked",
    "arms",
    "arm",
    "bicep",
    "biceps",
    "tricep",
    "triceps",
    "extension",
    "extensions",
    "push",
    "pull",
    "legs",
    "leg",
    "chest",
    "back",
    "shoulders",
    "shoulder",
    "kg"
  ]) || hasAnyPhrase(normalized, ["log my workout", "last workout"]);
}

function looksLikeQuestion(normalized: string) {
  return normalized.includes("?") || /^(how|what|why|when|should|can|could|would|do|does)\b/.test(normalized);
}

function looksLikeAdviceQuestion(normalized: string, tokens = tokenize(normalized)) {
  if (!looksLikeQuestion(normalized)) return false;
  const advice = hasAnyWord(tokens, ["suggest", "recommend", "plan", "advice"]) || hasAnyPhrase(normalized, ["should i", "what should"]);
  const training = looksLikeWorkoutLog(normalized, tokens);
  return advice && training;
}

function zeroMacroMealLooksLikeWorkout(input: string, meal: ParsedMeal) {
  const normalized = normalize(input);
  const zeroMacros = meal.calories <= 0 && meal.protein <= 0 && meal.carbs <= 0 && meal.fat <= 0;
  return zeroMacros && looksLikeWorkoutLog(normalized, tokenize(normalized));
}

function hasAnyPhrase(value: string, phrases: string[]) {
  return phrases.some((phrase) => value.includes(phrase));
}

function hasAnyWord(tokens: Set<string>, words: string[]) {
  return words.some((word) => tokens.has(word));
}

function tokenize(value: string) {
  return new Set(value.replace(/\?/g, " ").split(" ").filter(Boolean));
}

function normalize(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9? ]/g, " ").replace(/\s+/g, " ").trim();
}
