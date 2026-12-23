# Dellivery NDR Rescue

A multilingual, safety-first NDR recovery platform for Indian e-commerce operations. It combines an operations console, customer conversation simulator, brand policies, resilient TMS integration, and an offline evaluation harness.

## Features
- Shipment queue, filters, KPIs, conversation timeline, human takeover, manual replies, reminders, and voice fallback simulation.
- Customer chat simulator with English, Hinglish, Hindi, and Tamil support.
- Re-attempt, address correction, prepaid conversion, and RTO workflows.
- TMS client with rate limiting, retry/backoff, idempotent writes, and shipment reconciliation.
- Pincode serviceability checks before address updates.
- STOP/opt-out enforcement, PII masking before optional LLM calls, and response safety checks.
- Ten configurable brand profiles and offline evaluation over 300 supplied gold conversations.

## Tech stack
Next.js 15, React, TypeScript, SQLite (better-sqlite3), optional PostgreSQL, and optional OpenAI/Gemini/Anthropic response-polishing adapters. The default agent is deterministic and works without a model API key.

## Quick start
Requirements: Node.js 20.9+ and npm.

```powershell
npm install
Copy-Item .env.example .env
npm run dev
```

Open http://localhost:3000.

Set a private 32-byte APP_ENCRYPTION_KEY in .env before using real credentials. Never commit .env, database files, logs, or real customer data. Configure TMS_BASE_URL and TMS_API_KEY only in the local environment when connecting to a TMS sandbox. Optional LLM providers are configured with environment variables; the local deterministic fallback needs no API key.

## Main routes
- / — Operations Console.
- /chat — Customer simulator.
- /chat/[id] — Conversation thread and recovery actions.
- /brands — Brand tone, allowed actions, and language policies.
- /eval — Evaluation report viewer.

## Evaluation and verification
```powershell
npm test
npm run typecheck
npm run eval
npm run build
npm run live-smoke
```

The deterministic offline evaluation processes all 300 sample conversations. The latest local run reported 100% outcome accuracy, language matching, safety compliance, STOP handling, and PII masking, with zero refund/discount promise violations. Estimated RTO savings in that evaluation: INR 32,025. This is a modelled estimate, not realized revenue.

The live sandbox smoke test provisions a test tenant, creates a sandbox NDR, verifies shipment reads and pincode serviceability, performs an idempotent opt-out write, and verifies the resulting shipment state. It does not use production customer accounts.

## Data
The data/pilot_pack folder contains the pilot evaluation pack. In the public copy, customer names, phone numbers, and street address lines in ndr_events.jsonl have been replaced with neutral placeholders. City, pincode, shipment metadata, and the 300 gold evaluation conversations are retained for reproducible local evaluation.

## Security
- Keep .env, .env.local, database files, logs, build output, and credentials out of Git.
- Do not use real customer PII in public demos.
- TMS credentials are encrypted at rest by the application.
- Optional LLM adapters receive masked text and only polish a locally selected response; they do not decide the TMS action or payload.
- The evaluation harness runs locally and does not send the pilot conversations to an external model by default.

## Project documentation
See ARCHITECTURE.md, docs/discovery.md, and docs/eval_report.md.