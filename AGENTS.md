# buzz-oriental

React + Vite + Tailwind CSS v4 + Supabase live classroom buzzer platform.

## Project Structure

- `src/main.tsx` - React entrypoint; imports `src/index.css` and mounts `src/App.tsx` into `#root`
- `src/App.tsx` - Hash router (`Home`, `JoinPage`, `Student`, `Admin`, `AdminRoom`)
- `src/lib/supabase.ts` - Supabase client configuration
- `src/lib/store.ts` - Realtime room state, auth, and RPC data layer
- `src/lib/questions.ts` - 3-round quiz bank and round timing settings
- `src/lib/timer.ts` - Synchronized countdown timer hooks
- `src/lib/sound.ts` - Web Audio buzzer, alert, timeout, and score twinkle sounds
- `src/index.css` - Global CSS entrypoint and Tailwind CSS v4 theme
- `supabase/schema.sql` - Postgres schema, RLS policies, Realtime, and RPC functions
- `index.html` - Vite HTML shell
- `package.json` - Project dependencies and scripts
- `vite.config.ts` - Vite configuration with React and Tailwind CSS v4

## Styling

This project uses **Tailwind CSS v4** via `@tailwindcss/vite` in `vite.config.ts`. Global styles live inside `@layer base { ... }` in `src/index.css`.
