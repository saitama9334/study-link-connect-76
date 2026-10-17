CREATE OR REPLACE FUNCTION public.can_see_profile(_target uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL AND (
    _target = auth.uid()
    OR EXISTS (SELECT 1 FROM public.profile_directory d WHERE d.id = _target AND d.buddy_listed)
    OR EXISTS (
      SELECT 1 FROM public.conversation_members a
      JOIN public.conversation_members b ON a.conversation_id = b.conversation_id
      WHERE a.user_id = auth.uid() AND b.user_id = _target)
    OR EXISTS (
      SELECT 1 FROM public.library_shares s
      WHERE (s.owner_id = auth.uid() AND s.recipient_id = _target)
         OR (s.recipient_id = auth.uid() AND s.owner_id = _target))
  );
$$;
REVOKE EXECUTE ON FUNCTION public.can_see_profile(uuid) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.can_see_profile(uuid) TO authenticated;

DROP POLICY IF EXISTS "Signed-in users can read the directory" ON public.profile_directory;
CREATE POLICY "Visible directory entries" ON public.profile_directory
  FOR SELECT TO authenticated USING (public.can_see_profile(id));