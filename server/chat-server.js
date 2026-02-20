'use strict';

const { createServer } = require('node:http');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const Ajv2020 = require('ajv/dist/2020');

const AXES = [
  'energy_flow',
  'information_lens',
  'decision_driver',
  'structure_preference',
  'self_regulation'
];

const CONTEXTS = ['assessment', 'training', 'live_mirror', 'reflection'];
const ROLE_VALUES = ['user', 'assistant'];
const VERSION = '1.0.0';
const MAX_BODY_BYTES = 64 * 1024;

const personalityStateSchema = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'schemas', 'personality-state.schema.json'), 'utf8')
);

const chatRequestSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['message'],
  properties: {
    user_id: { type: 'string', minLength: 1, maxLength: 128 },
    session_context: { type: 'string', enum: CONTEXTS },
    message: { type: 'string', minLength: 1, maxLength: 4000 },
    history: {
      type: 'array',
      maxItems: 80,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['role', 'content'],
        properties: {
          role: { type: 'string', enum: ROLE_VALUES },
          content: { type: 'string', minLength: 1, maxLength: 4000 }
        }
      }
    },
    personality_state: { type: 'object' },
    intent_vector: {
      type: 'object',
      additionalProperties: false,
      properties: {
        energy_flow: { type: 'number', minimum: -1, maximum: 1 },
        information_lens: { type: 'number', minimum: -1, maximum: 1 },
        decision_driver: { type: 'number', minimum: -1, maximum: 1 },
        structure_preference: { type: 'number', minimum: -1, maximum: 1 },
        self_regulation: { type: 'number', minimum: -1, maximum: 1 }
      }
    },
    question_history: { type: 'array', maxItems: 200, items: { type: 'string', maxLength: 128 } },
    exercise_history: { type: 'array', maxItems: 200, items: { type: 'string', maxLength: 128 } }
  }
};

const ajv = new Ajv2020({ allErrors: true, strict: false });
const validateChatRequest = ajv.compile(chatRequestSchema);
const validatePersonalityState = ajv.compile(personalityStateSchema);

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function hash32(input) {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function axisShiftFromMessage(axis, message) {
  const text = message.toLowerCase();
  const keywordWeights = {
    energy_flow: [
      ['team', 0.09],
      ['people', 0.09],
      ['alone', -0.09],
      ['quiet', -0.05]
    ],
    information_lens: [
      ['vision', 0.08],
      ['concept', 0.08],
      ['detail', -0.08],
      ['example', -0.06]
    ],
    decision_driver: [
      ['logic', -0.08],
      ['data', -0.07],
      ['empathy', 0.1],
      ['people', 0.07]
    ],
    structure_preference: [
      ['plan', -0.08],
      ['schedule', -0.08],
      ['adapt', 0.1],
      ['flex', 0.09]
    ],
    self_regulation: [
      ['steady', -0.08],
      ['stable', -0.07],
      ['iterate', 0.07],
      ['dynamic', 0.1]
    ]
  };

  let shift = 0;
  const weightedKeywords = keywordWeights[axis];
  for (const [keyword, weight] of weightedKeywords) {
    if (text.includes(keyword)) {
      shift += weight;
    }
  }

  const seededNoise = ((hash32(`${axis}:${message}`) % 21) - 10) / 1000;
  return clamp(shift + seededNoise, -0.2, 0.2);
}

function createDefaultState(userId, sessionContext) {
  const now = new Date().toISOString();
  return {
    state_id: randomUUID(),
    user_id: userId,
    baseline_vector: {
      energy_flow: -0.3,
      information_lens: 0.6,
      decision_driver: -0.2,
      structure_preference: -0.7,
      self_regulation: 0.1
    },
    intent_vector: {
      energy_flow: 0.4,
      information_lens: 0.2,
      decision_driver: 0.5,
      structure_preference: 0.3,
      self_regulation: 0.7
    },
    confidence_scores: {
      energy_flow: 0.85,
      information_lens: 0.92,
      decision_driver: 0.78,
      structure_preference: 0.88,
      self_regulation: 0.75
    },
    skill_adaptation_score: {
      energy_flow: 0.4,
      information_lens: 0.4,
      decision_driver: 0.4,
      structure_preference: 0.4,
      self_regulation: 0.4
    },
    explainability_metadata: {
      source_events: [],
      session_context: sessionContext
    },
    created_at: now,
    updated_at: now,
    version: VERSION
  };
}

function suggestionForAxis(axis) {
  const suggestions = {
    energy_flow: 'What social context increased or reduced your energy today?',
    information_lens: 'Did you focus more on details or patterns in your last task?',
    decision_driver: 'What carried more weight: objective evidence or people impact?',
    structure_preference: 'Did you rely on a plan or adapt as conditions changed?',
    self_regulation: 'How stable or dynamic was your response under pressure?'
  };

  return suggestions[axis];
}

function validateRequest(payload) {
  if (!validateChatRequest(payload)) {
    return {
      ok: false,
      errors: (validateChatRequest.errors || []).map((err) => `${err.instancePath || '/'} ${err.message}`)
    };
  }

  return { ok: true, errors: [] };
}

function processChatRequest(payload) {
  const requestValidation = validateRequest(payload);
  if (!requestValidation.ok) {
    return {
      statusCode: 400,
      body: {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid chat request payload',
          details: requestValidation.errors
        }
      }
    };
  }

  const userId = payload.user_id || '00000000-0000-4000-8000-000000000001';
  const sessionContext = payload.session_context || 'live_mirror';
  const warnings = [];

  let workingState = createDefaultState(userId, sessionContext);
  if (payload.personality_state) {
    if (validatePersonalityState(payload.personality_state)) {
      workingState = JSON.parse(JSON.stringify(payload.personality_state));
      workingState.updated_at = new Date().toISOString();
      workingState.explainability_metadata.session_context = sessionContext;
    } else {
      warnings.push('Provided personality_state failed schema validation; using safe defaults.');
    }
  }

  if (payload.intent_vector) {
    for (const axis of AXES) {
      const provided = payload.intent_vector[axis];
      if (typeof provided === 'number' && Number.isFinite(provided)) {
        workingState.intent_vector[axis] = clamp(provided, -1, 1);
      }
    }
  }

  const message = payload.message.trim();
  const needleMoves = [];

  for (const axis of AXES) {
    const shift = axisShiftFromMessage(axis, message);
    if (shift === 0) {
      continue;
    }

    if (sessionContext === 'assessment') {
      const baselineDelta = shift * 0.35;
      workingState.baseline_vector[axis] = clamp(workingState.baseline_vector[axis] + baselineDelta, -1, 1);
      workingState.confidence_scores[axis] = clamp(
        workingState.confidence_scores[axis] + Math.abs(shift) * 0.18 + 0.01,
        0,
        1
      );
      if (Math.abs(baselineDelta) >= 0.01) {
        needleMoves.push({ axis, delta: Number(baselineDelta.toFixed(3)), reason: 'assessment signal update' });
      }
      continue;
    }

    if (sessionContext === 'training') {
      const intentDelta = shift * 0.5;
      workingState.intent_vector[axis] = clamp(workingState.intent_vector[axis] + intentDelta, -1, 1);
      workingState.skill_adaptation_score[axis] = clamp(
        workingState.skill_adaptation_score[axis] + Math.abs(shift) * 0.22 + 0.01,
        0,
        1
      );
      if (Math.abs(intentDelta) >= 0.01) {
        needleMoves.push({ axis, delta: Number(intentDelta.toFixed(3)), reason: 'training intent adjustment' });
      }
      continue;
    }

    const mirrorDelta = shift * 0.4;
    workingState.intent_vector[axis] = clamp(workingState.intent_vector[axis] + mirrorDelta, -1, 1);
    workingState.confidence_scores[axis] = clamp(
      workingState.confidence_scores[axis] + Math.abs(shift) * 0.06,
      0,
      1
    );
    if (Math.abs(mirrorDelta) >= 0.01) {
      needleMoves.push({ axis, delta: Number(mirrorDelta.toFixed(3)), reason: 'live signal reflection' });
    }
  }

  const dominantMove = needleMoves.reduce(
    (winner, move) => (Math.abs(move.delta) > Math.abs(winner.delta) ? move : winner),
    { axis: 'energy_flow', delta: 0, reason: 'no major shift detected' }
  );

  const eventId = `evt-${hash32(`${message}:${workingState.updated_at}`).toString(16).padStart(8, '0')}`;
  const impactScore = clamp(Math.abs(dominantMove.delta) * 5, 0, 1);

  workingState.explainability_metadata.source_events = [
    {
      event_id: eventId,
      event_type: 'interaction',
      timestamp: workingState.updated_at,
      impact_score: Number(impactScore.toFixed(3))
    },
    ...workingState.explainability_metadata.source_events
  ].slice(0, 12);
  workingState.explainability_metadata.dominant_influencer = dominantMove.axis;
  workingState.explainability_metadata.session_context = sessionContext;
  workingState.version = VERSION;

  const response = {
    reply_text:
      needleMoves.length > 0
        ? `Observed a ${sessionContext} shift on ${dominantMove.axis.replace('_', ' ')} (${dominantMove.delta >= 0 ? '+' : ''}${dominantMove.delta.toFixed(2)}).`
        : 'No strong signal detected from that message; state remains stable.',
    personality_state: workingState,
    ui: {
      needle_moves: needleMoves,
      warnings
    },
    recommendations: {
      questions: [
        {
          question_id: `q-${dominantMove.axis}`,
          text: suggestionForAxis(dominantMove.axis)
        }
      ],
      exercises: []
    },
    tool_trace: []
  };

  return { statusCode: 200, body: response };
}

function sendJson(res, statusCode, body) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

function createChatServer() {
  return createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS, GET');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return;
    }

    if (req.method === 'GET' && req.url === '/health') {
      sendJson(res, 200, { ok: true, service: 'chat', mode: 'local-deterministic' });
      return;
    }

    if (req.method !== 'POST' || req.url !== '/chat') {
      sendJson(res, 404, {
        error: {
          code: 'NOT_FOUND',
          message: 'Use POST /chat or GET /health'
        }
      });
      return;
    }

    let body = '';
    let closed = false;

    req.on('data', (chunk) => {
      body += chunk;
      if (Buffer.byteLength(body, 'utf8') > MAX_BODY_BYTES) {
        closed = true;
        sendJson(res, 413, {
          error: {
            code: 'PAYLOAD_TOO_LARGE',
            message: `Request exceeds ${MAX_BODY_BYTES} bytes`
          }
        });
        req.destroy();
      }
    });

    req.on('end', () => {
      if (closed) {
        return;
      }

      let parsed;
      try {
        parsed = JSON.parse(body || '{}');
      } catch {
        sendJson(res, 400, {
          error: {
            code: 'INVALID_JSON',
            message: 'Request body must be valid JSON'
          }
        });
        return;
      }

      const result = processChatRequest(parsed);
      sendJson(res, result.statusCode, result.body);
    });
  });
}

function startChatServer(port = Number(process.env.PORT || 8080)) {
  const server = createChatServer();
  server.listen(port, () => {
    process.stdout.write(`Chat server listening on http://localhost:${port}\n`);
  });
  return server;
}

module.exports = {
  createChatServer,
  processChatRequest,
  startChatServer,
  validateRequest
};

if (require.main === module) {
  startChatServer();
}
