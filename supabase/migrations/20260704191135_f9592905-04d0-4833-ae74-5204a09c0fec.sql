
ALTER TYPE public.library_item_type ADD VALUE IF NOT EXISTS 'image';
ALTER TYPE public.library_item_type ADD VALUE IF NOT EXISTS 'audio';
ALTER TYPE public.library_item_type ADD VALUE IF NOT EXISTS 'video';
ALTER TYPE public.library_item_type ADD VALUE IF NOT EXISTS 'youtube';
ALTER TYPE public.library_item_type ADD VALUE IF NOT EXISTS 'website';
ALTER TYPE public.library_item_type ADD VALUE IF NOT EXISTS 'recording';

ALTER TABLE public.library_items ADD COLUMN IF NOT EXISTS duration_seconds integer;
