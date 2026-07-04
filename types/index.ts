// ─── Enums ────────────────────────────────────────────────────────────────────

export type ExamTrack = 'medical' | 'engineering' | 'varsity'
export type BatchMode = 'mcq' | 'concept'
export type BatchStatus = 'pending' | 'splitting' | 'extracting' | 'qa' | 'layer2' | 'done' | 'failed'
export type QuestionStatus = 'pending' | 'approved' | 'rejected' | 'needs_review'
export type QAReviewStatus = 'PASS' | 'REVIEW' | 'FAIL'
export type Difficulty = 'Easy' | 'Medium' | 'Hard'
export type BloomLevel = 'Remember' | 'Understand' | 'Apply' | 'Analyze' | 'Evaluate' | 'Create'
export type ExamRelevance = 'Low' | 'Medium' | 'High'
export type AIProvider = 'gemini' | 'openai' | 'claude' | 'deepseek'
export type AITask = 'layer1_extraction' | 'qa' | 'layer2_classification' | 'concept_extraction'
export type AIRunStatus = 'pending' | 'success' | 'failed' | 'retried'
export type ExportType = 'layer1' | 'layer2' | 'concepts' | 'full'
export type Language = 'bn' | 'en'

export interface AIModelSelection {
  provider: Extract<AIProvider, 'gemini' | 'openai' | 'deepseek'>
  model: string
}

export interface AIModelConfig {
  layer1_extraction: AIModelSelection
  layer2_classification: AIModelSelection
}

// ─── Layer 1 JSON (canonical export schema) ───────────────────────────────────

export interface Layer1Question {
  question_id: string
  set_id: string
  exam_track: ExamTrack
  source_type: 'pdf' | 'image'
  exam_session?: string
  source_page: number
  source_question_number: number
  question_number: number
  language: Language
  question_text: string
  options: { A: string; B: string; C: string; D: string }
  correct_answer: string
  answer_text: string
  explanation: string
  confidence_score: number
  needs_review: boolean
  review_reasons: string[]
  possible_source_error: boolean
  version: number
}

// ─── Layer 2 JSON (canonical export schema) ───────────────────────────────────

export interface Layer2Enrichment {
  question_id: string
  subject: string
  chapter: string
  topic: string
  subtopic: string
  difficulty: Difficulty
  concept_id: string
  concept_name: string
  question_type: 'MCQ'
  is_calculation: boolean
  is_theory: boolean
  has_formula: boolean
  has_diagram: boolean
  bloom_level: BloomLevel
  tags: string[]
  exam_relevance: ExamRelevance
  frequency_score: number
  appeared_years: number[]
  repeat_count: number
  classification_confidence: number
  version: number
}

// ─── Concept JSON (canonical export schema) ───────────────────────────────────

export interface ConceptRecord {
  concept_id: string
  subject: string
  chapter: string
  topic: string
  subtopic: string
  definition: string
  summary: string
  important_facts: string[]
  formulas: string[]
  diagrams: string[]
  common_mistakes: string[]
  related_question_ids: string[]
  exam_importance: ExamRelevance
  source_type: 'pdf'
  source_page_start: number
  source_page_end: number
  confidence_score: number
  needs_review: boolean
  version: number
}

// ─── Database Row Types ───────────────────────────────────────────────────────

export interface IngestionBatch {
  id: string
  name: string
  /** Stable human-meaningful set identifier, e.g. "med_2023_24_set01" (PL-1). */
  set_id: string | null
  exam_track: ExamTrack
  mode: BatchMode
  status: BatchStatus
  ai_model_config: AIModelConfig | null
  total_pages: number
  processed_pages: number
  total_questions: number
  approved_questions: number
  failed_questions: number
  review_questions: number
  qa_pass_count: number
  qa_review_count: number
  qa_fail_count: number
  error_message: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface UploadedFile {
  id: string
  batch_id: string
  filename: string
  original_filename: string
  file_type: 'pdf' | 'image'
  file_size: number | null
  storage_path: string
  storage_bucket: string
  mime_type: string | null
  page_count: number | null
  status: 'uploaded' | 'processing' | 'done' | 'failed'
  created_at: string
  updated_at: string
}

export interface SourcePage {
  id: string
  batch_id: string
  file_id: string
  page_number: number
  image_path: string | null
  storage_bucket: string
  status: 'pending' | 'extracting' | 'done' | 'failed' | 'skipped'
  question_count: number
  error_message: string | null
  created_at: string
  updated_at: string
}

export interface ExtractedQuestion {
  id: string
  batch_id: string
  page_id: string | null
  question_id: string
  set_id: string | null
  exam_track: string | null
  source_type: string
  exam_session: string | null
  source_page: number | null
  source_question_number: number | null
  question_number: number | null
  language: Language
  question_text: string | null
  correct_answer: string | null
  answer_text: string | null
  explanation: string | null
  confidence_score: number
  needs_review: boolean
  review_reasons: string[]
  possible_source_error: boolean
  status: QuestionStatus
  reviewed_by: string | null
  reviewed_at: string | null
  version: number
  created_at: string
  updated_at: string
}

export interface QuestionOption {
  id: string
  question_id: string
  option_key: 'A' | 'B' | 'C' | 'D'
  option_text: string | null
  created_at: string
}

export interface QuestionEnrichment {
  id: string
  question_id: string
  subject: string | null
  chapter: string | null
  topic: string | null
  subtopic: string | null
  difficulty: Difficulty | null
  concept_id: string | null
  concept_name: string | null
  question_type: string
  is_calculation: boolean
  is_theory: boolean
  has_formula: boolean
  has_diagram: boolean
  bloom_level: BloomLevel | null
  tags: string[]
  exam_relevance: ExamRelevance
  frequency_score: number
  appeared_years: number[]
  repeat_count: number
  classification_confidence: number
  status: 'pending' | 'approved' | 'rejected'
  reviewed_by: string | null
  reviewed_at: string | null
  version: number
  created_at: string
  updated_at: string
}

export interface QAIssue {
  id: string
  batch_id: string
  question_id: string | null
  issue_type: string
  issue_description: string | null
  severity: QAReviewStatus
  resolved: boolean
  resolved_by: string | null
  resolved_at: string | null
  resolution_note: string | null
  created_at: string
  updated_at: string
}

export interface AIProviderRun {
  id: string
  batch_id: string | null
  page_id: string | null
  question_id: string | null
  provider: AIProvider
  model: string
  task: AITask
  input_tokens: number
  output_tokens: number
  estimated_cost: number
  latency_ms: number
  status: AIRunStatus
  retry_count: number
  error_message: string | null
  request_payload: Record<string, unknown> | null
  response_payload: Record<string, unknown> | null
  created_at: string
}

export interface Export {
  id: string
  batch_id: string
  export_type: ExportType
  status: 'pending' | 'processing' | 'done' | 'failed'
  question_count: number
  storage_path: string | null
  storage_bucket: string
  file_size: number | null
  exported_by: string | null
  created_at: string
  updated_at: string
}

export interface ImportJob {
  id: string
  batch_id: string
  export_id: string | null
  target_table: string
  status: 'pending' | 'running' | 'done' | 'failed'
  records_total: number
  records_imported: number
  error_message: string | null
  started_at: string | null
  completed_at: string | null
  created_at: string
  updated_at: string
}

export interface AuditLog {
  id: string
  user_id: string | null
  action: string
  entity_type: string
  entity_id: string | null
  old_value: Record<string, unknown> | null
  new_value: Record<string, unknown> | null
  reason: string | null
  ip_address: string | null
  created_at: string
}

// ─── API Request/Response types ───────────────────────────────────────────────

export interface CreateBatchRequest {
  name: string
  /** Stable set identifier, e.g. "med_2023_24_set01". Falls back to a slug of name. */
  set_id?: string
  exam_track: ExamTrack
  mode: BatchMode
  ai_model_config?: AIModelConfig
}

export interface BatchWithStats extends IngestionBatch {
  files: UploadedFile[]
}

export interface QuestionWithOptions extends ExtractedQuestion {
  options: QuestionOption[]
  enrichment?: QuestionEnrichment
}

export interface QAIssueType {
  LOW_CONFIDENCE: 'low_confidence'
  EMPTY_OPTION: 'empty_option'
  MISSING_ANSWER: 'missing_answer'
  ANSWER_TEXT_MISMATCH: 'answer_text_mismatch'
  EMPTY_EXPLANATION: 'empty_explanation'
  BROKEN_MATH: 'broken_math'
  BROKEN_CHEMISTRY: 'broken_chemistry'
  DUPLICATE_OPTIONS: 'duplicate_options'
  QUESTION_NUMBER_GAP: 'question_number_gap'
  DUPLICATE_QUESTION: 'duplicate_question'
  EXTERNAL_KNOWLEDGE: 'external_knowledge'
  UNCERTAIN_LANGUAGE: 'uncertain_language'
  ANSWER_EXPLANATION_CONFLICT: 'answer_explanation_conflict'
}

export interface PaginatedResponse<T> {
  data: T[]
  total: number
  page: number
  pageSize: number
}

export interface APIError {
  error: string
  details?: string
}
