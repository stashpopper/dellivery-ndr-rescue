# Dellivery NDR Rescue — Discovery Note

## Context and problem

Dellivery's client brief describes a 40-person NDR desk in Gurugram that works from spreadsheets and calls customers after a non-delivery report. About 18% of cash-on-delivery shipments fail at the first attempt; the desk reaches roughly 35% of customers, often only after the courier has started the return-to-origin (RTO) process. Each RTO costs the brand ₹150–₹200 in two-way freight. The brief says brands are leaving Dellivery over RTO performance.

The pilot's operational objective is to reach every NDR customer within 30 minutes, in that customer's language, resolve fixable cases through a new slot, a corrected address or a COD-to-prepaid switch, then write the result to the TMS for the next courier run.

## Users and personas

- Ritu Malhotra, Head of Last-Mile Operations: needs measurable rescue outcomes, RTO reduction and a finance-ready cost per rescued shipment.
- Fatima, NDR desk lead: needs fast, natural customer conversations in Roman-script Hinglish, Devanagari Hindi, Tamil and English; abusive customers should be closed politely.
- Karan, TMS engineer: owns a slow and flaky paginated API. Writes must carry an Idempotency-Key because duplicate re-attempts penalise couriers.
- NDR customer: needs a clear explanation of the failed attempt and a low-friction way to choose a slot, update an address, switch payment mode or refuse the shipment.

## Current workflow and bottlenecks

The desk calls from spreadsheets. Reach is about 35%, and calls can happen after a shipment is already moving toward RTO. The webhook can drop events, so the TMS engineer explicitly asks the pilot to poll the paginated feed as well. The API is rate-limited to 30 requests per minute per key and sometimes returns 5xx responses. A write response can be lost after the TMS has already committed the operation, creating a critical duplicate-reschedule risk.

Address corrections often lack a house/flat number, landmark or valid serviceable pincode. COD customers may not have cash ready. Customers may say they never ordered an item, ask for a benefit, switch languages, go off-topic or use abusive language. Legal and brand constraints prohibit customer contact after STOP and prohibit promises of refunds, discounts or free delivery.

## Measurable success metrics

| Metric | Pilot target / measurement |
|---|---|
| NDR contact speed | Every NDR reached within 30 minutes |
| RTO rate | Pilot-brand baseline 31% reduced to below 24% in four weeks |
| Re-attempt success | Above 70% |
| Time to resolve | Median below 2 hours |
| Contact rate | Improve from the current ~35% reach rate |
| Cost per rescued shipment | Track; Ops lead wants a finance explanation if it exceeds ₹10 |
| Estimated value saved | Rescued shipments × ₹175 midpoint of the ₹150–₹200 RTO cost |

The supplied event file contains 2,000 NDR rows and covers ten brands: The Souled Store, Bombay Shaving Co, Lenskart Lite, boAt, Sugar Cosmetics, Snitch, Wakefit, Bewakoof, Plum and Mamaearth. The supplied gold set contains 300 conversations: 94 English, 88 Hinglish, 69 Hindi and 49 Tamil.

## Scope

In scope: webhook ingestion plus paginated polling; multilingual chat and deterministic fallback; re-attempt, address, prepaid and RTO write-back; live pincode validation; one reminder; STOP; human takeover; per-shipment timeline; brand policies; offline evaluation; and voice/DTMF simulation.

Out of scope for this local pilot: production WhatsApp delivery-provider onboarding, real PSTN/telephony calls, courier-app changes, refunds/discounts, automated negotiation, and GitHub/Vercel deployment. The chat and voice surfaces simulate the customer channel and voice choices without claiming to send a carrier message or place a real phone call.

## Risks and mitigations

- Flaky TMS / dropped write response: retry with the same deterministic idempotency key, persist pending state first, then reconcile the shipment timeline before treating the write as confirmed.
- Duplicate reschedules: deterministic key per conversation/action/canonical payload and TMS idempotency header.
- Rate limiting: per-key sliding-window limiter; honour Retry-After; bounded exponential backoff with jitter.
- Missed webhook: poll all pages until next_page is null.
- Invalid pincode: call the serviceability endpoint before address write-back; never submit an unserviceable address.
- PII exposure: mask names, phones, email, street-address details and pincodes before any optional LLM prompt or prompt preview; encrypt stored TMS keys.
- Brand/legal risk: hard output guard against refunds, cashback, discounts, coupons and freebies; STOP is handled before normal NLU and blocks reminders.
- Language/abuse risk: native-script templates, language detection across turns, polite closure and human handoff for unsupported brand actions.
- Scheduler duplication: atomically set reminder_sent_at only once and exclude opted-out or human-owned conversations.
