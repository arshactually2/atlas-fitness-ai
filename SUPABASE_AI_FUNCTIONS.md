# Supabase AI Functions

Date: 2026-07-02

Atlas now has a backend-first AI client. When `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` are configured, the app calls Supabase Edge Functions instead of sending the OpenAI key from the phone.

## Functions

- `transcribe-audio`: audio file to transcript.
- `parse-meal`: natural language meal to `{ parsed, coachReply }`.
- `parse-workout`: natural language workout to `{ parsed, coachReply }`.
- `coach-chat`: profile-aware Atlas chat reply.
- `analyze-food-image`: nutrition label/package/food photo to `FoodImageAnalysis`.
- `synthesize-speech`: text to MP3 base64.

## Required Secrets

Set this in Supabase:

```sh
supabase secrets set OPENAI_API_KEY=...
```

## App Behavior

- Supabase configured: app uses Edge Functions and does not need `EXPO_PUBLIC_OPENAI_API_KEY`.
- Supabase not configured: app falls back to the direct local OpenAI demo helpers if `EXPO_PUBLIC_OPENAI_API_KEY` exists.
- Neither configured: logging UI still works where local fallbacks exist, but voice/image/coach AI will show setup errors or manual fallbacks.

## Manual Checks

Test these after deployment:

- Voice: record audio, confirm `transcribe-audio` returns text.
- Meal: say `I ate the skyr I uploaded`, confirm memory-aware parsed meal.
- Workout: say `bench press 3x8 at 60kg`, confirm structured workout.
- Image: upload label/package, confirm `FoodImageAnalysis` review card.
- TTS: coach reply plays through `synthesize-speech`.
