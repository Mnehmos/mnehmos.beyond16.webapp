# Beyond 16 v2: Conversational Cognitive Modeling & Training System
## Architecture Document

### 1. System Overview & Purpose

Beyond 16 v2 is a Conversational Cognitive Modeling & Training System designed to measure, mirror, and train human personality states through adaptive psychometric inference. The system enables users to understand their baseline personality patterns, practice cognitive flexibility, and develop skills to operate effectively in different contexts without modifying their core personality.

**Core Objectives:**
- Measure baseline personality patterns through neutral, adaptive questioning
- Provide real-time feedback on personality state changes during interactions
- Enable intentional practice of cognitive flexibility and mode control
- Maintain strict separation between measurement and training data
- Provide transparent explainability for all personality inferences

### 2. System Architecture Diagram

```mermaid
graph TB
    subgraph "User Interface Layer"
        UI[Web Application UI]
    end

    subgraph "Application Layer"
        APIGateway[API Gateway]
        Auth[Authentication & Authorization]
        
        subgraph "Mode Handlers"
            MeasurementHandler[Measurement Mode Handler]
            LiveMirrorHandler[Live Mirror Mode Handler]
            TrainingHandler[Training Mode Handler]
        end

        subgraph "Core Services"
            InferenceEngine[Inference Engine]
            StateManager[State Management]
            AntiGaming[Anti-Gaming Logic]
            Explainability[Explainability Service]
        end
    end

    subgraph "Knowledge Layer"
        MCPQuestions[MCP Question Library]
        MCPExercises[MCP Exercise Library]
    end

    subgraph "Data Layer"
        subgraph "Vector Storage"
            BaselineDB[Baseline Vectors]
            IntentDB[Intent Vectors]
        end
        SessionDB[Session History]
        EventDB[Event Logs]
    end

    UI --> Auth
    Auth --> APIGateway
    APIGateway --> MeasurementHandler
    APIGateway --> LiveMirrorHandler
    APIGateway --> TrainingHandler
    
    MeasurementHandler --> InferenceEngine
    LiveMirrorHandler --> InferenceEngine
    TrainingHandler --> InferenceEngine
    
    InferenceEngine --> AntiGaming
    InferenceEngine --> Explainability
    InferenceEngine --> StateManager
    
    StateManager --> BaselineDB
    StateManager --> IntentDB
    StateManager --> SessionDB
    StateManager --> EventDB
    
    InferenceEngine --> MCPQuestions
    TrainingHandler --> MCPExercises
```

### 3. System Components & Interactions

#### 3.1 User Interface Layer
- **Web Application UI**: Responsive interface for all three system modes with real-time updates
- **Authentication & Authorization**: OAuth2.0-based security with role-based access control

#### 3.2 Application Layer

##### 3.2.1 Mode Handlers
- **Measurement Mode Handler**: Manages baseline personality assessment through adaptive questioning
- **Live Mirror Mode Handler**: Provides real-time personality state tracking during interactions
- **Training Mode Handler**: Manages cognitive flexibility exercises and skill development

##### 3.2.2 Core Services
- **Inference Engine**: Probabilistic personality state inference using dual vector system (baseline + intent)
- **State Management**: Handles personality state vector lifecycle and persistence
- **Anti-Gaming Logic**: Prevents manipulation of inference through repeated probes or inconsistent responses
- **Explainability Service**: Generates transparent explanations for personality state changes

#### 3.3 Knowledge Layer
- **MCP Question Library**: MCP-backed repository of psychometric questions with metadata
- **MCP Exercise Library**: MCP-backed repository of cognitive flexibility exercises

#### 3.4 Data Layer
- **Baseline Vectors**: Immutable storage for user baseline personality patterns
- **Intent Vectors**: Dynamic storage for user target personality states during training
- **Session History**: Records of complete assessment and training sessions
- **Event Logs**: Detailed logs of all user interactions and system events

### 4. Data Flow Diagrams by Mode

#### 4.1 Measurement Mode Data Flow

```mermaid
sequenceDiagram
    participant U as User
    participant MH as Measurement Handler
    participant IE as Inference Engine
    participant QL as MCP Question Library
    participant AM as Anti-Gaming
    participant SM as State Manager
    participant BD as Baseline DB
    participant ED as Event DB

    U->>MH: Start assessment session
    MH->>QL: Request initial questions
    QL-->>MH: Return adaptive questions
    MH->>U: Present question
    U->>MH: Submit response
    MH->>AM: Check for gaming patterns
    AM-->>MH: Return validation result
    MH->>IE: Process response + context
    IE->>QL: Request next question (adaptive)
    QL-->>IE: Return disambiguation question
    IE->>SM: Update confidence scores
    SM->>ED: Log interaction event
    loop Until confidence threshold met
        MH->>U: Present next question
        U->>MH: Submit response
        MH->>AM: Validate
        AM-->>MH: Result
        MH->>IE: Process
        IE->>QL: Request next question
        QL-->>IE: Return question
        IE->>SM: Update state
        SM->>ED: Log event
    end
    IE->>SM: Finalize baseline vector
    SM->>BD: Store baseline (immutable)
    SM->>ED: Log session completion
```

#### 4.2 Live Mirror Mode Data Flow

```mermaid
sequenceDiagram
    participant U as User
    participant LM as Live Mirror Handler
    participant IE as Inference Engine
    participant QL as MCP Question Library
    participant SM as State Manager
    participant BD as Baseline DB
    participant ID as Intent DB
    participant ED as Event DB

    U->>LM: Start live mirror session
    LM->>SM: Load baseline vector
    SM->>BD: Fetch baseline
    BD-->>SM: Return baseline vector
    SM-->>LM: Return state
    LM->>U: Display initial state

    loop Real-time interaction monitoring
        U->>LM: Interaction event
        LM->>IE: Process interaction
        IE->>QL: Request micro-probes (if needed)
        alt Need disambiguation
            QL-->>IE: Return micro-question
            IE->>LM: Suggest probe
            LM->>U: Present micro-question
            U->>LM: Submit response
            LM->>IE: Process response
        end
        IE->>SM: Update intent vector
        SM->>ID: Store intent state
        SM->>ED: Log event
        SM-->>LM: Return updated state
        LM->>U: Display real-time mirror
    end
```

#### 4.3 Training Mode Data Flow

```mermaid
sequenceDiagram
    participant U as User
    participant TH as Training Handler
    participant EL as MCP Exercise Library
    participant IE as Inference Engine
    participant SM as State Manager
    participant BD as Baseline DB
    participant ID as Intent DB
    participant ED as Event DB

    U->>TH: Start training session
    TH->>EL: Request exercise recommendations
    EL-->>TH: Return personalized exercises
    TH->>U: Present exercise
    U->>TH: Complete exercise
    TH->>IE: Process exercise results
    IE->>SM: Calculate skill adaptation score
    IE->>SM: Update intent vector
    SM->>ID: Store intent state (training mode)
    SM->>ED: Log training event
    TH->>U: Display adaptation feedback
    loop Until session ends
        TH->>EL: Request next exercise
        EL-->>TH: Return exercise
        TH->>U: Present exercise
        U->>TH: Complete
        TH->>IE: Process
        IE->>SM: Update scores
        SM->>ID: Store state
        SM->>ED: Log event
    end
    SM->>BD: Verify baseline untouched
    BD-->>SM: Confirm baseline integrity
    TH->>U: Display session summary
```

### 5. MCP Interface Specifications

#### 5.1 Question Library MCP Interface

**Namespace**: `mnehmos.beyond16.questions`

```typescript
interface Question {
  question_id: string;
  text: string;
  axis_target: string[];
  signal_type: string;
  depth_level: number;
  context_tags: string[];
  emotional_load: number;
  disambiguation_targets: string[];
  effectiveness_score: number;
  created_at: string;
  updated_at: string;
  version: string;
}

interface QuestionQuery {
  axis_target?: string[];
  signal_type?: string;
  depth_level?: number;
  context_tags?: string[];
  emotional_load_range?: [number, number];
  disambiguation_targets?: string[];
  effectiveness_min?: number;
  limit?: number;
}
```

**Tools**:
- `get_question`: Fetch single question by ID
- `search_questions`: Search questions by query parameters
- `get_recommended_questions`: Get adaptive question recommendations based on current state
- `get_question_metrics`: Get effectiveness metrics for questions

#### 5.2 Exercise Library MCP Interface

**Namespace**: `mnehmos.beyond16.exercises`

```typescript
interface Exercise {
  exercise_id: string;
  title: string;
  description: string;
  target_axis: string[];
  skill_type: string;
  context: string;
  difficulty: number;
  // Spec v2 canonical duration field (minutes)
  // Migration: legacy `duration_minutes` may be accepted by schema/types, but
  // new content should use `duration`.
  duration: number;
  duration_minutes?: number;
  emotional_load: number;
  reflection_prompt: string;
  instructions: string[];
  success_criteria: string[];
  skill_adaptation_focus: string[];
  effectiveness_score: number;
  created_at: string;
  updated_at: string;
  version: string;
}

interface ExerciseQuery {
  target_axis?: string[];
  skill_type?: string;
  context?: string;
  difficulty?: number;
  // Duration range is expressed in minutes.
  duration_range?: [number, number];
  emotional_load_range?: [number, number];
  skill_adaptation_focus?: string[];
  effectiveness_min?: number;
  limit?: number;
}
```

**Duration canonicalization (Spec v2):** Exercises should use `duration` (minutes).
For migration, legacy content may provide `duration_minutes`; schema validation
and TypeScript types accept exactly one of these fields.

**Tools**:
- `get_exercise`: Fetch single exercise by ID
- `search_exercises`: Search exercises by query parameters
- `get_recommended_exercises`: Get personalized exercise recommendations
- `get_exercise_metrics`: Get effectiveness metrics for exercises

### 6. Inference Engine Architecture

#### 6.1 Dual Vector System

```mermaid
graph LR
    subgraph "Input Processing"
        UserInput[User Response/Interaction]
        Context[Session Context]
        Metadata[Explainability Metadata]
    end

    subgraph "Inference Pipeline"
        SignalDetection[Signal Detection]
        PatternMatching[Pattern Matching]
        ProbabilityCalculation[Probability Calculation]
        ConfidenceScoring[Confidence Scoring]
        Explainability[Explainability Generation]
    end

    subgraph "Vector Output"
        Baseline[Baseline Vector<br/>(Immutable)]
        Intent[Intent Vector<br/>(Dynamic)]
        Scores[Confidence Scores]
    end

    UserInput --> SignalDetection
    Context --> SignalDetection
    SignalDetection --> PatternMatching
    PatternMatching --> ProbabilityCalculation
    ProbabilityCalculation --> ConfidenceScoring
    ConfidenceScoring --> Explainability
    Explainability --> Metadata
    
    ProbabilityCalculation --> Baseline
    ProbabilityCalculation --> Intent
    ConfidenceScoring --> Scores
```

#### 6.2 Inference Algorithm

The inference engine uses a probabilistic Bayesian network approach with the following components:

1. **Signal Detection**: Extracts cognitive signals from user responses
2. **Pattern Matching**: Matches signals against known personality patterns
3. **Probability Calculation**: Updates personality state probabilities
4. **Confidence Scoring**: Calculates confidence for each axis
5. **Explainability Generation**: Tracks source events and impact scores

#### 6.3 Anti-Gaming Logic

The system implements multi-layered anti-gaming measures:
- **Response Consistency Check**: Compares response patterns across similar questions
- **Time-Based Validation**: Measures response time for authenticity
- **Pattern Recognition**: Detects repeated probe patterns
- **Contextual Analysis**: Validates responses against session context

### 7. State Management Strategy

#### 7.1 Personality State Vector Structure

```typescript
interface PersonalityState {
  state_id: string;
  user_id: string;
  baseline_vector: {
    energy_flow: number;
    information_lens: number;
    decision_driver: number;
    structure_preference: number;
    self_regulation: number;
  };
  intent_vector: {
    energy_flow: number;
    information_lens: number;
    decision_driver: number;
    structure_preference: number;
    self_regulation: number;
  };
  confidence_scores: {
    energy_flow: number;
    information_lens: number;
    decision_driver: number;
    structure_preference: number;
    self_regulation: number;
  };
  skill_adaptation_score: {
    energy_flow: number;
    information_lens: number;
    decision_driver: number;
    structure_preference: number;
    self_regulation: number;
  };
  explainability_metadata: {
    source_events: Array<{
      event_id: string;
      event_type: 'question' | 'exercise' | 'interaction';
      timestamp: string;
      impact_score: number;
    }>;
    session_context: 'assessment' | 'training' | 'live_mirror' | 'reflection';
    dominant_influencer?: string;
  };
  created_at: string;
  updated_at: string;
  version: string;
}
```

#### 7.2 State Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Initializing
    Initializing --> BaselineAssessment: Start measurement mode
    BaselineAssessment --> BaselineStable: Confidence threshold met
    BaselineStable --> LiveMirror: Start live mirror mode
    LiveMirror --> BaselineStable: End session
    BaselineStable --> Training: Start training mode
    Training --> BaselineStable: End training
    LiveMirror --> Training: Switch mode
    Training --> LiveMirror: Switch mode
    BaselineStable --> [*]: Session complete
```

### 8. Mode Separation & Isolation Boundaries

#### 8.1 Data Isolation

```mermaid
graph LR
    subgraph "Baseline Data (Immutable)"
        BD[Baseline Vectors]
        BQ[Baseline Question Responses]
        BM[Baseline Metrics]
    end

    subgraph "Training Data (Dynamic)"
        TD[Intent Vectors]
        TQ[Training Question Responses]
        TE[Training Exercises]
        TS[Skill Scores]
    end

    subgraph "Session Data (Transient)"
        SD[Live Mirror Events]
        SI[Interaction Logs]
        SM[State Snapshots]
    end

    BD --> BQ
    BQ --> BM
    
    TD --> TQ
    TD --> TE
    TQ --> TS
    TE --> TS
    
    SD --> SI
    SI --> SM
    
    BM -.-> TD: Training recommendations
    TD -.-> SD: Context for live mirror
    SM -.-> TD: Performance feedback
```

#### 8.2 Mode Boundaries

**Measurement Mode**:
- Reads: MCP Question Library, Session History
- Writes: Baseline Vectors, Event Logs, Session History

**Live Mirror Mode**:
- Reads: Baseline Vectors, MCP Question Library, Session History
- Writes: Intent Vectors, Event Logs, Session History

**Training Mode**:
- Reads: Baseline Vectors, Intent Vectors, MCP Exercise Library, Session History
- Writes: Intent Vectors, Skill Scores, Event Logs, Session History

**Strict Isolation Rules**:
1. Baseline vectors are never modified after creation
2. Training data never influences baseline inference
3. Measurement and training sessions are stored separately
4. Intent vectors are scoped to specific training contexts

### 9. Failure Condition Handling

#### 9.1 Fixed Identity Labeling

**Problem**: System attempts to assign fixed personality labels (e.g., "Introvert", "Extrovert")

**Solution**:
- Use continuous value ranges (-1.0 to +1.0) instead of categorical labels
- Display confidence scores alongside all personality trait inferences
- Include explainability metadata showing how traits were inferred
- Reject any classification that attempts to map continuous values to discrete categories

#### 9.2 Merging Measurement and Training Data

**Problem**: Training mode data accidentally modifies baseline vectors

**Solution**:
- Implement strict data isolation at the database level
- Use separate database tables/collections for baseline and intent vectors
- Add validation checks before any write operation to baseline data
- Log all write attempts to baseline data with audit trails

#### 9.3 Updating Baseline from Intentional Practice

**Problem**: Intent vector changes during training affect baseline vector

**Solution**:
- Enforce strict separation between training and measurement systems
- Use read-only permissions for baseline data during training
- Validate all vector updates to ensure baseline remains immutable
- Implement fail-safe mechanisms to prevent cross-contamination

#### 9.4 Repeating Probes Without Need

**Problem**: System repeatedly asks the same or similar questions unnecessarily

**Solution**:
- Implement question selection algorithm that tracks question history
- Calculate question redundancy scores before each question selection
- Use confidence scores to determine when additional probing is unnecessary
- Implement exponential backoff for similar question types

#### 9.5 Cannot Explain Inference Changes

**Problem**: System cannot explain why personality state changed

**Solution**:
- Track all source events with impact scores for each state change
- Generate explainability metadata for every state vector update
- Provide users with a breakdown of which events influenced each axis
- Implement visualization of event impact over time

### 10. Technology Stack Recommendations

#### 10.1 Backend Technologies

| Component | Recommended Technology | Rationale |
|-----------|------------------------|-----------|
| API Gateway | FastAPI | High performance, async support, auto-documentation |
| Authentication | OAuth2.0 with JWT | Industry standard, secure, scalable |
| Inference Engine | TensorFlow/PyTorch | Flexible, supports custom models |
| State Management | Redis + PostgreSQL | Fast caching, persistent storage |
| Vector Storage | Pinecone/Qdrant | Specialized vector database |
| MCP Servers | Node.js/TypeScript | Event-driven, lightweight |

#### 10.2 Frontend Technologies

| Component | Recommended Technology | Rationale |
|-----------|------------------------|-----------|
| UI Framework | React 18 | Component-based, large ecosystem |
| State Management | Zustand | Lightweight, fast, simple API |
| Real-time Updates | Socket.IO | Bidirectional communication |
| Visualization | D3.js + Recharts | Flexible, customizable charts |

#### 10.3 Infrastructure

| Component | Recommended Technology | Rationale |
|-----------|------------------------|-----------|
| Containerization | Docker | Consistent environments |
| Orchestration | Kubernetes | Scalable, fault-tolerant |
| CI/CD | GitHub Actions | Native integration, flexible |
| Monitoring | Prometheus + Grafana | Open source, powerful metrics |

### 11. Scalability & Performance Considerations

#### 11.1 Inference Engine Performance

- Implement batching for vector updates
- Use GPU acceleration for heavy computations
- Cache frequent inference patterns
- Implement incremental updates for real-time tracking

#### 11.2 Data Storage Scalability

- Partition data by user and time
- Implement horizontal scaling for vector storage
- Use read replicas for frequent read operations
- Archive old session data to cold storage

#### 11.3 API Performance

- Implement request caching
- Use CDN for static assets
- Optimize database queries with indexes
- Implement rate limiting and throttling

### 12. Security & Compliance

#### 12.1 Data Security

- Encrypt all sensitive data at rest and in transit
- Implement role-based access control
- Use secure session management
- Regular security audits and penetration testing

#### 12.2 Compliance

- GDPR compliance for user data
- HIPAA compliance for health-related data
- CCPA compliance for California users
- Accessibility compliance (WCAG 2.1 AA)

### 13. Future Enhancements

#### 13.1 Short-Term (0-6 months)

- Add support for multilingual questions and exercises
- Implement advanced analytics dashboard
- Add integration with popular communication platforms
- Enhance mobile responsiveness

#### 13.2 Medium-Term (6-12 months)

- Implement predictive modeling for personality state changes
- Add support for group sessions and team dynamics
- Enhance anti-gaming logic with machine learning
- Implement offline mode support

#### 13.3 Long-Term (12+ months)

- Add support for virtual reality training environments
- Implement advanced NLP for natural language understanding
- Add integration with wearables for biometric data
- Enhance cross-platform synchronization

---

**Document Version**: 1.0.0  
**Last Updated**: 2026-02-06  
**Author**: Systems Architecture Team  
**Status**: Final
