# Bzzer-oriental

Live Classroom Buzzer Platform built with React, Vite, Tailwind CSS v4, and Supabase (Postgres, Realtime, Auth, and RPCs).

## Setup

1. Install dependencies:
   ```bash
   pnpm install
   ```
2. Run [supabase/schema.sql](./supabase/schema.sql) in your Supabase project's SQL Editor.
3. Copy `.env.example` to `.env` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
4. Start the dev server:
   ```bash
   pnpm dev
   ```
