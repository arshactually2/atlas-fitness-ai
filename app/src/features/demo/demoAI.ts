import { env, hasOpenAIConfig } from "../../lib/env";
import type { ParsedMeal, ParsedWorkout } from "../../types/domain";
import * as FileSystem from "expo-file-system/legacy";
import { Buffer } from "buffer";
import type { FoodImageAnalysis, FoodImageMode, FoodMemory, NutritionLabelMemory } from "./atlasPrototypeTypes";
import { foodImageAnalysisToNutritionLabel } from "./foodImageMemory";

export type DemoLogKind = "meal" | "workout";

export type DemoParseResult = {
  parsed: ParsedMeal | ParsedWorkout;
  coachReply: string;
};

export type DemoParseContext = {
  foodMemories?: FoodMemory[];
  usedMemory?: string[];
};

export type CoachChatMessage = {
  role: "user" | "assistant";
  content: string;
};

export async function transcribeAudioWithOpenAI(uri: string) {
  if (!hasOpenAIConfig) {
    throw new Error("Add EXPO_PUBLIC_OPENAI_API_KEY to .env to test voice transcription.");
  }

  const formData = new FormData();
  formData.append("file", {
    uri,
    name: "atlas-voice-log.m4a",
    type: "audio/m4a"
  } as unknown as Blob);
  formData.append("model", "gpt-4o-mini-transcribe");

  const response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.openAIKey}`
    },
    body: formData
  });

  if (!response.ok) {
    throw new Error(await response.text());
  }

  const data = await response.json();
  return String(data.text ?? "");
}

export async function synthesizeCoachReplyWithOpenAI(text: string) {
  if (!hasOpenAIConfig) {
    throw new Error("Add EXPO_PUBLIC_OPENAI_API_KEY to .env to test OpenAI voice feedback.");
  }

  const response = await fetch("https://api.openai.com/v1/audio/speech", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.openAIKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: "gpt-4o-mini-tts",
      voice: "marin",
      input: text,
      response_format: "mp3",
      instructions:
        "Speak like a calm, warm fitness coach. Natural, concise, encouraging, and conversational. Do not sound robotic or like a navigation assistant."
    })
  });

  if (!response.ok) {
    throw new Error(await response.text());
  }

  const audioBuffer = await response.arrayBuffer();
  const base64Audio = Buffer.from(audioBuffer).toString("base64");
  const audioUri = `${FileSystem.cacheDirectory}atlas-coach-reply-${Date.now()}.mp3`;
  await FileSystem.writeAsStringAsync(audioUri, base64Audio, {
    encoding: FileSystem.EncodingType.Base64
  });
  return audioUri;
}

export async function askCoachWithOpenAI(input: string, messages: CoachChatMessage[], logs: unknown) {
  if (!hasOpenAIConfig) {
    return "I can chat properly once the OpenAI key is configured. For now, try logging a meal or workout.";
  }

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.openAIKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: "gpt-4.1-mini",
      messages: [
        {
          role: "system",
          content:
            "You are Atlas, a concise, warm AI fitness coach. Answer naturally like a coach. Use the user's recent local meals, workouts, targets, remaining macros, and food memories when useful. Keep answers short unless the user asks for detail. If the user asks what to train, suggest a practical workout based on recent workout context and recovery. Do not create logs in chat replies; logging is handled by the app when intent is explicit."
        },
        {
          role: "user",
          content: `Recent logs JSON: ${JSON.stringify(logs).slice(0, 5000)}`
        },
        ...messages.slice(-8),
        { role: "user", content: input }
      ]
    })
  });

  if (!response.ok) {
    throw new Error(await response.text());
  }

  const data = await response.json();
  return String(data.choices?.[0]?.message?.content ?? "I could not generate a reply.");
}

export async function parseDemoInput(kind: DemoLogKind, input: string, context: DemoParseContext = {}): Promise<DemoParseResult> {
  if (!hasOpenAIConfig) {
    const parsed = kind === "meal" ? fallbackMeal(input, context) : fallbackWorkout(input);
    const withContext = {
      ...parsed,
      usedMemory: context.usedMemory ?? [],
      clarificationNeeded: parsed.confidence < 0.45,
      clarificationQuestion: parsed.confidence < 0.45 ? "What quantity or serving size should I use before saving this?" : undefined
    };
    return {
      parsed: withContext,
      coachReply:
        kind === "meal"
          ? mealReply(withContext as ParsedMeal)
          : "Logged your workout. Add an OpenAI key for more detailed set parsing."
    };
  }

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.openAIKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: "gpt-4.1-mini",
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            kind === "meal"
              ? "You are Atlas, an AI fitness coach. Return JSON only with this exact shape: {\"parsed\":{\"foods\":[{\"name\":\"string\",\"quantity\":\"string\",\"calories\":number,\"protein\":number,\"carbs\":number,\"fat\":number,\"confidence\":number}],\"calories\":number,\"protein\":number,\"carbs\":number,\"fat\":number,\"confidence\":number,\"memoryNames\":[],\"usedMemory\":[],\"clarificationNeeded\":boolean,\"clarificationQuestion\":\"string or empty\"},\"coachReply\":\"one short sentence summarizing the likely log and key macros\"}. Use supplied food memories first when the user references remembered foods. Estimate generic foods conservatively. If quantity, product, or intent is unclear, set clarificationNeeded true and ask one short question. Never invent a precise serving for an unclear remembered product."
              : "You are Atlas, an AI fitness coach. Return JSON only with this exact shape: {\"parsed\":{\"exercises\":[{\"name\":\"string\",\"normalizedName\":\"string optional\",\"bodyPart\":\"string optional\",\"target\":\"string optional\",\"equipment\":\"string optional\",\"sets\":[{\"reps\":number,\"weightKg\":number,\"durationMinutes\":number,\"completed\":boolean}],\"notes\":\"string\"}],\"confidence\":number,\"notes\":\"string\",\"usedMemory\":[],\"clarificationNeeded\":boolean,\"clarificationQuestion\":\"string or empty\"},\"coachReply\":\"one short sentence summarizing the likely workout log\"}. If sets, reps, exercise, or weight are unclear, set clarificationNeeded true and ask one short question. Do not add programming advice."
        },
        {
          role: "user",
          content: JSON.stringify({
            input,
            relevantFoodMemories: (context.foodMemories ?? []).slice(0, 8).map((memory) => ({
              name: memory.name,
              aliases: memory.aliases,
              serving: memory.serving,
              calories: memory.calories,
              protein: memory.protein,
              carbs: memory.carbs,
              fat: memory.fat,
              source: memory.source
            }))
          })
        }
      ]
    })
  });

  if (!response.ok) {
    throw new Error(await response.text());
  }

  const data = await response.json();
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error("OpenAI returned no parser content.");

  const decoded = JSON.parse(content);
  const parsed =
    kind === "meal"
      ? normalizeMeal(decoded.parsed ?? decoded, input, context)
      : normalizeWorkout(decoded.parsed ?? decoded, input, context);
  return {
    parsed,
    coachReply:
      typeof decoded.coachReply === "string" && decoded.coachReply.trim()
        ? decoded.coachReply.trim()
        : kind === "meal"
          ? mealReply(parsed as ParsedMeal)
          : "Logged your workout."
  };
}

export async function extractNutritionLabelWithOpenAI(imageUri: string): Promise<NutritionLabelMemory> {
  return foodImageAnalysisToNutritionLabel(await analyzeFoodImageWithOpenAI(imageUri, "nutrition_label"));
}

export async function analyzeFoodImageWithOpenAI(imageUri: string, mode: FoodImageMode): Promise<FoodImageAnalysis> {
  if (!hasOpenAIConfig) {
    throw new Error("Add EXPO_PUBLIC_OPENAI_API_KEY to analyze food images.");
  }
  const base64Image = await FileSystem.readAsStringAsync(imageUri, {
    encoding: FileSystem.EncodingType.Base64
  });

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.openAIKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: "gpt-4.1-mini",
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: foodImageSystemPrompt(mode)
        },
        {
          role: "user",
          content: [
            { type: "text", text: foodImageUserPrompt(mode) },
            { type: "image_url", image_url: { url: `data:image/jpeg;base64,${base64Image}` } }
          ]
        }
      ]
    })
  });

  if (!response.ok) {
    throw new Error(await response.text());
  }

  const data = await response.json();
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error("OpenAI returned no food image content.");

  const decoded = JSON.parse(content);
  const detectedMode = normalizeFoodImageMode(decoded.imageType ?? decoded.mode, mode);
  return {
    mode: detectedMode,
    imageUri,
    name: stringValue(decoded.name ?? decoded.productName ?? decoded.foodName, "uploaded food"),
    brand: typeof decoded.brand === "string" ? decoded.brand : undefined,
    serving: stringValue(decoded.serving, "serving"),
    calories: macroNumber(decoded.calories),
    protein: macroNumber(decoded.protein),
    carbs: macroNumber(decoded.carbs),
    fat: macroNumber(decoded.fat),
    confidence: clampConfidence(decoded.confidence),
    aliases: Array.isArray(decoded.aliases) ? decoded.aliases.filter((alias: unknown) => typeof alias === "string") : [],
    missingFields: Array.isArray(decoded.missingFields) ? decoded.missingFields.filter((field: unknown) => typeof field === "string") : [],
    notes: typeof decoded.notes === "string" ? decoded.notes : undefined,
    perServing: typeof decoded.perServing === "boolean" ? decoded.perServing : mode !== "prepared_food"
  };
}

function foodImageSystemPrompt(mode: FoodImageMode) {
  const base =
    "You are Atlas, a nutrition image extraction assistant. Return JSON only with this exact shape: {\"imageType\":\"nutrition_label|food_package|prepared_food\",\"name\":\"string\",\"brand\":\"string or empty\",\"serving\":\"string\",\"calories\":number,\"protein\":number,\"carbs\":number,\"fat\":number,\"confidence\":number,\"aliases\":[\"string\"],\"missingFields\":[\"string\"],\"notes\":\"string\",\"perServing\":boolean}. Use grams for macros. If a value is unreadable, return 0 and include it in missingFields. Confidence must be 0 to 1.";
  if (mode === "nutrition_label") {
    return `${base} The image should be a nutrition label. Prefer per-serving values exactly from the label.`;
  }
  if (mode === "food_package") {
    return `${base} The image may be food packaging or prepared/plated food. If it is packaging, set imageType to food_package, identify the product, and extract visible nutrition facts. If it is a plated or prepared meal, set imageType to prepared_food and estimate the whole visible meal conservatively.`;
  }
  return `${base} The image should be prepared/plated food. Estimate the whole visible meal conservatively. Mark values as estimates in notes and set perServing false.`;
}

function foodImageUserPrompt(mode: FoodImageMode) {
  if (mode === "nutrition_label") return "Read this nutrition label and extract per-serving macros.";
  if (mode === "food_package") return "Analyze this food or package photo. Classify whether it is packaging or prepared food, then extract or estimate nutrition.";
  return "Estimate the nutrition for this prepared food photo.";
}

function normalizeFoodImageMode(value: unknown, fallback: FoodImageMode): FoodImageMode {
  if (value === "nutrition_label" || value === "food_package" || value === "prepared_food") return value;
  const text = typeof value === "string" ? value.toLowerCase() : "";
  if (text.includes("label")) return "nutrition_label";
  if (text.includes("prepared") || text.includes("meal") || text.includes("plate")) return "prepared_food";
  if (text.includes("package") || text.includes("packaging")) return "food_package";
  return fallback;
}

function fallbackMeal(input: string, context: DemoParseContext = {}): ParsedMeal {
  if (context.foodMemories?.length) {
    const foods = context.foodMemories.map((memory) => ({
      name: memory.name,
      quantity: memory.serving ?? "remembered serving",
      calories: memory.calories,
      protein: memory.protein,
      carbs: memory.carbs,
      fat: memory.fat,
      confidence: 0.82
    }));
    const totals = foods.reduce(
      (acc, food) => ({
        calories: acc.calories + food.calories,
        protein: acc.protein + food.protein,
        carbs: acc.carbs + food.carbs,
        fat: acc.fat + food.fat
      }),
      zeroMacros()
    );
    return {
      foods,
      ...totals,
      confidence: 0.82,
      memoryNames: context.usedMemory ?? context.foodMemories.map((memory) => memory.name),
      usedMemory: context.usedMemory ?? context.foodMemories.map((memory) => memory.name)
    };
  }

  const lower = input.toLowerCase();
  const skyrGrams = gramsFor(lower, "skyr") ?? gramsFor(lower, "skyer");
  const oatsGrams = gramsFor(lower, "oats") ?? gramsFor(lower, "oat");
  const chickenGrams = gramsFor(lower, "chicken");
  const bananaCount = lower.includes("banana") ? 1 : 0;
  const proteinShake = lower.includes("protein shake") || lower.includes("protein");

  const skyr = per100(skyrGrams, { calories: 63, protein: 11, carbs: 4, fat: 0.2 });
  const oats = per100(oatsGrams, { calories: 389, protein: 17, carbs: 66, fat: 7 });
  const chicken = per100(chickenGrams, { calories: 165, protein: 31, carbs: 0, fat: 4 });
  const banana = bananaCount ? { calories: 105, protein: 1, carbs: 27, fat: 0 } : zeroMacros();
  const shake = proteinShake ? { calories: 180, protein: 25, carbs: 6, fat: 3 } : zeroMacros();
  const explicitCalories = numberBefore(lower, "cal");

  const calories = explicitCalories ?? sum(skyr.calories, oats.calories, chicken.calories, banana.calories, shake.calories);
  const protein = sum(skyr.protein, oats.protein, chicken.protein, banana.protein, shake.protein);
  const carbs = sum(skyr.carbs, oats.carbs, chicken.carbs, banana.carbs, shake.carbs);
  const fat = sum(skyr.fat, oats.fat, chicken.fat, banana.fat, shake.fat);

  return {
    foods: [{ name: input, quantity: "demo estimate", calories, protein, carbs, fat, confidence: 0.35 }],
    calories,
    protein,
    carbs,
    fat,
    confidence: 0.35,
    memoryNames: []
  };
}

function fallbackWorkout(input: string): ParsedWorkout {
  const parsedExercises = parseLocalWorkoutExercises(input);
  if (parsedExercises.length) {
    return {
      exercises: parsedExercises,
      confidence: 0.72,
      notes: "Local workout parser used."
    };
  }

  return {
    exercises: [{ name: input, sets: [], notes: "Demo parser: add OpenAI key for structured sets." }],
    confidence: 0.25,
    notes: "Local fallback parser used."
  };
}

function parseLocalWorkoutExercises(input: string): ParsedWorkout["exercises"] {
  const lower = input.toLowerCase();
  const seen = new Set<string>();
  const knownExercises = [
    "bench press",
    "squat",
    "squats",
    "deadlift",
    "bicep curls",
    "bicep curl",
    "tricep extensions",
    "tricep extension",
    "lat pulldown",
    "shoulder press"
  ];

  return knownExercises.flatMap((name) => {
    const match = lower.match(new RegExp(`\\b${name.replace(/\s+/g, "\\s+")}\\b`));
    if (!match) return [];
    const normalizedName = name.endsWith("s") ? name.slice(0, -1) : name;
    if (seen.has(normalizedName)) return [];
    seen.add(normalizedName);
    const index = match.index ?? lower.indexOf(name);
    const around = lower.slice(Math.max(0, index - 32), Math.min(lower.length, index + name.length + 72));
    const setsMatch = around.match(/(\d+)\s*(?:sets?|x|by)\s*(?:of\s*)?(\d+)?/);
    const weightMatch = around.match(/(?:at|for|with)?\s*(\d+(?:\.\d+)?)\s*(?:kg|kilo|kilos|kilograms)/);
    const repsFromAfter = around.match(/(\d+)\s*(?:reps?|rep)/);
    const setCount = setsMatch?.[1] ? Number(setsMatch[1]) : undefined;
    const reps = setsMatch?.[2] ? Number(setsMatch[2]) : repsFromAfter?.[1] ? Number(repsFromAfter[1]) : undefined;
    const weightKg = weightMatch?.[1] ? Number(weightMatch[1]) : undefined;
    const sets = setCount
      ? Array.from({ length: setCount }, () => ({ reps, weightKg, completed: true }))
      : reps || weightKg
        ? [{ reps, weightKg, completed: true }]
        : [];

    return [
      {
        name: normalizedName,
        normalizedName,
        sets,
        notes: sets.length ? undefined : "Sets/reps missing"
      }
    ];
  });
}

function numberBefore(value: string, token: string) {
  const match = value.match(new RegExp(`(\\d+(?:\\.\\d+)?)\\s*${token}`));
  return match ? Number(match[1]) : undefined;
}

function gramsFor(value: string, food: string) {
  const before = value.match(new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(?:g|gram|grams)?\\s+(?:of\\s+)?${food}`));
  const after = value.match(new RegExp(`${food}\\s+(?:of\\s+)?(\\d+(?:\\.\\d+)?)\\s*(?:g|gram|grams)?`));
  return before || after ? Number((before ?? after)?.[1]) : undefined;
}

function normalizeMeal(value: any, input: string, context: DemoParseContext = {}): ParsedMeal {
  const foodsSource = Array.isArray(value.foods) ? value.foods : [];
  const foods = foodsSource.map((food: any) => ({
    name: stringValue(food.name, "Meal"),
    quantity: stringValue(food.quantity, "estimated serving"),
    calories: macroNumber(food.calories),
    protein: macroNumber(food.protein ?? food.protein_g ?? food.proteinGrams),
    carbs: macroNumber(food.carbs ?? food.carbohydrates ?? food.carbs_g ?? food.carbsGrams),
    fat: macroNumber(food.fat ?? food.fat_g ?? food.fatGrams),
    confidence: clampConfidence(food.confidence)
  }));

  const totals = foods.reduce(
    (acc: { calories: number; protein: number; carbs: number; fat: number }, food: ParsedMeal["foods"][number]) => ({
      calories: acc.calories + food.calories,
      protein: acc.protein + food.protein,
      carbs: acc.carbs + food.carbs,
      fat: acc.fat + food.fat
    }),
    zeroMacros()
  );

  const fallback = fallbackMeal(input);
  const meal = {
    foods: foods.length ? foods : fallback.foods,
    calories: macroNumber(value.calories ?? value.totalCalories ?? value.totals?.calories, totals.calories || fallback.calories),
    protein: macroNumber(value.protein ?? value.protein_g ?? value.totals?.protein, totals.protein || fallback.protein),
    carbs: macroNumber(value.carbs ?? value.carbohydrates ?? value.carbs_g ?? value.totals?.carbs, totals.carbs || fallback.carbs),
    fat: macroNumber(value.fat ?? value.fat_g ?? value.totals?.fat, totals.fat || fallback.fat),
    confidence: clampConfidence(value.confidence),
    memoryNames: Array.isArray(value.memoryNames) ? value.memoryNames : [],
    usedMemory: Array.isArray(value.usedMemory) ? value.usedMemory : context.usedMemory ?? [],
    clarificationNeeded: Boolean(value.clarificationNeeded),
    clarificationQuestion:
      typeof value.clarificationQuestion === "string" && value.clarificationQuestion.trim()
        ? value.clarificationQuestion.trim()
        : undefined
  };

  return {
    ...meal,
    foods: meal.foods.map((food: ParsedMeal["foods"][number]) => ({
      ...food,
      calories: macroNumber(food.calories),
      protein: macroNumber(food.protein),
      carbs: macroNumber(food.carbs),
      fat: macroNumber(food.fat)
    }))
  };
}

function normalizeWorkout(value: any, input: string, context: DemoParseContext = {}): ParsedWorkout {
  const exercises = Array.isArray(value.exercises) && value.exercises.length ? value.exercises : fallbackWorkout(input).exercises;
  return {
    exercises: exercises.map((exercise: any) => ({
      name: stringValue(exercise.name, input),
      catalogExerciseId: typeof exercise.catalogExerciseId === "string" ? exercise.catalogExerciseId : undefined,
      normalizedName: typeof exercise.normalizedName === "string" ? exercise.normalizedName : undefined,
      bodyPart: typeof exercise.bodyPart === "string" ? exercise.bodyPart : undefined,
      target: typeof exercise.target === "string" ? exercise.target : undefined,
      equipment: typeof exercise.equipment === "string" ? exercise.equipment : undefined,
      matchSource: exercise.matchSource === "exercisedb" || exercise.matchSource === "manual" || exercise.matchSource === "memory" ? exercise.matchSource : undefined,
      notes: typeof exercise.notes === "string" ? exercise.notes : undefined,
      sets: Array.isArray(exercise.sets)
        ? exercise.sets.map((set: any) => ({
            reps: optionalNumber(set.reps),
            weightKg: optionalNumber(set.weightKg ?? set.weight_kg ?? set.weight),
            durationMinutes: optionalNumber(set.durationMinutes ?? set.duration_minutes),
            completed: typeof set.completed === "boolean" ? set.completed : undefined
          }))
        : []
    })),
    confidence: clampConfidence(value.confidence),
    notes: typeof value.notes === "string" ? value.notes : undefined,
    usedMemory: Array.isArray(value.usedMemory) ? value.usedMemory : context.usedMemory ?? [],
    clarificationNeeded: Boolean(value.clarificationNeeded),
    clarificationQuestion:
      typeof value.clarificationQuestion === "string" && value.clarificationQuestion.trim()
        ? value.clarificationQuestion.trim()
        : undefined
  };
}

export function mealReply(parsed: ParsedMeal) {
  return `Logged ${Math.round(parsed.calories)} calories with ${Math.round(parsed.protein)} grams protein, ${Math.round(parsed.carbs)} grams carbs, and ${Math.round(parsed.fat)} grams fat.`;
}

function macroNumber(value: unknown, fallback = 0) {
  const number = typeof value === "string" ? Number(value.replace(/[^\d.-]/g, "")) : Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function optionalNumber(value: unknown) {
  const number = macroNumber(value, Number.NaN);
  return Number.isFinite(number) ? number : undefined;
}

function stringValue(value: unknown, fallback: string) {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function clampConfidence(value: unknown) {
  const number = macroNumber(value, 0.5);
  return Math.max(0, Math.min(1, number));
}

function per100(grams: number | undefined, macros: { calories: number; protein: number; carbs: number; fat: number }) {
  if (!grams) return zeroMacros();
  const multiplier = grams / 100;
  return {
    calories: macros.calories * multiplier,
    protein: macros.protein * multiplier,
    carbs: macros.carbs * multiplier,
    fat: macros.fat * multiplier
  };
}

function zeroMacros() {
  return { calories: 0, protein: 0, carbs: 0, fat: 0 };
}

function sum(...values: number[]) {
  return values.reduce((total, value) => total + value, 0);
}
