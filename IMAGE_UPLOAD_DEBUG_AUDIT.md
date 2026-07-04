# Atlas Image Upload Debug Audit

Date: 2026-06-30

## Summary

The original stuck-lock issue was partially fixed: the app now resets from `native_picker` back to `idle` after a timeout and Settings includes a `Reset picker` button.

The latest screenshot shows a newer, deeper failure:

- the `+` menu works
- the image action button works
- camera permission is granted
- the app reaches `Image picker stage: native_picker`
- no iOS camera/photo dialog appears
- after 10 seconds, the watchdog logs `Image picker timed out and lock was reset`

So the current problem is not OpenAI, not missing permissions, and not the old permanent lock. The Expo ImagePicker native call is being started, but the native picker UI is not appearing or the promise is not returning.

## Latest Evidence From Logs

From `IMG_4BA634241D48-1.jpeg`:

- `hasOpenAIConfig: true`
- `imagePickerStage: idle` after timeout recovery
- `pendingImage: none`
- `pendingImageMode: food_package`
- `busy: false`
- `sheetOpen: false`
- event log:
  - `Image picker stage: permission {"source":"camera"}`
  - `Image picker permission result {"source":"camera","granted":true,"status":"granted"}`
  - `Image picker stage: native_picker {"source":"camera"}`
  - `Image picker timed out and lock was reset {"stage":"native_picker"}`

This proves the failure occurs after permission and exactly at `ImagePicker.launchCameraAsync(...)`.

Expected healthy flow:

1. `Image picker stage: permission`
2. permission returns granted
3. `Image picker stage: native_picker`
4. iOS camera/library UI appears
5. `Image picker returned`
6. `Image selected` or `Image picker canceled or empty`

Actual flow stops at step 3.

## Current Hypothesis

The most likely cause is launching the native picker too soon after dismissing the React Native `Modal` bottom sheet.

Current flow:

1. user taps an action inside the add sheet `Modal`
2. code calls `setSheetOpen(false)`
3. waits only `120ms`
4. calls `ImagePicker.launchCameraAsync` or `launchImageLibraryAsync`

On iOS, presenting a native modal while another modal is dismissing can silently fail or hang. This matches the logs: JavaScript reaches `launchCameraAsync`, but no native UI appears and the promise never resolves.

## Other Plausible Causes To Rule Out

- Expo Go native module issue with the camera picker on this device/session.
- `launchCameraAsync` behaves differently than `launchImageLibraryAsync`; both need separate logs.
- The deprecated API was replaced, but `mediaTypes: ["images"]` should still be verified against Expo SDK 54 behavior on-device.
- Screen recording or another iOS system overlay may interfere with camera presentation, but this is less likely than modal timing.
- The app may still be using an old bundle if Expo Go did not reload after server restart. Debug logs showing `imagePickerStage` confirm the newer bundle is loaded, though.

## Recommended Fix

### 1. Decouple action sheet tap from native picker launch

Do not call `ImagePicker.launchCameraAsync` directly from the sheet action handler.

Instead:

- action handler stores a pending request:
  - `{ mode: "food_package" | "nutrition_label", source: "camera" | "library" }`
- action handler closes the sheet
- a `useEffect` waits until `sheetOpen === false`
- after interactions finish, launch the picker

Use:

- `InteractionManager.runAfterInteractions`
- plus a longer delay, around `500ms`

This makes sure the React Native modal is fully dismissed before iOS presents the camera/library modal.

### 2. Open a lightweight overlay before launching picker

Before native picker launch, show Atlas overlay text:

`Opening camera...`

If the picker fails to appear and times out, show:

`Camera did not open. Tap Retry or choose Upload instead.`

This prevents the user from feeling that nothing happened.

### 3. Split camera and library diagnostics

Add separate events:

- `Camera launch starting`
- `Camera launch returned`
- `Library launch starting`
- `Library launch returned`

This will tell us if only camera is broken or both camera and photo library are broken.

### 4. Keep watchdog and manual reset

Keep the current timeout reset, but make the timeout message actionable:

- `Picker timed out; reset complete`
- `Try again`
- `Use library instead`

### 5. Add a debug test action

In Settings Debug, add:

- `Test camera`
- `Test library`

These should launch ImagePicker directly without the add sheet. If those work, the root cause is definitely modal presentation timing from the add sheet.

## Proposed Implementation Plan

1. Add `pendingImagePickerRequest` state.
2. Change add-sheet actions to only set `pendingImagePickerRequest` and close the sheet.
3. Add `useEffect` that launches picker only after the sheet is closed.
4. Use `InteractionManager.runAfterInteractions` and `delay(500)` before calling ImagePicker.
5. Keep picker stage transitions:
   - `starting`
   - `permission`
   - `native_picker`
   - `analyzing`
   - `idle`
6. Add Settings Debug buttons:
   - `Reset picker`
   - `Test camera`
   - `Test library`
7. Update debug events to distinguish camera vs library launch.
8. Run:
   - `npm run typecheck`
   - `npm test -- --runInBand`
9. Restart Expo with cache clear.

## Immediate Workaround

Use `Reset picker` in Settings after a timeout. This clears the stuck state, but it does not solve the native picker not appearing.

For the next test, try both:

- `Upload food/package photo`
- `Take food/package photo`

If upload/library works but camera does not, the issue is camera-specific. If both time out at `native_picker`, the issue is almost certainly modal presentation timing.

## Acceptance Criteria

- Tapping `+ -> Upload food/package photo` opens the iOS photo library.
- Tapping `+ -> Take food/package photo` opens the iOS camera.
- Debug log includes `Camera launch returned` or `Library launch returned`.
- No flow remains stuck in `native_picker` after timeout.
- `Reset picker` makes the next attempt possible without restarting Expo Go.
- If native picker fails, the user sees a visible retry/fallback message, not silent failure.
