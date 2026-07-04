import * as FileSystem from "expo-file-system/legacy";
import { env, hasOpenAIConfig, hasSupabaseConfig } from "../../lib/env";
import type { MealFood, ParsedMeal, ParsedWorkout, WorkoutExercise, WorkoutSet } from "../../types/domain";
import type { FoodImageAnalysis, FoodImageMode, FoodMemory } from "./atlasPrototypeTypes";
import {
  analyzeFoodImageWithOpenAI,
  askCoachWithOpenAI,
  parseDemoInput,
  synthesizeCoachReplyWithOpenAI,
  transcribeAudioWithOpenAI,
  type CoachChatMessage,
  type DemoParseContext,
  type DemoParseResult
} from "./demoAI";

export type AtlasAIClient = {
  transcribeAudio: (uri: string) => Promise<string>;
  parseMeal: (input: string, context?: DemoParseContext & { profile?: unknown }) => Promise<DemoParseResult>;
  parseWorkout: (input: string, context?: DemoParseContext & { profile?: unknown }) => Promise<DemoParseResult>;
  askCoach: (input: string, messages: CoachChatMessage[], context: unknown) => Promise<string>;
  analyzeFoodImage: (imageUri: string, mode: FoodImageMode) => Promise<FoodImageAnalysis>;
  synthesizeSpeech: (text: string) => Promise<string>;
};

export const hasAtlasAIConfig = hasSupabaseConfig || hasOpenAIConfig;

export const atlasAIClient: AtlasAIClient = {
  async transcribeAudio(uri) {
    if (hasSupabaseConfig) {
      try {
        const formData = new FormData();
        formData.append("file", {
          uri,
          name: "atlas-voice-log.m4a",
          type: "audio/m4a"
        } as unknown as Blob);
        const data = await invokeFunction<{ text: string }>("transcribe-audio", formData, false);
        return String(data.text ?? "");
      } catch (error) {
        if (!hasOpenAIConfig) throw backendError("transcribe-audio", error);
      }
    }
    return transcribeAudioWithOpenAI(uri);
  },

  async parseMeal(input, context = {}) {
    if (hasSupabaseConfig) {
      try {
        const data = await supabaseInvoke<DemoParseResult>("parse-meal", {
          input,
          memory: context.foodMemories ?? [],
          usedMemory: context.usedMemory ?? [],
          profile: context.profile
        });
        return normalizeParseResult(data, "meal", input);
      } catch (error) {
        if (!hasOpenAIConfig) throw backendError("parse-meal", error);
      }
    }
    return parseDemoInput("meal", input, context);
  },

  async parseWorkout(input, context = {}) {
    if (hasSupabaseConfig) {
      try {
        const data = await supabaseInvoke<DemoParseResult>("parse-workout", {
          input,
          usedMemory: context.usedMemory ?? [],
          profile: context.profile
        });
        return normalizeParseResult(data, "workout", input);
      } catch (error) {
        if (!hasOpenAIConfig) throw backendError("parse-workout", error);
      }
    }
    return parseDemoInput("workout", input, context);
  },

  async askCoach(input, messages, context) {
    if (hasSupabaseConfig) {
      try {
        const data = await supabaseInvoke<{ coachReply: string; reply?: string }>("coach-chat", {
          input,
          messages,
          context
        });
        return String(data.coachReply ?? data.reply ?? "");
      } catch (error) {
        if (!hasOpenAIConfig) throw backendError("coach-chat", error);
      }
    }
    return askCoachWithOpenAI(input, messages, context);
  },

  async analyzeFoodImage(imageUri, mode) {
    if (hasSupabaseConfig) {
      try {
        const base64Image = await FileSystem.readAsStringAsync(imageUri, {
          encoding: FileSystem.EncodingType.Base64
        });
        const data = await supabaseInvoke<FoodImageAnalysis>("analyze-food-image", {
          imageBase64: base64Image,
          mode
        });
        return {
          ...data,
          mode: data.mode ?? mode,
          imageUri
        };
      } catch (error) {
        if (!hasOpenAIConfig) throw backendError("analyze-food-image", error);
      }
    }
    return analyzeFoodImageWithOpenAI(imageUri, mode);
  },

  async synthesizeSpeech(text) {
    if (hasSupabaseConfig) {
      try {
        const data = await supabaseInvoke<{ audioBase64: string; contentType?: string }>("synthesize-speech", { text });
        const audioUri = `${FileSystem.cacheDirectory}atlas-coach-reply-${Date.now()}.mp3`;
        await FileSystem.writeAsStringAsync(audioUri, data.audioBase64, {
          encoding: FileSystem.EncodingType.Base64
        });
        return audioUri;
      } catch (error) {
        if (!hasOpenAIConfig) throw backendError("synthesize-speech", error);
      }
    }
    return synthesizeCoachReplyWithOpenAI(text);
  }
};

async function supabaseInvoke<T>(name: string, body: unknown): Promise<T> {
  return invokeFunction<T>(name, JSON.stringify(body));
}

async function invokeFunction<T>(name: string, body: BodyInit, json = true): Promise<T> {
  const response = await fetch(`${env.supabaseUrl.replace(/\/$/, "")}/functions/v1/${name}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.supabaseAnonKey}`,
      apikey: env.supabaseAnonKey,
      ...(json ? { "Content-Type": "application/json" } : {})
    },
    body
  });
  const text = await response.text();
  if (!response.ok) throw backendError(name, text || `HTTP ${response.status}`);
  if (!text) throw backendError(name, "Function returned an empty response.");
  try {
    return JSON.parse(text) as T;
  } catch {
    throw backendError(name, `Function returned invalid JSON: ${text.slice(0, 240)}`);
  }
}

function backendError(functionName: string, error: unknown) {
  const message =
    typeof error === "string"
      ? error
      : error instanceof Error
        ? error.message
        : JSON.stringify(error);
  return new Error(`${functionName} failed: ${message}`);
}

function normalizeParseResult(
  data: DemoParseResult | ParsedMeal | ParsedWorkout,
  kind: "meal" | "workout",
  input: string
): DemoParseResult {
  if ("parsed" in data) {
    return {
      ...data,
      parsed: kind === "workout" ? normalizeWorkoutFromBackend(data.parsed, input) : normalizeMealFromBackend(data.parsed, input)
    };
  }
  return {
    parsed: kind === "workout" ? normalizeWorkoutFromBackend(data, input) : normalizeMealFromBackend(data, input),
    coachReply:
      kind === "meal"
        ? `Reviewed ${input}.`
        : "Reviewed your workout.",
  };
}

function normalizeMealFromBackend(value: unknown, input: string): ParsedMeal {
  const source = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const rawFoods = Array.isArray(source.foods) && source.foods.length ? source.foods : [{ name: input, quantity: "estimated serving" }];
  const foods: MealFood[] = rawFoods.map((rawFood) => {
    const food = rawFood && typeof rawFood === "object" ? (rawFood as Record<string, unknown>) : {};
    return {
      name: stringValue(food.name, "Meal"),
      quantity: stringishValue(food.quantity) ?? "estimated serving",
      calories: numberValue(food.calories),
      protein: numberValue(food.protein ?? food.protein_g ?? food.proteinGrams),
      carbs: numberValue(food.carbs ?? food.carbohydrates ?? food.carbs_g ?? food.carbsGrams),
      fat: numberValue(food.fat ?? food.fat_g ?? food.fatGrams),
      confidence: clampConfidence(food.confidence)
    };
  });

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
    foods,
    calories: numberValue(source.calories ?? source.totalCalories ?? (source.totals as Record<string, unknown> | undefined)?.calories, totals.calories),
    protein: numberValue(source.protein ?? source.protein_g ?? (source.totals as Record<string, unknown> | undefined)?.protein, totals.protein),
    carbs: numberValue(source.carbs ?? source.carbohydrates ?? source.carbs_g ?? (source.totals as Record<string, unknown> | undefined)?.carbs, totals.carbs),
    fat: numberValue(source.fat ?? source.fat_g ?? (source.totals as Record<string, unknown> | undefined)?.fat, totals.fat),
    confidence: clampConfidence(source.confidence),
    memoryNames: stringArray(source.memoryNames),
    usedMemory: stringArray(source.usedMemory),
    clarificationNeeded: Boolean(source.clarificationNeeded),
    clarificationQuestion: optionalString(source.clarificationQuestion)
  };
}

function normalizeWorkoutFromBackend(value: unknown, input: string): ParsedWorkout {
  const source = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const rawExercises = Array.isArray(source.exercises) && source.exercises.length ? source.exercises : [{ name: input, sets: [] }];
  const exercises: WorkoutExercise[] = rawExercises
    .map((rawExercise) => {
      const exercise = rawExercise && typeof rawExercise === "object" ? (rawExercise as Record<string, unknown>) : {};
      const rawSets = Array.isArray(exercise.sets)
        ? exercise.sets
        : exercise.sets && typeof exercise.sets === "object"
          ? [exercise.sets]
          : [];
      const topLevelDuration = optionalNumber(exercise.durationMinutes ?? exercise.duration_minutes ?? exercise.duration);
      const sets: WorkoutSet[] = rawSets
        .map((rawSet) => {
          const set = rawSet && typeof rawSet === "object" ? (rawSet as Record<string, unknown>) : {};
          return {
            reps: optionalNumber(set.reps),
            weightKg: optionalNumber(set.weightKg ?? set.weight_kg ?? set.weight),
            durationMinutes: optionalNumber(set.durationMinutes ?? set.duration_minutes ?? set.duration),
            completed: typeof set.completed === "boolean" ? set.completed : true
          };
        })
        .filter((set) => set.reps !== undefined || set.weightKg !== undefined || set.durationMinutes !== undefined || set.completed);

      if (!sets.length && topLevelDuration !== undefined) {
        sets.push({ reps: undefined, weightKg: undefined, durationMinutes: topLevelDuration, completed: true });
      }

      const matchSource: WorkoutExercise["matchSource"] =
        exercise.matchSource === "exercisedb" || exercise.matchSource === "manual" || exercise.matchSource === "memory"
          ? exercise.matchSource
          : undefined;

      return {
        name: stringValue(exercise.name, input.slice(0, 80) || "workout"),
        catalogExerciseId: optionalString(exercise.catalogExerciseId),
        normalizedName: optionalString(exercise.normalizedName),
        bodyPart: optionalString(exercise.bodyPart),
        target: optionalString(exercise.target),
        equipment: optionalString(exercise.equipment),
        matchSource,
        notes: optionalString(exercise.notes),
        sets
      };
    })
    .filter((exercise) => exercise.name.trim());

  return {
    exercises: exercises.length ? exercises : [{ name: input.slice(0, 80) || "workout", sets: [] }],
    confidence: clampConfidence(source.confidence),
    notes: optionalString(source.notes),
    usedMemory: Array.isArray(source.usedMemory) ? source.usedMemory.filter((item): item is string => typeof item === "string") : [],
    clarificationNeeded: Boolean(source.clarificationNeeded),
    clarificationQuestion: optionalString(source.clarificationQuestion)
  };
}

function optionalNumber(value: unknown) {
  return numberValue(value, undefined);
}

function numberValue(value: unknown, fallback = 0) {
  const number = typeof value === "string" ? Number(value.replace(/[^\d.-]/g, "")) : Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function clampConfidence(value: unknown) {
  const number = optionalNumber(value) ?? 0.5;
  return Math.max(0, Math.min(1, number));
}

function optionalString(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function stringValue(value: unknown, fallback: string) {
  return optionalString(value) ?? fallback;
}

function stringishValue(value: unknown) {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return undefined;
}

function stringArray(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item.trim().length > 0) : [];
}

export function atlasProfileContext(profile: unknown, foodMemories: FoodMemory[]) {
  return {
    profile,
    usualFoods: foodMemories.slice(0, 12).map((memory) => ({
      name: memory.name,
      aliases: memory.aliases,
      serving: memory.serving,
      source: memory.source
    }))
  };
}
