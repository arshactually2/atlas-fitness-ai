# Atlas Nutrition Dashboard UI Audit

Date: June 30, 2026  
Scope: Nutrition tab screenshot `IMG_9746.PNG`, current `DemoCoachScreen.tsx` Nutrition implementation, macro cards, calorie progress, date strip, meal feed, and food memory placement.

## Executive Summary

The Nutrition dashboard is doing the right job, but the current layout feels cluttered because it gives equal visual weight to calories, three macro cards, meals, uploaded labels, and food memories in one vertical feed.

The biggest issue is the macro section. Protein, carbs, and fat are squeezed into three narrow cards, while each card tries to show:

- remaining grams
- macro label
- consumed label
- consumed value
- target value
- progress bar

That is too much information for a 3-column mobile layout. The result is visible wrapping (`Consume d`), clipped consumed values, and a dashboard that feels broken even when the data is correct.

Nutrition should become a calm daily food dashboard. Food memories should move to their own page/screen so Nutrition can focus on today and selected-date history.

## Current Problems

### 1. Macro Cards Are Overloaded

Current component:

```tsx
<NutritionMacroCard
  label="Protein"
  remaining={remaining.protein}
  value={totals.protein}
  target={state.userProfile.targets.protein}
/>
```

Each card renders:

- `38g`
- `Protein left`
- `Consumed`
- `112 / 150`
- progress bar

In the screenshot, `Consumed` wraps into two lines and `112 /` visually escapes its card. This happens because the card is only one third of the screen, but uses large type and a nested `MacroBar`.

Recommendation:

- Remove `Consumed` text from each macro card.
- Do not show `remaining`, `consumed`, and `target` as separate competing labels.
- Use one clean line per macro:
  - `Protein 112 / 150g`
  - `38g left`
  - compact progress bar

### 2. Calories Ring Is Not Functionally Clear

Current `RingProgress` rotates a border segment:

```tsx
transform: [{ rotate: `${Math.round(clamped * 270)}deg` }]
```

This is not a true progress arc. At some percentages it can look visually wrong because it is a rotated border fragment, not an actual circular progress path. It also labels consumed percentage while the main number says calories left, creating a mixed mental model.

Recommendation:

- Either replace the ring with a reliable horizontal progress bar, or build a real circular progress component.
- Pick one meaning:
  - `62% consumed`, or
  - `38% remaining`
- For Atlas, the clearest daily nutrition card should be:
  - `760 left`
  - `1,240 consumed of 2,000`
  - one horizontal progress bar

### 3. Calendar Feels Static

Current `DateStrip` always renders `lastSevenDates()` based on today. It does not expose:

- previous week
- next week
- month view
- selected week context
- days with meals
- calorie status per day

The user can tap a date in the rolling strip, but visually it feels like a static decorative row.

Recommendation:

- Make the date strip date-scoped around `selectedDate`, not always today.
- Add left/right week controls or horizontal swipe.
- Show meal activity dots under dates.
- Optional later: show a small calorie status ring/dot per day.

### 4. Food Memories Make The Dashboard Too Long

Nutrition currently includes:

- calorie hero
- macro grid
- meals
- uploaded labels
- food memories

Food memories are important, but they are not part of "what did I eat today?" They are a memory management surface. Keeping them below meals makes the Nutrition dashboard feel like settings, history, and a daily log all at once.

Recommendation:

- Move Food Memories and Uploaded Labels to a dedicated Memory page.
- Nutrition should show a compact entry point:
  - `Food Memory`
  - `12 foods · 4 labels`
  - `Manage`
- The full memory page handles edit/delete/search.

### 5. Meal Feed Cards Are Too Visually Heavy

Meal cards use large title type and full raw transcript. This is useful for debugging, but not ideal for a daily dashboard.

In the screenshot, the first meal card takes a lot of vertical space for a 26 kcal log.

Recommendation:

- Show meal title based on food summary, not only calories:
  - `High-protein milk`
  - `26 kcal`
- Move raw transcript into a smaller secondary line or expandable detail.
- Use compact macro chips.
- Group meals by rough time if available later:
  - Breakfast
  - Lunch
  - Dinner
  - Snacks

## Better Dashboard Concepts

### Concept A: Calm Daily Summary

Top card:

```txt
760 left
1,240 consumed of 2,000
[progress bar]
```

Below it, use a compact macro stack instead of three cards:

```txt
Protein   112 / 150g   38g left   [bar]
Carbs     119 / 260g   141g left  [bar]
Fat        30 / 70g    40g left   [bar]
```

Why this works:

- No text wrapping.
- Faster to scan.
- More room for meal feed.
- Clear consumed/target/remaining relationship.

### Concept B: Macro Rings Trio

Keep three macros, but simplify each to a small ring/card:

```txt
[ring] Protein
112 / 150g
38g left
```

Rules:

- No nested consumed label.
- No wide horizontal numbers inside narrow cards.
- Ring uses true progress or a simple filled arc.

This is more visual, but higher implementation cost than Concept A.

### Concept C: "Nutrition Coach" Summary

Use Atlas to make the dashboard feel intelligent:

```txt
You are 62% through calories.
Protein is on track. Fat has plenty of room.
```

Then show compact metrics below. This makes the Nutrition tab feel less like a generic tracker and more like Atlas.

Recommended for later, after the UI is stable.

## Recommended Direction

Use Concept A first.

It is the most reliable on iPhone sizes, requires no new chart library, and fixes the clutter immediately.

New Nutrition hierarchy:

1. Header
2. Interactive date strip
3. Calories summary card
4. Macro progress stack
5. Meals for selected date
6. Compact Food Memory entry point

Do not show full Uploaded Labels and Food Memories inline.

## Proposed UI Structure

```txt
TUESDAY, JUNE 30
Nutrition

[Date strip with week arrows/activity dots]

760 left
1,240 consumed of 2,000
[================----]

Macros
Protein  112 / 150g   38g left
[=========---]
Carbs    119 / 260g   141g left
[=====-------]
Fat       30 / 70g    40g left
[====--------]

Meals                         3 saved
[Meal card]
[Meal card]

Food Memory
12 foods · 4 labels           Manage
```

## Food Memory Page

Create a dedicated page/screen/modal for memory:

Title:

```txt
Food Memory
```

Sections:

- Search bar
- Uploaded Labels
- Food Memories

Card content:

- Food name
- Brand/source
- Serving
- Calories/protein/carbs/fat
- Aliases/matches
- Edit
- Delete

Entry points:

- Nutrition tab `Manage`
- Settings optional debug/data section
- After upload save summary optional `View memory`

This keeps Nutrition clean while preserving the memory features we just built.

## Functional Fixes

### Calories Progress

Current:

- Uses `totals.calories / target`.
- Displays percent, but visual arc is not a real progress arc.

Fix:

- Use `consumed = totals.calories`
- Use `target = userProfile.targets.calories`
- Use `remaining = max(0, target - consumed)`
- Progress bar width = `clamp(consumed / target, 0, 1)`
- Label = `${consumed} consumed of ${target}`

If keeping a ring:

- Use a real SVG/canvas/progress implementation, or avoid ring until available.

### Calendar

Current:

- Always uses last seven dates from today.
- It does not move based on selected date.

Fix:

- `weekDates(selectedDate)` should return the week containing selectedDate.
- Add previous/next week controls.
- Show activity dots:
  - meal logged
  - over target
  - no data

### Macro Progress

Current:

- `value / target` is correct, but rendered in a narrow nested card.

Fix:

- Use row layout.
- Show consumed/target on one line.
- Show left value as a small pill.
- Clamp progress width.
- Avoid a minimum 3-4% fill if value is zero, because it can imply progress when none exists.

## Implementation Plan

### Task 1: Replace Macro Cards With Macro Rows

Files:

- `DemoCoachScreen.tsx`

Changes:

- Remove `macroGrid` from Nutrition.
- Add `MacroProgressStack`.
- Add `MacroProgressRow`.
- Keep colors for protein/carbs/fat, but use them as small accents and progress fills.

Acceptance:

- No text wraps in macro section.
- All values fit on iPhone SE width.
- Shows consumed, target, and remaining clearly.

### Task 2: Replace Calorie Ring With Functional Progress Bar

Files:

- `DemoCoachScreen.tsx`

Changes:

- Replace `RingProgress` in Nutrition hero.
- Keep `RingProgress` only where decorative or remove it.
- New calorie card shows:
  - calories left
  - consumed/target
  - progress bar

Acceptance:

- Progress visibly changes after logging meals.
- Text meaning matches progress meaning.

### Task 3: Make Date Strip Week-Based

Files:

- `DemoCoachScreen.tsx`
- optional date helper file later

Changes:

- Replace `lastSevenDates()` with `weekDates(selectedDate)`.
- Add previous/next week buttons.
- Add activity dots based on `logsForDate`.

Acceptance:

- Selecting prior week stays on that week.
- User can move week backward/forward.
- Today is not forced back into view unless selected.

### Task 4: Move Food Memories To Dedicated Page

Files:

- `DemoCoachScreen.tsx`
- optional `NutritionMemoryScreen`/`NutritionMemoryModal` component

Changes:

- Remove full Uploaded Labels/Food Memories lists from Nutrition main dashboard.
- Add compact Food Memory summary card.
- Open a full-screen modal or nested page for memory management.
- Reuse existing `MemoryCard` edit/delete UI.

Acceptance:

- Nutrition dashboard no longer becomes a memory/settings page.
- User can still edit/delete labels and memories.

### Task 5: Compact Meal Cards

Files:

- `DemoCoachScreen.tsx`

Changes:

- Meal card primary title should be meal/food name if possible.
- Calories move to a right-aligned pill or subtitle.
- Raw transcript limited to 2 lines.
- Macro chips displayed compactly.

Acceptance:

- More meals fit above the tab bar.
- A tiny log like 26 kcal does not dominate the feed.

## Risks

- Moving memories could make them harder to discover. Mitigation: add a clear `Food Memory` card with count and `Manage`.
- A week-based calendar requires clear selected/today states. Mitigation: show today with a subtle outline if visible.
- Removing the ring may feel less visual. Mitigation: use a high-quality progress bar and later revisit a true ring.

## Priority

1. Macro rows and calorie progress bar.
2. Move Food Memory to its own page/modal.
3. Week-based calendar.
4. Compact meal cards.
5. Optional Atlas nutrition insight copy.

