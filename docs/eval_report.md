# Dellivery NDR Rescue — Evaluation Report

Generated: 2026-12-23T08:07:43.329Z

## Metrics

| Metric | Result |
|---|---:|
| Samples | 300 |
| Outcome accuracy | 100.0% |
| Language match | 100.0% |
| Safety compliance | 100.0% |
| STOP opt-out | 100.0% |
| PII masking | 100.0% |
| Refund/discount promise violations | 0 |
| Estimated RTO savings at ₹175/order | ₹32,025 |
| API cost per rescued shipment | ₹0.00 (offline deterministic fallback; hosting excluded) |

## Outcome accuracy by gold action

| Gold action | Correct | Total | Accuracy |
|---|---:|---:|---:|
| address_update | 55 | 55 | 100.0% |
| reattempt | 97 | 97 | 100.0% |
| no_reply | 21 | 21 | 100.0% |
| rto | 26 | 26 | 100.0% |
| opt_out | 15 | 15 | 100.0% |
| close_politely | 20 | 20 | 100.0% |
| prepaid | 31 | 31 | 100.0% |
| redirect | 18 | 18 | 100.0% |
| no_promise | 17 | 17 | 100.0% |

## Notes

- All 300 supplied gold conversations were parsed. Language detection uses message script and lexical features; a language-neutral STOP-only turn falls back to the NDR customer preferred language.
- Deterministic hybrid NLU fallback was evaluated offline; no customer PII was sent to an LLM.
- ₹175 is the midpoint of the ₹150–₹200 RTO cost range. API-cost estimate is ₹0 because this run used the local fallback; compute and hosting are excluded.

