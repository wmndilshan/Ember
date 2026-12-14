# Ember

Hobby visual workflow automation — drag nodes on a canvas, connect them, run automations (n8n-style, self-hosted).

**Stack:** Next.js 15 · React Flow · tRPC · Prisma + PostgreSQL (pgvector) · better-auth · optional Inngest

## Quick start

Needs Node 20+ and Postgres with [pgvector](https://github.com/pgvector/pgvector) (Neon/Supabase include it).

```bash
npm install
cp .env.example .env   # fill DATABASE_URL, BETTER_AUTH_SECRET, ENCRYPTION_KEY
npm run db:migrate
npm run dev
```

Open the URL Next prints (often `http://localhost:3000`). Keep `BETTER_AUTH_URL` and `NEXT_PUBLIC_APP_URL` matching that origin.

```bash
# secrets
openssl rand -base64 32
```

Docker (app + Postgres):

```bash
cp .env.example .env   # set BETTER_AUTH_SECRET + ENCRYPTION_KEY
docker compose up -d --build
```

## What it does

| Area | Includes |
|---|---|
| Triggers | Manual, Webhook, Schedule, Chat, Google Form, Stripe, WhatsApp, Telegram |
| Flow | IF, Switch, Wait |
| Data | HTTP, Set, Code, JSON parse, Date/Time, Filter |
| AI | Agent, Knowledge Q&A, Vector Store, OpenAI / Anthropic / Gemini / DeepSeek / Groq / Mistral / xAI / OpenRouter / Ollama |
| Agent parts | Chat models, conversation memory, tools (HTTP, calculator, knowledge, node tool) |
| Apps | Slack, Discord, Telegram, WhatsApp, Email, GitHub, Google Sheets/Gmail/Drive/Calendar |

Also: encrypted secrets store, execution history, knowledge bases (RAG), Ember Assistant (AI canvas builder), public chat pages.

**AI Agent tip:** connect a **Chat Model** from Agent parts (e.g. DeepSeek Chat Model) to the Model handle — not the standalone text-generation node.

**Editor shortcuts:** `Ctrl/⌘+S` save · `Ctrl/⌘+Enter` test · `Ctrl/⌘+D` duplicate · `Delete` remove

## Env (main ones)

| Variable | Notes |
|---|---|
| `DATABASE_URL` | Postgres URL (Neon: use the `-pooler` host) |
| `BETTER_AUTH_SECRET` | `openssl rand -base64 32` |
| `BETTER_AUTH_URL` | Same origin you open in the browser |
| `ENCRYPTION_KEY` | `openssl rand -base64 32` (changing it breaks stored secrets) |
| `NEXT_PUBLIC_APP_URL` | Used for webhook URL display |
| `EXECUTION_MODE` | `inline` (default) or `inngest` |
| `NGROK_URL` | Optional tunnel for local webhooks |

See `.env.example` for the full list.

## Layout

```
src/
  app/           Routes + API
  components/    Shared UI
  config/        env + brand
  features/      auth, editor, workflows, nodes, chat, …
  engine/        Run graph, scheduler
  lib/           auth, db, crypto
prisma/          schema + migrations
```

New node: add `NodeType` in `prisma/schema.prisma` → migrate → `spec.ts` + `executor.ts` → register in `registry/specs.ts` and `registry/executors.ts`.

## Scripts

```bash
npm run dev          # Next (Turbopack)
npm run dev:all      # Next + helpers (mprocs / ngrok)
npm run db:migrate   # prisma migrate dev
npm run build        # prisma generate + next build
npm test             # vitest
```

Not committed (see `.gitignore`): `.env`, `node_modules`, `.next`, `data/`, generated Prisma client under `src/generated/prisma/`.
