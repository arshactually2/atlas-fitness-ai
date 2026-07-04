# Atlas Product Vision And UI Audit

Date: 2026-06-30

This document combines the founder/product goal with the findings from `UI_AUDIT.md`. It should be used as the source of truth for the next product and UI iteration.

## 1. Original Product Goal

The app was inspired by a personal workflow using ChatGPT voice, specifically speaking to Juniper to log meals and fitness context.

The desired user experience:

1. The user talks to Atlas about their physique, weight, goal, and what they want to achieve.
2. The user can upload images of meals, food products, and nutrition labels.
3. Atlas stores those foods, nutrition labels, meals, preferences, and context as memory.
4. Later, the user can speak naturally:
   - "I had 80 grams of oats and 250 grams of skyr."
   - "I had the pasta I uploaded."
   - "I had four avocado sandwiches."
   - "Same breakfast as yesterday."
5. Atlas checks memory first.
6. If the specific food exists in memory, Atlas uses the stored nutrition label or previous food data.
7. If the food is generic or not stored, Atlas estimates from OpenAI knowledge.
8. Atlas logs the meal into structured nutrition data.
9. The dashboard updates beautifully with calories, protein, carbs, fats, and calendar/history.
10. The same natural-language logging should work for workouts:
    - "I did bicep curls, 12 reps, 10 kg, 3 sets."
    - "Bench 80 for 8, 80 for 7, 75 for 10."
    - "I trained legs on Friday."
11. The user can later see what they ate or trained on any specific day.

## 2. Product Thesis

Atlas is not primarily a calorie tracker.

Atlas is not primarily a chatbot.

Atlas is a personal AI fitness coach with memory.

The dashboard is the organized output of what Atlas understood.

The product should feel like:

- Talking to a coach who knows your body and goals.
- Logging food and workouts with almost no friction.
- Building a memory system around your actual foods, labels, meals, workouts, and preferences.
- Seeing a clean daily and historical dashboard generated from the conversation.

## 3. Core Product Loop

```text
User speaks, types, or uploads
-> Atlas understands intent
-> Atlas retrieves relevant memory
-> Atlas parses structured data
-> Atlas asks clarification if needed
-> User confirms or corrects
-> Atlas saves structured log
-> Dashboard updates
-> Atlas gives coaching feedback
```

## 4. Atlas Memory Model

Atlas should remember:

- User profile:
  - physique context
  - current weight
  - goal weight
  - cut, bulk, recomposition, maintenance goal
  - dietary preferences
  - training style
  - activity level

- Food memory:
  - uploaded nutrition labels
  - product names
  - brand names
  - serving sizes
  - calories per serving or per 100g
  - protein, carbs, fat
  - user's common meals
  - user's common quantities

- Meal memory:
  - usual breakfast
  - usual protein shake
  - repeated meals
  - meals from previous days

- Workout memory:
  - exercises
  - sets, reps, weight
  - workout split
  - previous performance
  - progressive overload context

- Coaching memory:
  - goals
  - preferences
  - injuries or constraints
  - recurring questions
  - adherence patterns

## 5. MVP Interpretation

The MVP should prioritize the smallest version of the real product:

1. Conversational onboarding.
2. Text and voice logging.
3. Food memory from manually entered foods and uploaded labels.
4. AI parser that returns structured JSON.
5. Confirmation step before saving.
6. Daily dashboard from structured logs.
7. Workout logging by speech/text.
8. Calendar/history by day.
9. Simple coach feedback.

The MVP should not become:

- A manual calorie tracker first.
- A copied Cal AI dashboard.
- A generic chatbot without structured logs.
- A dashboard that displays numbers not backed by trustworthy daily data.

## 6. Correct Home Screen Direction

Home should be coach-first, with dashboard glance.

Recommended hierarchy:

1. Atlas identity and daily status.
2. Primary action: speak to Atlas.
3. Secondary actions:
   - type to Atlas
   - upload nutrition label
   - upload food image
4. Today's calorie and macro summary.
5. Recent coaching/logging result.

The dashboard should support the conversation, not replace it.

## 7. Suggested Main Tabs

Recommended tab jobs:

- Home:
  - daily coach/check-in
  - primary voice/text logging
  - today's summary

- Nutrition:
  - food log
  - macro details
  - food memory
  - uploaded nutrition labels
  - corrections

- Workouts:
  - workout log
  - exercise history
  - progressive overload
  - workout calendar

- Coach:
  - longer chat with Atlas
  - daily/weekly feedback
  - questions and planning

- Settings/Profile:
  - goals
  - body data
  - preferences
  - account/API/dev info

Current app has Home, Nutrition, Workouts, Settings. A Coach tab or obvious Coach entry point is still needed.

## 8. Required AI Flow

Every user input should be classified:

- meal log
- workout log
- coach question
- nutrition label upload
- food image upload
- memory update
- profile update
- correction

Then Atlas should:

1. Retrieve relevant user memory.
2. Parse the input.
3. Return structured JSON.
4. Include confidence.
5. Ask a short clarification if confidence is low.
6. Show the user what will be saved.
7. Save only after confirmation or high-confidence auto-save.

## 9. Core Data Objects

Minimum objects needed:

- `user_profile`
- `daily_targets`
- `food_memories`
- `nutrition_labels`
- `meal_logs`
- `meal_items`
- `workout_logs`
- `workout_exercises`
- `workout_sets`
- `coach_messages`
- `daily_summaries`

## 10. Current UI Audit Summary

The current prototype proves the technical loop:

- voice can be recorded
- speech can be transcribed
- OpenAI can parse meals/workouts
- local logs can update totals
- Atlas can respond with text and voice

But the UI is not yet aligned with the strongest product promise.

Main audit conclusion:

The app has drifted toward a Cal AI-style calorie dashboard. That is visually familiar, but it risks making Atlas feel like another tracker instead of a personal AI coach with memory.

## 11. Highest Priority UI Problems

### P0: Home feels too much like a calorie tracker

Current Home prioritizes:

- calories left
- macro cards
- week strip
- rings
- floating plus

The AI coach is secondary.

Why this is a problem:

Atlas's differentiation is memory and conversation, not another calorie dashboard.

Recommendation:

Make speaking or typing to Atlas the main Home interaction. Keep calories/macros visible, but subordinate them.

### P0: Voice logging has no obvious stop/confirm flow

Current behavior:

- `Log by voice` starts recording.
- The menu closes.
- The UI says "Listening for your log..."
- There is no obvious persistent "Stop and log" control.

Why this is a problem:

Voice logging is the core MVP feature. If users cannot confidently stop and save, the app feels broken.

Recommendation:

When recording starts:

- replace floating plus with a clear stop/check button
- show recording duration
- show "Stop and log"
- prevent opening unrelated menus

### P0: Dashboard totals are not daily

Current behavior:

- totals sum all meal logs from local storage
- logs are not filtered by date
- UI still says/implies today's calories left

Why this is a problem:

Yesterday's meals can affect today's dashboard.

Recommendation:

Create a `todayLogs` selector and calculate dashboard totals only from logs within the user's current local day.

### P0: Goals are hardcoded

Current behavior:

- calories target is hardcoded to `2000`
- protein target is hardcoded to `150`
- carbs target is hardcoded to `260`
- fat target is hardcoded to `70`

Why this is a problem:

"Calories left" is misleading unless it is based on the user's goal.

Recommendation:

Short term:

- label targets as demo targets or allow quick editing in Settings.

MVP:

- set goals during onboarding.
- store goals in user profile.
- use user goals as source of truth.

### P0: Voice transcription is saved too quickly

Current behavior:

- voice transcript is immediately parsed and saved.
- user does not review what Atlas heard.
- user does not confirm estimated calories/macros.

Why this is a problem:

Voice transcription and nutrition estimation can be wrong.

Recommendation:

Add confirmation:

1. Show transcript.
2. Show parsed meal/workout.
3. Show confidence.
4. User can save, edit, or retry.

## 12. Information Architecture Problems

### P1: Navigation is inconsistent

Current behavior:

- Home uses a custom bottom nav.
- Other tabs use a separate tab bar.

Recommendation:

Use one shared tab bar for all main screens. Compose the floating action button into it.

### P1: Nutrition duplicates Home

Current behavior:

- Home shows calories/macros.
- Nutrition also shows calories/macros and logs.

Recommendation:

Separate jobs clearly:

- Home: coach and today's check-in.
- Nutrition: detailed food log, memory, corrections, label uploads.

### P1: Coach chat exists but is not clearly exposed

Current behavior:

- `sendChat` and `askCoachWithOpenAI` exist in code.
- The user has no clear coach chat entry point on the current Home UI.

Recommendation:

Add one of:

- "Ask Atlas" button
- coach tab
- composer mode switch: `Log` vs `Ask`
- `+` menu option: `Ask coach`

## 13. Layout And Responsiveness Problems

### P0: Fixed Home layout is fragile

Current behavior:

- Home disables scrolling.
- Cards and panels use fixed heights.
- Bottom nav, floating plus, text panel, and menu use absolute positioning.

Why this is a problem:

It may fit one iPhone but break on iPhone SE, Pro Max, Android, dynamic type, or different safe areas.

Recommendation:

- read safe area insets
- use flex ratios
- avoid negative offsets
- test on multiple iPhone sizes
- use bottom sheets for menus

### P1: Screen wrapper fights the dashboard layout

Current behavior:

- `Screen` always applies `padding: 20` and `gap: 16`.
- Home uses negative left/right offsets to stretch bottom nav.

Recommendation:

Create a dedicated dashboard screen wrapper or allow `Screen` layout variants.

### P1: Bottom nav, plus, and menus overlap conceptually

Current behavior:

- floating plus sits over nav
- text log panel appears near bottom
- log menu appears near bottom

Recommendation:

Create one bottom action system:

- tab bar owns FAB
- FAB opens a bottom sheet
- bottom sheet has backdrop and close behavior

## 14. Visual Design Problems

### P1: The UI is too close to Cal AI

Current behavior:

- week strip, calorie ring, macro cards, floating plus, and nav echo Cal AI.

Recommendation:

Make Atlas visually distinct:

- stronger coach/orb area
- conversation-first language
- memory-based quick actions
- original Atlas visual motif

### P1: Shadows may not render on Android

Current behavior:

- uses iOS shadow props without Android elevation.

Recommendation:

Add elevation or use borders/background contrast that works cross-platform.

### P2: Ring progress visuals are approximate

Current behavior:

- progress rings are built with rotated borders.

Recommendation:

Use `react-native-svg` for real progress arcs or use simpler progress bars.

### P2: Glyph icons look prototype-level

Current behavior:

- icons are text glyphs like `⌂`, `▥`, `◎`, `⚙`, `●`, `✦`, `◌`.

Recommendation:

Use one real icon set with consistent stroke weight.

## 15. Interaction Problems

### P1: Text logging and coach chat share state

Current behavior:

- `chatInput` is used for both text logging and chat.

Recommendation:

Separate:

- `logInput`
- `coachInput`
- `activeComposerMode`

### P1: Plus menu lacks bottom-sheet behavior

Current behavior:

- menu has no backdrop
- no tap-outside dismissal
- no keyboard-aware behavior

Recommendation:

Use a bottom sheet for:

- log by voice
- log by text
- ask Atlas
- upload label
- upload food image

## 16. Data And AI Trust Problems

### P0: Confidence is collected but not surfaced

Current behavior:

- parser returns confidence
- UI does not show confidence

Recommendation:

Show:

- estimated
- high confidence
- needs confirmation
- did you mean...

### P0: Clarification requirement is not implemented

Current docs say:

- if uncertain, ask one short clarification question
- do not hallucinate exact nutrition data when confidence is low

Current app:

- estimates and logs without a clarification loop

Recommendation:

Parser schema should include:

- `confidence`
- `clarification_needed`
- `clarification_question`

UI should pause save when clarification is needed.

### P1: Source of truth is local storage

Current behavior:

- logs are in `AsyncStorage`

Product architecture says:

- structured data in Postgres should be source of truth

Recommendation:

For prototype, local is acceptable. For MVP, move logs and memory to Supabase.

### P1: Food memory is not functional yet

Current behavior:

- parser has `memoryNames`
- UI does not show remembered foods
- labels are not stored or retrieved

Recommendation:

Add:

- food memory table
- nutrition label upload flow
- remembered-food chips
- "same as yesterday"
- "usual breakfast"

## 17. Accessibility Problems

### P1: Icon-only buttons need labels

Recommendation:

Add:

- `accessibilityRole`
- `accessibilityLabel`
- `accessibilityHint`

For:

- floating plus
- nav icons
- voice button
- rings
- upload actions

### P1: Fixed typography can fail dynamic type

Recommendation:

Test with large text sizes and avoid fixed-height cards where text can clip.

### P2: Some labels are too small

Current small labels include:

- week numbers
- macro labels
- nav labels

Recommendation:

Keep secondary labels around 13-14px where possible.

## 18. Code Structure Problems

### P1: `DemoCoachScreen.tsx` does too much

Current file owns:

- recording
- transcription
- speech playback
- chat
- local storage
- totals
- all tabs
- all styles

Recommendation:

Split into:

- `TodayScreen`
- `CoachPanel`
- `LogActionSheet`
- `NutritionSummaryCard`
- `MacroCard`
- `useDemoLogs`
- `useVoiceLogging`

### P1: Old unused styles remain

Recommendation:

Once the new direction is locked, clean unused styles for:

- old chat card
- old composer
- old orb mode picker
- old tab/nav experiments

### P2: Business logic is embedded in UI

Recommendation:

Move logic to:

- `targets.ts`
- `dailyTotals.ts`
- `dateBuckets.ts`
- `foodMemory.ts`
- `coachIntent.ts`

## 19. Recommended Product Fix Order

1. Re-center Home around Atlas as a conversational coach.
2. Repair voice logging interaction: visible stop, transcript review, parsed confirmation.
3. Split intents: logging, coach question, memory upload, profile update.
4. Make dashboard totals truly daily.
5. Replace hardcoded goals with onboarding/profile goals.
6. Implement food memory for labels and common foods.
7. Add confidence and clarification UI.
8. Consolidate navigation.
9. Move logs and memory from local storage to Supabase.
10. Replace approximate rings and glyph icons with production-grade components.
11. Add accessibility labels and dynamic type checks.
12. Refactor `DemoCoachScreen.tsx` into focused components/hooks.

## 20. North Star UX

The ideal Atlas experience:

```text
User: Atlas, I had 250g skyr, 80g oats, and the milk I usually use.

Atlas:
I found your saved skyr and milk. I estimated the oats from standard nutrition.
That meal is about 612 calories, 48g protein, 72g carbs, and 12g fat.
Save it?

User: Yes.

Atlas:
Logged. You have 1,120 calories and 92g protein left today.
```

For workouts:

```text
User: Atlas, I trained back. Lat pulldown 70 for 10, 75 for 8, seated row 60 for 12.

Atlas:
Workout saved for today. You matched last week's pulldown top set and added volume on rows.
```

This is the product:

Atlas listens, remembers, structures, confirms, saves, and coaches.

The UI should make that loop feel effortless.
