
-- Tags on items
ALTER TABLE public.library_items
  ADD COLUMN IF NOT EXISTS tags text[] NOT NULL DEFAULT '{}';

-- Shares table
CREATE TABLE IF NOT EXISTS public.library_shares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  recipient_id uuid NOT NULL,
  folder_id uuid REFERENCES public.library_folders(id) ON DELETE CASCADE,
  item_id uuid REFERENCES public.library_items(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((folder_id IS NOT NULL)::int + (item_id IS NOT NULL)::int = 1),
  UNIQUE (recipient_id, folder_id, item_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.library_shares TO authenticated;
GRANT ALL ON public.library_shares TO service_role;

ALTER TABLE public.library_shares ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner or recipient reads shares"
  ON public.library_shares FOR SELECT TO authenticated
  USING (auth.uid() = owner_id OR auth.uid() = recipient_id);

CREATE POLICY "Owner inserts shares"
  ON public.library_shares FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = owner_id);

CREATE POLICY "Owner deletes shares"
  ON public.library_shares FOR DELETE TO authenticated
  USING (auth.uid() = owner_id);

-- Allow recipients to read shared folders
CREATE POLICY "Recipients read shared folders"
  ON public.library_folders FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.library_shares s
    WHERE s.folder_id = library_folders.id AND s.recipient_id = auth.uid()
  ));

-- Allow recipients to read shared items (directly or via shared folder)
CREATE POLICY "Recipients read shared items"
  ON public.library_items FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.library_shares s
      WHERE s.item_id = library_items.id AND s.recipient_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.library_shares s
      WHERE s.folder_id = library_items.folder_id AND s.recipient_id = auth.uid()
    )
  );

-- Storage: allow recipients to read shared PDFs
CREATE POLICY "Recipients read shared library files"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'library' AND EXISTS (
      SELECT 1 FROM public.library_items it
      LEFT JOIN public.library_shares s
        ON s.item_id = it.id OR s.folder_id = it.folder_id
      WHERE it.storage_path = storage.objects.name
        AND s.recipient_id = auth.uid()
    )
  );
