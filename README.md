# Code Clash — Online Coding Competition Platform

A full-stack platform for running two competitive events:

- **Quiz Competition** — multiple-choice questions, server-graded, admin-managed.
- **Guess the Output** — five code-question images, exact-output answers, password-gated, 20-minute server-validated timer.

Participants log in with just their name and receive a unique participant ID. Admins authenticate with a password (initial: `codeclash2026`) and manage events, questions, participants, results and live monitoring.

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 18 + Vite, Tailwind CSS, React Router, Axios, Lucide React, Socket.IO client |
| Backend | Node.js, Express, REST APIs, Socket.IO, Multer |
| Database | NeonDB PostgreSQL with Prisma ORM |
| Auth | JWT, bcrypt hashing, role-based access control |

## Repository Layout

```
backend/
  prisma/schema.prisma     # Prisma schema (8+ tables)
  prisma/seed.js           # seeds admin, events, passwords, sample quiz
  src/server.js            # HTTP + Socket.IO bootstrap
  src/app.js               # Express app + routes
  src/routes/              # auth, events, attempts, admin APIs
  src/lib/                 # prisma client, jwt auth, grading, socket emitter
  uploads/                 # question image storage (served statically)
frontend/
  src/pages/               # participant + admin pages
  src/components/          # layout, navbar, branding, guards
  src/api/client.js        # axios instance + asset URL helper
  src/context/AuthContext.jsx
```

## Local Setup

### 1. Database (NeonDB PostgreSQL)

1. Create a project at [neon.tech](https://neon.tech) and copy the pooled connection string.
2. `backend/.env` (copy from `.env.example`):
   ```
   DATABASE_URL="postgresql://...neon.tech/...?sslmode=require"
   PORT=5000
   CLIENT_ORIGIN="http://localhost:5173"
   JWT_SECRET="long-random-secret"
   ADMIN_INITIAL_PASSWORD="codeclash2026"
   OUTPUT_EVENT_INITIAL_PASSWORD="hackit2026"
   ```

### 2. Backend

```powershell
cd backend
npm install
npm run prisma:generate
npm run prisma:migrate   # creates tables (or prisma db push)
npm run seed             # admin credential, events, passwords, sample quiz questions
npm run dev              # http://localhost:5000
```

### 3. Frontend

```powershell
cd frontend
npm install
Copy-Item .env.example .env   # VITE_API_URL=http://localhost:5000/api
npm run dev                   # http://localhost:5173
```

## Running a Competition (Admin Playbook)

1. Log in at `/admin/login` with the admin password (`codeclash2026` — change it by re-running seed with a new `ADMIN_INITIAL_PASSWORD`, which upserts the hash).
2. **Event Management → Enable Event** for both events; set durations and the output-event password (initial `hackit2026`).
3. **Output Questions** — upload exactly 5 question images with their expected outputs (grading key). Reorder/replace/delete freely.
4. **Quiz Questions** — add MCQs with options and mark the correct option.
5. **Controls & Live → Start Assessment** for each event when ready. Participants see the events as *Live Now*.
6. Monitor live participants, timers and the suspicious-activity feed. Use Pause/Resume/End as needed — ending auto-submits all saved answers and marks unfinished attempts as admin-ended.
7. **Results** — ranked leaderboard (score desc, time asc), per-question answers for Guess the Output, per-participant response viewer, and one-click CSV export.

## Participant Flow

1. `/login` → enter name → unique participant ID is issued and stored in PostgreSQL.
2. Dashboard shows both events with status; only admin-enabled/started events are enterable.
3. **Quiz** — one question at a time, Previous/Next navigation, autosaved answers, countdown timer, auto-submit on expiry.
4. **Guess the Output** — event password gate → the six official instructions with a read-confirmation checkbox that reveals the **Start Assessment** button → five image questions with answer textboxes, autosave, navigation, answered/unanswered indicators, 20-minute countdown and auto-submit.
5. Refresh/close/reopen resumes the assessment with the server-validated remaining time; submissions are final and a success page shows the score.

## Security Notes

- All passwords (admin + event) are bcrypt-hashed in the database; none appear in frontend source.
- Every assessment route validates the JWT, role, attempt ownership, event status and server-side deadlines — the browser timer is never trusted.
- Correct answers and grading keys are never included in participant API payloads.
- Submissions and grading run inside Prisma transactions; duplicate submissions are rejected idempotently.
- Violation logs are labelled as suspicious activity, not proof of cheating; client-side anti-cheat is a deterrent only.

## Deployment

- **Database**: NeonDB PostgreSQL (connection string goes in backend `DATABASE_URL`).
- **Backend (Render)**: create a Web Service from `backend/`, build `npm install && npx prisma generate`, start `node src/server.js`; set env vars (`DATABASE_URL`, `JWT_SECRET`, `CLIENT_ORIGIN=https://<frontend-domain>`), run migrations via `npx prisma migrate deploy` and the seed once (`node prisma/seed.js`). Mount `backend/uploads` on a Render persistent disk so uploaded question images survive restarts.
- **Frontend (Vercel)**: import the repo, set root `frontend/`, build `npm run build`, output `dist`, and env `VITE_API_URL=https://<backend-domain>/api`.
