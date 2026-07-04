# Atlas Workouts Implementation Plan

Created: June 30, 2026

## Summary

The current workout tab is only a saved-log list. The next implementation should make workouts feel like a real training product:

`Talk/type workout -> Atlas parses exercises/sets -> user confirms -> workout session is saved -> Workouts tab shows session feed, exercise details, and simple progression`

Use ExerciseDB as an exercise catalog layer, not as the workout source of truth. Atlas should still save the user's actual workout locally. ExerciseDB helps normalize exercise names, attach body part/equipment/target metadata, and later power exercise search or substitutions.

Official references:
- ExerciseDB website: https://exercisedb.dev/
- ExerciseDB API GitHub: https://github.com/exercisedb/exercisedb-api
- Current ExerciseDB docs are presented under AscendAPI: https://docs.ascendapi.com/

## Product Goal

The Workouts tab should answer:

- What did I train today?
- Which exercises did I do?
- How many sets, reps, and weight?
- What was my total volume?
- What did I do last time for this exercise?
- Is Atlas recognizing exercise names correctly?

This stays inside MVP scope because MVP already includes voice/text workout logging, workout history, AI parser, and daily summary.

## ExerciseDB Role

Use ExerciseDB for:

- Exercise name normalization.
- Fuzzy exercise matching.
- Body part, target muscle, and equipment metadata.
- Exercise thumbnails/GIFs later if useful.
- Building an exercise memory/catalog in local prototype storage.

Do not use ExerciseDB for:

- Saving user workout logs.
- Calculating user progression.
- Replacing Atlas parsing.
- Generating workout programs in this phase.

Recommended integration shape:

```ts
type ExerciseCatalogItem = {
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
```

Add an adapter service:

```ts
type ExerciseSearchResult = ExerciseCatalogItem & {
  confidence: number;
};

type ExerciseCatalogProvider = {
  searchExercises(query: string): Promise<ExerciseSearchResult[]>;
  getExerciseById(id: string): Promise<ExerciseCatalogItem | null>;
};
```

Keep this behind `exerciseCatalogService.ts` so the app can start with ExerciseDB V1/free-first and switch to another ExerciseDB tier or local seed data later without changing the UI.

## Data Model Changes

Extend local prototype types.

```ts
type WorkoutSet = {
  reps?: number;
  weightKg?: number;
  durationMinutes?: number;
  completed?: boolean;
};

type WorkoutExercise = {
  id?: string;
  catalogExerciseId?: string;
  name: string;
  normalizedName?: string;
  bodyPart?: string;
  target?: string;
  equipment?: string;
  sets: WorkoutSet[];
  notes?: string;
};

type PrototypeWorkoutLog = {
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
```

Add local store entities:

```ts
type ExerciseMemory = ExerciseCatalogItem & {
  lastUsedAt?: string;
  totalSessions: number;
};

type WorkoutSummary = {
  logDate: string;
  workoutCount: number;
  setCount: number;
  totalVolumeKg: number;
  exerciseNames: string[];
};
```

Use local AsyncStorage first, matching the current prototype style.

## Parsing And Normalization Flow

1. User says:
   - `I did bench press, 3 sets, 8 reps at 60 kilos. Then squats 3 by 10 at 80.`

2. Atlas intent classifier routes to `workout_log`.

3. OpenAI parser extracts:
   - exercise names
   - sets
   - reps
   - weight
   - unit
   - notes
   - confidence
   - clarification question if needed

4. App normalizes each exercise:
   - Check local `exerciseMemories` first.
   - If not found, query ExerciseDB fuzzy search.
   - Pick high-confidence match automatically.
   - If multiple likely matches, show a small selector in confirmation.
   - If no match, save as manual exercise.

5. User confirms.

6. App saves:
   - workout log
   - exercise memories
   - daily workout summary

7. Workouts tab updates immediately.

## Workouts Tab UI

Replace the current minimal list with:

### Top Summary

For selected date:

- Session count.
- Total sets.
- Total volume.
- Exercise count.

Example:

`Today · 1 session · 14 sets · 5,420 kg volume`

### Session Feed

Each workout card should show:

- Date/session title.
- Source: voice or text.
- Exercise chips.
- Total sets.
- Total volume.
- Coach note.

Example:

`Monday's session`

`Bench Press · Squat · Lat Pulldown`

`9 sets · 4,840 kg volume`

### Exercise Detail Rows

Inside a session card:

| Set | Previous | kg | Reps |
| --- | --- | --- | --- |
| 1 | 60 x 8 | 62.5 | 8 |
| 2 | 60 x 8 | 62.5 | 8 |

For this phase, rows are display-only after saving. Editing set rows can come next.

### Exercise History

Below the daily feed:

- Recently trained exercises.
- Last performed date.
- Last top set.
- Last total volume.

Example:

`Bench Press · Last: 60kg x 8 · 3 days ago`

## Confirmation UI

Upgrade `WorkoutConfirmationCard` to show real structure before save:

- Exercise name.
- Exercise metadata if matched: target/equipment.
- Sets table.
- Missing details.
- Match status:
  - `Matched: Bench Press`
  - `Needs exercise match`
  - `Manual exercise`

Actions:

- `Save`
- `Edit`
- `Retry`

If Atlas heard only exercise names with no sets/reps:

`I found bench press and squat. What sets, reps, and weight should I save?`

## ExerciseDB API Strategy

Create `exerciseCatalogService.ts`.

Responsibilities:

- Build requests to ExerciseDB.
- Hide API version/tier differences.
- Normalize response shape into `ExerciseCatalogItem`.
- Cache results in AsyncStorage.
- Fail gracefully when no key/network is available.

Environment variable:

```env
EXPO_PUBLIC_EXERCISEDB_API_KEY=
```

Fallback behavior:

- If no ExerciseDB key exists, use local alias matching and manual exercise memory.
- If ExerciseDB request fails, do not block workout logging.
- Show `Manual exercise` instead of erroring.

## Implementation Tasks

### Task 1: Workout Store Utilities

Goal:
Add calculations that make workout logs useful.

Files:
- `app/src/types/domain.ts`
- `app/src/features/demo/atlasPrototypeTypes.ts`
- `app/src/features/demo/atlasPrototypeStore.ts`

Add:
- workout volume calculation
- set count calculation
- exercise history by name
- last performance lookup
- selected-date workout summary

Test plan:
- total volume ignores missing weights/reps
- selected date does not leak other dates
- last performance excludes current log when needed

Risks:
- Some workouts use duration instead of reps/weight. Keep duration sets valid but exclude them from kg volume.

### Task 2: Exercise Catalog Adapter

Goal:
Introduce ExerciseDB without coupling UI to the external API.

Files:
- `app/src/features/demo/exerciseCatalogService.ts`
- `app/src/lib/env.ts`
- tests for service normalization

Add:
- `searchExercises(query)`
- `getExerciseById(id)`
- response normalization
- AsyncStorage cache
- no-key fallback

Test plan:
- maps ExerciseDB response to local shape
- no key returns empty results, not crash
- failed request returns empty results

Risks:
- ExerciseDB public API tier may differ from docs. Keep adapter isolated.

### Task 3: Normalize Parsed Workouts

Goal:
After Atlas parses a workout, enrich exercise names with catalog metadata.

Files:
- `app/src/features/demo/atlasOrchestrator.ts`
- `app/src/features/demo/demoAI.ts`
- `app/src/features/demo/exerciseCatalogService.ts`

Behavior:
- local exercise memory first
- ExerciseDB search second
- manual fallback third
- high-confidence match auto-applies
- uncertain match asks user to choose/edit

Test plan:
- `bench press` gets normalized if catalog has match
- unknown exercise remains manual
- ambiguous match creates clarification
- no ExerciseDB key still saves workout

Risks:
- Too much normalization can feel wrong. Always show the matched name before save.

### Task 4: Workouts Tab Redesign

Goal:
Make Workouts visually useful.

Files:
- `app/src/features/demo/DemoCoachScreen.tsx`
- optional extracted components:
  - `WorkoutSessionCard.tsx`
  - `ExerciseHistoryCard.tsx`

UI:
- selected-date summary
- session feed
- exercise tables
- recent exercise history

Test plan:
- empty state remains clean
- one workout shows session card
- multiple exercises render clearly
- duration-only workout does not show bad volume

Risks:
- Screen can get cluttered. Keep top summary compact and let cards scroll.

### Task 5: Better Workout Confirmation

Goal:
Before saving, user sees a real workout structure.

Files:
- `app/src/features/demo/WorkoutConfirmationCard.tsx`

Add:
- set table
- exercise match chip
- metadata line
- previous top set if available

Test plan:
- parsed sets render as rows
- missing reps/weight asks clarification
- matched/manual status renders

Risks:
- Editing set rows is tempting but not required for this slice. Keep edit as retry/composer first.

## Manual Test Scenarios

1. Text log:
   - `I did bench press 3 sets of 8 at 60kg and squat 3 sets of 10 at 80kg.`
   - Expected: confirmation shows Bench Press and Squat tables.

2. Voice log:
   - Same phrase by voice.
   - Expected: confirmation and saved session match text path.

3. Missing details:
   - `I trained chest, bench press and incline press.`
   - Expected: Atlas asks for sets/reps/weight before saving.

4. ExerciseDB unavailable:
   - Remove ExerciseDB key.
   - Expected: workout still logs as manual exercises.

5. History:
   - Log bench press today.
   - Change date or log another session.
   - Expected: Workouts tab shows previous/top set information.

6. Volume:
   - Bench press 3 x 8 x 60kg.
   - Expected volume: `1,440 kg`.

## Acceptance Criteria

- Workouts tab is no longer just raw log text.
- Saved workouts show exercise names and set rows.
- Atlas can log workouts through the same coach overlay.
- Exercise names can be normalized through ExerciseDB when available.
- Workout logging still works without ExerciseDB.
- User can see at least simple progression: previous/top set and total volume.

## Out Of Scope For This Slice

- Full workout programming.
- Generated training plans.
- Exercise substitutions.
- Rest timer.
- Live workout mode with active set checkmarks.
- Supabase persistence hardening.
- Apple Health workout import.

