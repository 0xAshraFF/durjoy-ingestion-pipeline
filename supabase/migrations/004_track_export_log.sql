-- 004_track_export_log — allow batch-independent export rows (audit XR-1).
-- The new track-level export (/api/export/[track]) spans many batches, so an
-- `exports` row for it has no single batch_id. Relax the NOT NULL so the export
-- log can record track-wide exports too.

ALTER TABLE exports
  ALTER COLUMN batch_id DROP NOT NULL;

NOTIFY pgrst, 'reload schema';
