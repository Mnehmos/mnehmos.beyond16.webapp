const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const Ajv2020 = require('ajv/dist/2020');

function tryRegisterAjvFormats(ajv) {
  // Optional dependency: formats are otherwise inert and may emit warnings.
  // Requirement: register ajv-formats if installed.
  try {
    // eslint-disable-next-line import/no-extraneous-dependencies
    const addFormats = require('ajv-formats');
    addFormats(ajv);
  } catch (err) {
    if (err && err.code === 'MODULE_NOT_FOUND') return;
    throw err;
  }
}

function loadJson(relativePath) {
  const absolutePath = path.join(__dirname, '..', relativePath);
  const raw = fs.readFileSync(absolutePath, 'utf8');
  return JSON.parse(raw);
}

function compileSchema(relativePath) {
  const schema = loadJson(relativePath);

  const ajv = new Ajv2020({
    allErrors: true,
    // Keep strictness relaxed for now; these are contract tests against existing schemas.
    strict: false
  });
  tryRegisterAjvFormats(ajv);

  const validate = ajv.compile(schema);
  return { schema, validate };
}

function formatAjvErrors(errors) {
  if (!errors || errors.length === 0) return '(no Ajv errors)';
  return JSON.stringify(errors, null, 2);
}

test('Question schema should validate when object is well-formed', () => {
  const { validate } = compileSchema('schemas/question.schema.json');

  const sample = {
    question_id: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
    text: 'When faced with a complex problem, do you prefer to work through it alone or discuss it with others?',
    axis_target: ['energy_flow', 'decision_driver'],
    signal_type: 'behavioral_tendency',
    depth_level: 2,
    context_tags: ['problem_solving', 'collaboration'],
    emotional_load: 0.2,
    disambiguation_targets: ['introversion_extroversion', 'individual_team_work'],
    effectiveness_score: 0.85,
    created_at: '2023-10-15T14:30:00Z',
    updated_at: '2023-10-15T14:30:00Z',
    version: '1.0.0'
  };

  const ok = validate(sample);
  assert.equal(
    ok,
    true,
    `Expected Question sample to validate, but Ajv rejected it with errors:\n${formatAjvErrors(validate.errors)}`
  );
});

test('Question schema should fail when required field is missing', () => {
  const { validate } = compileSchema('schemas/question.schema.json');

  const missingText = {
    question_id: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
    // text: missing
    axis_target: ['energy_flow'],
    signal_type: 'behavioral_tendency',
    depth_level: 2,
    context_tags: ['problem_solving'],
    emotional_load: 0.2,
    disambiguation_targets: ['introversion_extroversion'],
    effectiveness_score: 0.85,
    created_at: '2023-10-15T14:30:00Z',
    updated_at: '2023-10-15T14:30:00Z',
    version: '1.0.0'
  };

  const ok = validate(missingText);
  assert.equal(ok, false, 'Expected Question missing required field to be rejected');
  assert.ok(
    Array.isArray(validate.errors) && validate.errors.length > 0,
    'Expected Ajv to report at least one validation error for missing required field'
  );
});

test('Exercise schema should validate when legacy duration_minutes is provided', () => {
  const { validate } = compileSchema('schemas/exercise.schema.json');

  const legacySample = {
    exercise_id: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
    title: 'Active Listening Practice',
    description: 'Develops skills to adapt information processing and decision-making styles when engaging with others in conversations.',
    target_axis: ['information_lens', 'decision_driver'],
    skill_type: 'practice',
    context: 'social',
    difficulty: 2,
    duration_minutes: 8,
    emotional_load: 0.3,
    reflection_prompt: 'Reflect on how your listening approach changed during this exercise.',
    instructions: ['Do the thing'],
    success_criteria: ['Complete the thing'],
    effectiveness_score: 0.88,
    created_at: '2023-10-15T14:30:00Z',
    updated_at: '2023-10-15T14:30:00Z',
    version: '1.0.0'
  };

  const ok = validate(legacySample);
  assert.equal(
    ok,
    true,
    `Expected legacy Exercise sample (duration_minutes) to validate, but Ajv rejected it with errors:\n${formatAjvErrors(validate.errors)}`
  );
});

test('Exercise schema should validate when canonical duration is provided and duration_minutes is absent', () => {
  const { validate } = compileSchema('schemas/exercise.schema.json');

  const canonicalSample = {
    exercise_id: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
    title: 'Active Listening Practice',
    description: 'Develops skills to adapt information processing and decision-making styles when engaging with others in conversations.',
    target_axis: ['information_lens', 'decision_driver'],
    skill_type: 'practice',
    context: 'social',
    difficulty: 2,
    // Spec v2 canonical field (back-compat expectation):
    duration: 8,
    emotional_load: 0.3,
    reflection_prompt: 'Reflect on how your listening approach changed during this exercise.',
    instructions: ['Do the thing'],
    success_criteria: ['Complete the thing'],
    effectiveness_score: 0.88,
    created_at: '2023-10-15T14:30:00Z',
    updated_at: '2023-10-15T14:30:00Z',
    version: '1.0.0'
  };

  const ok = validate(canonicalSample);
  assert.equal(
    ok,
    true,
    [
      'Expected canonical Exercise sample (duration) to validate for Spec v2 back-compat,',
      'but the current schema rejected it.',
      'This is the intended RED failure until schema accepts duration OR duration_minutes (at least one).',
      `Ajv errors:\n${formatAjvErrors(validate.errors)}`
    ].join(' ')
  );
});

