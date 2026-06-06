-- Persist strict AI model selections per batch and OCR-detected paper/session labels.

ALTER TABLE ingestion_batches
  ADD COLUMN IF NOT EXISTS ai_model_config JSONB DEFAULT '{"layer1_extraction":{"provider":"gemini","model":"gemini-3-pro-preview"},"layer2_classification":{"provider":"deepseek","model":"deepseek-v4-pro"}}'::jsonb;

ALTER TABLE extracted_questions
  ADD COLUMN IF NOT EXISTS exam_session TEXT;

CREATE INDEX IF NOT EXISTS idx_extracted_questions_exam_session
  ON extracted_questions(batch_id, exam_session);

NOTIFY pgrst, 'reload schema';
