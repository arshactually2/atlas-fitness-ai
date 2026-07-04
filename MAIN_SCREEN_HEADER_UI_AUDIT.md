# Main Screen Header UI Audit

Date: 2026-07-01  
Scope: Atlas Home screen header in `app/src/features/demo/DemoCoachScreen.tsx`

## Summary

The Home screen is now closer to the intended Atlas experience: coach first, dashboard second. The header still needed cleanup because it carried too much visual weight and did not clearly explain the daily state. I updated the header to be a compact identity/status row:

- Left: date, `Atlas`, and a short readiness subtitle.
- Right: a bounded daily calorie pill with calories left and consumed/target.
- Macro details stay under the orb instead of crowding the header.

This makes the orb and composer feel like the primary interaction again.

## Problems Found

### 1. Header Identity Was Too Sparse

The previous header showed only the date and `Atlas`. It was clean, but it did not explain what Atlas is ready to do on the screen. For a new tester, the main screen could feel empty until they interact.

Fix applied:

- Added a short subtitle: `Ready to log meals, workouts, or memory.`
- Added a small green status dot beside `Atlas` to make the assistant feel active without adding a bulky status chip.

### 2. Calorie Pill Needed Better Information Hierarchy

The previous pill showed:

- large calorie number
- `cal left`

That was not enough context. Users could not tell whether the number was connected to today's target or how much had already been logged.

Fix applied:

- Added `Today` label.
- Kept calories left as the largest value.
- Added consumed/target metadata, for example `650/2000`.
- Added fixed width and font fitting so larger values do not wrap.

### 3. Header Could Break On Smaller iPhones

The header had flexible content on both sides but no explicit defensive sizing. On iPhone SE-sized screens, long dates, large calorie values, and future localization could crowd the row.

Fix applied:

- Header left copy now uses `flex: 1` and `minWidth: 0`.
- Calorie pill now has a fixed width.
- Calorie number uses `numberOfLines={1}` and `adjustsFontSizeToFit`.
- The row uses a clear gap instead of relying on spacing alone.

### 4. Header Was Not Visually Connected To The Coach Loop

Atlas is supposed to feel like a personal coach that logs and remembers. The previous header was visually detached from the orb and composer.

Fix applied:

- Header copy now explicitly names the core loop: meals, workouts, memory.
- The daily pill shows state but does not become a dashboard card.
- Home remains focused on talking to Atlas rather than browsing detailed data.

## Remaining UI Improvements

### 1. Make Header State Dynamic

The green dot is currently just a calm availability signal. Later it should reflect assistant state:

- idle: green or neutral
- listening: blue pulse
- thinking: subtle gray shimmer
- speaking: blue active state
- error/offline: muted warning state

This should stay small; the orb remains the main state indicator.

### 2. Add Safe Over-Target Copy

If the user goes over target, the current pill clamps calories left to `0`. The Nutrition tab can show detail, but the Home pill should eventually say:

- `0 left`
- `+120 over`

That avoids hiding useful context.

### 3. Keep The Subtitle From Becoming Instructional Clutter

The subtitle helps onboarding, but after the app has a few real coach messages it may become redundant. A future improvement:

- Show subtitle only when no coach history exists.
- Replace it with a tiny latest status once the user has active logs.

### 4. Consider A Tiny Memory Indicator

Atlas's differentiator is memory. The header could eventually include a very small memory count or saved-food hint, but not as another card. Example:

- `12 foods remembered`

Only add this if it does not compete with the calorie pill.

### 5. Validate On Device Sizes

Manual QA should verify:

- iPhone SE width
- current iPhone width
- long calorie values like `2000`, `12500`
- over-target state
- German/longer date formatting if localization is enabled later

## Design Rule Going Forward

The Home header should orient, not explain. It should answer:

- What screen am I on?
- Is Atlas ready?
- What is my most important daily status?

Everything else belongs under the orb, in the conversation overlay, or in Nutrition/Workouts.
