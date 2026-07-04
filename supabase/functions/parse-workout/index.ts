import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { openAIJson } from "../_shared/openai.ts";

type ParsedWorkout = {
  exercises: Array<{
    name: string;
    normalizedName?: string;
    bodyPart?: string;
    target?: string;
    equipment?: string;
    sets: Array<{ reps?: number; weightKg?: number; durationMinutes?: number; completed?: boolean }>;
    notes?: string;
  }>;
  confidence: number;
  notes?: string;
  usedMemory?: string[];
  clarificationNeeded?: boolean;
  clarificationQuestion?: string;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const { input, usedMemory = [], profile = {} } = await req.json();
    if (!input || typeof input !== "string") {
      return jsonResponse({ error: "input is required" }, 400);
    }

    const fallback: ParsedWorkout = {
      exercises: [{ name: input.slice(0, 80), sets: [], notes: "Needs review" }],
      confidence: 0.2,
      usedMemory,
      clarificationNeeded: true,
      clarificationQuestion: "What sets, reps, weight, or duration should I save?"
    };

    const parsed = await openAIJson<ParsedWorkout>({
      system:
        "Parse a natural language workout log into JSON only. Return exercises with name, optional normalizedName/bodyPart/target/equipment, sets, confidence, notes, usedMemory, clarificationNeeded, clarificationQuestion. Use profile as context but do not add programming advice.",
      user: { input, usedMemory, profile },
      fallback
    });

    const normalized = {
      exercises: Array.isArray(parsed.exercises) && parsed.exercises.length ? parsed.exercises : fallback.exercises,
      confidence: Number(parsed.confidence || fallback.confidence),
      notes: parsed.notes,
      usedMemory: Array.isArray(parsed.usedMemory) ? parsed.usedMemory : usedMemory,
      clarificationNeeded: Boolean(parsed.clarificationNeeded),
      clarificationQuestion: typeof parsed.clarificationQuestion === "string" ? parsed.clarificationQuestion : undefined
    };

    return jsonResponse({
      parsed: normalized,
      coachReply: "Workout parsed for review."
    });
  } catch (error) {
    return jsonResponse({ error: error instanceof Error ? error.message : "Unknown error" }, 500);
  }
});
