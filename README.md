# Bzzer-oriental — Live Classroom Buzzer Platform

A real-time classroom quiz and buzzer web application built with **React**, **Vite**, **Tailwind CSS v4**, and **Supabase** (Postgres, Realtime, Auth, and RPCs).

---

## Key Features & Quiz Rules

### Built-in 3-Round Question Bank (30 Questions)
Each round contains 10 multiple-choice (`A`–`D`) computer science & programming questions:

| Round | Title | Focus | Buzz Window |
| :--- | :--- | :--- | :--- |
| **Round 1** | Round 1 – Beginner Level | Basic Computer & Programming Knowledge | **12 seconds** |
| **Round 2** | Round 2 – Intermediate Level | Programming Logic, Web Development & Database Concepts | **15 seconds** |
| **Round 3** | Round 3 – Advanced Level | Programming Logic, Tricky Outputs & Computer Science Concepts | **25 seconds** |

### Automated Question Flow & Scoring
1. **5-Second Reading Lock:** When the host clicks **Enable Buzzer**, the question appears immediately while the buzzer stays locked for **5 seconds** so every player can read first.
2. **Reaction-Time Buzz Window:** Once the 5-second lock ends, the buzzer opens for the round's buzz window (`12s` / `15s` / `25s`). Every eligible player may tap **once** (`1st`, `2nd`, `3rd`, …). Taps are ranked strictly by server-recorded reaction time (`ms` / `s` after buzzer unlock). The buzz window automatically ends early once all online eligible players have tapped, or when the host clicks **Start Answering Now**.
3. **10-Second Turn-Based Option Selection (Up to Top 3):**
   - **1st fastest** gets **10 seconds** to choose option `A`, `B`, `C`, or `D`.
   - **Correct answer:** **+10 points**, question ends immediately, and host is prompted to advance to the next question.
   - **Wrong answer:** **-5 points**, and the turn automatically passes to the **2nd fastest** tapper (for 10s), and if wrong again, to the **3rd fastest** tapper (for 10s).
   - **10-Second Timeout:** **-5 points**, and the turn automatically advances to the next fastest tapper (up to 3rd).
   - **Exhausted Turns:** If all attempts (up to 3) fail or time out, the question ends and the host is notified to move to **Next Question**.
4. **Automatic 3-Wrong Disqualification:** Any player who selects **3 wrong answers** is automatically disqualified for the rest of the session (host can manually reinstate them if needed).

---

## Admin (Host) Guide

### 1. Log In & Create a Room
1. Open the app and select **Create a Room** (or go to `/#/admin`).
2. Sign in with your Supabase host email and password.
3. Under **New room**, enter an optional room name, pick a mode:
   - **Individual mode:** Students compete individually with their own names.
   - **Team mode:** Groups join under a single shared team name.
4. Click **Create room**. You will be taken to the host room console (`/#/admin/<CODE>`) with a **4-character room code**.
5. Share the room code or use **Copy join link** to send students directly to `/#/r/<CODE>`. (You can also click **Open student view** to preview the player interface.)

### 2. Start the Competition & Rounds
1. Wait for students to appear under the **Players** tab.
2. Click **Start Competition** to transition the room from `lobby` to `live`.
3. Click **Start Round** to begin **Round 1, Question 1**.
   > Tip: Keep **Sound: On** (top-right of the controls panel) so you hear audio alerts for buzzer unlocks, player turns, point changes (`+10` / `-5`), and timeouts. Click **View question** anytime to open the question popup—use **Show answer** inside the modal if you want to reveal the host-only answer key.

### 3. Run Each Question
1. **Enable Buzzer:** Starts the **5-second reading lock** (`Unlocking (5s)`), then unlocks the buzzer for players to tap.
   - Click **Cancel Lock** during the 5s countdown if you need to abort before buzzing opens.
   - Click **Disable Buzzer** while the buzzer is live to lock it manually.
2. **Monitor Taps in Real Time:**
   - The **Stage Banner** displays the active phase, live countdown bar, and how many players have tapped.
   - During the buzz window, click **Start Answering Now** if you want to lock the tap queue early and start the 1st fastest player's 10-second answer turn immediately.
   - The **Tap Order** panel shows the top 3 fastest responders (`1st`, `2nd`, `3rd`), their exact reaction time (e.g., `412 ms`), timestamp, current turn/answer status (`Selecting answer...`, `In queue`, `Timed out (-5)`, `Option X ✓ (+10)`, `Option X ✕ (-5)`), plus quick manual **`+10`** / **`-5`** buttons.
3. **Move Between Questions & Rounds:**
   - Once a question is solved or all 3 chances are used, **Next Question** highlights in green. Click it to advance.
   - Use **Prev Question** if you need to revisit an earlier question in the current round.
   - Use **Reset Buzzer** to clear the current question's tap state and re-run the buzzer cleanly.
   - Click **End Round** after a round finishes, then **Start Round** when ready for Round 2 or Round 3.
   - Click **End Competition** at the end of the quiz to close the room and freeze final standings.

### 4. Manage Players, Integrity Alerts & History
- **Live Notifications:** Displays automated quiz updates (who tapped fastest, option chosen, points awarded/deducted, timeouts, and disqualifications).
- **Integrity Alerts:** If a player switches tabs, loses window focus, exits fullscreen, or goes offline while the competition is live, an alert card appears with **Disqualify**, **Remove**, and **Dismiss** actions.
- **Players Tab:** Shows online/offline status dots, wrong-answer counters (`1/3 wrong`, `2/3 wrong`), flag counts, manual **`-1` / `+1`** score adjustments, **Disqualify / Reinstate**, and **Remove**. Click any player's name to expand their personal event log.
- **Leaderboard Tab:** Shows live rank-ordered scores (disqualified players appear dimmed with strikethrough).
- **History Tab:** Full room audit log with a toggle to filter strictly for violations, connections, disqualifications, and removals.

---

## Player (Student / Team) Guide

### 1. Join a Room
1. Open the app and click **Join a Room** (or open the direct room link shared by the host).
2. Enter the **4-character room code** (e.g., `ABCD`) and click **Continue**.
3. Enter your **Name** (Individual mode) or **Team name** (Team mode) — up to 24 characters — and click **Join room**.
   > Note: Joining a room remembers your session in the current browser tab (`sessionStorage`), so refreshing keeps you connected to your existing seat.

### 2. Stay Focused During Live Play
- Click **Enter fullscreen (recommended)** when prompted.
- While a competition is `live`, the app automatically logs activity signals to the host if you **switch browser tabs**, **leave the browser window**, **exit fullscreen**, or **disconnect**. Avoid leaving the quiz tab so you don't trigger integrity flags.

### 3. Buzzing & Answering Questions
1. **Wait for Host Enable (`LOCKED`):** Before a round starts or between questions, the buzzer stays locked.
2. **Read Carefully (`5s` Reading Lock):** When the host enables the buzzer, the question and options appear with a **5-second amber countdown** (`Lock: 5s`). Read the question—the buzzer unlocks as soon as it hits `0`.
3. **Tap Once (`TAP!`):** When the buzzer turns green (`TAP!`), tap it **once** as fast as you can before the buzz countdown (`12s` / `15s` / `25s`) expires.
   - Your tap records immediately with your reaction speed (e.g., `1st fastest · 380 ms`).
4. **Wait for Turn Ranking:**
   - **1st fastest:** Your screen switches to **Your turn (10s)** and highlights the `A / B / C / D` option buttons above the buzzer. Tap your answer before the 10-second sky-blue/amber bar runs out.
   - **2nd / 3rd fastest:** You stay on standby (`Waiting in queue`). If the player ahead of you answers wrong or times out, your turn starts automatically with a fresh **10-second** timer.
   - **4th or slower:** You can watch the round outcome; only the top 3 fastest responders get turns per question.
5. **Check Results & Standings:**
   - Correct (`+10`), Wrong (`-5`), or Timed Out (`-5`) statuses appear right on your card and buzzer button.
   - Remember: **3 wrong answers automatically disqualify you** from further buzzing/answering.
   - Scroll down anytime to view the live room standings under **In the room**.

---

## Setup & Local Development

### Prerequisites
- **Node.js** 20+ and **pnpm**
- A **Supabase** project (optional — if `.env` is omitted, the app automatically falls back to a local `localStorage` demo mode inside a single browser)

### Installation
1. Install dependencies:
   ```bash
   pnpm install
   ```
2. Configure environment variables:
   ```bash
   cp .env.example .env
   ```
   Fill in your Supabase credentials in `.env`:
   ```env
   VITE_SUPABASE_URL=https://your-project-ref.supabase.co
   VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
   ```
3. Initialize the database in your Supabase project's **SQL Editor** by running [supabase/schema.sql](./supabase/schema.sql).
4. Create at least one host user in **Supabase Dashboard → Authentication → Users** (email + password) so hosts can sign in at `/#/admin`.
5. Start the development server:
   ```bash
   pnpm dev
   ```

### Available Scripts
- `pnpm dev` — Start Vite development server
- `pnpm build` — Build production bundle (`dist/`)
- `pnpm preview` — Preview the production build locally
- `pnpm format` — Format source files with `oxfmt`

---

## Routes & Project Structure

| Route (Hash) | Page | Purpose |
| :--- | :--- | :--- |
| `/#/` | [Home.tsx](./src/pages/Home.tsx) | Landing page (`Create a Room` / `Join a Room`) |
| `/#/join` | [JoinPage.tsx](./src/pages/JoinPage.tsx) | Enter 4-character room code |
| `/#/r/:code` | [Student.tsx](./src/pages/Student.tsx) | Player buzzer, question view, options, & live standings |
| `/#/admin` | [Admin.tsx](./src/pages/Admin.tsx) | Host authentication & room management |
| `/#/admin/:code` | [AdminRoom.tsx](./src/pages/AdminRoom.tsx) | Host live control console, tap queue, scoring, & logs |

Key modules under `src/`:
- [src/lib/store.ts](./src/lib/store.ts) — Supabase Realtime, Postgres RPCs, Auth, & `localStorage` fallback
- [src/lib/quizState.ts](./src/lib/quizState.ts) — Shared quiz phase state, reaction formatting, & `10s` option timer constant
- [src/lib/questions.ts](./src/lib/questions.ts) — 3-round quiz bank and round buzz timings
- [src/lib/timer.ts](./src/lib/timer.ts) — Synchronized countdown hooks
- [src/lib/sound.ts](./src/lib/sound.ts) — Web Audio synthesizer for buzzer, host alerts, timeouts, and score feedback
- [src/lib/monitor.ts](./src/lib/monitor.ts) — Browser tab/focus/fullscreen/offline activity monitor
