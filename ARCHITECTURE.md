# Architecture and Design Notes

## Runtime topology

\`\`\`mermaid
flowchart LR
  TMS[Dellivery TMS sandbox] -->|webhook ndr.created| WH[Next.js API routes]
  TMS -->|poll pages until next_page null| POLL[TMS sync client]
  WH --> ORCH[Conversation orchestrator]
  POLL --> ORCH
  ORCH <--> DB[(SQLite / Postgres)]
  ORCH --> AGENT[Hybrid NLU + optional masked LLM copy]
  AGENT --> SAFE[PII / no-promise / STOP guardrails]
  SAFE --> WRITE[Idempotent TMS write-back]
  WRITE --> TMS
  DB --> OPS[Ops Console]
  DB --> CHAT[Customer chat simulator]
  DB --> EVAL[300-case eval harness]
\`\`\`

## Data model

- \`conversations\`: one customer support thread per AWB/NDR, brand, language, reason code, outcome, opt-out and takeover state, timestamps, and encrypted sandbox-key ciphertext.
- \`messages\`: ordered customer, assistant and human-agent messages.
- \`timeline\`: append-only timestamped operational events keyed by conversation and AWB.
- \`idempotency\`: deterministic key, canonical payload, pending/confirmed/failed state, response and retry count.
- \`brands\`: tone, allowed actions and supported languages.
- \`pii_vault\`: schema reserved for reversible masked-value mapping; current prompt masking uses an in-memory token map, and raw write-back fields are kept separately in the local conversation state.

SQLite is the local default. The SQL adapter supports a Postgres connection string via \`DATABASE_URL\`; both use the same portable table definitions and parameterized query surface.

## Resilience and idempotency

1. Canonicalize action payload keys recursively and hash \`conversationId + action + canonicalPayload\` with SHA-256.
2. Persist an idempotency row in \`pending\` state before sending a TMS write.
3. Send the exact same \`Idempotency-Key\` on every retry of that logical operation.
4. Use a per-key 30-request sliding window. Honor the TMS Retry-After header for 429s and use bounded exponential backoff plus jitter for 5xx, timeouts and dropped sockets.
5. If the write response is lost, query \`GET /v1/shipments/{awb}\`. If the shipment timeline/state reflects the requested payload, mark the pending write confirmed. Otherwise retry only with the same key; never mint a new key for the same operation.
6. Persist the final response/status and expose the key/status/retry evidence in the shipment timeline. Never log bearer keys.

## Conversation and safety path

- A customer turn is stored in the local conversation thread and a separate masked preview is used for safety/audit context.
- NLU selects one structured action. Required fields are collected before the TMS mutation. Address updates validate the pincode live before the write.
- STOP is evaluated before ordinary NLU. It invokes the TMS opt-out endpoint, marks the thread opted-out and causes later sends/reminders to be rejected.
- The no-price-promise validator runs after deterministic templates and after optional provider copy-polish.
- The optional LLM sees only masked text and can polish wording; it cannot choose the action or alter the structured TMS payload.

## Important implementation trade-offs

- The provided build is a single Next.js Node runtime with local SQLite to make the pilot self-contained. Postgres is available through the same DB module for a hosted database.
- The rate limiter is process-local; production multi-instance deployments should move its sliding-window state to a shared Redis/Postgres atomic counter.
- The voice feature is a Web Speech preview plus DTMF simulation, not a carrier-backed outbound call. A production voice provider and consent/telephony controls would be a separate integration.
- The offline evaluator is deterministic and repeatable. It measures the gold intent mapping and guardrail properties; it is not a substitute for live courier outcomes or a production contact-rate experiment.
