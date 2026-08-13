-- 1) Restrict full profile reads to the owner
DROP POLICY IF EXISTS "Authenticated users can view all profiles" ON public.profiles;
CREATE POLICY "Users can view their own profile"
ON public.profiles FOR SELECT TO authenticated
USING (auth.uid() = id);

-- Limited public directory (name + avatar only), readable by signed-in users
CREATE OR REPLACE VIEW public.public_profiles
WITH (security_invoker = false) AS
SELECT id, display_name, avatar_url
FROM public.profiles;

REVOKE ALL ON public.public_profiles FROM anon;
GRANT SELECT ON public.public_profiles TO authenticated;
GRANT SELECT ON public.public_profiles TO service_role;

-- 2) Conversation deletion by creator
CREATE POLICY "Creator deletes conversation"
ON public.conversations FOR DELETE TO authenticated
USING (created_by = auth.uid());

-- 3) Creator can remove members (self-removal still allowed)
DROP POLICY IF EXISTS "Self leaves conversation" ON public.conversation_members;
CREATE POLICY "Self leaves or creator removes member"
ON public.conversation_members FOR DELETE TO authenticated
USING (
  user_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.conversations c
    WHERE c.id = conversation_members.conversation_id
      AND c.created_by = auth.uid()
  )
);

-- 4) SECURITY DEFINER helpers: only answer for the signed-in user
CREATE OR REPLACE FUNCTION public.is_conversation_member(_conv uuid, _user uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT _user IS NOT NULL
     AND _user = auth.uid()
     AND EXISTS (
       SELECT 1 FROM public.conversation_members m
       WHERE m.conversation_id = _conv AND m.user_id = _user
     );
$$;

CREATE OR REPLACE FUNCTION public.can_view_item(_item uuid, _user uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT _user IS NOT NULL
     AND _user = auth.uid()
     AND (
       EXISTS (SELECT 1 FROM public.library_items i WHERE i.id = _item AND i.user_id = _user)
       OR EXISTS (
         SELECT 1 FROM public.library_shares s
         WHERE s.recipient_id = _user
           AND (
             s.item_id = _item
             OR s.folder_id = (SELECT i2.folder_id FROM public.library_items i2 WHERE i2.id = _item)
           )
       )
     );
$$;

CREATE OR REPLACE FUNCTION public.can_comment_item(_item uuid, _user uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT _user IS NOT NULL
     AND _user = auth.uid()
     AND (
       EXISTS (SELECT 1 FROM public.library_items i WHERE i.id = _item AND i.user_id = _user)
       OR EXISTS (
         SELECT 1 FROM public.library_shares s
         WHERE s.recipient_id = _user
           AND s.permission = 'comment'
           AND (
             s.item_id = _item
             OR s.folder_id = (SELECT i2.folder_id FROM public.library_items i2 WHERE i2.id = _item)
           )
       )
     );
$$;

REVOKE ALL ON FUNCTION public.is_conversation_member(uuid, uuid) FROM anon;
REVOKE ALL ON FUNCTION public.can_view_item(uuid, uuid) FROM anon;
REVOKE ALL ON FUNCTION public.can_comment_item(uuid, uuid) FROM anon;