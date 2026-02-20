#!/usr/bin/env node
/**
 * MCP Server for Beyond 16 v2 Question Library
 * 
 * A lightweight MCP server that provides CRUD operations for psychometric questions
 * used in Measurement Mode and Live Mirror Mode.
 * 
 * Features:
 * - In-memory storage with JSON file persistence
 * - Schema validation using schemas/question.schema.json (Ajv)
 * - Query parameters for filtering questions
 * - Adaptive question recommendation logic
 * - Type-safe TypeScript implementation
 *
 * Spec v2 note (duration canonicalization):
 * - Exercises use `duration` (minutes) as the canonical field.
 * - Legacy `duration_minutes` remains accepted for migration.
 * - This server is the Question Library; the canonicalization note applies to the
 *   sibling Exercise Library schema/types and cross-service content conventions.
 * 
 * namespace: mnehmos.beyond16.questions
 */

import { createServer } from 'http';
import { McpServer, McpSession, ToolCall, parseJsonLines } from 'multi-call-protocol';
import { Question, PersonalityAxis, SignalType } from '../src/types';
import Ajv from 'ajv';
import fs from 'fs';
import path from 'path';

// =============================================================================
// CONFIGURATION
// =============================================================================

const STORAGE_FILE = path.join(__dirname, 'questions.json');
const SCHEMA_FILE = path.join(__dirname, '../schemas/question.schema.json');

// =============================================================================
// TYPES
// =============================================================================

interface QuestionQuery {
  axis_target?: PersonalityAxis[];
  signal_type?: SignalType;
  depth_level?: number;
  context_tags?: string[];
  emotional_load_range?: [number, number];
  disambiguation_targets?: string[];
  effectiveness_min?: number;
  limit?: number;
}

interface RecommendationParams {
  current_state?: {
    baseline_vector?: Record<PersonalityAxis, number>;
    intent_vector?: Record<PersonalityAxis, number>;
    confidence_scores?: Record<PersonalityAxis, number>;
  };
  question_history?: string[]; // Question IDs already asked
  session_context?: string; // assessment, training, live_mirror, reflection
  limit?: number;
}

// =============================================================================
// STORAGE
// =============================================================================

class QuestionStorage {
  private questions: Map<string, Question> = new Map();
  private ajv: Ajv;
  private schema: any;

  constructor() {
    this.ajv = new Ajv({ allErrors: true });
    this.schema = JSON.parse(fs.readFileSync(SCHEMA_FILE, 'utf8'));
    this.loadFromFile();
  }

  private loadFromFile(): void {
    try {
      if (fs.existsSync(STORAGE_FILE)) {
        const data = JSON.parse(fs.readFileSync(STORAGE_FILE, 'utf8'));
        data.forEach((question: Question) => {
          this.questions.set(question.question_id, question);
        });
        console.log(`Loaded ${this.questions.size} questions from storage`);
      }
    } catch (error) {
      console.error('Error loading questions from storage:', error);
      this.questions = new Map();
    }
  }

  private saveToFile(): void {
    try {
      const data = Array.from(this.questions.values());
      fs.writeFileSync(STORAGE_FILE, JSON.stringify(data, null, 2));
    } catch (error) {
      console.error('Error saving questions to storage:', error);
    }
  }

  // ===========================================================================
  // CRUD OPERATIONS
  // ===========================================================================

  listQuestions(query: QuestionQuery = {}): Question[] {
    let results = Array.from(this.questions.values());

    // Apply filters
    if (query.axis_target) {
      results = results.filter(q => 
        query.axis_target!.some(target => q.axis_target.includes(target))
      );
    }

    if (query.signal_type) {
      results = results.filter(q => q.signal_type === query.signal_type);
    }

    if (query.depth_level) {
      results = results.filter(q => q.depth_level === query.depth_level);
    }

    if (query.context_tags) {
      results = results.filter(q => 
        query.context_tags!.some(tag => q.context_tags.includes(tag))
      );
    }

    if (query.emotional_load_range) {
      const [min, max] = query.emotional_load_range;
      results = results.filter(q => 
        q.emotional_load >= min && q.emotional_load <= max
      );
    }

    if (query.disambiguation_targets) {
      results = results.filter(q => 
        query.disambiguation_targets!.some(target => 
          q.disambiguation_targets.includes(target)
        )
      );
    }

    if (query.effectiveness_min !== undefined) {
      results = results.filter(q => 
        q.effectiveness_score >= query.effectiveness_min!
      );
    }

    // Apply limit
    if (query.limit && query.limit > 0) {
      results = results.slice(0, query.limit);
    }

    return results;
  }

  getQuestion(question_id: string): Question | undefined {
    return this.questions.get(question_id);
  }

  addQuestion(question: Question): Question {
    // Validate before adding
    this.validateQuestion(question);

    // Set timestamps if not provided
    const now = new Date().toISOString();
    const questionToAdd = {
      ...question,
      created_at: question.created_at || now,
      updated_at: question.updated_at || now
    };

    this.questions.set(questionToAdd.question_id, questionToAdd);
    this.saveToFile();
    return questionToAdd;
  }

  updateQuestion(question_id: string, updates: Partial<Question>): Question {
    const existingQuestion = this.getQuestion(question_id);
    if (!existingQuestion) {
      throw new Error(`Question with ID ${question_id} not found`);
    }

    const updatedQuestion = {
      ...existingQuestion,
      ...updates,
      updated_at: new Date().toISOString()
    };

    // Validate before updating
    this.validateQuestion(updatedQuestion);

    this.questions.set(question_id, updatedQuestion);
    this.saveToFile();
    return updatedQuestion;
  }

  deleteQuestion(question_id: string): boolean {
    const removed = this.questions.delete(question_id);
    if (removed) {
      this.saveToFile();
    }
    return removed;
  }

  // ===========================================================================
  // VALIDATION
  // ===========================================================================

  validateQuestion(question: Question): void {
    const validate = this.ajv.compile(this.schema);
    const valid = validate(question);
    
    if (!valid) {
      const errors = validate.errors?.map(err => 
        `${err.instancePath}: ${err.message}`
      ).join(', ');
      throw new Error(`Question validation failed: ${errors}`);
    }
  }

  // ===========================================================================
  // RECOMMENDATION LOGIC
  // ===========================================================================

  getRecommendedQuestions(params: RecommendationParams): Question[] {
    const { 
      current_state, 
      question_history = [], 
      session_context = 'assessment', 
      limit = 5 
    } = params;

    let candidates = Array.from(this.questions.values());

    // Exclude already asked questions
    candidates = candidates.filter(q => !question_history.includes(q.question_id));

    // If no state information, return random questions
    if (!current_state || !current_state.confidence_scores) {
      return this.shuffleArray(candidates).slice(0, limit);
    }

    // Filter questions based on session context
    if (session_context === 'live_mirror') {
      // Live Mirror mode needs quick, low-emotional-load questions
      candidates = candidates.filter(q => 
        q.depth_level <= 2 && q.emotional_load <= 0.3
      );
    } else if (session_context === 'training') {
      // Training mode needs questions related to skill adaptation
      candidates = candidates.filter(q => q.depth_level >= 2);
    }

    // Prioritize questions for axes with low confidence
    const lowConfidenceAxes = Object.entries(current_state.confidence_scores)
      .filter(([_, score]) => score < 0.7)
      .map(([axis]) => axis as PersonalityAxis);

    if (lowConfidenceAxes.length > 0) {
      candidates = candidates.filter(q => 
        q.axis_target.some(target => lowConfidenceAxes.includes(target))
      );
    }

    // If still too many candidates, filter by effectiveness
    if (candidates.length > limit * 2) {
      candidates = candidates.sort((a, b) => b.effectiveness_score - a.effectiveness_score);
      candidates = candidates.slice(0, limit * 2);
    }

    // Shuffle and limit
    return this.shuffleArray(candidates).slice(0, limit);
  }

  private shuffleArray<T>(array: T[]): T[] {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }
}

// =============================================================================
// MCP SERVER IMPLEMENTATION
// =============================================================================

const storage = new QuestionStorage();

const server = new McpServer({
  serverInfo: {
    name: 'Beyond 16 Question Library',
    version: '1.0.0',
    description: 'MCP server for psychometric questions used in Beyond 16 v2'
  },
  handleCall: async (
    toolCall: ToolCall,
    session: McpSession,
    requestHeaders?: Record<string, string>
  ): Promise<ToolCall> => {
    const responses = [];

    for (const call of toolCall.calls) {
      try {
        switch (call.name) {
          case 'list_questions':
            responses.push({
              id: call.id,
              result: storage.listQuestions(call.params as QuestionQuery)
            });
            break;

          case 'get_question':
            const question = storage.getQuestion(call.params.question_id);
            if (question) {
              responses.push({ id: call.id, result: question });
            } else {
              responses.push({
                id: call.id,
                error: {
                  code: 'NOT_FOUND',
                  message: `Question with ID ${call.params.question_id} not found`
                }
              });
            }
            break;

          case 'add_question':
            responses.push({
              id: call.id,
              result: storage.addQuestion(call.params as Question)
            });
            break;

          case 'update_question':
            responses.push({
              id: call.id,
              result: storage.updateQuestion(
                call.params.question_id,
                call.params.updates
              )
            });
            break;

          case 'delete_question':
            const deleted = storage.deleteQuestion(call.params.question_id);
            responses.push({ id: call.id, result: { success: deleted } });
            break;

          case 'get_recommended_questions':
            responses.push({
              id: call.id,
              result: storage.getRecommendedQuestions(
                call.params as RecommendationParams
              )
            });
            break;

          default:
            responses.push({
              id: call.id,
              error: {
                code: 'UNIMPLEMENTED',
                message: `Tool "${call.name}" not implemented`
              }
            });
        }
      } catch (error: any) {
        responses.push({
          id: call.id,
          error: {
            code: 'INTERNAL_ERROR',
            message: error.message || 'An unexpected error occurred'
          }
        });
      }
    }

    return { calls: responses };
  }
});

// =============================================================================
// HTTP SERVER SETUP
// =============================================================================

const httpServer = createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  if (req.method === 'POST') {
    let body = '';
    req.on('data', chunk => {
      body += chunk.toString();
    });

    req.on('end', async () => {
      try {
        const toolCall = JSON.parse(body);
        const response = await server.handleToolCall(toolCall);
        res.setHeader('Content-Type', 'application/json');
        res.writeHead(200);
        res.end(JSON.stringify(response));
      } catch (error) {
        res.setHeader('Content-Type', 'application/json');
        res.writeHead(400);
        res.end(JSON.stringify({
          error: {
            code: 'PARSE_ERROR',
            message: 'Invalid JSON request'
          }
        }));
      }
    });
  } else {
    res.setHeader('Content-Type', 'application/json');
    res.writeHead(405);
    res.end(JSON.stringify({
      error: {
        code: 'METHOD_NOT_ALLOWED',
        message: 'Only POST requests are supported'
      }
    }));
  }
});

// =============================================================================
// START SERVER
// =============================================================================

const PORT = process.env.PORT || 8081;

httpServer.listen(PORT, () => {
  console.log(`Question Library MCP Server running on port ${PORT}`);
  console.log(`Storage file: ${STORAGE_FILE}`);
  console.log(`Schema file: ${SCHEMA_FILE}`);
  console.log(`Number of questions: ${storage.listQuestions().length}`);
});

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.log('\nShutting down Question Library MCP Server...');
  httpServer.close(() => {
    console.log('Server stopped');
    process.exit(0);
  });
});

process.on('SIGTERM', () => {
  console.log('\nShutting down Question Library MCP Server...');
  httpServer.close(() => {
    console.log('Server stopped');
    process.exit(0);
  });
});
