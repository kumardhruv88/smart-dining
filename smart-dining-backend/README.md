# Smart Dining — AI Service

FastAPI microservice behind **Zara**, the in-restaurant dining assistant. Runs on Hugging Face Spaces (Docker, port 7860) and is called server-side by the Next.js app on Vercel.

## Pipeline

```mermaid
graph TD
  M[Guest message] --> IG[Input guardrails<br/>sanitise · injection · abuse · allergy flag]
  IG -->|blocked| R0[Safe canned reply]
  IG --> CTX[Context<br/>cart · session memory · history]
  CTX --> NLU[NLU<br/>rules first → LLM 8B, schema-validated]
  NLU --> RES[Intent resolution]
  RES --> H{Router}
  H --> G[Greeter]
  H --> REC[Recommendation<br/>FAISS/keyword retrieve → filter → LLM rank]
  H --> CART[Cart add/remove/view<br/>fuzzy name match]
  H --> UP[Upsell<br/>rule-based, honest copy]
  H --> GRP[Group coordinator]
  H --> CO[Checkout → phone → OTP → order]
  H --> SVC[Order status · call waiter · bill]
  G & REC & CART & UP & GRP & CO & SVC --> OG[Output guardrails<br/>grounding · diet safety · PII · leak check]
  OG --> OUT[ChatResponse / SSE]
  OUT -.-> MEM[(Redis session memory<br/>in-memory fallback)]
```

**Design rules**
- The LLM only *chooses among* pre-filtered, real menu items; the output guard re-checks every suggestion against the catalogue and overwrites name/price/image, so dishes and prices cannot be hallucinated.
- Transactional steps (cart, checkout, OTP, order) are deterministic templates — no LLM.
- Upsells never invent offers, discounts or cooking times.
- Every LLM call has a timeout and a fallback model; with no `GROQ_API_KEY` the service still works in deterministic mode.
- The menu loads from `NEXT_PUBLIC_APP_URL/api/menu`, falls back to `data/menu.json`, and re-syncs every 10 min.

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | status, menu source, vector store, Redis, LLM |
| POST | `/chat` | JSON reply |
| GET | `/stream` | same pipeline as SSE (`data: "<token>"`, meta frame, `[DONE]`) |
| POST | `/validate-order` | deterministic cart validation |
| POST | `/upsell-check` | rule-based upsell |
| POST | `/set-order-flow` | `chat` / `traditional` |
| POST | `/admin/reload-menu` | force re-sync (`x-internal-key`) |

## Configuration (HF Space secrets)

See `.env.example`. Required: `GROQ_API_KEY`, `NEXT_PUBLIC_APP_URL`. Recommended: `REDIS_URL`, `INTERNAL_API_KEY` (same value on Vercel).
Models are env-driven (`GROQ_MODEL`, `NLU_MODEL`, `GROQ_FALLBACK_MODEL`) — if Groq retires one, change the secret; no code change.

## Local

```bash
pip install -r requirements.txt
uvicorn main:app --port 7860 --reload
```
