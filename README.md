# Collaborative AI Notes

Full-stack notes app with React, Node.js, SQLite, and AI-powered note assistance.

## Features

- Secure signup, login, protected sessions, and password hashing
- Create, edit, autosave, archive, search, sort, and tag notes
- AI summaries, action items, and suggested titles
- Public sharing with a clean `/shared/:shareId` page
- Productivity insights for totals, recent edits, top tags, AI usage, and weekly activity

## Stack

- Frontend: React + Vite
- Backend: Node.js + Express
- Database: SQLite via Node's built-in `node:sqlite`
- AI: OpenAI Responses API with a local fallback when `OPENAI_API_KEY` is not set

## Setup

```bash
npm install
copy server/.env.example server/.env
copy client/.env.example client/.env
npm run build --workspace client
npm run dev:server
```

In a second terminal:

```bash
npm run dev:client
```

## Environment Variables

Server variables in `server/.env`:

- `PORT=4000`
- `SESSION_SECRET=replace-with-a-long-random-secret`
- `OPENAI_API_KEY=`
- `OPENAI_MODEL=gpt-4o-mini`
- `CLIENT_ORIGIN=http://localhost:5173`

Client variables in `client/.env`:

- `VITE_API_URL=http://localhost:4000`

## Notes

- If `client/dist` exists, the Express server will serve the built frontend.
- If no OpenAI API key is configured, the app still returns simple local summaries and action-item extraction so the feature remains demoable.
