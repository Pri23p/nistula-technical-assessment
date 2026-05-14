# Nistula Webhook Service

Small Express service that accepts inbound guest messages, normalizes them into a unified schema, sends the normalized message plus property context to the Claude Messages API, and returns a drafted reply with a confidence score and routing action.

## Assignment Submission Map

This repository is organized to match the internship assignment deliverables directly:

- `README.md` - setup instructions, API behavior, and confidence scoring logic
- `src/` - Part 1 webhook implementation
- `schema.sql` - Part 2 PostgreSQL schema with comments and design notes
- `thinking.md` - Part 3 written responses and product/system thinking

## Standout Engineering Choices

The implementation intentionally includes a few product-minded decisions that go beyond a bare webhook:

- Deterministic classification happens before the model call so routing is explainable and testable
- Confidence scoring is computed in application logic rather than delegated to the LLM
- Property context is grounded per `property_id` to reduce hallucinated guest replies
- Complaint handling is intentionally conservative and always escalates
- The SQL design separates canonical guest identity from channel-specific identity, which is a common real-world messaging problem

## Stack

- Node.js
- Express
- Anthropic Claude Messages API

## Endpoint

`POST /webhook/message`

Supporting endpoint:

- `GET /health`

Expected inbound payload:

```json
{
  "source": "whatsapp",
  "guest_name": "Rahul Sharma",
  "message": "Is the villa available from April 20 to 24? What is the rate for 2 adults?",
  "timestamp": "2026-05-05T10:30:00Z",
  "booking_ref": "NIS-2024-0891",
  "property_id": "villa-b1"
}
```

Successful response shape:

```json
{
  "message_id": "uuid",
  "query_type": "pre_sales_availability",
  "drafted_reply": "Hi Rahul! Great news...",
  "confidence_score": 0.87,
  "action": "auto_send"
}
```

## Unified Schema

Every inbound message is normalized to:

```json
{
  "message_id": "generated UUID",
  "source": "whatsapp",
  "guest_name": "Rahul Sharma",
  "message_text": "Is the villa available from April 20 to 24? What is the rate for 2 adults?",
  "timestamp": "2026-05-05T10:30:00Z",
  "booking_ref": "NIS-2024-0891",
  "property_id": "villa-b1",
  "query_type": "pre_sales_availability"
}
```

## Query Classification

The service uses deterministic keyword and intent rules before calling Claude:

- `complaint`
- `special_request`
- `post_sales_checkin`
- `pre_sales_availability`
- `pre_sales_pricing`
- `general_enquiry`

If a message contains multiple intents, the classifier picks the strongest signal using priority order. For example, a message asking both availability and rate is classified as `pre_sales_availability` because the date-availability intent is treated as primary.

## Confidence Scoring Logic Explained

Confidence is calculated entirely in the service layer after the message is normalized and classified. Claude drafts the reply text, but it does not decide the confidence score or routing action.

The scoring flow is:

1. Start from a base score for the detected `query_type`.
2. Adjust the score using metadata quality and classification strength.
3. Clamp the final result between `0.05` and `0.99`.
4. Convert that score into an action: `auto_send`, `agent_review`, or `escalate`.

Base score by query type:

- `pre_sales_availability`: `0.84`
- `pre_sales_pricing`: `0.83`
- `post_sales_checkin`: `0.89`
- `special_request`: `0.75`
- `complaint`: `0.40`
- `general_enquiry`: `0.78`

Adjustments applied after the base score:

- `+0.04` when property context exists for the incoming `property_id`
- `-0.18` when no property context is found
- `+0.02` when `booking_ref` is present
- `+0.01` when `timestamp` is present on the normalized message
- `+0.03` when classifier strength is high (`confidenceHint >= 0.9`)
- `+0.01` when classifier strength is medium (`confidenceHint >= 0.8`)
- `-0.05` when classifier strength is weak
- `-0.07` when more than one intent category matches the same message
- `-0.10` extra penalty when the query type is `complaint`

How classifier strength is produced:

- The message is checked against deterministic keyword and regex patterns for complaints, requests, check-in questions, availability, pricing, and general enquiries.
- Each category gets a weighted score.
- The highest-scoring category becomes `query_type`.
- The top score is translated into a `confidenceHint`:
- `0.94` when the top classification score is `4` or higher
- `0.82` when the top classification score is `2` or `3`
- `0.68` when the top classification score is below `2`

Action mapping:

- `auto_send` when the final score is strictly greater than `0.85`
- `agent_review` for non-complaint messages with score `0.60` through `0.85`
- `escalate` when score is below `0.60`
- `escalate` for every `complaint`, even if the score would otherwise be higher

Worked example for an availability + pricing message:

- Query type resolves to `pre_sales_availability` -> base `0.84`
- Property context found -> `+0.04`
- Booking reference present -> `+0.02`
- Timestamp present -> `+0.01`
- Strong classifier match -> `+0.03`
- Multiple intents detected because both availability and pricing are present -> `-0.07`
- Final score: `0.87`
- Routing result: `auto_send`

## Claude Prompting

The Claude request uses:

- Model: `claude-sonnet-4-20250514`
- Endpoint: `POST https://api.anthropic.com/v1/messages`
- Required headers: `x-api-key`, `anthropic-version`, `content-type`

The prompt includes:

- The normalized message
- The resolved property context for the incoming `property_id`
- Instructions to answer only from the supplied context
- A strict JSON output contract: `{"drafted_reply":"..."}`

## Setup Instructions

### Prerequisites

- Node.js `18` or newer
- An Anthropic API key with access to the Messages API

### 1. Install dependencies

```bash
npm install
```

### 2. Create a `.env` file

Create a `.env` file in the project root with:

```env
PORT=3000
ANTHROPIC_API_KEY=your_api_key_here
ANTHROPIC_MODEL=claude-sonnet-4-20250514
ANTHROPIC_VERSION=2023-06-01
```

Notes:

- `PORT` is optional and defaults to `3000`
- `ANTHROPIC_MODEL` is optional unless you want to override the default model
- `ANTHROPIC_VERSION` defaults to `2023-06-01`

### 3. Start the service

For a normal run:

```bash
npm start
```

For local development with file watching:

```bash
npm run dev
```

The service starts on `http://localhost:3000` unless you override `PORT`.

### 4. Verify the service is running

Health check:

```bash
curl http://localhost:3000/health
```

Expected response:

```json
{
  "status": "ok"
}
```

## Test

Run:

```bash
npm test
```

The automated tests cover multiple message scenarios, including:

- Availability plus pricing
- Check-in plus WiFi
- Known alternate property contexts
- Complaint escalation
- Invalid payload validation
- Invalid JSON handling
- Downstream AI failure handling

## Sample cURL

```bash
curl -X POST http://localhost:3000/webhook/message \
  -H "Content-Type: application/json" \
  -d '{
    "source": "whatsapp",
    "guest_name": "Rahul Sharma",
    "message": "Is the villa available from April 20 to 24? What is the rate for 2 adults?",
    "timestamp": "2026-05-05T10:30:00Z",
    "booking_ref": "NIS-2024-0891",
    "property_id": "villa-b1"
  }'
```

## Error Handling

The service returns:

- `400` for invalid payloads
- `500` when the Anthropic API key is missing
- `502` when the Claude API request fails or returns an unreadable response
