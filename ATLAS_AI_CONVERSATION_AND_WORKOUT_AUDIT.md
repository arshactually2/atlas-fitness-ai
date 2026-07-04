# Atlas AI Conversation And Workout Audit

Date: 2026-06-30  
Scope: Screenshots `IMG_9722.PNG` through `IMG_9727.PNG`, current Home confirmation UI, Atlas intent classifier, and workout/coach conversation behavior.

## Executive Summary

The Home screen is much cleaner now, but two core problems are visible:

1. Atlas is misclassifying workout-related inputs as meal logs.
2. The AI conversation/confirmation layer is trying to fit inside a small bottom sheet, which causes text overflow, composer overlap, and a broken full-screen feel.

The next improvement should split the AI experience into two layers:

- **Home idle mode:** calm orb, tiny daily status, composer.
- **Atlas conversation mode:** full-screen overlay with blurred Home background, chat bubbles, orb/state, transcript, and confirmation cards.

The workout issue is likely not an OpenAI problem first. It is mostly a local intent-classification bug before OpenAI parsing even starts.

## Likely Cause Of Workout Issue

### Root Cause: Naive Substring Matching

Current intent detection uses simple `value.includes(term)` matching.

This creates a subtle but serious bug:

- `tricep` / `triceps` contains the substring `rice`
- `rice` is in the meal keyword list
- meal detection runs before workout detection
- Atlas routes an arms workout to `meal_log`
- the meal parser returns a `0 cal meal`
- the confirmation asks for food quantity instead of workout sets/reps

This exactly matches the screenshots:

- User says: `Log my workout... Bicep curls, tricep extensions`
- Atlas shows: `0 cal meal`
- Atlas asks: `what quantity or serving size should I use?`

That should never happen.

### Current Risky Logic

In `atlasOrchestrator.ts`:

```ts
if (looksLikeMealLog(normalized)) {
  return "meal_log";
}

if (looksLikeWorkoutLog(normalized)) {
  return "workout_log";
}
```

And meal terms include:

```ts
"rice"
```

Because matching is substring-based, `triceps` can trigger `rice`.

## Other Workout Intent Problems

### 1. Workout Vocabulary Is Too Small

Current workout terms include things like:

- `workout`
- `trained`
- `exercise`
- `sets`
- `reps`
- `bench`
- `squat`
- `deadlift`
- `curl`
- `row`
- `press`
- `run`
- `cardio`
- `walked`
- `kg`

Missing common user phrases from the screenshots:

- `train`
- `training`
- `swimming`
- `swam`
- `arms`
- `biceps`
- `triceps`
- `extensions`
- `push`
- `pull`
- `legs`
- `chest`
- `back`
- `shoulders`
- `what should I train`
- `last workout`

### 2. Coach Questions Are Being Treated As Logs

Screenshot example:

> "Can you suggest me what should I train today?"

This is a **coach question**, not a workout log.

But because it mentions workout/training context, the current flow can route it into a log parser. That produces a confirmation card instead of an answer.

Rule needed:

- If the user asks for advice, suggestions, planning, or "what should I train", route to `coach_question`.
- If the user says "log", "I did", "I trained", "save", or gives sets/reps, route to `workout_log`.

### 3. Clarification Replies Lose Original Intent

Screenshots show:

```txt
Log my workout.. Clarification: Bicep curls, tricep extensions. Clarification: 100 gm
```

The app merges clarifications into one plain text string and reruns classification. That can corrupt the intent:

- A workout clarification becomes a meal clarification.
- `100 gm` sounds like food quantity.
- The original `pendingResult.intent` is not preserved strongly enough.

Fix:

- When answering a clarification, continue the existing pending intent.
- Do not reclassify from scratch.
- For a pending workout, route the clarification back through the workout parser only.
- For a pending meal, route the clarification through the meal parser only.

## AI Conversation Screen Audit

### Screenshot Symptoms

The current confirmation layer:

- Covers the orb but does not become a true conversation screen.
- Has transparent content behind it that remains readable and messy.
- Overlaps with the composer and tab bar.
- Shows too much raw transcript inside one card.
- Lets content spill out behind controls.
- Makes long confirmation cards unusable.
- Shows meal confirmation for workout/advice inputs.

The desired direction is closer to the reference from Bevel/ChatGPT:

- A full-screen AI conversation surface.
- Background is blurred/dimmed.
- Chat bubbles float above the blurred app.
- Composer is pinned at the bottom.
- Close button at top.
- Confirm/save controls are clearly separated.

## Recommended Conversation Mode

### Behavior

When the user submits voice/text and Atlas starts thinking, open a full-screen overlay:

1. Blur the Home screen behind it.
2. Show a small close button top left.
3. Show Atlas orb/state near the top or center.
4. Show user transcript as a right-aligned bubble.
5. Show Atlas reply/clarification as left-aligned bubble.
6. If a log is detected, show a structured confirmation card.
7. Keep composer pinned at the bottom for follow-up clarification.

### Visual Structure

```txt
[x]                                      [history]

        [small Atlas orb / thinking state]

                         User bubble

Atlas response bubble

Structured confirmation card

[ + ] Ask Atlas anything...        [mic/send]
```

### Background

Use a blurred Home background, not just a translucent card.

Implementation options:

- Install/use `expo-blur`.
- Wrap the overlay background with `BlurView`.
- Add a subtle white translucent layer on top for readability.

Recommended:

```tsx
<BlurView intensity={35} tint="light" style={StyleSheet.absoluteFill} />
<View style={styles.conversationScrim} />
```

## Confirmation UI Problems

### 1. Confirmation Card Is Too Tall For Bottom Sheet

Long meal transcripts and food lists overflow behind the composer and tab bar.

Fix:

- In conversation mode, confirmation content should be scrollable.
- Primary actions should be sticky at the bottom of the confirmation card or screen.
- The card should never sit behind the composer.

### 2. Confirmation Card Shows Raw Text Too Prominently

The screenshots show long transcript blocks dominating the card.

Better hierarchy:

1. Title: `Review meal` or `Review workout`
2. One-line transcript preview
3. Structured output
4. Memory used
5. Confidence
6. Actions

Full transcript can be expandable.

### 3. Wrong Confirmation Type Is Catastrophic

Showing `0 cal meal` for workouts makes users lose trust immediately.

Fix:

- Add a visible intent pill:
  - `Meal`
  - `Workout`
  - `Coach`
  - `Memory`
- If parsed meal is `0 calories` and input contains workout terms, block meal confirmation and reroute to workout/coach.

## Desired Workout Flow

### Workout Log

Input:

> "Log my workout. I did bicep curls and tricep extensions."

Atlas should ask:

> "How many sets and reps should I save for bicep curls and tricep extensions?"

Confirmation card:

```txt
Review workout

Bicep curls
- sets/reps missing

Tricep extensions
- sets/reps missing

[Edit] [Retry] [Save after details]
```

It should never show calories/macros.

### Workout Advice

Input:

> "What should I train today? I swam yesterday and did arms on Sunday."

Atlas should answer as a coach:

> "Since you swam yesterday and recently did arms, I’d train lower body or a push-focused session today..."

No log should be created.
No confirmation card should appear.

## Product Logic Improvements

### P0: Fix Intent Classification

Required changes:

- Use word-boundary matching instead of substring matching.
- Check explicit workout terms before meal terms when the input says `workout`, `train`, `sets`, `reps`, `biceps`, `triceps`, etc.
- Route advice/planning questions to `coach_question`, not logs.
- Add tests for `triceps` not matching `rice`.

Examples:

```ts
hasWord(input, "rice") // true only for "rice", false for "triceps"
```

### P0: Preserve Pending Intent During Clarification

Required changes:

- Store `pendingResult.intent`.
- When user answers clarification, call a parser for the same intent.
- Do not re-run global classification on clarification answers.

### P0: Add Guardrails Against Wrong Log Type

Meal guardrails:

- If meal has `0 cal`, `0 protein`, `0 carbs`, `0 fat`, and input has workout terms, reroute.
- If input contains `bicep`, `tricep`, `sets`, `reps`, `train`, or `workout`, do not show meal confirmation.

Workout guardrails:

- If workout has no exercises and input has question/advice phrasing, route to coach.

### P1: Add Conversation Overlay

Create a dedicated component:

```txt
app/src/features/demo/AtlasConversationOverlay.tsx
```

Responsibilities:

- Full-screen modal
- Blur/dim background
- Chat bubbles
- Orb status
- Confirmation card
- Follow-up composer
- Close button

### P1: Move Confirmation Out Of Home Layout

Current confirmation should not share the Home screen layout. It should live in the overlay.

### P1: Add Workout-Specific Confirmation Card

Do not reuse meal summary styling for workouts.

Workout card needs:

- exercise name
- sets
- reps
- weight
- notes
- missing details

### P1: Add Coach Question Card/Bubbles

Coach questions should show answer bubbles, not confirmation cards.

Examples:

- "How much protein do I have left?"
- "What should I train today?"
- "How do I improve my VO2 max?"
- "Should I do push or pull today?"

## UI Improvements From Screenshots

### 1. Overlay Needs True Full-Screen Treatment

Current:

- A card floats over Home.
- Background text remains visible.
- Composer and tabs compete with card.

Recommended:

- Conversation overlay covers entire viewport.
- Home is blurred.
- Tab bar is hidden or heavily blurred during conversation.

### 2. Text Needs Max Height And Scroll

Long transcripts must not expand forever.

Rules:

- Transcript preview: max 3 lines.
- Structured card content: scroll if long.
- Action buttons remain pinned.

### 3. Composer Should Belong To Current Mode

Current:

- Home composer remains visible under confirmation.
- Confirmation input appears above it.
- Two input systems visually collide.

Recommended:

- In conversation overlay, use one composer only.
- Hide Home composer while overlay is active.

### 4. Tab Bar Should Not Be Interactive During Conversation

Current screenshots show tab bar visible behind confirmation.

Recommended:

- Hide tab bar in conversation mode.
- Or blur it and disable pointer interaction.

### 5. Confidence Should Not Be Too Prominent

The `100%` label can be misleading. In screenshots it says `100%` while the result is clearly wrong.

Recommended:

- Hide confidence by default.
- Show a subtle "High confidence" / "Needs detail" chip only.
- Use confidence internally for flow decisions.

## Proposed Implementation Tasks

### Task 1: Intent Classifier Fix

Goal:
Stop workouts being parsed as meals.

Files:

- `app/src/features/demo/atlasOrchestrator.ts`
- `app/src/__tests__/atlasOrchestrator.test.ts`

Changes:

- Add token/word-boundary matching.
- Add workout vocabulary.
- Prioritize coach questions when advice/planning phrasing is present.
- Add `triceps` regression test.

Test cases:

- `I did bicep curls and tricep extensions` -> `workout_log`
- `Log my workout biceps and triceps` -> `workout_log`
- `What should I train today?` -> `coach_question`
- `I ate rice and chicken` -> `meal_log`
- `triceps` must not match `rice`

### Task 2: Clarification Intent Preservation

Goal:
Do not reclassify clarification replies from scratch.

Files:

- `app/src/features/demo/DemoCoachScreen.tsx`
- `app/src/features/demo/atlasOrchestrator.ts`

Changes:

- Add parser path that accepts forced intent.
- `answerClarification` should keep `pendingResult.intent`.

Tests:

- Workout clarification stays workout.
- Meal clarification stays meal.

### Task 3: Conversation Overlay

Goal:
Make AI conversation take over the screen with blur.

Files:

- `app/src/features/demo/AtlasConversationOverlay.tsx`
- `app/src/features/demo/DemoCoachScreen.tsx`
- `app/package.json` if adding `expo-blur`

Changes:

- Full-screen modal.
- Blur/dim background.
- Chat bubbles.
- Close button.
- Hide/disable tab bar while overlay is active.
- Single composer inside overlay.

Test:

- Long transcript does not overlap tab bar.
- Confirmation actions remain visible.
- Keyboard does not cover input.

### Task 4: Structured Confirmation Components

Goal:
Separate meal/workout/coach UI.

Files:

- `app/src/features/demo/MealConfirmationCard.tsx`
- `app/src/features/demo/WorkoutConfirmationCard.tsx`
- `app/src/features/demo/CoachMessageBubble.tsx`

Changes:

- Meal card shows macros and foods.
- Workout card shows exercises, sets, reps, weights.
- Coach questions show chat only.

### Task 5: Better AI Prompt/Policy For Workout Advice

Goal:
Atlas should act like a coach for workout advice.

Files:

- `app/src/features/demo/demoAI.ts`
- `app/src/features/demo/atlasOrchestrator.ts`

Changes:

- Add workout logs to coach context.
- Prompt Atlas to suggest workouts based on recent logs.
- Do not tell user to use logger when the prototype can route naturally.

## Immediate Bug Fix Recommendation

The first code fix should be:

1. Replace substring matching with word-boundary/token matching.
2. Add `train`, `swim`, `bicep`, `tricep`, `arms`, `legs`, `push`, `pull`.
3. Make advice questions route to `coach_question`.
4. Preserve pending intent through clarifications.

This should fix the `0 cal meal` workout bug before any UI work.

## Final Recommendation

Build the conversation overlay next. The current Home is now good enough as an idle state, but AI interactions need their own full-screen mode. That will make Atlas feel like a real coach rather than a card awkwardly sitting on top of the dashboard.

The highest-impact order is:

1. Fix intent classification.
2. Preserve clarification intent.
3. Add full-screen blurred conversation overlay.
4. Split confirmation cards by meal vs workout.
5. Improve workout coaching prompt/context.
