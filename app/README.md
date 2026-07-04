# Atlas Fitness AI MVP

This is the MVP implementation for Project Atlas, scoped to:

- Auth
- Conversational-style onboarding
- Today dashboard
- Voice/text meal logging
- Voice/text workout logging
- Food memory
- AI parser
- Daily summary

Explicitly out of scope for this MVP: social, meal plans, recipes, wearables, full Apple Health, community, grocery shopping, marketplace, payments, barcode scanning, photo logging, nutrition label upload, and weekly review.

## Setup

1. Install dependencies in this directory:

   ```sh
   npm install
   ```

2. Copy `.env.example` to `.env` and fill in:

   ```sh
   EXPO_PUBLIC_SUPABASE_URL=
   EXPO_PUBLIC_SUPABASE_ANON_KEY=
   ```

3. Apply Supabase migrations from `../supabase/migrations`.

4. Configure Supabase Edge Function secrets:

   ```sh
   OPENAI_API_KEY=
   SUPABASE_SERVICE_ROLE_KEY=
   ```

5. Start the app:

   ```sh
   npm run start
   ```

## MVP Flow

New users sign up, complete onboarding, land on Today, and can log meals/workouts through text or voice. AI parser results are shown for confirmation before saving. The Today dashboard reads structured Postgres rows as the source of truth.
