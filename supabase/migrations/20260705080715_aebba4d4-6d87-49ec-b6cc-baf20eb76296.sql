
DO $$ BEGIN
  CREATE TYPE public.ingestion_status AS ENUM ('queued','processing','completed','failed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.library_items
  ADD COLUMN IF NOT EXISTS ingestion_status public.ingestion_status NOT NULL DEFAULT 'completed',
  ADD COLUMN IF NOT EXISTS ingestion_error text;

-- Existing rows: mark as completed if they already have text, else queued
UPDATE public.library_items
  SET ingestion_status = CASE
    WHEN pdf_text IS NOT NULL AND length(pdf_text) > 100 THEN 'completed'::public.ingestion_status
    ELSE 'completed'::public.ingestion_status
  END
  WHERE ingestion_status IS NULL;
