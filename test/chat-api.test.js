const test = require('node:test');
const assert = require('node:assert/strict');

const { createChatServer, processChatRequest } = require('../server/chat-server');

function createValidPayload(overrides = {}) {
  return {
    user_id: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
    session_context: 'live_mirror',
    message: 'I used a plan but adapted with people feedback.',
    history: [{ role: 'user', content: 'hello' }],
    ...overrides
  };
}

test('chat request rejects invalid payload', () => {
  const result = processChatRequest({ message: '' });
  assert.equal(result.statusCode, 400);
  assert.equal(result.body.error.code, 'VALIDATION_ERROR');
});

test('chat processing is deterministic for same request', () => {
  const payload = createValidPayload();

  const first = processChatRequest(payload);
  const second = processChatRequest(payload);

  assert.equal(first.statusCode, 200);
  assert.equal(second.statusCode, 200);
  assert.equal(first.body.reply_text, second.body.reply_text);
  assert.deepEqual(first.body.ui.needle_moves, second.body.ui.needle_moves);
  assert.equal(first.body.recommendations.questions[0].question_id, second.body.recommendations.questions[0].question_id);
});

test('training context updates intent without mutating baseline', () => {
  const payload = createValidPayload({ session_context: 'training' });
  const result = processChatRequest(payload);

  assert.equal(result.statusCode, 200);
  assert.deepEqual(result.body.personality_state.baseline_vector, {
    energy_flow: -0.3,
    information_lens: 0.6,
    decision_driver: -0.2,
    structure_preference: -0.7,
    self_regulation: 0.1
  });
  assert.notDeepEqual(result.body.personality_state.intent_vector, {
    energy_flow: 0.4,
    information_lens: 0.2,
    decision_driver: 0.5,
    structure_preference: 0.3,
    self_regulation: 0.7
  });
});

test('invalid personality_state falls back safely', () => {
  const payload = createValidPayload({
    personality_state: {
      invalid: true
    }
  });
  const result = processChatRequest(payload);

  assert.equal(result.statusCode, 200);
  assert.ok(
    result.body.ui.warnings.some((warning) => warning.includes('personality_state failed schema validation')),
    'Expected warning for invalid personality_state fallback'
  );
});

test('http server exposes /chat JSON endpoint', async () => {
  const server = createChatServer();
  await new Promise((resolve) => server.listen(0, resolve));

  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;

  const response = await fetch(`http://127.0.0.1:${port}/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(createValidPayload())
  });

  const data = await response.json();
  assert.equal(response.status, 200);
  assert.equal(typeof data.reply_text, 'string');
  assert.ok(Array.isArray(data.ui.warnings));

  await new Promise((resolve) => server.close(resolve));
});
