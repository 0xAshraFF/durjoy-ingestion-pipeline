-- 003_batch_set_id — give each batch a stable, human-meaningful set identifier
-- (audit PL-1). Previously extract-layer1 derived set_id/question_id from the first
-- hex block of the batch UUID (`batchId.split('-')[0]`), producing meaningless,
-- non-portable IDs like `a1b2c3d4_..._q001` instead of the canonical
-- `med_2023_24_set01_q001` (CLAUDE.md schema). The operator now supplies set_id at
-- batch creation; extraction builds question_id as `${set_id}_q{NNN}` from it.

ALTER TABLE ingestion_batches
  ADD COLUMN IF NOT EXISTS set_id TEXT;

NOTIFY pgrst, 'reload schema';
