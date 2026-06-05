// Layer 1 JSON — factual extraction
export interface Layer1Question {
  question_id: string
  set_id: string
  exam_track: string
  source_type: 'pdf' | 'image'
  source_page: number
  source_question_number: number
  question_number: number
  language: string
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

// Layer 2 JSON — classification
export interface Layer2Enrichment {
  question_id: string
  subject: string
  chapter: string
  topic: string
  subtopic: string
  difficulty: 'Easy' | 'Medium' | 'Hard'
  concept_id: string
  concept_name: string
  question_type: 'MCQ' | 'Short' | 'Long'
  is_calculation: boolean
  is_theory: boolean
  has_formula: boolean
  has_diagram: boolean
  bloom_level: string
  tags: string[]
  exam_relevance: 'High' | 'Medium' | 'Low'
  frequency_score: number
  appeared_years: number[]
  repeat_count: number
  classification_confidence: number
  version: number
}

// Concept JSON
export interface Concept {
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
  exam_importance: 'High' | 'Medium' | 'Low'
  source_type: 'pdf' | 'image'
  source_page_start: number
  source_page_end: number
  confidence_score: number
  needs_review: boolean
  version: number
}

// Batch types
export interface IngestionBatch {
  id: string
  name: string
  status: 'pending' | 'processing' | 'qa_review' | 'layer2_review' | 'complete' | 'failed'
  exam_track: string
  total_pages: number
  processed_pages: number
  total_questions: number
  approved_questions: number
  created_at: string
  updated_at: string
}

// QA issue
export interface QAIssue {
  id: string
  question_id: string
  batch_id: string
  issue_type: string
  severity: 'high' | 'medium' | 'low'
  description: string
  status: 'open' | 'resolved' | 'ignored'
  created_at: string
}

// AI provider run
export interface AIProviderRun {
  id: string
  provider: string
  model: string
  input_tokens: number
  output_tokens: number
  estimated_cost: number
  latency_ms: number
  status: 'success' | 'error' | 'retry'
  retry_count: number
  batch_id?: string
  page_id?: string
  question_id?: string
  created_at: string
}
