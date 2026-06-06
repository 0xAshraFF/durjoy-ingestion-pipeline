-- Durjoy Ingestion Engine — Initial Schema
-- Migration: 001_initial_schema.sql
-- Run: supabase db push or psql -f this file

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
-- TABLES
-- ============================================================

CREATE TABLE ingestion_batches (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  exam_track TEXT NOT NULL,  -- 'medical', 'engineering', 'varsity'
  mode TEXT NOT NULL CHECK (mode IN ('mcq', 'concept')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','splitting','extracting','qa','layer2','done','failed')),
  ai_model_config JSONB DEFAULT '{"layer1_extraction":{"provider":"gemini","model":"gemini-3-pro-preview"},"layer2_classification":{"provider":"deepseek","model":"deepseek-v4-pro"}}'::jsonb,
  total_pages INTEGER DEFAULT 0,
  processed_pages INTEGER DEFAULT 0,
  total_questions INTEGER DEFAULT 0,
  approved_questions INTEGER DEFAULT 0,
  failed_questions INTEGER DEFAULT 0,
  review_questions INTEGER DEFAULT 0,
  qa_pass_count INTEGER DEFAULT 0,
  qa_review_count INTEGER DEFAULT 0,
  qa_fail_count INTEGER DEFAULT 0,
  error_message TEXT,
  created_by UUID,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE uploaded_files (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  batch_id UUID NOT NULL REFERENCES ingestion_batches(id) ON DELETE CASCADE,
  filename TEXT NOT NULL,
  original_filename TEXT NOT NULL,
  file_type TEXT NOT NULL CHECK (file_type IN ('pdf','image')),
  file_size BIGINT,
  storage_path TEXT NOT NULL,
  storage_bucket TEXT NOT NULL DEFAULT 'uploads',
  mime_type TEXT,
  page_count INTEGER,
  status TEXT NOT NULL DEFAULT 'uploaded' CHECK (status IN ('uploaded','processing','done','failed')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE source_pages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  batch_id UUID NOT NULL REFERENCES ingestion_batches(id) ON DELETE CASCADE,
  file_id UUID NOT NULL REFERENCES uploaded_files(id) ON DELETE CASCADE,
  page_number INTEGER NOT NULL,
  image_path TEXT,
  storage_bucket TEXT DEFAULT 'pages',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','extracting','done','failed','skipped')),
  question_count INTEGER DEFAULT 0,
  error_message TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE extracted_questions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  batch_id UUID NOT NULL REFERENCES ingestion_batches(id) ON DELETE CASCADE,
  page_id UUID REFERENCES source_pages(id) ON DELETE SET NULL,
  question_id TEXT UNIQUE NOT NULL,  -- e.g. med_2023_24_set01_q001
  set_id TEXT,
  exam_track TEXT,
  source_type TEXT DEFAULT 'pdf',
  exam_session TEXT,
  source_page INTEGER,
  source_question_number INTEGER,
  question_number INTEGER,
  language TEXT DEFAULT 'bn',
  question_text TEXT,
  correct_answer TEXT,
  answer_text TEXT,
  explanation TEXT,
  confidence_score NUMERIC(4,3) DEFAULT 0,
  needs_review BOOLEAN DEFAULT FALSE,
  review_reasons JSONB DEFAULT '[]',
  possible_source_error BOOLEAN DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','needs_review')),
  reviewed_by UUID,
  reviewed_at TIMESTAMPTZ,
  version INTEGER DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE question_options (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  question_id UUID NOT NULL REFERENCES extracted_questions(id) ON DELETE CASCADE,
  option_key TEXT NOT NULL CHECK (option_key IN ('A','B','C','D')),
  option_text TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE question_enrichments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  question_id UUID NOT NULL REFERENCES extracted_questions(id) ON DELETE CASCADE,
  subject TEXT,
  chapter TEXT,
  topic TEXT,
  subtopic TEXT,
  difficulty TEXT CHECK (difficulty IN ('Easy','Medium','Hard')),
  concept_id TEXT,
  concept_name TEXT,
  question_type TEXT DEFAULT 'MCQ',
  is_calculation BOOLEAN DEFAULT FALSE,
  is_theory BOOLEAN DEFAULT TRUE,
  has_formula BOOLEAN DEFAULT FALSE,
  has_diagram BOOLEAN DEFAULT FALSE,
  bloom_level TEXT CHECK (bloom_level IN ('Remember','Understand','Apply','Analyze','Evaluate','Create')),
  tags JSONB DEFAULT '[]',
  exam_relevance TEXT DEFAULT 'Medium' CHECK (exam_relevance IN ('Low','Medium','High')),
  frequency_score INTEGER DEFAULT 0,
  appeared_years JSONB DEFAULT '[]',
  repeat_count INTEGER DEFAULT 0,
  classification_confidence NUMERIC(4,3) DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  reviewed_by UUID,
  reviewed_at TIMESTAMPTZ,
  version INTEGER DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE concepts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  batch_id UUID REFERENCES ingestion_batches(id) ON DELETE SET NULL,
  concept_id TEXT UNIQUE NOT NULL,
  subject TEXT,
  chapter TEXT,
  topic TEXT,
  subtopic TEXT,
  definition TEXT,
  summary TEXT,
  important_facts JSONB DEFAULT '[]',
  formulas JSONB DEFAULT '[]',
  diagrams JSONB DEFAULT '[]',
  common_mistakes JSONB DEFAULT '[]',
  related_question_ids JSONB DEFAULT '[]',
  exam_importance TEXT DEFAULT 'Medium' CHECK (exam_importance IN ('Low','Medium','High')),
  source_type TEXT DEFAULT 'pdf',
  source_page_start INTEGER,
  source_page_end INTEGER,
  confidence_score NUMERIC(4,3) DEFAULT 0,
  needs_review BOOLEAN DEFAULT FALSE,
  version INTEGER DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE qa_issues (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  batch_id UUID NOT NULL REFERENCES ingestion_batches(id) ON DELETE CASCADE,
  question_id UUID REFERENCES extracted_questions(id) ON DELETE CASCADE,
  issue_type TEXT NOT NULL,  -- 'low_confidence','empty_option','missing_answer', etc.
  issue_description TEXT,
  severity TEXT DEFAULT 'REVIEW' CHECK (severity IN ('PASS','REVIEW','FAIL')),
  resolved BOOLEAN DEFAULT FALSE,
  resolved_by UUID,
  resolved_at TIMESTAMPTZ,
  resolution_note TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE ai_provider_runs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  batch_id UUID REFERENCES ingestion_batches(id) ON DELETE SET NULL,
  page_id UUID REFERENCES source_pages(id) ON DELETE SET NULL,
  question_id UUID REFERENCES extracted_questions(id) ON DELETE SET NULL,
  provider TEXT NOT NULL,   -- 'gemini','openai','claude','deepseek'
  model TEXT NOT NULL,
  task TEXT NOT NULL,       -- 'layer1_extraction','qa','layer2_classification','concept_extraction'
  input_tokens INTEGER DEFAULT 0,
  output_tokens INTEGER DEFAULT 0,
  estimated_cost NUMERIC(10,6) DEFAULT 0,
  latency_ms INTEGER DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','success','failed','retried')),
  retry_count INTEGER DEFAULT 0,
  error_message TEXT,
  request_payload JSONB,
  response_payload JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE exports (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  batch_id UUID NOT NULL REFERENCES ingestion_batches(id) ON DELETE CASCADE,
  export_type TEXT NOT NULL CHECK (export_type IN ('layer1','layer2','concepts','full')),
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending','processing','done','failed')),
  question_count INTEGER DEFAULT 0,
  storage_path TEXT,
  storage_bucket TEXT DEFAULT 'exports',
  file_size BIGINT,
  exported_by UUID,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE import_jobs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  batch_id UUID NOT NULL REFERENCES ingestion_batches(id) ON DELETE CASCADE,
  export_id UUID REFERENCES exports(id) ON DELETE SET NULL,
  target_table TEXT NOT NULL,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending','running','done','failed')),
  records_total INTEGER DEFAULT 0,
  records_imported INTEGER DEFAULT 0,
  error_message TEXT,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID,
  action TEXT NOT NULL,   -- 'question.approved','question.edited','batch.created', etc.
  entity_type TEXT NOT NULL,
  entity_id UUID,
  old_value JSONB,
  new_value JSONB,
  reason TEXT,
  ip_address TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- INDEXES
-- ============================================================

CREATE INDEX idx_ingestion_batches_status ON ingestion_batches(status);
CREATE INDEX idx_extracted_questions_batch_id ON extracted_questions(batch_id);
CREATE INDEX idx_extracted_questions_status ON extracted_questions(status);
CREATE INDEX idx_extracted_questions_needs_review ON extracted_questions(needs_review);
CREATE INDEX idx_extracted_questions_exam_session ON extracted_questions(batch_id, exam_session);
CREATE INDEX idx_qa_issues_batch_id ON qa_issues(batch_id);
CREATE INDEX idx_qa_issues_resolved ON qa_issues(resolved);
CREATE INDEX idx_ai_provider_runs_batch_id ON ai_provider_runs(batch_id);
CREATE INDEX idx_audit_logs_entity ON audit_logs(entity_type, entity_id);
CREATE INDEX idx_source_pages_batch_id ON source_pages(batch_id);

-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================

ALTER TABLE ingestion_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE uploaded_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE source_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE extracted_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE question_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE question_enrichments ENABLE ROW LEVEL SECURITY;
ALTER TABLE concepts ENABLE ROW LEVEL SECURITY;
ALTER TABLE qa_issues ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_provider_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE exports ENABLE ROW LEVEL SECURITY;
ALTER TABLE import_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- UPDATED_AT TRIGGER
-- ============================================================

CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER set_updated_at BEFORE UPDATE ON ingestion_batches FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER set_updated_at BEFORE UPDATE ON uploaded_files FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER set_updated_at BEFORE UPDATE ON source_pages FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER set_updated_at BEFORE UPDATE ON extracted_questions FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER set_updated_at BEFORE UPDATE ON question_enrichments FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER set_updated_at BEFORE UPDATE ON concepts FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER set_updated_at BEFORE UPDATE ON qa_issues FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER set_updated_at BEFORE UPDATE ON exports FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER set_updated_at BEFORE UPDATE ON import_jobs FOR EACH ROW EXECUTE FUNCTION update_updated_at();
