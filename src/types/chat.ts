import type { PersonalityAxis, PersonalityState, PersonalityVector } from './index';

export type ChatRole = 'user' | 'assistant';
export type ChatSessionContext = 'assessment' | 'training' | 'live_mirror' | 'reflection';

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface ChatRequest {
  user_id?: string;
  session_context?: ChatSessionContext;
  message: string;
  history?: ChatMessage[];
  personality_state?: PersonalityState;
  intent_vector?: PersonalityVector;
  question_history?: string[];
  exercise_history?: string[];
}

export interface ChatNeedleMove {
  axis: PersonalityAxis;
  delta: number;
  reason: string;
}

export interface ChatRecommendationQuestion {
  question_id: string;
  text: string;
}

export interface ChatRecommendationExercise {
  exercise_id: string;
  title: string;
}

export interface ChatResponse {
  reply_text: string;
  personality_state: PersonalityState;
  ui: {
    needle_moves: ChatNeedleMove[];
    warnings: string[];
  };
  recommendations: {
    questions: ChatRecommendationQuestion[];
    exercises: ChatRecommendationExercise[];
  };
  tool_trace: Array<{
    tool: string;
    input: Record<string, unknown>;
    output: Record<string, unknown>;
  }>;
}
