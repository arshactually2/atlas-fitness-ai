# Atlas Main Screen UI Audit

Date: 2026-06-30  
Scope: Current Expo Go Home screen, screenshot `IMG_9720.PNG`, and current `DemoCoachScreen.tsx` implementation.

## Executive Summary

The Home screen is functionally closer to the Atlas product loop, but visually it still feels broken because it is trying to be both the coach surface and the full nutrition dashboard at the same time. The result is clutter, horizontal overflow, oversized typography, crowded cards, and a bottom composer/tab bar collision.

The next UI pass should make Home a calm coach-first screen:

1. Header: small Atlas identity and one tiny daily status.
2. Center: high-quality Atlas orb as the main visual focus.
3. Bottom: composer and primary voice/text action.
4. Nutrition detail: moved to the Nutrition tab.

Home should answer one question: "What can I tell Atlas right now?"

## Current Screenshot Findings

### 1. Dashboard Is Too Cluttered For Home

The current Home tries to show:

- Date header
- Large "Project Atlas" title
- Seven-day date strip
- Calories card
- Protein card
- Carbs card
- Fat card
- Orb
- State label
- Coach message bubble
- Composer
- Tab bar

This is too much for one iPhone viewport. The top half reads as a cramped nutrition dashboard, while the Atlas coach experience is pushed into the lower half.

Recommendation:

- Keep only a compact daily glance on Home:
  - Calories left
  - Protein left
  - Maybe one tiny macro row
- Move macro cards, rings, and date-scoped detail into Nutrition.
- Make the orb and composer the main Home experience.

### 2. Horizontal Overflow Is Breaking The Layout

In the screenshot, the calorie card starts off-screen on the left, and the macro cards crowd across the viewport. This likely comes from `glanceRow` using four cards in one row:

- `calorieCard` has `flex: 1.55`
- Three `macroMini` cards each have `flex: 1`
- Gap and padding are added on top

That creates an over-constrained row on iPhone width. Even if React Native compresses it, text and rings cannot fit cleanly.

Recommendation:

- Do not put four dashboard cards in one row on Home.
- Replace with one compact horizontal "daily glance" pill:
  - `2000 left`
  - `150g protein`
  - `260g carbs`
  - `70g fat`
- Or show only calories on Home and move macros to Nutrition.

### 3. Calories Typography Is Breaking Across Lines

The screenshot shows `200` and `0` split across two lines. This makes the app feel broken immediately.

Root causes:

- The calorie value uses a very large `metricBig` font.
- The card is too narrow because it shares space with three other cards.
- There is no minimum width or text scaling rule for long calorie values.

Recommendation:

- Never let the main calorie number wrap.
- Use `numberOfLines={1}` and `adjustsFontSizeToFit`.
- Better: stop putting the calories card into a cramped four-card row.

### 4. Header Is Too Large For A Tool Surface

`Project Atlas` is visually loud and takes too much vertical space. The current headline works like a landing page hero, but this is a daily-use tool.

Recommendation:

- Use "Atlas" or "Project Atlas" at 24 to 28px, not 34px.
- Place date/status in a smaller top row.
- Keep the brand present but quiet.

Proposed header:

```txt
Atlas                                      914
Today: 2000 calories left
```

### 5. Date Strip Is Too Prominent On Home

The date strip uses seven tappable items and consumes a full row. On Home, the user is usually logging now, not browsing history.

Recommendation:

- Move date strip primarily to Nutrition and Workouts.
- On Home, show only "Today" or a small date label.
- If history switching remains on Home, hide it behind a compact calendar icon.

### 6. Orb Is Visually Better But Still Too Basic

The current orb has a nice direction: blue, simple, central. However:

- It feels static in idle state.
- The waveform bars look pasted inside the orb.
- It does not yet feel premium like ChatGPT voice mode or Juniper.
- It sits too low because the dashboard occupies the top half.

Recommendation:

- Make the orb larger and more central.
- Use state-specific visuals:
  - Idle: slow soft liquid shimmer.
  - Listening: reactive edge/ring pulse based on microphone level.
  - Thinking: breathing glow with subtle rotation/noise.
  - Speaking: waveform/ripple synchronized to audio playback state.
- Remove the visible "Idle/Listening/Talking" segmented controls permanently.

### 7. Coach Message Bubble Competes With The Composer

The welcome bubble is large and close to the composer area. It adds another block of text to an already crowded screen.

Recommendation:

- On initial Home, use very minimal helper text or none.
- Show coach bubbles only after real user interaction.
- If a helper is needed, keep it as one short line under the orb:
  - "Tell Atlas what you ate or trained."

### 8. Composer And Tab Bar Are Colliding

The screenshot shows the composer washed out behind the tab bar. This is a major usability issue because the primary input control becomes visually disabled or partially hidden.

Likely causes:

- Tab bar is absolutely positioned.
- Home has `paddingBottom`, but the composer is still too close to the tab bar.
- The composer lives inside the same vertical flow as the rest of Home instead of being a fixed bottom input above tabs.

Recommendation:

- Treat the composer as a fixed bottom dock above the tab bar.
- Reserve explicit bottom space:
  - Tab bar height: about 84px
  - Composer height: about 62px
  - Gap/safe area: 10 to 16px
- Home content should end above the composer, not underneath it.

### 9. Tab Icons Look Placeholder

The current tab icons use text symbols like `⌂`, `◉`, `▤`, and `⚙`. In the screenshot, the gear appears large and visually noisy compared with other icons.

Recommendation:

- Use a real icon library, ideally `lucide-react-native`, for Home, Nutrition, Workouts, Settings, Mic, Plus, Send, Camera, Image, and Barcode/Label.
- Keep icon sizes consistent around 22 to 24px.
- Avoid text labels like `mic` and `go` inside circular buttons; use icons.

### 10. Home Does Not Yet Match The Product Hierarchy

The product goal is:

`Speak/type/upload -> Atlas understands -> checks memory -> parses -> asks/confirmation -> saves structured log -> dashboard updates`

The current Home visually starts with dashboard widgets, not the Atlas loop.

Recommendation:

- The visual hierarchy should be:
  - Atlas identity
  - Orb
  - Composer/action
  - Confirmation card when needed
  - Tiny daily status

The dashboard should confirm that logging worked, not dominate the logging interface.

## Logic And UX Flow Issues Behind The UI

### 1. Confirmation Cards Need Their Own Modal/Sheet Layer

Right now confirmation appears inside the center Home area. This creates unstable vertical layout because the same area must fit orb, bubbles, and confirmation content.

Recommendation:

- Show confirmation as a bottom sheet above the composer.
- Keep orb visible but shrink or move it upward during confirmation.
- Confirmation should have predictable max height and internal scroll if needed.

### 2. Home Should Not Depend On Dashboard Density

The current Home layout changes drastically based on:

- Long calorie values
- Number of coach messages
- Pending confirmation content
- Keyboard state
- Recording state

Recommendation:

- Set a fixed Home structure:
  - Top fixed height: 72px
  - Center flexible orb zone
  - Bottom fixed composer zone
- Keep dashboard content compact and non-expanding.

### 3. "Calories Left" Should Use Today Logs Only

The local store now supports date-scoped totals. The UI should make this obvious:

- Home should show today only.
- Nutrition should allow selected date.
- Workouts should allow selected date.

Avoid giving Home a full calendar-like dashboard unless it is visually compact.

### 4. Upload Actions Need Clear States

The plus menu includes:

- Speak to Atlas
- Type to Atlas
- Upload nutrition label
- Upload food image

This is correct, but the UI needs clearer feedback after upload:

- Extracting label
- Manual fallback required
- Memory saved
- Label will be used next time

Recommendation:

- Use a small action sheet status row or toast.
- Do not rely only on native alerts for the main flow.

## Recommended Home Redesign

### Option A: Minimal ChatGPT-Inspired Home

Best for testing the main Atlas loop.

Layout:

```txt
Atlas                         Today



            [large orb]
       Tell Atlas what you ate or trained



[ + ]  Ask Atlas or log naturally...  [mic/send]

[Home] [Nutrition] [Workouts] [Settings]
```

Daily status:

- Put calories left as a small pill near the header or above the composer.
- Example: `2000 cal left · 150g protein left`

Pros:

- Strongest coach-first feel.
- Less clutter.
- Better matches ChatGPT voice inspiration.
- Fewer responsive layout bugs.

Cons:

- Nutrition dashboard becomes one tap away.

### Option B: Coach Home With Tiny Dashboard

Best compromise if daily nutrition must be visible on Home.

Layout:

```txt
Atlas                         2000 cal left

[P 150g] [C 260g] [F 70g]

            [large orb]

[ + ]  Ask Atlas or log naturally...  [mic/send]
```

Rules:

- No large cards.
- No date strip.
- No rings on Home.
- Macro chips must be one-line and compact.

Pros:

- Keeps dashboard signal.
- Avoids current card clutter.

Cons:

- Still less pure than Option A.

Recommendation: choose Option A for the next prototype pass.

## Nutrition Tab Redesign

Move dashboard density here:

- Date strip
- Calories ring or calories card
- Protein/carbs/fat cards
- Meal list
- Food memory
- Nutrition labels

Nutrition is where dashboard detail belongs. Home is where the user talks to Atlas.

## Workouts Tab Redesign

Keep it simple for now:

- Date strip
- Workout logs for selected date
- Empty state
- Maybe a compact "last workout" or "this week" summary later

Do not add analytics yet unless MVP scope expands.

## Orb-UI Feasibility

Repo reviewed: [alexanderqchen/orb-ui](https://github.com/alexanderqchen/orb-ui)

Recommendation: use it as visual/design inspiration, not as a direct dependency for the Expo native app.

Why:

- The project is built for React web UI, not React Native.
- Expo Go cannot directly render DOM/CSS/WebGL-style web components inside native views without a WebView or a port.
- A WebView orb would add complexity, performance risk, audio/microphone bridging issues, and styling mismatch.

What to borrow:

- State model: idle, listening, thinking, speaking.
- Organic liquid/glow visual direction.
- Smooth state transitions.
- Voice-reactive amplitude/ring behavior.

How to implement natively:

1. Keep an `AtlasOrb` component in React Native.
2. Use `Animated` first for prototype speed.
3. Move to `react-native-reanimated` plus `react-native-svg` if we need smoother liquid blobs.
4. Drive listening state from recording metering.
5. Drive speaking state from playback status.
6. Keep the orb component independent from the dashboard.

Suggested native orb states:

```ts
type AtlasOrbState = "idle" | "listening" | "thinking" | "speaking" | "confirming";
```

Recommended orb visuals:

- Idle: blue sphere, slow shimmer, low glow.
- Listening: outer ring expands with mic input.
- Thinking: soft pulsing halo, no bars.
- Speaking: internal waveform bars or ripples.
- Confirming: small settled glow while card is open.

## Highest Priority Fixes

### P0: Stop Home Overflow

Remove the four-card row from Home. Replace with one compact daily status pill or move all cards to Nutrition.

### P0: Fix Composer/Tab Collision

Create a fixed composer dock above the tab bar with reserved bottom space.

### P0: Make Home Coach-First

The orb and composer should be the main screen. Dashboard detail belongs in Nutrition.

### P1: Replace Placeholder Icons

Install/use `lucide-react-native` and replace text symbols in tab bar and composer controls.

### P1: Make Orb A Dedicated Component

Extract the orb from `DemoCoachScreen.tsx` into `AtlasOrb.tsx`. Implement state-specific visuals and keep it dashboard-independent.

### P1: Move Confirmation To Bottom Sheet

Do not let confirmation content collapse the center orb layout.

### P2: Improve Upload Feedback

Replace native alerts with inline states/toasts for label extraction and manual fallback.

## Proposed Implementation Tasks

### Task 1: Home Layout Simplification

Goal:
Create a clean coach-first Home screen.

Files:

- `app/src/features/demo/DemoCoachScreen.tsx`

Changes:

- Remove `glanceRow`, `calorieCard`, and `macroMini` from Home.
- Add compact daily status pill.
- Keep orb centered.
- Keep composer fixed above tab bar.

Test:

- iPhone SE viewport
- Current iPhone viewport
- Long values like `2000`, `15000`, and `0`

Risk:

- User may miss macro details on Home, but Nutrition tab should carry that job.

### Task 2: Nutrition Dashboard Relocation

Goal:
Move dashboard cards into Nutrition where they can breathe.

Files:

- `app/src/features/demo/DemoCoachScreen.tsx`

Changes:

- Use the existing date strip in Nutrition.
- Add calorie and macro summary in a vertical layout.
- Keep meal logs below summary.

Test:

- Selected date totals
- Yesterday logs do not affect today

Risk:

- None significant. This aligns with the product flow.

### Task 3: Native Atlas Orb Component

Goal:
Create a reusable native orb inspired by `orb-ui`.

Files:

- `app/src/features/demo/AtlasOrb.tsx`
- `app/src/features/demo/DemoCoachScreen.tsx`

Changes:

- Extract orb logic.
- Add state prop.
- Add mic-level-driven animation.
- Add speaking animation.

Test:

- Idle state
- Listening with meter changes
- Thinking while OpenAI call is pending
- Speaking during playback

Risk:

- Advanced liquid effects may require `react-native-svg` or `react-native-reanimated`.

### Task 4: Composer Dock

Goal:
Prevent composer/tab overlap.

Files:

- `app/src/features/demo/DemoCoachScreen.tsx`

Changes:

- Make composer a fixed dock above tabs.
- Add safe-area/bottom spacing.
- Show `Stop and review` in the same dock position during recording.

Test:

- Keyboard open
- Recording
- Tab switching
- iPhone SE and larger iPhone

Risk:

- Keyboard behavior may need one extra pass on device.

### Task 5: Icons And Interaction Polish

Goal:
Replace placeholder symbols with consistent icons.

Files:

- `app/package.json`
- `app/src/features/demo/DemoCoachScreen.tsx`

Changes:

- Add `lucide-react-native`.
- Replace tab/composer/action sheet symbols.

Test:

- Typecheck
- Expo Go visual check

Risk:

- Requires dependency install and Expo restart.

## Final Recommendation

Do not keep iterating on the current dashboard-heavy Home. The layout is fighting the product concept.

Next implementation should:

1. Strip Home down to Atlas orb plus composer.
2. Move the dashboard into Nutrition.
3. Port the orb-ui idea natively instead of importing it directly.
4. Fix bottom composer/tab spacing before adding more features.

This will make the app feel more like a personal AI coach and less like a cramped dashboard prototype.
