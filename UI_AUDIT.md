# Project Atlas UI Audit

Date: 2026-06-30
Audited surface: current Expo prototype, primarily `app/src/features/demo/DemoCoachScreen.tsx`

## Executive Summary

The prototype proves the core technical loop: text or voice can be parsed into nutrition/workout logs, totals can update, and the AI can respond. The UI, however, is not yet expressing the product's strongest promise: "not a calorie tracker, not a chatbot, a coach that remembers everything."

The current Home screen has moved toward a Cal AI-style calorie dashboard. That is visually understandable, but it creates a product-positioning risk: Atlas starts to feel like another tracker instead of an AI-first coach. The most important next UI decision is whether Home is the daily dashboard, the coach conversation, or a hybrid. Right now it is a hybrid, but the hierarchy does not make that clear.

Highest-priority issues:

- Voice logging can be started from the `+` menu, but there is no obvious stop/finish control once recording begins.
- Daily calories and macros are not actually daily because logs are not date-filtered.
- User goals are hardcoded, so the dashboard can show misleading "calories left."
- Home has fixed sizing, absolute elements, and hardcoded spacing that will be fragile across iPhone sizes.
- Chat/coach functionality exists in code but is no longer meaningfully exposed in the UI.
- The app has two navigation systems: a custom Home nav and a separate global tab bar on other screens.
- Several UI elements are decorative or copied from reference apps without underlying product meaning yet.

## Product Alignment Issues

### P0: Home currently feels like a calorie tracker, not an AI coach

Evidence:

- `PROJECT_CONTEXT.json` says the product is "Not a calorie tracker. Not a chatbot. A coach that remembers everything."
- Current Home prioritizes calories left, macro cards, week strip, and rings.
- The AI coach is visually secondary, compressed into a small panel below the dashboard cards.

Why it matters:

Atlas's differentiation is not having another nutrition dashboard. The user's first impression should be "I can talk to my coach and it knows me." The current UI says "track calories here, maybe ask AI later."

Recommendation:

Make the primary Home action explicitly conversational:

- Keep calories/macros visible, but subordinate them to the coach/check-in.
- Add a clear daily coach prompt such as "What did you eat or train today?"
- Make the voice/text logging action feel like speaking to Atlas, not filling a dashboard.

### P0: Core voice flow is incomplete after starting recording

Evidence:

- `Log by voice` calls `props.onToggleRecording()` and closes the menu.
- Once recording starts, the Home screen only changes the AI panel text to "Listening for your log..."
- There is no persistent visible button labeled stop, finish, or save.
- The only way to stop is not discoverable: the user would need to open `+` again and choose voice again.

Why it matters:

This is the core MVP behavior. If users cannot confidently stop recording, the app feels broken even if the backend works.

Recommendation:

When recording starts:

- Replace floating `+` with a large stop/check control.
- Show recording duration.
- Show one clear label: "Stop and log."
- Prevent opening unrelated menus while recording.

### P0: Dashboard numbers are not truly daily

Evidence:

- `totals` sums all meal logs in `AsyncStorage`.
- It does not filter by `createdAt` date.
- Home shows "Calories left" as if it is for today.

Why it matters:

A user could log meals yesterday, reload today, and see stale calories deducted from today's goal. That breaks trust immediately.

Recommendation:

Filter logs by the user's current local day before calculating dashboard totals. Define a `todayLogs` selector and use it everywhere the UI says "today" or implies daily progress.

### P0: Goals are hardcoded

Evidence:

- `targets = { calories: 2000, protein: 150, carbs: 260, fat: 70 }`.
- MVP scope includes onboarding, and project context includes goals, weight, height, age, and activity level.

Why it matters:

"Calories left" only means something if it comes from the user's goal. Hardcoding creates false precision.

Recommendation:

Until onboarding is implemented, label the numbers as demo targets or create a lightweight editable goal card in Settings. For production, use user profile targets as source of truth.

## Information Architecture Issues

### P1: Navigation is inconsistent

Evidence:

- Home uses `homeBottomNav`.
- Non-Home screens use `TabBar`.
- Icons, spacing, labels, and behavior differ between the two systems.

Why it matters:

The app feels like separate prototypes stitched together. Users may wonder whether Home nav and app nav are different things.

Recommendation:

Use one tab bar component for all main tabs. If Home needs a floating `+`, compose it into the shared tab bar.

### P1: The Nutrition tab duplicates Home instead of owning a distinct job

Evidence:

- Home already shows calories and macros.
- Nutrition tab also shows a dashboard and recently logged items.

Why it matters:

The tab model becomes unclear. Home and Nutrition compete for the same role.

Recommendation:

Define tab jobs:

- Home: daily coach/check-in and primary logging.
- Nutrition: detailed food log, macro history, food memory, corrections.
- Workouts: workout log and progression.
- Settings: goals, preferences, account, API/dev status.

### P1: Coach chat exists in logic but not in the current Home UI

Evidence:

- `sendChat` and `askCoachWithOpenAI` exist.
- `HomeTab` receives `onSendChat`, but there is no visible chat composer or "Ask coach" affordance.
- AI panel only displays the latest message.

Why it matters:

The project is AI-first, but the user cannot clearly chat with the coach from the main screen.

Recommendation:

Add an explicit coach entry point:

- A small "Ask Atlas" field or button.
- Or make `+` offer three options: "Log by voice", "Log by text", "Ask coach".
- Keep logging and coaching modes visually distinct.

## Layout And Responsiveness Issues

### P0: Home is fixed-height but not robust across iPhone sizes

Evidence:

- Home disables scrolling.
- Cards have fixed heights: calorie card `128`, macro cards `132`, AI panel `138`, bottom nav `76`.
- Text log panel and log menu are absolutely positioned at `bottom: 90` and `bottom: 92`.
- Floating button is absolutely positioned at `bottom: 38`.

Why it matters:

This may fit one iPhone screenshot but can break on smaller devices, large text settings, dynamic island devices, or landscape/Android. A non-scroll Home can work, but it needs constraints built around available height, not fixed optimism.

Recommendation:

Use a fixed dashboard layout that responds to available height:

- Read safe area insets.
- Use flex ratios for sections.
- Use `maxHeight`/`minHeight` carefully.
- Test on iPhone SE, iPhone 15/16, Pro Max, and Android.

### P1: Home still depends on `Screen` padding designed for scroll screens

Evidence:

- `Screen` always applies `padding: 20` and `gap: 16`.
- Home uses `Screen scroll={false}` and then adds absolute bottom navigation with negative left/right offsets.

Why it matters:

The root layout is fighting the wrapper. Negative offsets are a symptom that the screen primitive does not fit the desired dashboard shell.

Recommendation:

Create a dedicated `DashboardScreen` or allow `Screen` to accept `contentStyle`/`safeStyle` variants. Avoid negative offsets for core navigation.

### P1: Bottom nav and floating plus risk overlap

Evidence:

- `homeBottomNav` has `paddingRight: 72`.
- `floatingPlus` sits on top at `right: 10`, `bottom: 38`.
- `logMenu` and `textLogPanel` also float near the bottom.

Why it matters:

The add button, menu, text panel, tab bar, and home indicator area are all competing for the same zone. This can lead to taps being hard to hit or elements covering each other.

Recommendation:

Treat the bottom area as a single composed component:

- Tab bar owns the floating action button.
- Menus anchor above the FAB with a backdrop.
- Text input expands from the bottom sheet, not from arbitrary absolute coordinates.

## Visual Design Issues

### P1: The app is visually inspired by Cal AI, but not yet Atlas-branded

Evidence:

- Week strip, calorie ring, macro cards, floating plus, and bottom nav mirror the Cal AI reference.
- "Project Atlas" branding is only text plus a dot.
- The AI orb/panel is present but visually secondary.

Why it matters:

Competitor inspiration is useful, but the current UI risks looking derivative. Atlas needs its own recognizable language around AI coaching.

Recommendation:

Build a distinct Atlas identity:

- Stronger AI coach area.
- More conversational microcopy.
- Signature orb or waveform treatment.
- Less reliance on copied dashboard components.

### P1: Card shadows may not render on Android

Evidence:

- Styles use iOS shadow props but no `elevation`.

Why it matters:

Android may show flat white cards on white background, losing hierarchy.

Recommendation:

Add cross-platform elevation or use borders/tints that do not depend on shadows alone.

### P2: Ring visuals are not accurate progress indicators

Evidence:

- Rings are made by rotating a full border with one transparent side.
- This does not create precise circular progress and can look wrong at edge values.

Why it matters:

Progress visualization is core to calories/macros. If the ring is visually inaccurate, the app feels less polished and less trustworthy.

Recommendation:

Use `react-native-svg` for real arcs, or simplify to linear progress bars until SVG rings are implemented.

### P2: Glyph icons look prototype-level

Evidence:

- Icons are text glyphs: `⌂`, `▥`, `◎`, `⚙`, `●`, `✦`, `◌`.

Why it matters:

They are inconsistent across platforms/fonts and do not feel premium.

Recommendation:

Use a single icon set, preferably existing Expo vector icons or lucide-equivalent icons, with consistent stroke weight.

## Interaction Issues

### P0: Voice recording has no visible confirmation/review step

Evidence:

- Voice transcript is immediately passed to `saveLog`.
- The user does not see or confirm what was heard before logging.

Why it matters:

Voice transcription errors are common. In nutrition/workout logging, silent wrong saves reduce trust.

Recommendation:

After transcription:

- Show transcript.
- Show parsed result with confidence.
- Offer "Save", "Edit", and "Try again".
- Auto-save can be added later only for high-confidence entries.

### P1: Text logging and coach chat compete for the same state

Evidence:

- `chatInput` is used for both text logging and chat.
- `sendChat` exists but is not exposed.
- Text input state is cleared after logging, which also affects chat.

Why it matters:

Logging and asking a coach question are different intents. Sharing the same input state makes mode bugs likely.

Recommendation:

Separate states:

- `logInput`
- `coachInput`
- `activeComposerMode`

### P1: The `+` menu lacks dismissal and modality

Evidence:

- No backdrop.
- No tap-outside behavior.
- No keyboard-aware handling for text log panel.

Why it matters:

Floating panels can feel stuck or overlap with keyboard and navigation.

Recommendation:

Use a bottom sheet pattern for add/log options. Include a backdrop and clear close behavior.

## Data And AI Logic Issues That Affect UI Trust

### P0: AI confidence is collected but not surfaced

Evidence:

- Parser returns confidence fields.
- UI never shows confidence or asks for clarification.
- `AI_BEHAVIOUR.md` says uncertainty should trigger one short clarification question.

Why it matters:

Users need to know when the app is estimating. Otherwise the dashboard communicates false certainty.

Recommendation:

Surface confidence in the confirmation step:

- "Estimated"
- "Needs confirmation"
- "Did you mean 250g skyr?"

### P0: Parser does not follow the clarification requirement

Evidence:

- Meal prompt asks for JSON with macros and a coach reply.
- It does not include `clarification_needed`.
- UI has no flow for clarification.

Why it matters:

The product spec says not to hallucinate exact nutrition data when confidence is low. Current behavior encourages estimation without a correction loop.

Recommendation:

Update parser schema and UI:

- Include `clarification_needed`.
- Include `clarification_question`.
- Do not save until resolved when confidence is below threshold.

### P1: Source of truth is local storage, not structured backend

Evidence:

- Logs are stored in `AsyncStorage`.
- `PROJECT_CONTEXT.json` says Postgres should be source of truth.

Why it matters:

Local-only storage is fine for a prototype, but the UI should not imply durable history, memory, or cross-device continuity yet.

Recommendation:

Either label prototype storage clearly in dev builds or move MVP logging to Supabase tables before expanding UI around history and memory.

### P1: Food memory is not visible or functional

Evidence:

- MVP scope includes Food memory.
- Parser has `memoryNames`, but the UI does not show remembered foods or "same as yesterday."

Why it matters:

Memory is one of Atlas's key differentiators.

Recommendation:

Add a small memory affordance:

- "Usual breakfast"
- "Recent meals"
- "Same as yesterday"

## Accessibility Issues

### P1: Icon-only buttons need accessibility labels

Evidence:

- Floating plus, nav icons, rings, and glyph buttons do not have `accessibilityLabel`.

Why it matters:

Screen reader users will hear unhelpful symbols or nothing.

Recommendation:

Add `accessibilityRole`, `accessibilityLabel`, and `accessibilityHint` to all touch targets.

### P1: Fixed typography may fail dynamic type

Evidence:

- Several key numbers and labels use fixed font sizes and fixed-height cards.

Why it matters:

Users with larger text settings may see clipped or overlapping UI.

Recommendation:

Test with larger accessibility text sizes and allow key panels to flex or scale responsibly.

### P2: Some text is too small for repeated use

Evidence:

- Week numbers, labels, macro subtitles, nav labels are around 11-12px.

Why it matters:

Fitness dashboards are glanceable; small labels reduce scan speed.

Recommendation:

Keep secondary labels at 13-14px minimum where space allows.

## Code Structure Issues Behind The UI

### P1: `DemoCoachScreen.tsx` is doing too much

Evidence:

- One file owns recording, parsing, TTS, chat, local storage, dashboard calculations, all tabs, and all styles.

Why it matters:

It will become difficult to safely iterate on UI without breaking logging behavior.

Recommendation:

Split by responsibility:

- `TodayScreen`
- `CoachPanel`
- `LogActionSheet`
- `NutritionSummaryCard`
- `MacroCard`
- `useDemoLogs`
- `useVoiceLogging`

### P1: Old unused UI styles remain in the file

Evidence:

- Styles still exist for old chat cards, old composer, old orb mode picker, etc.

Why it matters:

Dead styles make the UI harder to reason about and increase the chance of accidental reuse.

Recommendation:

Clean unused styles after the next UI direction is locked.

### P2: Business logic is embedded in view components

Evidence:

- Date display, targets, log state, totals, and recording state all live in `DemoCoachScreen`.

Why it matters:

UI changes will keep touching business rules.

Recommendation:

Move selectors and constants into focused modules:

- `targets.ts`
- `dailyTotals.ts`
- `dateBuckets.ts`

## Recommended Fix Order

1. Repair the voice recording interaction: visible stop, transcript review, parsed confirmation.
2. Make dashboard totals truly daily and goal-driven.
3. Decide Home's role: coach-first or dashboard-first. For Atlas, coach-first with dashboard glance is stronger.
4. Consolidate navigation into one tab bar with one floating action entry.
5. Split log vs coach input state.
6. Add confidence/clarification UI before saving uncertain entries.
7. Replace approximate rings with real SVG arcs or simpler progress bars.
8. Clean unused styles and split `DemoCoachScreen.tsx` into smaller components.
9. Add accessibility labels and dynamic-type checks.
10. Move local prototype data toward Supabase-backed structured source of truth.

## Bottom Line

The prototype is valuable because it proves the AI logging loop. The UI now needs to become more honest and more intentional: less copied calorie tracker, more fast conversational coach. The next best version of Home should let users immediately speak or type a log, review what Atlas understood, and then see a trustworthy daily summary updated from real daily data.
