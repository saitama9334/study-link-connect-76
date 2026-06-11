
-- 1) Share permission
DO $$ BEGIN
  CREATE TYPE public.share_permission AS ENUM ('view', 'comment');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.library_shares
  ADD COLUMN IF NOT EXISTS permission public.share_permission NOT NULL DEFAULT 'view';

DROP POLICY IF EXISTS "Owner updates shares" ON public.library_shares;
CREATE POLICY "Owner updates shares"
  ON public.library_shares FOR UPDATE TO authenticated
  USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);

-- 2) PDF FTS — plain tsvector + trigger (immutability-safe)
ALTER TABLE public.library_items
  ADD COLUMN IF NOT EXISTS pdf_text text;

ALTER TABLE public.library_items
  ADD COLUMN IF NOT EXISTS search_tsv tsvector;

CREATE OR REPLACE FUNCTION public.library_items_tsv_refresh()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.search_tsv := to_tsvector('english',
    coalesce(NEW.title,'') || ' ' ||
    coalesce(NEW.description,'') || ' ' ||
    coalesce(NEW.pdf_text,'') || ' ' ||
    coalesce(array_to_string(NEW.tags,' '),'')
  );
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS library_items_tsv_trg ON public.library_items;
CREATE TRIGGER library_items_tsv_trg
  BEFORE INSERT OR UPDATE OF title, description, pdf_text, tags
  ON public.library_items
  FOR EACH ROW EXECUTE FUNCTION public.library_items_tsv_refresh();

UPDATE public.library_items SET title = title;

CREATE INDEX IF NOT EXISTS library_items_search_tsv_idx
  ON public.library_items USING GIN (search_tsv);

-- 3) Permission helpers
CREATE OR REPLACE FUNCTION public.can_view_item(_item uuid, _user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.library_items i WHERE i.id = _item AND (
      i.user_id = _user
      OR EXISTS (SELECT 1 FROM public.library_shares s WHERE s.item_id = i.id AND s.recipient_id = _user)
      OR EXISTS (SELECT 1 FROM public.library_shares s WHERE s.folder_id = i.folder_id AND s.recipient_id = _user)
    )
  );
$$;

CREATE OR REPLACE FUNCTION public.can_comment_item(_item uuid, _user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.library_items i WHERE i.id = _item AND (
      i.user_id = _user
      OR EXISTS (SELECT 1 FROM public.library_shares s WHERE s.item_id = i.id AND s.recipient_id = _user AND s.permission = 'comment')
      OR EXISTS (SELECT 1 FROM public.library_shares s WHERE s.folder_id = i.folder_id AND s.recipient_id = _user AND s.permission = 'comment')
    )
  );
$$;

-- 4) Item notes
CREATE TABLE IF NOT EXISTS public.item_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id uuid NOT NULL REFERENCES public.library_items(id) ON DELETE CASCADE,
  author_id uuid NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.item_notes TO authenticated;
GRANT ALL ON public.item_notes TO service_role;
ALTER TABLE public.item_notes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Notes readable by item viewers"
  ON public.item_notes FOR SELECT TO authenticated
  USING (public.can_view_item(item_id, auth.uid()));
CREATE POLICY "Notes insert by commenters"
  ON public.item_notes FOR INSERT TO authenticated
  WITH CHECK (author_id = auth.uid() AND public.can_comment_item(item_id, auth.uid()));
CREATE POLICY "Notes update by author"
  ON public.item_notes FOR UPDATE TO authenticated
  USING (author_id = auth.uid()) WITH CHECK (author_id = auth.uid());
CREATE POLICY "Notes delete by author or item owner"
  ON public.item_notes FOR DELETE TO authenticated
  USING (
    author_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.library_items i WHERE i.id = item_id AND i.user_id = auth.uid())
  );

DROP TRIGGER IF EXISTS item_notes_touch ON public.item_notes;
CREATE TRIGGER item_notes_touch BEFORE UPDATE ON public.item_notes
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE INDEX IF NOT EXISTS item_notes_item_idx ON public.item_notes(item_id, created_at DESC);

-- 5) Activity events
CREATE TABLE IF NOT EXISTS public.activity_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  type text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  item_id uuid REFERENCES public.library_items(id) ON DELETE SET NULL,
  folder_id uuid REFERENCES public.library_folders(id) ON DELETE SET NULL,
  recipient_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.activity_events TO authenticated;
GRANT ALL ON public.activity_events TO service_role;
ALTER TABLE public.activity_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Read activity for self or partners"
  ON public.activity_events FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR recipient_id = auth.uid());
CREATE POLICY "Insert own activity"
  ON public.activity_events FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE INDEX IF NOT EXISTS activity_events_user_created_idx
  ON public.activity_events(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS activity_events_recipient_created_idx
  ON public.activity_events(recipient_id, created_at DESC);

-- 6) Conversations + messaging
DO $$ BEGIN
  CREATE TYPE public.conversation_kind AS ENUM ('dm', 'folder');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind public.conversation_kind NOT NULL,
  folder_id uuid REFERENCES public.library_folders(id) ON DELETE CASCADE,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS conversations_folder_unique
  ON public.conversations(folder_id) WHERE folder_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.conversation_members (
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  last_read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (conversation_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS messages_conv_idx
  ON public.messages(conversation_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.conversations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.conversation_members TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.messages TO authenticated;
GRANT ALL ON public.conversations, public.conversation_members, public.messages TO service_role;

CREATE OR REPLACE FUNCTION public.is_conversation_member(_conv uuid, _user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.conversation_members cm
    WHERE cm.conversation_id = _conv AND cm.user_id = _user
  ) OR EXISTS (
    SELECT 1
    FROM public.conversations c
    LEFT JOIN public.library_folders f ON f.id = c.folder_id
    WHERE c.id = _conv
      AND c.kind = 'folder'
      AND (
        f.user_id = _user
        OR EXISTS (SELECT 1 FROM public.library_shares s WHERE s.folder_id = c.folder_id AND s.recipient_id = _user)
      )
  );
$$;

ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read conversations"
  ON public.conversations FOR SELECT TO authenticated
  USING (public.is_conversation_member(id, auth.uid()));
CREATE POLICY "Authenticated creates conversation"
  ON public.conversations FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid());
CREATE POLICY "Creator updates conversation"
  ON public.conversations FOR UPDATE TO authenticated
  USING (created_by = auth.uid()) WITH CHECK (created_by = auth.uid());

ALTER TABLE public.conversation_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Self or co-members read membership"
  ON public.conversation_members FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_conversation_member(conversation_id, auth.uid()));
CREATE POLICY "Self or creator adds member"
  ON public.conversation_members FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.conversations c WHERE c.id = conversation_id AND c.created_by = auth.uid())
  );
CREATE POLICY "Self updates own membership"
  ON public.conversation_members FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "Self leaves conversation"
  ON public.conversation_members FOR DELETE TO authenticated
  USING (user_id = auth.uid());

ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read messages"
  ON public.messages FOR SELECT TO authenticated
  USING (public.is_conversation_member(conversation_id, auth.uid()));
CREATE POLICY "Members send messages"
  ON public.messages FOR INSERT TO authenticated
  WITH CHECK (sender_id = auth.uid() AND public.is_conversation_member(conversation_id, auth.uid()));
CREATE POLICY "Sender deletes message"
  ON public.messages FOR DELETE TO authenticated
  USING (sender_id = auth.uid());

CREATE OR REPLACE FUNCTION public.touch_conversation_on_message()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  UPDATE public.conversations SET updated_at = now() WHERE id = NEW.conversation_id;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS messages_touch_conv ON public.messages;
CREATE TRIGGER messages_touch_conv AFTER INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.touch_conversation_on_message();

-- 7) Realtime
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.messages; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.activity_events; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.item_notes; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.conversations; EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.messages REPLICA IDENTITY FULL;
ALTER TABLE public.item_notes REPLICA IDENTITY FULL;
ALTER TABLE public.activity_events REPLICA IDENTITY FULL;
