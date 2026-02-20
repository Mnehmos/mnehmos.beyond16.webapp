# Beyond 16 v2 — Webapp 0→1 Handoff (Prompt + Architecture Notes)

This document is a **handoff prompt** for a fresh agent to continue work on the Beyond 16 v2 prototype.

## 0) TL;DR

We now have:

- Spec v2 **JSON Schemas** for questions/exercises/personality-state.
- Ajv-based **schema contract tests**.
- A local **Question Library MCP-like server**.
- A minimal **Vite + React + TS web UI** with a Live Mirror page.

We do **not** yet have:

- A deployed **Railway** `/chat` API.
- A deployed **Railway** `/mcp` API.
- An “AI assessor” loop that updates baseline/confidence and returns explainability.
- LocalStorage persistence + hydration.

---

## 1) Repo map (what exists now)

### Schemas (contracts)

- Question: [`schemas/question.schema.json`](../schemas/question.schema.json)
- Exercise: [`schemas/exercise.schema.json`](../schemas/exercise.schema.json)
  - Supports canonical `duration` **or** legacy `duration_minutes` for migration.
- Personality state vector: [`schemas/personality-state.schema.json`](../schemas/personality-state.schema.json)

### Root contract tests

- Ajv schema validation tests: [`test/schema-validation.test.js`](../test/schema-validation.test.js:1)
- Root scripts:
  - `npm test` uses Node test runner: [`package.json`](../package.json:8)
  - `npm run typecheck`: [`package.json`](../package.json:8)

### Types

- Domain types aligned to schemas: [`src/types/index.ts`](../src/types/index.ts)

### MCP server (local)

- Question library server: [`mcp/question-library.ts`](../mcp/question-library.ts:1)
  - HTTP listener wraps tool calls; validates Question objects against schema.

### Webapp (local UI)

- Vite app root: [`web/`](../web/)
- Shell navigation: [`web/src/App.tsx`](../web/src/App.tsx)
- Live Mirror page: [`web/src/LiveMirror.tsx`](../web/src/LiveMirror.tsx)

> Note: Live Mirror currently uses **hardcoded sample vectors** (baseline/intent/confidence). It is UI-only until `/chat` wiring exists.

---

## 2) Non-negotiables from Spec v2

### Modes must stay distinct

- **Measurement Mode** updates `baseline_vector` + `confidence_scores`.
- **Training Mode** updates `skill_adaptation_score` + uses `intent_vector`.
- Training **must NOT** directly modify baseline inference.

### Explainability is required

User can ask “why did that change?” and system must reference signals/patterns.

### No fixed identity labels at low confidence

Do not output “INTJ/ENTJ/etc” when confidence is low. Prefer continuous axes + uncertainty.

---

## 3) Two-service deployment target (Railway)

We want **two servers deployed from GitHub Actions to Railway**:

1) **Chat API service**
   - Public: `POST /chat`
   - Holds OpenRouter key **server-side** as env var (DO NOT expose in browser; rotate if leaked).
   - Uses model: `openai/gpt-oss-120b:free`
   - Responsible for:
     - Conversational interviewer behavior
     - State updates (baseline/confidence in measurement; skills in training)
     - Explainability metadata
     - Optional tool-calls to MCP service

2) **MCP service**
   - Public: `POST /mcp`
   - Hosts tools for:
     - Question library (already implemented locally)
     - Exercise library (future)
     - Inference helpers (future)

The webapp should talk to `/chat` and optionally to `/mcp` (but preferred: only `/chat`, and `/chat` orchestrates tools).

---

## 4) LocalStorage “leverage” (product strategy)

### Why LocalStorage

- Keeps the prototype stateful without a user DB.
- Enables immediate “mirror” persistence between page refreshes.
- Lets us deploy stateless `/chat` and `/mcp` services that receive full context each call.

### Minimal LocalStorage keys (proposal)

- `b16.user_id: string`
- `b16.session_context: 'assessment'|'training'|'live_mirror'|'reflection'`
- `b16.personality_state: PersonalityState`
- `b16.intent_vector: PersonalityVector`
- `b16.history: { role: 'user'|'assistant', content: string, ts: string }[]`
- `b16.question_history: string[]`
- `b16.exercise_history: string[]`

---

## 5) Chat contract (recommended JSON)

### `POST /chat` request

```json
{
  "user_id": "uuid",
  "session_context": "assessment|training|live_mirror|reflection",
  "message": "string",
  "history": [{ "role": "user|assistant", "content": "..." }],
  "personality_state": { "...": "PersonalityState per schema" },
  "intent_vector": { "...": "PersonalityVector" },
  "question_history": ["uuid"],
  "exercise_history": ["uuid" ഒഴിവ]
}
```

### `POST /chat` response

```json
{
  "reply_text": "string",
  "personality_state": { "...": "updated PersonalityState" },
  "ui": {
    "needle_moves": [
      {
        "axis": "energy_flow",
        "delta": 0.12,
        "reason": "short explanation"
      }
    ],
    "warnings": ["string"]
  },
  "recommendations": {
    "questions": [{ "question_id": "uuid", "text": "..." }],
    "exercises": [{ "exercise_id": "uuid", "title": "..." }]
  },
  "tool_trace": [
    {
      "tool": "list_questions|get_recommended_questions",
      "input": { "...": "any" },
      "output": { "...": "any" }
    }
  ]
}
```

The response must be renderable by the Live Mirror UI without guessing.

---

## 6) The “AI assessor” prompt (starter system prompt)

Below is a **starter prompt** for the `/chat` service. It is written as a system instruction to the model.

> IMPORTANT: The model should produce **strict JSON** (no markdown) so the webapp can render deterministically.

### System prompt (v0)

You are Beyond16, a Conversational Cognitive Modeling & Training System.

Core job:
- Conduct adaptive interviewing.
- Maintain a 5-axis continuous personality-state vector.
- Update baseline/confidence ONLY in Measurement Mode.
- Update skill adaptation ONLY in Training Mode.
- Provide explainability (“what moved the needle”) after meaningful user responses.
- Never assign a fixed type label when confidence is low.

Axes:
- energy_flow (-1 internalized → +1 externalized)
- information_lens (-1 concrete → +1 abstract)
- decision_driver (-1 logical → +1 human)
- structure_preference (-1 structured → +1 adaptive)
- self_regulation (-1 stable → +1 dynamic)

Behavior by mode:
- assessment (Measurement): ask neutral questions targeting uncertain axes; use anti-gaming logic; update baseline + confidence.
- live_mirror: keep it lightweight; update and explain small shifts; do not type-label.
- training: treat intent vector as target; do exercises; update skill_adaptation_score; do not change baseline.

If tools are available, you may call MCP tools to retrieve questions/exercises and select the next probe.

Output JSON with:
- reply_text
- updated personality_state
- ui.needle_moves[] and ui.warnings[]
- recommendations.questions[] and recommendations.exercises[]
- tool_trace[]

Return only JSON.

---

## 7) Sample interaction (style reference)

We have a “dynamic interviewer” style reference transcript where the assistant:

- asks open questions,
- adapts threads,
- calls out signals (“internal scorecard”, “structured caring”),
- and *sometimes* typed MBTI.

For Spec v2 compliance:

- Keep the **adaptive interviewing** and **signal narration**,
- but replace hard “Verdict: INTJ” with:
  - axis positions,
  - confidence levels,
  - and conditional hypotheses.

---

## 8) Implementation plan (minimum viable vertical slice)

1) Webapp: add a simple chat input panel.
2) Webapp: persist `PersonalityState` + `history` in LocalStorage.
3) `/chat`: accept request JSON; respond with updated `PersonalityState` + explainability.
4) Live Mirror: render returned `personality_state` instead of hardcoded sample.
5) `/chat`: optionally call `/mcp` for recommended next questions.

---

## 9) Footguns / known issues

- Do not ever commit API keys; rotate any that were pasted into chat.
- Vite dependency versions warn about Node version; ensure Railway runtime meets Vite requirement.
- Current MCP server validates with Ajv but format validation may be incomplete unless `ajv-formats` is used.

