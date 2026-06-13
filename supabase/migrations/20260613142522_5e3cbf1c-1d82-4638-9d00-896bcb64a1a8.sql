
-- Visibility controls on user_preferences
ALTER TABLE public.user_preferences
  ADD COLUMN IF NOT EXISTS share_milestones boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS share_streak boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS share_weekly_hours boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS share_total_hours boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS share_goals boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS share_session_details boolean NOT NULL DEFAULT false;

-- Scheduled study sessions (calendar) with reminders + time zone
CREATE TABLE IF NOT EXISTS public.scheduled_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  subject text,
  goal_id uuid REFERENCES public.study_goals(id) ON DELETE SET NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  time_zone text NOT NULL DEFAULT 'UTC',
  reminder_minutes integer,
  reminder_sent_at timestamptz,
  notes text,
  status text NOT NULL DEFAULT 'scheduled',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.scheduled_sessions TO authenticated;
GRANT ALL ON public.scheduled_sessions TO service_role;

ALTER TABLE public.scheduled_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own scheduled sessions"
  ON public.scheduled_sessions FOR ALL
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS scheduled_sessions_user_starts_idx
  ON public.scheduled_sessions(user_id, starts_at);

CREATE TRIGGER scheduled_sessions_touch
  BEFORE UPDATE ON public.scheduled_sessions
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
