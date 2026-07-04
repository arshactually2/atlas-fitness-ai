import AsyncStorage from "@react-native-async-storage/async-storage";
import { env } from "../../lib/env";
import type { ExerciseCatalogItem, ExerciseSearchResult } from "./atlasPrototypeTypes";

const cacheKey = "atlas.exercise.catalog.cache.v1";
const localExercises: ExerciseCatalogItem[] = [
  seedExercise("bench-press", "bench press", ["barbell bench press", "chest press"], "chest", "pectorals", "barbell"),
  seedExercise("squat", "squat", ["barbell squat", "back squat"], "upper legs", "quads", "barbell"),
  seedExercise("deadlift", "deadlift", ["barbell deadlift"], "upper legs", "glutes", "barbell"),
  seedExercise("bicep-curl", "bicep curl", ["bicep curls", "dumbbell curl"], "upper arms", "biceps", "dumbbell"),
  seedExercise("tricep-extension", "tricep extension", ["tricep extensions", "triceps extension"], "upper arms", "triceps", "cable"),
  seedExercise("lat-pulldown", "lat pulldown", ["lat pull down", "pulldown"], "back", "lats", "cable"),
  seedExercise("shoulder-press", "shoulder press", ["overhead press", "military press"], "shoulders", "delts", "dumbbell")
];

export type ExerciseCatalogProvider = {
  searchExercises(query: string): Promise<ExerciseSearchResult[]>;
  getExerciseById(id: string): Promise<ExerciseCatalogItem | null>;
};

export const exerciseCatalogService: ExerciseCatalogProvider = {
  searchExercises,
  getExerciseById
};

export async function searchExercises(query: string): Promise<ExerciseSearchResult[]> {
  const normalized = normalize(query);
  if (!normalized) return [];

  const local = searchLocalExercises(normalized);
  const cached = searchLocalExercises(normalized, await readCachedExercises());
  const remote = await searchRemoteExercises(query);

  const merged = mergeResults([...local, ...cached, ...remote]);
  if (remote.length) {
    await cacheExercises(remote);
  }
  return merged.slice(0, 5);
}

export async function getExerciseById(id: string): Promise<ExerciseCatalogItem | null> {
  const cached = [...localExercises, ...(await readCachedExercises())].find((item) => item.id === id);
  if (cached) return cached;

  const remote = await fetchExerciseById(id);
  if (remote) await cacheExercises([remote]);
  return remote;
}

export function normalizeExerciseCatalogItem(value: any): ExerciseCatalogItem {
  const now = new Date().toISOString();
  const id = stringValue(value.id ?? value.exerciseId ?? value._id ?? value.name, "manual-exercise");
  const name = stringValue(value.name ?? value.exerciseName ?? value.title, "exercise").toLowerCase();
  const aliases = arrayStrings(value.aliases ?? value.secondaryMuscles ?? value.instructions).slice(0, 8);
  const imageUrl = stringValue(value.gifUrl ?? value.imageUrl ?? value.thumbnail ?? value.media?.gif, "");
  return {
    id: normalizeId(id),
    name,
    aliases: uniqueLower([name, ...aliases]),
    bodyPart: optionalString(value.bodyPart ?? value.body_part),
    target: optionalString(value.target ?? value.targetMuscle ?? value.primaryMuscles?.[0]),
    equipment: optionalString(value.equipment),
    imageUrl: imageUrl || undefined,
    source: "exercisedb",
    updatedAt: now
  };
}

function searchLocalExercises(query: string, items = localExercises): ExerciseSearchResult[] {
  return items
    .map((item) => ({ ...item, confidence: exerciseConfidence(query, item) }))
    .filter((item) => item.confidence >= 0.45)
    .sort((a, b) => b.confidence - a.confidence);
}

async function searchRemoteExercises(query: string): Promise<ExerciseSearchResult[]> {
  if (!shouldUseRemoteExerciseDB()) return [];

  try {
    const endpoint = `${env.exerciseDBBaseUrl.replace(/\/$/, "")}/exercises/name/${encodeURIComponent(query)}`;
    const response = await fetch(endpoint, { headers: exerciseHeaders() });
    if (!response.ok) return [];
    const data = await response.json();
    const items = Array.isArray(data) ? data : Array.isArray(data.data) ? data.data : Array.isArray(data.exercises) ? data.exercises : [];
    return items.map((item: unknown) => ({
      ...normalizeExerciseCatalogItem(item),
      confidence: exerciseConfidence(query, normalizeExerciseCatalogItem(item))
    }));
  } catch {
    return [];
  }
}

async function fetchExerciseById(id: string): Promise<ExerciseCatalogItem | null> {
  if (!shouldUseRemoteExerciseDB()) return null;

  try {
    const endpoint = `${env.exerciseDBBaseUrl.replace(/\/$/, "")}/exercises/exercise/${encodeURIComponent(id)}`;
    const response = await fetch(endpoint, { headers: exerciseHeaders() });
    if (!response.ok) return null;
    return normalizeExerciseCatalogItem(await response.json());
  } catch {
    return null;
  }
}

function shouldUseRemoteExerciseDB() {
  if (!env.exerciseDBBaseUrl) return false;
  const looksLikeRapid = env.exerciseDBBaseUrl.includes("rapidapi");
  return !looksLikeRapid || Boolean(env.exerciseDBApiKey);
}

function exerciseHeaders(): Record<string, string> {
  if (!env.exerciseDBApiKey) return {};
  return {
    "x-rapidapi-key": String(env.exerciseDBApiKey),
    "x-rapidapi-host": "exercisedb.p.rapidapi.com"
  };
}

async function readCachedExercises(): Promise<ExerciseCatalogItem[]> {
  try {
    const value = await AsyncStorage.getItem(cacheKey);
    if (!value) return [];
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function cacheExercises(items: ExerciseCatalogItem[]) {
  try {
    const existing = await readCachedExercises();
    const next = mergeCatalogItems([...items, ...existing]).slice(0, 100);
    await AsyncStorage.setItem(cacheKey, JSON.stringify(next));
  } catch {
    // Cache failures should never block workout logging.
  }
}

function mergeResults(items: ExerciseSearchResult[]) {
  const byId = new Map<string, ExerciseSearchResult>();
  for (const item of items) {
    const existing = byId.get(item.id);
    if (!existing || item.confidence > existing.confidence) {
      byId.set(item.id, item);
    }
  }
  return Array.from(byId.values()).sort((a, b) => b.confidence - a.confidence);
}

function mergeCatalogItems(items: ExerciseCatalogItem[]) {
  return Array.from(new Map(items.map((item) => [item.id, item])).values());
}

function exerciseConfidence(query: string, item: ExerciseCatalogItem) {
  const normalizedQuery = normalize(query);
  const candidates = [item.name, ...item.aliases].map(normalize);
  if (candidates.includes(normalizedQuery)) return 0.98;
  if (candidates.some((candidate) => candidate.includes(normalizedQuery) || normalizedQuery.includes(candidate))) return 0.86;

  const queryTokens = normalizedQuery.split(" ").filter(Boolean);
  const bestOverlap = Math.max(
    0,
    ...candidates.map((candidate) => {
      const candidateTokens = candidate.split(" ").filter(Boolean);
      const overlap = queryTokens.filter((token) => candidateTokens.includes(token)).length;
      return queryTokens.length ? overlap / queryTokens.length : 0;
    })
  );
  return bestOverlap >= 0.5 ? bestOverlap * 0.75 : 0;
}

function seedExercise(id: string, name: string, aliases: string[], bodyPart: string, target: string, equipment: string): ExerciseCatalogItem {
  return {
    id,
    name,
    aliases: uniqueLower([name, ...aliases]),
    bodyPart,
    target,
    equipment,
    source: "manual",
    updatedAt: new Date(0).toISOString()
  };
}

function normalize(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
}

function normalizeId(value: string) {
  return normalize(value).replace(/\s+/g, "-") || "exercise";
}

function stringValue(value: unknown, fallback: string) {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function optionalString(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim().toLowerCase() : undefined;
}

function arrayStrings(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && Boolean(item.trim())) : [];
}

function uniqueLower(values: string[]) {
  return Array.from(new Set(values.filter((value) => value.trim()).map((value) => value.toLowerCase().trim())));
}
