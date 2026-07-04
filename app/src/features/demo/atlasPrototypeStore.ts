import AsyncStorage from "@react-native-async-storage/async-storage";
import { todayISODate } from "../../lib/dates";
import type { MacroTotals, MealFood, ParsedWorkout, WorkoutExercise, WorkoutSet } from "../../types/domain";
import type {
  AtlasPrototypeState,
  CoachMessage,
  ExerciseMemory,
  FoodMemory,
  NutritionLabelMemory,
  PrototypeMealLog,
  PrototypeUserProfile,
  PrototypeWorkoutLog,
  WorkoutDaySummary
} from "./atlasPrototypeTypes";

const storageKey = "atlas.prototype.v1";

export const defaultTargets: MacroTotals = {
  calories: 2000,
  protein: 150,
  carbs: 260,
  fat: 70
};

export function createDefaultPrototypeState(): AtlasPrototypeState {
  const now = new Date().toISOString();
  return {
    version: 1,
    userProfile: {
      displayName: "You",
      goal: "cut",
      age: 26,
      heightCm: 180,
      weightKg: 80,
      activityLevel: "lightly_active",
      trainingExperience: "intermediate",
      trainingDays: ["Monday", "Wednesday", "Friday"],
      trainingSplit: "Push, pull, legs",
      dietaryPreferences: "",
      usualFoods: "usual breakfast",
      supplements: "",
      targets: defaultTargets
    },
    foodMemories: [
      {
        id: "memory-usual-breakfast",
        name: "usual breakfast",
        aliases: ["same breakfast", "my breakfast", "same as yesterday"],
        source: "manual",
        serving: "250g skyr, 80g oats, milk",
        calories: 612,
        protein: 48,
        carbs: 72,
        fat: 12,
        updatedAt: now
      }
    ],
    nutritionLabels: [],
    exerciseMemories: [],
    mealLogs: [],
    workoutLogs: [],
    coachMessages: [
      {
        id: "coach-welcome",
        role: "assistant",
        content: "Tell Atlas what you ate, trained, or want to remember. I will structure it before saving.",
        createdAt: now
      }
    ],
    dailySummaries: []
  };
}

export async function loadPrototypeState() {
  const value = await AsyncStorage.getItem(storageKey);
  if (!value) return createDefaultPrototypeState();

  try {
    return hydrateState(JSON.parse(value));
  } catch {
    return createDefaultPrototypeState();
  }
}

export async function savePrototypeState(state: AtlasPrototypeState) {
  await AsyncStorage.setItem(storageKey, JSON.stringify(state));
}

export async function resetPrototypeState() {
  const next = createDefaultPrototypeState();
  await savePrototypeState(next);
  return next;
}

export function hydrateState(value: Partial<AtlasPrototypeState>): AtlasPrototypeState {
  const fallback = createDefaultPrototypeState();
  return {
    ...fallback,
    ...value,
    version: 1,
    userProfile: {
      ...fallback.userProfile,
      ...(value.userProfile ?? {}),
      targets: {
        ...fallback.userProfile.targets,
        ...(value.userProfile?.targets ?? {})
      }
    },
    foodMemories: Array.isArray(value.foodMemories) ? value.foodMemories : fallback.foodMemories,
    nutritionLabels: Array.isArray(value.nutritionLabels) ? value.nutritionLabels : fallback.nutritionLabels,
    exerciseMemories: Array.isArray(value.exerciseMemories) ? value.exerciseMemories : fallback.exerciseMemories,
    mealLogs: Array.isArray(value.mealLogs) ? value.mealLogs : [],
    workoutLogs: Array.isArray(value.workoutLogs) ? value.workoutLogs : [],
    coachMessages: Array.isArray(value.coachMessages) ? value.coachMessages : fallback.coachMessages,
    dailySummaries: Array.isArray(value.dailySummaries) ? value.dailySummaries : []
  };
}

export function updateUserProfile(state: AtlasPrototypeState, patch: Partial<PrototypeUserProfile>): AtlasPrototypeState {
  return {
    ...state,
    userProfile: {
      ...state.userProfile,
      ...patch,
      targets: {
        ...state.userProfile.targets,
        ...(patch.targets ?? {})
      }
    }
  };
}

export function logsForDate(state: AtlasPrototypeState, logDate: string) {
  return {
    meals: state.mealLogs.filter((log) => log.logDate === logDate),
    workouts: state.workoutLogs.filter((log) => log.logDate === logDate)
  };
}

export function todayLogs(state: AtlasPrototypeState) {
  return logsForDate(state, todayISODate());
}

export function totalsForDate(state: AtlasPrototypeState, logDate: string): MacroTotals {
  return logsForDate(state, logDate).meals.reduce(
    (acc, log) => ({
      calories: acc.calories + safeNumber(log.parsed.calories),
      protein: acc.protein + safeNumber(log.parsed.protein),
      carbs: acc.carbs + safeNumber(log.parsed.carbs),
      fat: acc.fat + safeNumber(log.parsed.fat)
    }),
    zeroMacros()
  );
}

export function remainingForDate(state: AtlasPrototypeState, logDate: string): MacroTotals {
  const totals = totalsForDate(state, logDate);
  const targets = state.userProfile.targets;
  return {
    calories: Math.max(0, targets.calories - totals.calories),
    protein: Math.max(0, targets.protein - totals.protein),
    carbs: Math.max(0, targets.carbs - totals.carbs),
    fat: Math.max(0, targets.fat - totals.fat)
  };
}

export function addMealLog(state: AtlasPrototypeState, log: PrototypeMealLog): AtlasPrototypeState {
  return upsertFoodMemories({
    ...state,
    mealLogs: [log, ...state.mealLogs],
    coachMessages: appendCoachMessagePair(state.coachMessages, log.rawInput, log.coachReply)
  }, log.parsed.foods);
}

export function updateMealLogById(
  state: AtlasPrototypeState,
  id: string,
  patch: Partial<Pick<PrototypeMealLog, "rawInput" | "parsed" | "coachReply">>
) {
  const existing = state.mealLogs.find((log) => log.id === id);
  if (!existing) return { state, updated: false };

  const nextLog: PrototypeMealLog = {
    ...existing,
    ...patch,
    parsed: patch.parsed ?? existing.parsed
  };

  const withUpdatedLog = {
    ...state,
    mealLogs: state.mealLogs.map((log) => (log.id === id ? nextLog : log))
  };

  return {
    state: patch.parsed ? upsertFoodMemories(withUpdatedLog, patch.parsed.foods) : withUpdatedLog,
    updated: true,
    log: nextLog
  };
}

export function deleteMealLogById(state: AtlasPrototypeState, id: string) {
  const existing = state.mealLogs.find((log) => log.id === id);
  if (!existing) return { state, deleted: false };

  return {
    state: {
      ...state,
      mealLogs: state.mealLogs.filter((log) => log.id !== id)
    },
    deleted: true,
    log: existing
  };
}

export function addWorkoutLog(state: AtlasPrototypeState, log: PrototypeWorkoutLog): AtlasPrototypeState {
  return upsertExerciseMemories({
    ...state,
    workoutLogs: [log, ...state.workoutLogs],
    coachMessages: appendCoachMessagePair(state.coachMessages, log.rawInput, log.coachReply)
  }, log.parsed.exercises, log.createdAt);
}

export function updateWorkoutLogById(
  state: AtlasPrototypeState,
  id: string,
  patch: Partial<Pick<PrototypeWorkoutLog, "rawInput" | "parsed" | "coachReply" | "durationSeconds" | "startedAt" | "endedAt">>
) {
  const existing = state.workoutLogs.find((log) => log.id === id);
  if (!existing) return { state, updated: false };

  const nextLog: PrototypeWorkoutLog = {
    ...existing,
    ...patch,
    parsed: patch.parsed ?? existing.parsed
  };

  const withUpdatedLog = {
    ...state,
    workoutLogs: state.workoutLogs.map((log) => (log.id === id ? nextLog : log))
  };

  return {
    state: patch.parsed ? upsertExerciseMemories(withUpdatedLog, patch.parsed.exercises, new Date().toISOString()) : withUpdatedLog,
    updated: true,
    log: nextLog
  };
}

export function deleteWorkoutLogById(state: AtlasPrototypeState, id: string) {
  const existing = state.workoutLogs.find((log) => log.id === id);
  if (!existing) return { state, deleted: false };

  return {
    state: {
      ...state,
      workoutLogs: state.workoutLogs.filter((log) => log.id !== id)
    },
    deleted: true,
    log: existing
  };
}

export function workoutSummaryForDate(state: AtlasPrototypeState, logDate: string): WorkoutDaySummary {
  const workouts = logsForDate(state, logDate).workouts;
  const exerciseNames = Array.from(
    new Set(workouts.flatMap((log) => log.parsed.exercises.map((exercise) => displayExerciseName(exercise))))
  );

  return {
    logDate,
    workoutCount: workouts.length,
    setCount: workouts.reduce((sum, log) => sum + workoutSetCount(log.parsed), 0),
    totalVolumeKg: workouts.reduce((sum, log) => sum + workoutVolumeKg(log.parsed), 0),
    exerciseCount: exerciseNames.length,
    exerciseNames
  };
}

export function workoutSetCount(workout: ParsedWorkout): number {
  return workout.exercises.reduce((sum, exercise) => sum + safeExerciseSets(exercise).length, 0);
}

export function workoutVolumeKg(workout: ParsedWorkout): number {
  return workout.exercises.reduce((sum, exercise) => sum + exerciseVolumeKg(exercise), 0);
}

export function exerciseVolumeKg(exercise: WorkoutExercise): number {
  return safeExerciseSets(exercise).reduce((sum, set) => {
    const reps = safeNumber(set.reps);
    const weight = safeNumber(set.weightKg);
    return reps > 0 && weight > 0 ? sum + reps * weight : sum;
  }, 0);
}

export function topSetForExercise(exercise: WorkoutExercise): WorkoutSet | undefined {
  return safeExerciseSets(exercise)
    .filter((set) => safeNumber(set.reps) > 0 || safeNumber(set.weightKg) > 0 || safeNumber(set.durationMinutes) > 0)
    .sort((a, b) => setScore(b) - setScore(a))[0];
}

function safeExerciseSets(exercise: WorkoutExercise): WorkoutSet[] {
  return Array.isArray(exercise.sets) ? exercise.sets : [];
}

export function previousExercisePerformance(
  state: AtlasPrototypeState,
  exercise: WorkoutExercise,
  beforeLogId?: string,
  beforeCreatedAt?: string
) {
  const key = normalizeExerciseName(exercise);
  const logs = [...state.workoutLogs]
    .filter((log) => log.id !== beforeLogId)
    .filter((log) => !beforeCreatedAt || log.createdAt < beforeCreatedAt)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  for (const log of logs) {
    const match = log.parsed.exercises.find((item) => normalizeExerciseName(item) === key);
    if (match) {
      return {
        log,
        exercise: match,
        topSet: topSetForExercise(match),
        volumeKg: exerciseVolumeKg(match)
      };
    }
  }

  return undefined;
}

export function recentExerciseHistory(state: AtlasPrototypeState, limit = 8) {
  const seen = new Set<string>();
  const history: Array<{
    name: string;
    lastPerformedAt: string;
    topSet?: WorkoutSet;
    volumeKg: number;
  }> = [];

  for (const log of [...state.workoutLogs].sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
    for (const exercise of log.parsed.exercises) {
      const key = normalizeExerciseName(exercise);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      history.push({
        name: displayExerciseName(exercise),
        lastPerformedAt: log.createdAt,
        topSet: topSetForExercise(exercise),
        volumeKg: exerciseVolumeKg(exercise)
      });
      if (history.length >= limit) return history;
    }
  }

  return history;
}

export function addCoachMessage(state: AtlasPrototypeState, role: CoachMessage["role"], content: string): AtlasPrototypeState {
  return {
    ...state,
    coachMessages: [
      ...state.coachMessages,
      {
        id: `coach-${Date.now()}-${state.coachMessages.length}`,
        role,
        content,
        createdAt: new Date().toISOString()
      }
    ]
  };
}

export function addNutritionLabel(state: AtlasPrototypeState, label: NutritionLabelMemory): AtlasPrototypeState {
  const memory: FoodMemory = {
    id: label.id,
    name: label.name,
    aliases: label.aliases,
    source: "nutrition_label",
    serving: label.serving,
    calories: label.calories,
    protein: label.protein,
    carbs: label.carbs,
    fat: label.fat,
    updatedAt: label.updatedAt
  };

  return upsertFoodMemory({
    ...state,
    nutritionLabels: [label, ...state.nutritionLabels.filter((item) => item.id !== label.id)]
  }, memory);
}

export function matchFoodMemories(input: string, memories: FoodMemory[]) {
  const normalized = normalize(input);
  return memories.filter((memory) => {
    const candidates = [memory.name, ...memory.aliases].map(normalize);
    return candidates.some((candidate) => candidate && normalized.includes(candidate));
  });
}

export function searchFoodMemories(query: string, memories: FoodMemory[]) {
  const normalized = normalize(query);
  if (!normalized) return memories;
  return memories.filter((memory) => {
    const haystack = [
      memory.name,
      memory.serving ?? "",
      memory.source,
      ...memory.aliases
    ].map(normalize);
    return haystack.some((value) => value.includes(normalized));
  });
}

export function upsertFoodMemories(state: AtlasPrototypeState, foods: MealFood[]): AtlasPrototypeState {
  return foods.reduce((next, food) => {
    if (!food.name.trim()) return next;
    return upsertFoodMemory(next, {
      id: `memory-${normalize(food.name) || Date.now()}`,
      name: food.name.toLowerCase(),
      aliases: [],
      source: "confirmed_log",
      serving: food.quantity,
      calories: safeNumber(food.calories),
      protein: safeNumber(food.protein),
      carbs: safeNumber(food.carbs),
      fat: safeNumber(food.fat),
      updatedAt: new Date().toISOString()
    });
  }, state);
}

export function upsertFoodMemory(state: AtlasPrototypeState, memory: FoodMemory): AtlasPrototypeState {
  const key = normalize(memory.name);
  const existing = state.foodMemories.find((item) => normalize(item.name) === key);
  const merged: FoodMemory = {
    ...(existing ?? memory),
    ...memory,
    aliases: Array.from(new Set([...(existing?.aliases ?? []), ...memory.aliases].map((alias) => alias.toLowerCase())))
  };

  return {
    ...state,
    foodMemories: [merged, ...state.foodMemories.filter((item) => normalize(item.name) !== key)]
  };
}

export function updateFoodMemoryNameOrMacros(
  state: AtlasPrototypeState,
  matchText: string,
  patch: Partial<Pick<FoodMemory, "name" | "serving" | "calories" | "protein" | "carbs" | "fat">> & { aliases?: string[] }
) {
  const matchedMemory = findMatchingMemory(matchText, state.foodMemories);
  const matchedLabel = findMatchingMemory(matchText, state.nutritionLabels);
  const matchId = matchedMemory?.id ?? matchedLabel?.id;
  if (!matchId) return { state, updated: false };

  const now = new Date().toISOString();
  const applyPatch = <T extends FoodMemory>(item: T): T => {
    const nextName = patch.name?.trim() ? patch.name.trim().toLowerCase() : item.name;
    const aliases = uniqueLower([
      ...item.aliases,
      item.name,
      ...(patch.aliases ?? [])
    ]).filter((alias) => normalize(alias) !== normalize(nextName));
    return {
      ...item,
      name: nextName,
      aliases,
      serving: patch.serving ?? item.serving,
      calories: patch.calories === undefined ? item.calories : safeNumber(patch.calories),
      protein: patch.protein === undefined ? item.protein : safeNumber(patch.protein),
      carbs: patch.carbs === undefined ? item.carbs : safeNumber(patch.carbs),
      fat: patch.fat === undefined ? item.fat : safeNumber(patch.fat),
      updatedAt: now
    };
  };

  const nextFoodMemories = state.foodMemories.map((item) => {
    const sameId = item.id === matchId;
    const sameName = matchedMemory ? false : normalize(item.name) === normalize(matchedLabel?.name ?? "");
    return sameId || sameName ? applyPatch(item) : item;
  });

  const nextNutritionLabels = state.nutritionLabels.map((item) => {
    const sameId = item.id === matchId;
    const sameName = normalize(item.name) === normalize(matchedMemory?.name ?? matchedLabel?.name ?? "");
    return sameId || sameName ? applyPatch(item) : item;
  });

  const updatedName =
    nextFoodMemories.find((item) => item.id === matchId)?.name ??
    nextNutritionLabels.find((item) => item.id === matchId)?.name;

  return {
    state: {
      ...state,
      foodMemories: nextFoodMemories,
      nutritionLabels: nextNutritionLabels
    },
    updated: true,
    updatedName
  };
}

export function updateFoodMemoryById(
  state: AtlasPrototypeState,
  id: string,
  patch: Partial<Pick<FoodMemory, "name" | "serving" | "calories" | "protein" | "carbs" | "fat">> & { aliases?: string[]; brand?: string }
) {
  const matchedMemory = state.foodMemories.find((item) => item.id === id);
  const matchedLabel = state.nutritionLabels.find((item) => item.id === id);
  const originalName = matchedMemory?.name ?? matchedLabel?.name;
  if (!originalName) return { state, updated: false };

  const now = new Date().toISOString();
  const applyPatch = <T extends FoodMemory>(item: T): T => {
    const nextName = patch.name?.trim() ? patch.name.trim().toLowerCase() : item.name;
    const aliases = uniqueLower([
      ...item.aliases,
      item.name,
      originalName,
      ...(patch.aliases ?? [])
    ]).filter((alias) => normalize(alias) !== normalize(nextName));
    return {
      ...item,
      name: nextName,
      aliases,
      serving: patch.serving ?? item.serving,
      calories: patch.calories === undefined ? item.calories : safeNumber(patch.calories),
      protein: patch.protein === undefined ? item.protein : safeNumber(patch.protein),
      carbs: patch.carbs === undefined ? item.carbs : safeNumber(patch.carbs),
      fat: patch.fat === undefined ? item.fat : safeNumber(patch.fat),
      updatedAt: now
    };
  };

  const nextFoodMemories = state.foodMemories.map((item) => {
    const sameId = item.id === id;
    const sameName = normalize(item.name) === normalize(originalName);
    return sameId || sameName ? applyPatch(item) : item;
  });

  const nextNutritionLabels = state.nutritionLabels.map((item) => {
    const sameId = item.id === id;
    const sameName = normalize(item.name) === normalize(originalName);
    if (!sameId && !sameName) return item;
    return {
      ...applyPatch(item),
      brand: patch.brand ?? item.brand
    };
  });

  const updatedName =
    nextFoodMemories.find((item) => item.id === id)?.name ??
    nextNutritionLabels.find((item) => item.id === id)?.name;

  return {
    state: {
      ...state,
      foodMemories: nextFoodMemories,
      nutritionLabels: nextNutritionLabels
    },
    updated: true,
    updatedName
  };
}

export function addFoodMemoryAlias(state: AtlasPrototypeState, id: string, alias: string) {
  const trimmed = alias.trim();
  if (!trimmed) return { state, updated: false };
  const existing = state.foodMemories.find((item) => item.id === id) ?? state.nutritionLabels.find((item) => item.id === id);
  if (!existing) return { state, updated: false };
  return updateFoodMemoryById(state, id, {
    aliases: uniqueLower([...existing.aliases, trimmed])
  });
}

export function removeFoodMemoryAlias(state: AtlasPrototypeState, id: string, alias: string) {
  const key = normalize(alias);
  if (!key) return { state, updated: false };
  const apply = <T extends FoodMemory>(item: T): T => ({
    ...item,
    aliases: item.aliases.filter((value) => normalize(value) !== key),
    updatedAt: new Date().toISOString()
  });
  const hasMatch =
    state.foodMemories.some((item) => item.id === id && item.aliases.some((value) => normalize(value) === key)) ||
    state.nutritionLabels.some((item) => item.id === id && item.aliases.some((value) => normalize(value) === key));
  if (!hasMatch) return { state, updated: false };
  return {
    state: {
      ...state,
      foodMemories: state.foodMemories.map((item) => (item.id === id ? apply(item) : item)),
      nutritionLabels: state.nutritionLabels.map((item) => (item.id === id ? apply(item) : item))
    },
    updated: true
  };
}

export function deleteFoodMemoryById(state: AtlasPrototypeState, id: string) {
  const matchedMemory = state.foodMemories.find((item) => item.id === id);
  const matchedLabel = state.nutritionLabels.find((item) => item.id === id);
  const originalName = matchedMemory?.name ?? matchedLabel?.name;
  if (!originalName) return { state, deleted: false };

  const deleteNutritionLabel = Boolean(matchedLabel);
  const nextFoodMemories = state.foodMemories.filter((item) => {
    if (item.id === id) return false;
    return deleteNutritionLabel ? normalize(item.name) !== normalize(originalName) : true;
  });
  const nextNutritionLabels = state.nutritionLabels.filter((item) => item.id !== id);

  return {
    state: {
      ...state,
      foodMemories: nextFoodMemories,
      nutritionLabels: nextNutritionLabels
    },
    deleted: true
  };
}

export function upsertExerciseMemories(
  state: AtlasPrototypeState,
  exercises: WorkoutExercise[],
  usedAt = new Date().toISOString()
): AtlasPrototypeState {
  const memories = exercises.reduce((items, exercise) => {
    const name = displayExerciseName(exercise);
    if (!name) return items;
    const key = normalize(name);
    const existing = items.find((item) => normalize(item.name) === key || item.id === exercise.catalogExerciseId);
    const aliases = uniqueLower([
      ...(existing?.aliases ?? []),
      exercise.name,
      exercise.normalizedName ?? "",
      name
    ]);
    const next: ExerciseMemory = {
      id: exercise.catalogExerciseId ?? existing?.id ?? `exercise-${key || Date.now()}`,
      name,
      aliases,
      bodyPart: exercise.bodyPart ?? existing?.bodyPart,
      target: exercise.target ?? existing?.target,
      equipment: exercise.equipment ?? existing?.equipment,
      imageUrl: existing?.imageUrl,
      source: exercise.matchSource === "exercisedb" ? "exercisedb" : existing?.source ?? "manual",
      updatedAt: usedAt,
      lastUsedAt: usedAt,
      totalSessions: (existing?.totalSessions ?? 0) + 1
    };

    return [next, ...items.filter((item) => normalize(item.name) !== key && item.id !== next.id)];
  }, state.exerciseMemories);

  return {
    ...state,
    exerciseMemories: memories
  };
}

export function matchExerciseMemory(input: string, memories: ExerciseMemory[]) {
  const normalized = normalize(input);
  return memories.find((memory) => {
    const candidates = [memory.name, ...memory.aliases].map(normalize);
    return candidates.some((candidate) => candidate && (normalized.includes(candidate) || candidate.includes(normalized)));
  });
}

export function displayExerciseName(exercise: WorkoutExercise) {
  return exercise.normalizedName?.trim() || exercise.name.trim();
}

export function normalizeExerciseName(exercise: WorkoutExercise | string) {
  return normalize(typeof exercise === "string" ? exercise : displayExerciseName(exercise));
}

function setScore(set: WorkoutSet) {
  const reps = safeNumber(set.reps);
  const weight = safeNumber(set.weightKg);
  const duration = safeNumber(set.durationMinutes);
  return weight * 100000 + reps * 100 + duration;
}

function appendCoachMessagePair(messages: CoachMessage[], userContent: string, assistantContent: string) {
  const now = new Date().toISOString();
  return [
    ...messages,
    { id: `coach-user-${Date.now()}`, role: "user" as const, content: userContent, createdAt: now },
    { id: `coach-assistant-${Date.now()}`, role: "assistant" as const, content: assistantContent, createdAt: now }
  ];
}

function normalize(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
}

function findMatchingMemory<T extends FoodMemory>(matchText: string, memories: T[]) {
  const normalized = normalize(matchText);
  const matchTokens = meaningfulTokens(normalized);
  return memories.find((memory) => {
    const candidates = [memory.name, ...memory.aliases].map(normalize).filter(Boolean);
    return candidates.some((candidate) => {
      const candidateTokens = meaningfulTokens(candidate);
      return normalized.includes(candidate) ||
        candidate.includes(normalized) ||
        (matchTokens.length > 0 && matchTokens.every((token) => candidateTokens.includes(token)));
    });
  });
}

function uniqueLower(values: string[]) {
  return Array.from(new Set(values.filter((value) => value.trim()).map((value) => value.toLowerCase().trim())));
}

function meaningfulTokens(value: string) {
  return normalize(value).split(" ").filter((token) => token && !["the", "a", "an", "of", "from", "product", "food"].includes(token));
}

function safeNumber(value: unknown) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function zeroMacros(): MacroTotals {
  return { calories: 0, protein: 0, carbs: 0, fat: 0 };
}
