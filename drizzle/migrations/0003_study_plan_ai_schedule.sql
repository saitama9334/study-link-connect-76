ALTER TABLE public.study_plans ADD COLUMN IF NOT EXISTS ai_plan jsonb;
ALTER TABLE public.study_plans ADD COLUMN IF NOT EXISTS completed_tasks text[] NOT NULL DEFAULT '{}';