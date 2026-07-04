# Main Screen UX/UI Audit

Date: 2026-07-04  
Scope: Current Atlas Home/Main screen in `app/src/features/demo/DemoCoachScreen.tsx`

## Summary

The main screen has moved in the right direction. It is no longer trying to be a full nutrition dashboard on Home, and the current hierarchy is closer to the intended product:

`Atlas identity -> orb -> light daily context -> composer -> conversation overlay`

The remaining issue is not that the screen is overloaded anymore. The issue is that it still does not fully feel like a premium personal AI coach. The layout is clean, but the experience needs more confidence, stronger state feedback, better trust cues, and a clearer “what should I do next?” path.

The main screen should answer one question instantly:

> “What can I tell Atlas right now, and what does Atlas know about today?”

## What Works Well

### 1. Home Is Finally Coach-First

The live `HomeTab` now avoids the old four-card dashboard problem. It keeps:

- compact header
- daily calories pill
- Atlas orb
- small macro row
- recent coach bubbles
- bottom composer

This is the correct direction. Nutrition detail belongs in Nutrition. Workout detail belongs in Workouts. Home should stay the primary AI interaction surface.

### 2. The Header Is More Appropriately Sized

The current header is much better than the earlier oversized `Project Atlas` hero. `Atlas` at 32px feels like a product identity, not a landing page headline.

The right-side daily calorie pill also gives useful daily state without turning Home back into a dashboard.

### 3. Composer Placement Is Structurally Better

The composer is now docked above the tab bar with explicit positioning. This is much better than letting it collide with the tab bar in normal layout flow.

### 4. Conversation Overlay Is The Correct Pattern

Using the full-screen Atlas overlay for active conversation/review is the right product move. The main screen can stay calm, and the overlay can handle long transcripts, clarifications, image review, and confirmations.

## Problems Found

### 1. The Main Screen Still Feels Slightly Static

The orb is visually central, but the screen around it does not yet feel alive. The current state label changes, but the rest of the screen does not strongly communicate whether Atlas is:

- idle
- listening
- thinking
- reviewing
- speaking
- offline/error

This matters because the whole product is a voice-first AI coach. Users need to feel that Atlas is present and reacting.

Recommendation:

- Make the orb state more expressive.
- Add subtle state-specific supporting copy below the orb.
- Change the small header dot based on state, not just static green.
- During listening, make the macro row or bottom dock fade back so the voice state dominates.

State copy examples:

- Idle: `Tell me what you ate, trained, or want remembered.`
- Listening: `Listening...`
- Thinking: `Structuring your log...`
- Confirming: `Review before I save this.`
- Speaking: `Atlas is replying.`

### 2. The Header Subtitle Is Helpful But Slightly Instructional

Current copy:

`Ready to log meals, workouts, or memory.`

This explains the product, which is useful for first use. But after the user has logs and messages, it starts to feel like static onboarding text.

Recommendation:

- Keep it for empty/early state.
- Replace it later with dynamic context, for example:
  - `2 meals logged today`
  - `Workout saved 1h ago`
  - `12 foods remembered`
  - `Last used: Skyr label`

This would make the header feel personal instead of generic.

### 3. The Daily Calorie Pill Is Useful But Not Quite Trust-Building

The pill currently shows:

- `Today`
- calories left
- `cal left`
- consumed/target

This is practical, but it does not show whether the number came from saved logs, estimates, or memory-backed foods.

Recommendation:

- Keep the pill compact.
- Add one small confidence/trust detail only when useful:
  - `3 logs`
  - `1 memory used`
  - `+120 over` when over target

Avoid adding a second dashboard card. The pill should remain a glance, not an analytics panel.

### 4. Macro Row Can Become Hard To Scan

Current row:

`102g protein left · 194g carbs · 52g fat`

The row is compact, but it mixes a full phrase for protein with shorter labels for carbs/fat. It also does not make clear whether all three are “left.”

Recommendation:

Use consistent microcopy:

`102P left · 194C left · 52F left`

or:

`Protein 102g · Carbs 194g · Fat 52g left`

Best option for clarity:

`102g P left · 194g C left · 52g F left`

This keeps the row short enough for small iPhones while making the meaning consistent.

### 5. Recent Message Bubbles May Compete With The Primary Input

Home shows the last two coach messages under the orb. This is good because it gives continuity, but it can become visually noisy if the messages are long or unrelated to the next action.

Current risk:

- The main screen can look like a truncated chat history.
- The actual action remains in the composer, but the user’s eye may land on old bubbles.

Recommendation:

- Keep only one latest assistant insight on Home.
- Let the overlay be the full conversation surface.
- Consider a compact “last action” card instead of chat bubbles:
  - `Saved breakfast · 650 cal`
  - `Used memory: Skyr label`
  - `Workout waiting for review`

This reinforces that Atlas does useful structured work, not just chat.

### 6. Composer Has Three Competing Actions

The composer includes:

- plus
- text input
- mic
- send

This is familiar, but visually the mic and send have equal weight. In Atlas, voice should probably be the hero action.

Recommendation:

- Make the mic the primary idle action when the input is empty.
- Make send primary only after text is entered.
- Consider hiding or dimming send until text exists, instead of showing a disabled dark circle.
- Give the plus button a clearer role through the action sheet:
  - label in sheet is good
  - icon-only plus on Home is fine, but it should feel secondary to voice

Ideal behavior:

- Empty input: plus secondary, text field, large/active mic.
- Typed input: mic secondary, send active.
- Recording: composer replaced by `Stop and review`.

### 7. The Action Sheet Has Too Many Equal Choices

The plus sheet currently lists six actions:

- Speak to Atlas
- Type to Atlas
- Take nutrition label photo
- Upload nutrition label
- Take food/package photo
- Upload food/package photo

All options have equal visual weight, which makes the sheet feel like a settings menu rather than an input chooser.

Recommendation:

Group actions by user intent:

- `Talk or type`
  - Speak to Atlas
  - Type to Atlas
- `Add food memory`
  - Take nutrition label photo
  - Upload nutrition label
  - Take food/package photo
  - Upload food/package photo

Optional next step:

- Use two larger primary rows:
  - `Log by voice`
  - `Scan food or label`
- Then reveal secondary upload/take options.

### 8. Empty State Does Not Yet Sell The Product Promise

If there are no recent messages, Home can feel a little blank: header, orb, macro row, composer. That is elegant, but for a new tester it may not communicate Atlas’s unique memory loop.

Recommendation:

For first-run or low-history state, show three short prompt chips under the orb:

- `Log breakfast`
- `Save a label`
- `Plan workout`

These should be tappable and fill the composer or open the correct flow. Keep them small and remove them once the user has meaningful history.

### 9. Bottom Spacing Needs Device QA

The composer is absolutely positioned at `bottom: 92`, while the Home screen has `paddingBottom: 174`. This is likely okay on current iPhones, but it may still be fragile across:

- iPhone SE
- devices with larger Dynamic Type
- keyboard open
- landscape accidentally
- iOS safe area differences

Recommendation:

- Derive composer and tab offsets from safe area insets.
- Define constants:
  - `TAB_BAR_HEIGHT`
  - `COMPOSER_HEIGHT`
  - `SAFE_BOTTOM_GAP`
- Use those constants in both layout padding and absolute positioning.

The main content should never hide behind the composer or tab bar.

### 10. Error And Offline States Are Not Visible Enough On Home

Recent bugs showed Supabase/OpenAI failures as native alerts. Native alerts are useful for debugging, but they do not make Atlas feel resilient.

Recommendation:

Add a compact Home-visible status when AI is unavailable or backend functions fail:

- `Atlas backend unavailable`
- `Using local fallback`
- `Workout parser needs attention`

This can be a small pill under the header or in Settings Debug only. For the main screen, show it only if it blocks action.

## Recommended Main Screen Direction

### Target Layout

```txt
Today, July 4                         760 cal left
Atlas                                 1240/2000


                 [ expressive Atlas orb ]
                 Ready when you are
          102g P left · 194g C left · 52g F left

        [optional latest useful result or prompt chips]


[ + ]  Ask Atlas or log naturally...  [ mic ] [ send ]

[ Home ] [ Nutrition ] [ Workouts ] [ Settings ]
```

### First-Run Version

When there is no history:

```txt
Atlas                         2000 cal left

                 [ orb ]
              Tell Atlas anything

        [ Log a meal ] [ Scan label ] [ Log workout ]

[ + ]  Ask Atlas or log naturally...  [ mic ]
```

### Active Voice Version

```txt
Atlas                         Listening

                 [ larger reactive orb ]
                Listening...


              [ Stop and review ]
```

During active voice, reduce distractions:

- hide recent messages
- dim macro row
- keep tab bar if needed, but do not let it compete with `Stop and review`

## Implementation Priorities

### Priority 1: Make State Feedback Stronger

- Header dot reflects `mode`.
- Orb area copy reflects `mode`.
- Listening/thinking states visually dominate the screen.

### Priority 2: Improve Composer Action Hierarchy

- Empty input: mic is primary.
- Typed input: send is primary.
- Disabled send should not look like a broken action.
- Keep `Stop and review` large and unmistakable.

### Priority 3: Replace Last Messages With Useful Activity

Instead of always showing last two chat messages, show a compact latest activity card:

- saved meal
- saved workout
- memory used
- pending review

Keep full chat history in the conversation overlay.

### Priority 4: Add First-Run Prompt Chips

Add three small contextual chips when there is no meaningful history:

- `Log meal`
- `Scan label`
- `Log workout`

These teach the product without adding permanent instruction text.

### Priority 5: Safe Area Layout Constants

Replace magic bottom spacing with named constants or safe-area-driven layout. This will protect iPhone SE and real-device builds.

## Concrete UI Changes To Make Next

1. Change macro row copy to consistent shorthand:
   - `102g P left · 194g C left · 52g F left`

2. Make the status subtitle dynamic:
   - empty state: `Ready to log meals, workouts, or memory.`
   - after logs: `3 logs today · 1 memory used`
   - backend issue: `Atlas backend needs attention`

3. Add prompt chips only when there are no coach messages/logs:
   - `Log meal`
   - `Scan label`
   - `Log workout`

4. Make mic/send hierarchy dynamic:
   - if composer is empty, mic button is black/primary and send is hidden or muted
   - if composer has text, send is black/primary and mic becomes secondary

5. Replace recent chat bubbles with a `LatestActivityCard`.

6. Add state-driven header dot styles:
   - idle: green
   - listening: blue pulse
   - thinking: gray
   - speaking: blue
   - confirming: black

## Design Principles For Home Going Forward

- Home is not a dashboard. It is the coach surface.
- The orb is the emotional center.
- The composer is the functional center.
- Daily nutrition/workout data should appear only as compact context.
- Full detail belongs in Nutrition, Workouts, Memory, or the conversation overlay.
- Every visible element should either invite an action or prove Atlas remembered/logged something useful.

