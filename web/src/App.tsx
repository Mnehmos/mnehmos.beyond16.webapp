import { useEffect, useMemo, useState } from 'react';
import { LiveMirror } from './LiveMirror';
import { SessionContext, type PersonalityState, type PersonalityVector } from '../../src/types';
import type { ChatMessage, ChatRequest, ChatSessionContext } from '../../src/types/chat';
import { callChatApi } from './lib/chatApi';

type ViewMode = 'live-mirror' | 'assessment' | 'training';
type AxisKey = keyof PersonalityVector;

type PersistedPersonalityState = Pick<
  PersonalityState,
  'baseline_vector' | 'intent_vector' | 'confidence_scores'
>;

const STORAGE_KEY = 'beyond16.personality-state.v1';
const USER_ID_STORAGE_KEY = 'beyond16.user-id.v1';
const CHAT_HISTORY_STORAGE_KEY = 'beyond16.chat-history.v1';

const AXIS_ORDER: AxisKey[] = [
  'energy_flow',
  'information_lens',
  'decision_driver',
  'structure_preference',
  'self_regulation'
];

const AXIS_LABELS: Record<AxisKey, string> = {
  energy_flow: 'Energy Flow',
  information_lens: 'Information Lens',
  decision_driver: 'Decision Driver',
  structure_preference: 'Structure Preference',
  self_regulation: 'Self Regulation'
};

const DEFAULT_PERSONALITY_STATE: PersistedPersonalityState = {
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
  }
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function asFiniteNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function sanitizeVector(
  vector: unknown,
  fallback: PersonalityVector,
  min: number,
  max: number
): PersonalityVector {
  const source = vector as Partial<Record<AxisKey, unknown>> | null;

  return {
    energy_flow: clamp(asFiniteNumber(source?.energy_flow, fallback.energy_flow), min, max),
    information_lens: clamp(asFiniteNumber(source?.information_lens, fallback.information_lens), min, max),
    decision_driver: clamp(asFiniteNumber(source?.decision_driver, fallback.decision_driver), min, max),
    structure_preference: clamp(
      asFiniteNumber(source?.structure_preference, fallback.structure_preference),
      min,
      max
    ),
    self_regulation: clamp(asFiniteNumber(source?.self_regulation, fallback.self_regulation), min, max)
  };
}

function readPersistedPersonalityState(): PersistedPersonalityState {
  if (typeof window === 'undefined') {
    return DEFAULT_PERSONALITY_STATE;
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return DEFAULT_PERSONALITY_STATE;
    }

    const parsed = JSON.parse(raw) as Partial<PersistedPersonalityState>;
    return {
      baseline_vector: sanitizeVector(parsed.baseline_vector, DEFAULT_PERSONALITY_STATE.baseline_vector, -1, 1),
      intent_vector: sanitizeVector(parsed.intent_vector, DEFAULT_PERSONALITY_STATE.intent_vector, -1, 1),
      confidence_scores: sanitizeVector(
        parsed.confidence_scores,
        DEFAULT_PERSONALITY_STATE.confidence_scores,
        0,
        1
      )
    };
  } catch {
    return DEFAULT_PERSONALITY_STATE;
  }
}

function readUserId(): string {
  if (typeof window === 'undefined') {
    return '00000000-0000-4000-8000-000000000001';
  }

  const existing = window.localStorage.getItem(USER_ID_STORAGE_KEY);
  if (existing && existing.length > 0) {
    return existing;
  }

  const created =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : '00000000-0000-4000-8000-000000000001';

  window.localStorage.setItem(USER_ID_STORAGE_KEY, created);
  return created;
}

function readChatHistory(): ChatMessage[] {
  if (typeof window === 'undefined') {
    return [];
  }

  try {
    const raw = window.localStorage.getItem(CHAT_HISTORY_STORAGE_KEY);
    if (!raw) {
      return [];
    }

    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed
      .filter(
        (item): item is ChatMessage =>
          typeof item === 'object' &&
          item !== null &&
          (item as { role?: unknown }).role !== undefined &&
          ((item as { role?: unknown }).role === 'user' || (item as { role?: unknown }).role === 'assistant') &&
          typeof (item as { content?: unknown }).content === 'string'
      )
      .slice(-30);
  } catch {
    return [];
  }
}

function toSessionContext(viewMode: ViewMode): ChatSessionContext {
  if (viewMode === 'assessment') {
    return 'assessment';
  }
  if (viewMode === 'training') {
    return 'training';
  }
  return 'live_mirror';
}

function buildChatPersonalityState(
  state: PersistedPersonalityState,
  userId: string,
  sessionContext: ChatSessionContext
): PersonalityState {
  const now = new Date().toISOString();

  return {
    state_id: '00000000-0000-4000-8000-000000000101',
    user_id: userId,
    baseline_vector: state.baseline_vector,
    intent_vector: state.intent_vector,
    confidence_scores: state.confidence_scores,
    skill_adaptation_score: {
      energy_flow: 0.4,
      information_lens: 0.4,
      decision_driver: 0.4,
      structure_preference: 0.4,
      self_regulation: 0.4
    },
    explainability_metadata: {
      source_events: [],
      session_context:
        sessionContext === 'assessment'
          ? SessionContext.ASSESSMENT
          : sessionContext === 'training'
            ? SessionContext.TRAINING
            : sessionContext === 'reflection'
              ? SessionContext.REFLECTION
              : SessionContext.LIVE_MIRROR
    },
    created_at: now,
    updated_at: now,
    version: '1.0.0'
  };
}

function App() {
  const [currentView, setCurrentView] = useState<ViewMode>('live-mirror');
  const [personalityState, setPersonalityState] = useState<PersistedPersonalityState>(
    readPersistedPersonalityState
  );
  const [userId] = useState<string>(readUserId);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(readChatHistory);
  const [chatPending, setChatPending] = useState(false);
  const [chatWarning, setChatWarning] = useState<string | null>(null);

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(personalityState));
  }, [personalityState]);

  useEffect(() => {
    window.localStorage.setItem(CHAT_HISTORY_STORAGE_KEY, JSON.stringify(chatMessages.slice(-30)));
  }, [chatMessages]);

  const handleIntentAxisChange = (axis: AxisKey, value: number) => {
    setPersonalityState((previous) => ({
      ...previous,
      intent_vector: {
        ...previous.intent_vector,
        [axis]: clamp(value, -1, 1)
      }
    }));
  };

  const handleSendChatMessage = async (message: string) => {
    const sessionContext = toSessionContext(currentView);

    const nextMessages: ChatMessage[] = [
      ...chatMessages,
      { role: 'user' as const, content: message }
    ].slice(-30);
    setChatMessages(nextMessages);
    setChatWarning(null);
    setChatPending(true);

    const payload: ChatRequest = {
      user_id: userId,
      session_context: sessionContext,
      message,
      history: nextMessages,
      personality_state: buildChatPersonalityState(personalityState, userId, sessionContext),
      intent_vector: personalityState.intent_vector
    };

    const result = await callChatApi(payload);

    if (!result.ok) {
      setChatWarning(result.error);
      setChatMessages((previous) =>
        [...previous, { role: 'assistant', content: 'Backend unavailable. Local mirror controls remain active.' }].slice(
          -30
        ) as ChatMessage[]
      );
      setChatPending(false);
      return;
    }

    setPersonalityState((previous) => ({
      ...previous,
      baseline_vector: sanitizeVector(result.data.personality_state.baseline_vector, previous.baseline_vector, -1, 1),
      intent_vector: sanitizeVector(result.data.personality_state.intent_vector, previous.intent_vector, -1, 1),
      confidence_scores: sanitizeVector(
        result.data.personality_state.confidence_scores,
        previous.confidence_scores,
        0,
        1
      )
    }));

    setChatMessages((previous) =>
      [...previous, { role: 'assistant', content: result.data.reply_text }].slice(-30) as ChatMessage[]
    );
    setChatWarning(result.data.ui.warnings[0] ?? null);
    setChatPending(false);
  };

  const confidenceAverage = useMemo(() => {
    const total = AXIS_ORDER.reduce((sum, axis) => sum + personalityState.confidence_scores[axis], 0);
    return total / AXIS_ORDER.length;
  }, [personalityState.confidence_scores]);

  const dominantShiftAxis = useMemo(() => {
    return AXIS_ORDER.reduce((selectedAxis, axis) => {
      const selectedShift = Math.abs(
        personalityState.intent_vector[selectedAxis] - personalityState.baseline_vector[selectedAxis]
      );
      const currentShift = Math.abs(
        personalityState.intent_vector[axis] - personalityState.baseline_vector[axis]
      );
      return currentShift > selectedShift ? axis : selectedAxis;
    }, AXIS_ORDER[0]);
  }, [personalityState.baseline_vector, personalityState.intent_vector]);

  return (
    <div className="app">
      <header className="app-header">
        <div className="logo">
          <h1>Beyond 16</h1>
          <span className="tagline">Conversational Cognitive Modeling & Training System</span>
        </div>
        <nav className="app-nav">
          <button
            className={currentView === 'live-mirror' ? 'active' : ''}
            onClick={() => setCurrentView('live-mirror')}
          >
            Live Mirror
          </button>
          <button
            className={currentView === 'assessment' ? 'active' : ''}
            onClick={() => setCurrentView('assessment')}
          >
            Assessment
          </button>
          <button
            className={currentView === 'training' ? 'active' : ''}
            onClick={() => setCurrentView('training')}
          >
            Training
          </button>
        </nav>
      </header>

      <main className="app-main">
        {currentView === 'live-mirror' && (
          <LiveMirror
            baselineVector={personalityState.baseline_vector}
            intentVector={personalityState.intent_vector}
            confidenceScores={personalityState.confidence_scores}
            onIntentAxisChange={handleIntentAxisChange}
            chatMessages={chatMessages}
            chatWarning={chatWarning}
            chatPending={chatPending}
            onSendChatMessage={handleSendChatMessage}
          />
        )}

        {currentView === 'assessment' && (
          <section className="panel">
            <h2>Measurement Mode</h2>
            <p className="panel-subtitle">
              Current state snapshot based on the active baseline, intent, and confidence vectors.
            </p>
            <div className="metric-grid">
              <div className="metric-card">
                <span className="metric-label">Average Confidence</span>
                <strong>{(confidenceAverage * 100).toFixed(0)}%</strong>
              </div>
              <div className="metric-card">
                <span className="metric-label">Largest Active Shift</span>
                <strong>{AXIS_LABELS[dominantShiftAxis]}</strong>
              </div>
            </div>
            <div className="table-head">
              <span>Axis</span>
              <span>Baseline</span>
              <span>Intent</span>
              <span>Delta</span>
              <span>Confidence</span>
            </div>
            {AXIS_ORDER.map((axis) => {
              const baseline = personalityState.baseline_vector[axis];
              const intent = personalityState.intent_vector[axis];
              const delta = intent - baseline;
              const confidence = personalityState.confidence_scores[axis];

              return (
                <div key={axis} className="table-row">
                  <span>{AXIS_LABELS[axis]}</span>
                  <span>{baseline.toFixed(2)}</span>
                  <span>{intent.toFixed(2)}</span>
                  <span className={delta >= 0 ? 'delta-positive' : 'delta-negative'}>
                    {delta >= 0 ? '+' : ''}
                    {delta.toFixed(2)}
                  </span>
                  <span>{(confidence * 100).toFixed(0)}%</span>
                </div>
              );
            })}
          </section>
        )}

        {currentView === 'training' && (
          <section className="panel">
            <h2>Training Mode</h2>
            <p className="panel-subtitle">
              Basic coaching scaffold generated from your current personality state.
            </p>
            <div className="metric-grid">
              <div className="metric-card">
                <span className="metric-label">Focus Axis</span>
                <strong>{AXIS_LABELS[dominantShiftAxis]}</strong>
              </div>
              <div className="metric-card">
                <span className="metric-label">Confidence Gate</span>
                <strong>
                  {personalityState.confidence_scores[dominantShiftAxis] >= 0.8
                    ? 'High confidence'
                    : 'Moderate confidence'}
                </strong>
              </div>
            </div>
            <div className="training-steps">
              <div className="step-card">
                <h3>Step 1 - Observe</h3>
                <p>
                  Baseline {AXIS_LABELS[dominantShiftAxis]} is{' '}
                  {personalityState.baseline_vector[dominantShiftAxis].toFixed(2)}. Note one recent moment
                  where this value felt accurate.
                </p>
              </div>
              <div className="step-card">
                <h3>Step 2 - Intend</h3>
                <p>
                  Intent is currently {personalityState.intent_vector[dominantShiftAxis].toFixed(2)}. Keep
                  the slider adjusted to your target behavior before each session.
                </p>
              </div>
              <div className="step-card">
                <h3>Step 3 - Reflect</h3>
                <p>
                  Confidence is {(personalityState.confidence_scores[dominantShiftAxis] * 100).toFixed(0)}%.
                  Re-check this axis after practice and look for steady, not sudden, movement.
                </p>
              </div>
            </div>
          </section>
        )}
      </main>

      <footer className="app-footer">
        <p>Beyond 16 v2 - Spec v2 Compliant</p>
      </footer>

      <style>{`
        .app {
          min-height: 100vh;
          display: flex;
          flex-direction: column;
          background: #fafafa;
        }

        .app-header {
          background: #fff;
          padding: 1rem 2rem;
          box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
          display: flex;
          justify-content: space-between;
          align-items: center;
        }

        .logo {
          display: flex;
          flex-direction: column;
        }

        .logo h1 {
          margin: 0;
          color: #1a1a2e;
          font-size: 1.5rem;
        }

        .logo .tagline {
          font-size: 0.85rem;
          color: #666;
          margin-top: 0.25rem;
        }

        .app-nav {
          display: flex;
          gap: 0.5rem;
        }

        .app-nav button {
          padding: 0.75rem 1.5rem;
          border: 2px solid #e0e0e0;
          background: #fff;
          color: #333;
          border-radius: 6px;
          cursor: pointer;
          font-size: 1rem;
          font-weight: 500;
          transition: all 0.2s ease;
        }

        .app-nav button:hover {
          background: #f5f5f5;
          border-color: #1a1a2e;
        }

        .app-nav button.active {
          background: #1a1a2e;
          color: #fff;
          border-color: #1a1a2e;
        }

        .app-main {
          flex: 1;
          padding: 2rem;
          max-width: 1400px;
          margin: 0 auto;
          width: 100%;
        }

        .panel {
          background: #fff;
          border-radius: 8px;
          border: 1px solid #e0e0e0;
          padding: 1.5rem;
        }

        .panel h2 {
          margin: 0;
          color: #1a1a2e;
        }

        .panel-subtitle {
          color: #666;
          margin: 0.5rem 0 1.25rem;
        }

        .metric-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
          gap: 0.75rem;
          margin-bottom: 1rem;
        }

        .metric-card {
          background: #f5f5f5;
          border-radius: 6px;
          padding: 0.75rem 1rem;
          border: 1px solid #e0e0e0;
          display: flex;
          flex-direction: column;
          gap: 0.25rem;
        }

        .metric-label {
          color: #666;
          font-size: 0.82rem;
        }

        .table-head,
        .table-row {
          display: grid;
          grid-template-columns: 2fr repeat(4, minmax(60px, 1fr));
          gap: 0.75rem;
          align-items: center;
          padding: 0.65rem 0;
          border-bottom: 1px solid #ececec;
          font-size: 0.94rem;
        }

        .table-head {
          font-weight: 600;
          color: #1a1a2e;
        }

        .table-row {
          color: #424242;
        }

        .delta-positive {
          color: #227c48;
          font-weight: 600;
        }

        .delta-negative {
          color: #8c2d2d;
          font-weight: 600;
        }

        .training-steps {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
          gap: 0.75rem;
        }

        .step-card {
          background: #f5f5f5;
          border-radius: 6px;
          border: 1px solid #e0e0e0;
          padding: 1rem;
        }

        .step-card h3 {
          margin: 0 0 0.5rem;
          color: #1a1a2e;
          font-size: 1rem;
        }

        .step-card p {
          margin: 0;
          color: #4d4d4d;
          line-height: 1.5;
        }

        .app-footer {
          text-align: center;
          padding: 1.5rem;
          background: #1a1a2e;
          color: #fff;
          margin-top: auto;
        }

        .app-footer p {
          margin: 0;
          font-size: 0.9rem;
        }

        @media (max-width: 900px) {
          .app-header {
            flex-direction: column;
            align-items: flex-start;
            gap: 1rem;
          }

          .app-nav {
            width: 100%;
          }

          .app-nav button {
            flex: 1;
          }

          .table-head,
          .table-row {
            grid-template-columns: repeat(2, 1fr);
          }
        }
      `}</style>
    </div>
  );
}

export default App;
