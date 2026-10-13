CREATE TABLE public.study_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  title text NOT NULL,
  goal text,
  deadline date,
  topics text[] NOT NULL DEFAULT '{}',
  source_progress jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.study_plans TO authenticated;
GRANT ALL ON public.study_plans TO service_role;
ALTER TABLE public.study_plans ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner manages study plans" ON public.study_plans FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE TRIGGER study_plans_updated BEFORE UPDATE ON public.study_plans FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.profile_directory
  ADD COLUMN buddy_listed boolean NOT NULL DEFAULT false,
  ADD COLUMN buddy_subjects text[] NOT NULL DEFAULT '{}',
  ADD COLUMN buddy_availability text[] NOT NULL DEFAULT '{}',
  ADD COLUMN buddy_time_zone text,
  ADD COLUMN buddy_note text;