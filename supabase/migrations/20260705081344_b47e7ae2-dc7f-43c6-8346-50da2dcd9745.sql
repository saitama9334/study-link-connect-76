
CREATE TABLE public.library_ingestion_runs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  item_id UUID NOT NULL REFERENCES public.library_items(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status public.ingestion_status NOT NULL DEFAULT 'processing',
  extracted_text TEXT,
  char_count INTEGER,
  error TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX library_ingestion_runs_item_idx
  ON public.library_ingestion_runs(item_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.library_ingestion_runs TO authenticated;
GRANT ALL ON public.library_ingestion_runs TO service_role;

ALTER TABLE public.library_ingestion_runs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners manage their ingestion runs"
  ON public.library_ingestion_runs
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
