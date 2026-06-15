
CREATE POLICY "Users can read any avatar"
ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'avatars');

CREATE POLICY "Users can upload own avatar"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Users can update own avatar"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Users can delete own avatar"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END; $$ LANGUAGE plpgsql SET search_path = public;

CREATE TABLE public.ai_study_outputs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  item_id UUID REFERENCES public.library_items ON DELETE CASCADE,
  mode TEXT NOT NULL CHECK (mode IN ('study_guide','quiz','flashcards','notes','summary')),
  title TEXT,
  content JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_study_outputs TO authenticated;
GRANT ALL ON public.ai_study_outputs TO service_role;

ALTER TABLE public.ai_study_outputs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own AI outputs"
ON public.ai_study_outputs FOR ALL TO authenticated
USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE INDEX ai_study_outputs_user_item_idx ON public.ai_study_outputs(user_id, item_id, created_at DESC);

CREATE TRIGGER update_ai_study_outputs_updated_at
BEFORE UPDATE ON public.ai_study_outputs
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
