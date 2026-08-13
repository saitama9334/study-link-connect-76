DROP VIEW IF EXISTS public.public_profiles;

CREATE TABLE public.profile_directory (
  id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  display_name text,
  avatar_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.profile_directory TO authenticated;
GRANT ALL ON public.profile_directory TO service_role;

ALTER TABLE public.profile_directory ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Signed-in users can read the directory"
ON public.profile_directory FOR SELECT TO authenticated USING (true);

CREATE POLICY "Users manage their own directory entry"
ON public.profile_directory FOR ALL TO authenticated
USING (id = auth.uid()) WITH CHECK (id = auth.uid());

CREATE OR REPLACE FUNCTION public.sync_profile_directory()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profile_directory (id, display_name, avatar_url, updated_at)
  VALUES (NEW.id, NEW.display_name, NEW.avatar_url, now())
  ON CONFLICT (id) DO UPDATE
    SET display_name = EXCLUDED.display_name,
        avatar_url = EXCLUDED.avatar_url,
        updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER sync_profile_directory_ins
AFTER INSERT ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.sync_profile_directory();

CREATE TRIGGER sync_profile_directory_upd
AFTER UPDATE OF display_name, avatar_url ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.sync_profile_directory();

INSERT INTO public.profile_directory (id, display_name, avatar_url)
SELECT id, display_name, avatar_url FROM public.profiles
ON CONFLICT (id) DO NOTHING;