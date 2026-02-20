/**
 * Type definitions for Beyond 16 v2 - Conversational Cognitive Modeling & Training System
 * 
 * These types match the MCP JSON schemas exactly and are used for type safety across the entire codebase.
 */

// =============================================================================
// ENUMS & CONSTANTS
// =============================================================================

/**
 * Valid personality axes for cognitive inference and skill development
 */
export enum PersonalityAxis {
  ENERGY_FLOW = 'energy_flow',
  INFORMATION_LENS = 'information_lens',
  DECISION_DRIVER = 'decision_driver',
  STRUCTURE_PREFERENCE = 'structure_preference',
  SELF_REGULATION = 'self_regulation'
}

/**
 * Type of cognitive signal a question measures
 */
export enum SignalType {
  BEHAVIORAL_TENDENCY = 'behavioral_tendency',
  COGNITIVE_BIAS = 'cognitive_bias',
  RESPONSE_STYLE = 'response_style',
  META_COGNITIVE = 'meta_cognitive',
  EMOTIONAL_REGULATION = 'emotional_regulation'
}

/**
 * Type of skill development approach used in an exercise
 */
export enum SkillType {
  PRACTICE = 'practice',
  STRETCH = 'stretch',
  REINFORCEMENT = 'reinforcement'
}

/**
 * Contextual scenario where an exercise is most applicable
 */
export enum Context {
  WORK = 'work',
  PERSONAL = 'personal',
  CREATIVE = 'creative',
  SOCIAL = 'social',
  LEARNING = 'learning'
}

/**
 * Type of event that contributes to state vector changes
 */
export enum EventType {
  QUESTION = 'question',
  EXERCISE = 'exercise',
  INTERACTION = 'interaction'
}

/**
 * Context of the session that produced a state vector
 */
export enum SessionContext {
  ASSESSMENT = 'assessment',
  TRAINING = 'training',
  LIVE_MIRROR = 'live_mirror',
  REFLECTION = 'reflection'
}

// =============================================================================
// BASE TYPES
// =============================================================================

/**
 * Personality vector with values for all 5 axes (-1.0 to +1.0 range)
 */
export interface PersonalityVector {
  energy_flow: number;      // -1.0 (internalized) to +1.0 (externalized)
  information_lens: number; // -1.0 (concrete) to +1.0 (abstract)
  decision_driver: number;  // -1.0 (logical) to +1.0 (human)
  structure_preference: number; // -1.0 (structured) to +1.0 (adaptive)
  self_regulation: number;  // -1.0 (stable) to +1.0 (dynamic)
}

/**
 * Confidence scores for each personality axis (0.0 to 1.0 range)
 */
export interface ConfidenceScores {
  energy_flow: number;      // 0.0 (no confidence) to 1.0 (highest confidence)
  information_lens: number;
  decision_driver: number;
  structure_preference: number;
  self_regulation: number;
}

/**
 * Skill adaptation scores for each personality axis (0.0 to 1.0 range)
 */
export interface SkillAdaptationScores {
  energy_flow: number;      // 0.0 (no adaptation) to 1.0 (full adaptation)
  information_lens: number;
  decision_driver: number;
  structure_preference: number;
  self_regulation: number;
}

/**
 * Source event that influenced a state vector
 */
export interface SourceEvent {
  event_id: string;
  event_type: EventType;
  timestamp: string;       // ISO 8601 date-time
  impact_score: number;    // 0.0 (no impact) to 1.0 (maximum impact)
}

/**
 * Explainability metadata for personality state vectors
 */
export interface ExplainabilityMetadata {
  source_events: SourceEvent[];
  session_context: SessionContext;
  dominant_influencer?: PersonalityAxis;
}

// =============================================================================
// QUESTION TYPES
// =============================================================================

/**
 * Question interface matching question.schema.json
 */
export interface Question {
  question_id: string;      // UUID
  text: string;
  axis_target: PersonalityAxis[];
  signal_type: SignalType;
  depth_level: number;      // 1-5
  context_tags: string[];
  emotional_load: number;   // 0.0-1.0
  disambiguation_targets: string[];
  effectiveness_score: number; // 0.0-1.0
  created_at: string;       // ISO 8601 date-time
  updated_at: string;       // ISO 8601 date-time
  version: string;          // Semantic version (x.y.z)
}

// =============================================================================
// EXERCISE TYPES
// =============================================================================

/**
 * Exercise interface matching exercise.schema.json
 *
 * Spec v2: At least one of `duration` or `duration_minutes` must be present.
 * Use discriminated union to enforce this constraint at compile time.
 */
export type Exercise = ExerciseBase & (
  | { duration: number; duration_minutes?: never }
  | { duration?: never; duration_minutes: number }
);

/**
 * Base fields common to all Exercise variants
 */
interface ExerciseBase {
  exercise_id: string;      // UUID
  title: string;
  description: string;
  target_axis: PersonalityAxis[];
  skill_type: SkillType;
  context: Context;
  difficulty: number;       // 1-5
  emotional_load: number;   // 0.0-1.0
  reflection_prompt: string;
  instructions: string[];
  success_criteria: string[];
  skill_adaptation_focus?: string[];
  effectiveness_score: number; // 0.0-1.0
  created_at: string;       // ISO 8601 date-time
  updated_at: string;       // ISO 8601 date-time
  version: string;          // Semantic version (x.y.z)
}

// =============================================================================
// PERSONALITY STATE TYPES
// =============================================================================

/**
 * Personality State Vector interface matching personality-state.schema.json
 */
export interface PersonalityState {
  state_id: string;         // UUID
  user_id: string;          // UUID
  baseline_vector: PersonalityVector;
  intent_vector: PersonalityVector;
  confidence_scores: ConfidenceScores;
  skill_adaptation_score: SkillAdaptationScores;
  explainability_metadata: ExplainabilityMetadata;
  created_at: string;       // ISO 8601 date-time
  updated_at: string;       // ISO 8601 date-time
  version: string;          // Semantic version (x.y.z)
}

// =============================================================================
// INFERENCE TYPES
// =============================================================================

/**
 * Result from the inference engine
 */
export interface InferenceResult {
  state_vector: PersonalityState;
  confidence_level: number; // 0.0-1.0
  inference_time_ms: number;
  source_questions: string[]; // Question IDs that contributed
  dominant_axes: PersonalityAxis[];
  interpretation: string;
}

// =============================================================================
// TRAINING TYPES
// =============================================================================

/**
 * Training session interface
 */
export interface TrainingSession {
  session_id: string;       // UUID
  user_id: string;          // UUID
  state_vectors: PersonalityState[];
  questions_asked: string[]; // Question IDs asked
  exercises_completed: string[]; // Exercise IDs completed
  duration_ms: number;
  session_context: SessionContext;
  skill_adaptation_gains: SkillAdaptationScores;
  confidence_improvements: ConfidenceScores;
  dominant_axes: PersonalityAxis[];
  created_at: string;       // ISO 8601 date-time
  updated_at: string;       // ISO 8601 date-time
}

// =============================================================================
// UTILITY TYPES
// =============================================================================

/**
 * Type for axis values with validation constraints (-1.0 to +1.0)
 */
export type AxisValue = number; // Should be between -1.0 and +1.0

/**
 * Type for confidence values with validation constraints (0.0 to 1.0)
 */
export type ConfidenceValue = number; // Should be between 0.0 and 1.0

/**
 * Type for emotional load values with validation constraints (0.0 to 1.0)
 */
export type EmotionalLoad = number; // Should be between 0.0 and 1.0

/**
 * Type for effectiveness score values with validation constraints (0.0 to 1.0)
 */
export type EffectivenessScore = number; // Should be between 0.0 and 1.0

/**
 * Type for impact score values with validation constraints (0.0 to 1.0)
 */
export type ImpactScore = number; // Should be between 0.0 and 1.0


