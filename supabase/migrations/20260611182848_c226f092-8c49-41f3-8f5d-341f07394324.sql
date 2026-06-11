
CREATE TYPE public.library_item_type AS ENUM ('pdf', 'link');

CREATE TABLE public.library_folders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  color TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.library_folders TO authenticated;
GRANT ALL ON public.library_folders TO service_role;
ALTER TABLE public.library_folders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner reads folders" ON public.library_folders FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Owner inserts folders" ON public.library_folders FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Owner updates folders" ON public.library_folders FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Owner deletes folders" ON public.library_folders FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE TRIGGER library_folders_touch BEFORE UPDATE ON public.library_folders FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.library_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  folder_id UUID REFERENCES public.library_folders(id) ON DELETE SET NULL,
  type public.library_item_type NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  url TEXT,
  storage_path TEXT,
  file_size BIGINT,
  mime_type TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX library_items_user_idx ON public.library_items(user_id, folder_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.library_items TO authenticated;
GRANT ALL ON public.library_items TO service_role;
ALTER TABLE public.library_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner reads items" ON public.library_items FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Owner inserts items" ON public.library_items FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Owner updates items" ON public.library_items FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Owner deletes items" ON public.library_items FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE TRIGGER library_items_touch BEFORE UPDATE ON public.library_items FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Storage RLS for the private 'library' bucket (bucket created via tool)
CREATE POLICY "library read own" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'library' AND auth.uid()::text = (storage.foldername(name))[1]);
CREATE POLICY "library insert own" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'library' AND auth.uid()::text = (storage.foldername(name))[1]);
CREATE POLICY "library update own" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'library' AND auth.uid()::text = (storage.foldername(name))[1]);
CREATE POLICY "library delete own" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'library' AND auth.uid()::text = (storage.foldername(name))[1]);
