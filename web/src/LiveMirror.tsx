import { memo, useState, type FormEvent } from 'react';
import type { ConfidenceScores, PersonalityVector } from '../../src/types';
import type { ChatMessage } from '../../src/types/chat';

const AXIS_LABELS = {
  energy_flow: 'Energy Flow',
  information_lens: 'Information Lens',
  decision_driver: 'Decision Driver',
  structure_preference: 'Structure Preference',
  self_regulation: 'Self Regulation'
} as const;

const AXIS_DESCRIPTIONS = {
  energy_flow: 'Internalized → Externalized',
  information_lens: 'Concrete → Abstract',
  decision_driver: 'Logical → Human',
  structure_preference: 'Structured → Adaptive',
  self_regulation: 'Stable → Dynamic'
} as const;

interface LiveMirrorProps {
  baselineVector: PersonalityVector;
  intentVector: PersonalityVector;
  confidenceScores: ConfidenceScores;
  onIntentAxisChange: (axis: keyof PersonalityVector, value: number) => void;
  chatMessages: ChatMessage[];
  chatWarning: string | null;
  chatPending: boolean;
  onSendChatMessage: (message: string) => Promise<void>;
}

export function LiveMirror({
  baselineVector,
  intentVector,
  confidenceScores,
  onIntentAxisChange,
  chatMessages,
  chatWarning,
  chatPending,
  onSendChatMessage
}: LiveMirrorProps) {
  const [draftMessage, setDraftMessage] = useState('');

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = draftMessage.trim();
    if (!trimmed || chatPending) {
      return;
    }

    setDraftMessage('');
    await onSendChatMessage(trimmed);
  };

  return (
    <div className="live-mirror">
      <h1>Live Mirror</h1>
      <p className="subtitle">Real-time cognitive state visualization</p>
      
      <div className="state-vectors">
        <div className="vector-section">
          <h2>Baseline Vector</h2>
          {Object.entries(baselineVector).map(([axis, value]) => (
            <div key={axis} className="axis-row">
              <label>{AXIS_LABELS[axis as keyof typeof AXIS_LABELS]}</label>
              <div className="axis-value">{value.toFixed(2)}</div>
              <div className="axis-description">{AXIS_DESCRIPTIONS[axis as keyof typeof AXIS_DESCRIPTIONS]}</div>
            </div>
          ))}
        </div>

        <div className="vector-section">
          <h2>Intent Vector (Interactive)</h2>
          {Object.entries(intentVector).map(([axis, value]) => (
            <div key={axis} className="axis-row interactive">
              <label>{AXIS_LABELS[axis as keyof typeof AXIS_LABELS]}</label>
              <input
                type="range"
                min="-1"
                max="1"
                step="0.01"
                value={value}
                onInput={(e) => {
                  const target = e.currentTarget;
                  onIntentAxisChange(axis as keyof PersonalityVector, parseFloat(target.value));
                }}
                className="axis-slider"
              />
              <div className="axis-value">{value.toFixed(2)}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="confidence-section">
        <h2>Confidence Scores</h2>
        {Object.entries(confidenceScores).map(([axis, value]) => (
          <div key={axis} className="confidence-row">
            <label>{AXIS_LABELS[axis as keyof typeof AXIS_LABELS]}</label>
            <div className="confidence-bar-container">
              <div 
                className="confidence-bar" 
                style={{ width: `${value * 100}%` }}
              />
              <span className="confidence-value">{(value * 100).toFixed(0)}%</span>
            </div>
          </div>
        ))}
      </div>

      <div className="explainability">
        <h3>What moved the needle?</h3>
        <p>
          Changes in intent vector reflect intentional mode shifts during training.
          Confidence scores indicate measurement certainty for each axis.
        </p>
      </div>

      <section className="chat-panel">
        <h2>Chat (Local Deterministic Slice)</h2>
        <div className="chat-log" role="log" aria-live="polite">
          {chatMessages.length === 0 && <p className="chat-empty">No chat messages yet.</p>}
          {chatMessages.map((message, index) => (
            <div key={`${message.role}-${index}`} className={`chat-bubble ${message.role}`}>
              <strong>{message.role === 'user' ? 'You' : 'Assistant'}</strong>
              <p>{message.content}</p>
            </div>
          ))}
        </div>

        {chatWarning && <p className="chat-warning">{chatWarning}</p>}

        <form className="chat-form" onSubmit={handleSubmit}>
          <input
            type="text"
            value={draftMessage}
            onChange={(event) => setDraftMessage(event.currentTarget.value)}
            placeholder="Describe what happened in your interaction..."
            disabled={chatPending}
          />
          <button type="submit" disabled={chatPending || draftMessage.trim().length === 0}>
            {chatPending ? 'Sending...' : 'Send'}
          </button>
        </form>
      </section>

      <style>{`
        .live-mirror {
          max-width: 1200px;
          margin: 0 auto;
          padding: 2rem;
          font-family: system-ui, -apple-system, sans-serif;
        }

        h1 {
          color: #1a1a2e;
          margin-bottom: 0.5rem;
        }

        .subtitle {
          color: #666;
          margin-bottom: 2rem;
        }

        .state-vectors {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 2rem;
          margin-bottom: 2rem;
        }

        .vector-section {
          background: #f5f5f5;
          padding: 1.5rem;
          border-radius: 8px;
        }

        .vector-section h2 {
          margin-top: 0;
          margin-bottom: 1rem;
          color: #1a1a2e;
        }

        .axis-row {
          display: flex;
          align-items: center;
          padding: 0.75rem 0;
          border-bottom: 1px solid #e0e0e0;
        }

        .axis-row.interactive {
          background: #fff;
          margin: 0 -1.5rem;
          padding: 0.75rem 1.5rem;
          border-radius: 4px;
          border: 1px solid #d0d0d0;
        }

        .axis-row:last-child {
          border-bottom: none;
        }

        .axis-row label {
          flex: 1;
          font-weight: 500;
          color: #333;
        }

        .axis-value {
          width: 80px;
          text-align: right;
          font-weight: 600;
          color: #1a1a2e;
        }

        .axis-description {
          flex: 1;
          font-size: 0.85rem;
          color: #666;
          margin-left: 1rem;
        }

        .axis-slider {
          flex: 2;
          margin: 0 1rem;
        }

        .confidence-section {
          background: #f5f5f5;
          padding: 1.5rem;
          border-radius: 8px;
          margin-bottom: 2rem;
        }

        .confidence-section h2 {
          margin-top: 0;
          margin-bottom: 1rem;
          color: #1a1a2e;
        }

        .confidence-row {
          display: flex;
          align-items: center;
          padding: 0.75rem 0;
          border-bottom: 1px solid #e0e0e0;
        }

        .confidence-row:last-child {
          border-bottom: none;
        }

        .confidence-row label {
          flex: 1;
          font-weight: 500;
          color: #333;
        }

        .confidence-bar-container {
          flex: 2;
          display: flex;
          align-items: center;
          gap: 0.5rem;
        }

        .confidence-bar {
          height: 24px;
          background: linear-gradient(90deg, #4CAF50, #8BC34A);
          border-radius: 4px;
          transition: width 0.3s ease;
        }

        .confidence-value {
          min-width: 50px;
          font-weight: 600;
          color: #1a1a2e;
        }

        .explainability {
          background: #e3f2fd;
          padding: 1.5rem;
          border-radius: 8px;
          border-left: 4px solid #2196F3;
        }

        .explainability h3 {
          margin-top: 0;
          margin-bottom: 0.75rem;
          color: #1a1a2e;
        }

        .explainability p {
          margin: 0;
          color: #424242;
          line-height: 1.6;
        }

        .chat-panel {
          margin-top: 1.5rem;
          background: #fff;
          border: 1px solid #e0e0e0;
          border-radius: 8px;
          padding: 1rem;
        }

        .chat-panel h2 {
          margin: 0 0 0.75rem;
          color: #1a1a2e;
          font-size: 1.05rem;
        }

        .chat-log {
          border: 1px solid #e6e6e6;
          background: #fafafa;
          border-radius: 6px;
          min-height: 120px;
          max-height: 240px;
          overflow: auto;
          padding: 0.75rem;
          margin-bottom: 0.75rem;
          display: grid;
          gap: 0.5rem;
        }

        .chat-empty {
          margin: 0;
          color: #777;
          font-style: italic;
        }

        .chat-bubble {
          border-radius: 6px;
          padding: 0.5rem 0.65rem;
          border: 1px solid #ddd;
          background: #fff;
        }

        .chat-bubble.user {
          border-color: #cad6f8;
          background: #f3f6ff;
        }

        .chat-bubble.assistant {
          border-color: #d7e8dd;
          background: #f2fbf5;
        }

        .chat-bubble strong {
          display: block;
          color: #1a1a2e;
          font-size: 0.8rem;
          margin-bottom: 0.2rem;
        }

        .chat-bubble p {
          margin: 0;
          color: #313131;
          line-height: 1.4;
          font-size: 0.92rem;
        }

        .chat-warning {
          margin: 0 0 0.75rem;
          color: #8a3a11;
          background: #fff4ec;
          border: 1px solid #f5ceb3;
          border-radius: 6px;
          padding: 0.45rem 0.6rem;
          font-size: 0.88rem;
        }

        .chat-form {
          display: grid;
          grid-template-columns: 1fr auto;
          gap: 0.5rem;
        }

        .chat-form input {
          border: 1px solid #d0d0d0;
          border-radius: 6px;
          padding: 0.6rem 0.65rem;
          font-size: 0.95rem;
        }

        .chat-form button {
          border: 1px solid #1a1a2e;
          background: #1a1a2e;
          color: #fff;
          border-radius: 6px;
          padding: 0.6rem 0.9rem;
          cursor: pointer;
          font-weight: 600;
        }

        .chat-form button:disabled {
          opacity: 0.6;
          cursor: default;
        }

        @media (max-width: 900px) {
          .state-vectors {
            grid-template-columns: 1fr;
            gap: 1rem;
          }

          .chat-form {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
}

export default memo(LiveMirror);
