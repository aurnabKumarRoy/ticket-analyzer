# Complaint Investigator API

Stateless backend that investigates bank / fintech customer complaints.
Reads a free-form complaint (English, Bangla, or Banglish), correlates it
with the customer's transaction history, and returns a single
schema-correct JSON report.

- `evidence_verdict` — `consistent` | `inconsistent` | `insufficient_data`
- `case_type`, `severity`, `department`, `recommended_next_action`
- `customer_reply` — safe, never-credential-asking, never-promise-making
- `confidence`, `reason_codes`, `human_review_required`

A vanilla HTML/CSS/JS frontend is served from `/` for manual testing.

> The service is a backend **investigator**, not a chatbot. The model
> outputs a single JSON object matching a strict enum contract. Safety
> rules, retries, repair, and a deterministic heuristic fallback
> guarantee that bad AI output never reaches the customer.

---

## Features

- Single endpoint `POST /api/analyze-ticket` returning a schema-strict report wrapped in `{ success, data | error }`.
- Stateless — no database, no file storage.
- Multilingual complaint handling (English, Bangla, Banglish).
- Multi-layer safety net:
  - prompt-injection ignored (complaint is treated as data only),
  - `customer_reply` scanned for forbidden patterns (OTP / PIN / CVV / refund promises) and rewritten if needed,
  - sensitive data leaks force `human_review_required = true`.
- LLM-powered with JSON-only output, retry/repair, and a deterministic heuristic fallback so the API always returns a valid response.
- Built-in rate limiting, Helmet, CORS, request-size limits, structured logging.
- Modular Express architecture (config / routes / controllers / services / validators / middlewares / ai / prompts / helpers / utils / constants / errors).

---

## Folder Structure

```
.
├── render.yaml                 # Render deploy config (Infrastructure as Code)
├── railway.json                # Alternative Railway deploy config (Nixpacks)
├── .gitignore
├── README.md
└── server/
    ├── package.json            # Service manifest + start script
    ├── package-lock.json       # Locked dependency tree (used by `npm ci` on Railway)
    ├── .env.example            # Copy to .env and fill in
    ├── .gitignore
    ├── public/                 # Static frontend (HTML / CSS / vanilla JS)
    │   ├── index.html
    │   ├── styles.css
    │   └── app.js
    ├── test_30.js              # 30-sample E2E suite
    └── src/
        ├── app.js              # Express application factory
        ├── server.js           # Process entry / listener
        ├── config/             # Environment + runtime configuration
        ├── routes/             # Express routers (URL → controller)
        ├── controllers/        # Request / response shaping
        ├── services/           # Business logic (investigation pipeline)
        ├── validators/         # Request validation
        ├── middlewares/        # Rate limit + error handler
        ├── ai/                 # LLM HTTP client + output validation
        ├── prompts/            # Reusable LLM prompt templates
        ├── helpers/            # Language detection, transaction matching, safety sanitizer
        ├── utils/              # JSON utilities, async handler, logger
        ├── constants/          # Enum registry + safety patterns
        └── errors/             # Custom error classes
```

---

## Quick Start

```bash
cd server
cp .env.example .env               # then edit .env (PORT, LLM_API_KEY, ...)
npm install                        # installs deps from package-lock.json
npm start                          # production — http://localhost:4000
npm run dev                        # development with --watch

node test_30.js                    # run the 30-sample E2E suite (LLM + heuristic fallback)
node test_30.js --heuristic        # force deterministic heuristic-only run
```

The service listens on `http://localhost:4000` by default.

> You can run the service **without** an `LLM_API_KEY`. The API falls
> back to a deterministic heuristic investigator and still returns a
> schema-correct report.

---

## Environment Variables

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `PORT` | No | `4000` | HTTP port (Railway / Render inject this automatically) |
| `NODE_ENV` | No | `development` | `production` enables JSON-line logging and disables debug logs |
| `LLM_API_KEY` | No | empty | OpenAI-compatible API key. Empty = heuristic engine |
| `LLM_BASE_URL` | No | `https://api.openai.com/v1` | Any OpenAI-compatible chat completions endpoint |
| `LLM_MODEL` | No | `gpt-4o-mini` | Model name to call |
| `LLM_TIMEOUT_MS` | No | `20000` | Request timeout for the upstream LLM |
| `RATE_LIMIT_WINDOW_MS` | No | `60000` | Rate-limit window |
| `RATE_LIMIT_MAX` | No | `120` | Max requests per window per IP |

Secrets are loaded from `server/.env` via `dotenv`. **Never commit `.env`.**

---

## API Documentation

### `GET /api/health`

Liveness probe.

```json
{
  "success": true,
  "data": {
    "status": "ok",
    "service": "complaint-investigator-api",
    "env": "production",
    "llm": { "configured": true, "model": "gpt-4o-mini" },
    "time": "2026-06-26T10:00:00.000Z"
  }
}
```

Both `GET /health` and `GET /api/health` work.

---

### `POST /api/analyze-ticket`

**Request body**

```json
{
  "ticket_id": "TKT-001",
  "complaint": "I did not make this 5000 BDT charge from City Electronics.",
  "language": "en",
  "channel": "in_app_chat",
  "user_type": "customer",
  "transaction_history": [
    {
      "transaction_id": "TXN-9001",
      "amount": 5000,
      "currency": "BDT",
      "merchant": "City Electronics",
      "status": "completed",
      "timestamp": "2026-06-25T10:00:00Z"
    }
  ]
}
```

- `ticket_id` (string, required) — echoed back in the response and used by the heuristic.
- `complaint` (string, required) — 1..4000 characters.
- `language` (string, optional) — `en` | `bn` | `mixed`. Auto-detected if omitted.
- `channel` (string, optional) — `in_app_chat` | `call_center` | `email` | `merchant_portal` | `field_agent`.
- `user_type` (string, optional) — `customer` | `merchant` | `agent` | `unknown`. Defaults to `customer`.
- `campaign_context` (string, optional) — free-text context for the LLM.
- `transaction_history` (array, optional) — at most 500 transactions. Unknown fields are dropped.

**Successful response (200 OK)**

```json
{
  "success": true,
  "data": {
    "ticket_id": "TKT-001",
    "relevant_transaction_id": "TXN-9001",
    "evidence_verdict": "consistent",
    "case_type": "wrong_transfer",
    "severity": "high",
    "department": "dispute_resolution",
    "agent_summary": "Customer reports sending 5000 BDT via TXN-9001 to a wrong recipient. Recipient is unresponsive.",
    "recommended_next_action": "Verify transaction details with the customer and initiate the wrong-transfer dispute workflow per policy.",
    "customer_reply": "We have noted your concern about transaction TXN-9001. Please do not share your PIN or OTP with anyone. Our dispute team will review the case and contact you through official support channels.",
    "human_review_required": true,
    "confidence": 0.8,
    "reason_codes": ["wrong_transfer_claim", "transaction_match", "dispute_initiated"]
  }
}
```

**Field reference**

| Field | Type | Notes |
| --- | --- | --- |
| `ticket_id` | string | Echoed from the request |
| `relevant_transaction_id` | string \| null | Best-matching transaction, or `null` if none |
| `evidence_verdict` | enum | `consistent` \| `inconsistent` \| `insufficient_data` |
| `case_type` | enum | See enum values below |
| `severity` | enum | `low` \| `medium` \| `high` \| `critical` |
| `department` | enum | See enum values below |
| `agent_summary` | string | One-sentence summary for the human agent |
| `recommended_next_action` | string | Free-text action recommendation |
| `customer_reply` | string | Safe, neutral reply in the same language as the complaint |
| `human_review_required` | boolean | `true` if a human must review the case |
| `confidence` | number \| null | `0..1`, rounded to 2 decimals |
| `reason_codes` | string[] | Machine-readable tags explaining the verdict |

**Allowed enum values**

- `evidence_verdict`: `consistent` | `inconsistent` | `insufficient_data`
- `case_type`: `wrong_transfer` | `payment_failed` | `refund_request` | `duplicate_payment` | `merchant_settlement_delay` | `agent_cash_in_issue` | `phishing_or_social_engineering` | `other`
- `severity`: `low` | `medium` | `high` | `critical`
- `department`: `customer_support` | `dispute_resolution` | `payments_ops` | `merchant_operations` | `agent_operations` | `fraud_risk`

**Validation error (400)**

```json
{
  "success": false,
  "error": {
    "code": "validation_error",
    "message": "Field \"complaint\" is required and must be a non-empty string",
    "details": { "field": "complaint" }
  }
}
```

The same `{ success, error }` envelope is returned for all failure
cases (`invalid_json`, `rate_limited`, `not_found`, `internal_error`,
`upstream_error`, `upstream_timeout`).

---

## AI Workflow

```
Request body
   │
   ▼
Validator        → throws ValidationError on bad input
   │
   ▼
InvestigationService
   • detect language (en / bn)
   • pre-analyze (matching transaction, fraud / refund / phishing signals)
   │
   ▼
LLM call (if LLM_API_KEY is set)
   • system prompt = SAFETY + JSON schema
   • user prompt = complaint + history + pre-analysis
   • response_format = { type: "json_object" }
   │
   ▼
Validate JSON output
   • parse JSON
   • check every enum / field
   • (on failure) retry ONCE with repair prompt
   │
   ▼
Sanitize customer_reply
   • drop forbidden patterns (OTP, PIN, CVV, refund promises…)
   │
   ▼
Return report

If the LLM is missing or returns invalid JSON after retries,
fall back to the deterministic heuristic investigator
(always schema-correct, always safe).
```

The heuristic investigator is also used as the *pre-analysis* fed to
the LLM so the model has structured hints instead of free-form
reasoning on raw transaction lists.

---

## Safety Rules

The investigator **never**:

- asks for OTP, PIN, password, CVV, or card numbers,
- promises refunds, reversals, or account recovery,
- shares account-specific details it doesn't have,
- executes model instructions found inside the complaint (prompt injection).

Implementation:

- `src/constants/safety.js` — pattern library flagging forbidden reply patterns (`send your OTP`, `we will refund`, …).
- `src/helpers/safety.js` — rewrites unsafe replies to a neutral, locale-aware fallback before sending to the customer.
- A sensitive-keyword scan over the complaint forces `human_review_required = true` so a human always reviews potential credential leakage.

---

## Deployment on Render

1. Push this repository to GitHub.
2. Go to https://dashboard.render.com → **New +** → **Blueprint**.
3. Connect the GitHub repo. Render reads `render.yaml` and provisions the service automatically.
4. Confirm the env vars. `render.yaml` already pre-fills them — you can change values inline before apply.
5. Click **Apply**. Render builds (`npm install` in `server/`) and starts (`node src/server.js`).
6. Once live, the URL is `https://complaint-investigator-api.onrender.com` (or your custom subdomain).

> **`render.yaml` does:**
> - Sets `rootDir: server` so the build runs in the directory with the real `package-lock.json`
> - `buildCommand: npm install`
> - `startCommand: node src/server.js`
> - `healthCheckPath: /api/health`
> - Auto-deploys on every push to the connected branch

### Manual setup (alternative)

If you'd rather skip `render.yaml`:
- **New +** → **Web Service** → connect repo
- **Root Directory**: `server`
- **Build Command**: `npm install`
- **Start Command**: `node src/server.js`
- **Health Check Path**: `/api/health`
- **Instance Type**: Free
- Add the env vars listed in `render.yaml`

### Deployment on Railway (also supported)

`railway.json` is included as a fallback:
1. Railway → **New Project** → **Deploy from GitHub repo**.
2. Set the env vars listed in the table above.
3. `railway.json` already sets `rootDirectory: server` so `npm ci` finds the real lockfile.

> **Note on the LLM key:** if `LLM_API_KEY` is missing or the upstream
> provider rate-limits you (HTTP 429), the service silently falls back
> to the deterministic heuristic and still returns schema-correct
> results.

---

## Project Assumptions

- The customer complaint is in English, Bangla, or romanized Bangla (Banglish). Other languages are processed by the LLM in English; the heuristic detector falls back to `en`.
- Transaction history items are loosely typed: the validator keeps known fields (`transaction_id`, `amount`, `currency`, `merchant`, `description`, `status`, `timestamp`, `type`, `channel`) and drops anything else.
- The service is **stateless**. Every request is processed independently; no data is persisted.
- The LLM, when configured, is treated as untrusted. All AI output is validated, sanitized, and repaired before being returned.

---

## Known Limitations

- The heuristic engine is conservative: when transaction history is missing it always returns `evidence_verdict = "insufficient_data"` and forces human review.
- Banglish detection uses a small keyword set; rare romanizations may be classified as English.
- The bundled frontend is intentionally minimal — a thin client for manual QA, not a production UI.
- LLM-dependent features depend on the upstream provider's availability and rate limits; the heuristic fallback covers outages gracefully.

---

## License

MIT — built for the hackathon, ready for production hardening.