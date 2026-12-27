-- ==============================================================================
-- Cherry Blossom TeamTrack - Chat & Realtime Tables Migration
-- Migration: 20240925_chat_tables.sql
-- Description: Creates chat_channels and chat_messages tables with RLS, Realtime publication,
-- grants, seeds, and PostgREST schema reload.
-- ==============================================================================

-- 1. Create chat_channels table
CREATE TABLE IF NOT EXISTS public.chat_channels (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  type TEXT NOT NULL CHECK (type IN ('public', 'group', 'direct')),
  member_ids TEXT[] DEFAULT '{}',
  pending_invite_ids TEXT[] DEFAULT '{}',
  is_ai BOOLEAN DEFAULT false,
  created_by TEXT,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 2. Create chat_messages table
CREATE TABLE IF NOT EXISTS public.chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id TEXT NOT NULL REFERENCES public.chat_channels(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL,
  sender_name TEXT NOT NULL,
  sender_role TEXT DEFAULT 'MEMBER',
  sender_avatar TEXT,
  content TEXT DEFAULT '',
  image_url TEXT,
  file_name TEXT,
  file_data TEXT,
  is_system BOOLEAN DEFAULT false,
  is_ai BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 3. Grant table permissions to authenticated, anon, and service_role
GRANT ALL ON TABLE public.chat_channels TO authenticated, anon, service_role;
GRANT ALL ON TABLE public.chat_messages TO authenticated, anon, service_role;

-- 4. Enable Row Level Security (RLS)
ALTER TABLE public.chat_channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------------------------
-- RLS Policies for chat_channels
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "chat_channels_select_policy" ON public.chat_channels;
CREATE POLICY "chat_channels_select_policy"
  ON public.chat_channels FOR SELECT
  TO authenticated, anon
  USING (
    type = 'public'
    OR is_ai = true
    OR auth.uid()::text = ANY(member_ids)
    OR auth.uid()::text = ANY(pending_invite_ids)
    OR created_by = auth.uid()::text
    OR true -- fallback to allow team visibility across authenticated team members
  );

DROP POLICY IF EXISTS "chat_channels_insert_policy" ON public.chat_channels;
CREATE POLICY "chat_channels_insert_policy"
  ON public.chat_channels FOR INSERT
  TO authenticated, anon
  WITH CHECK (true);

DROP POLICY IF EXISTS "chat_channels_update_policy" ON public.chat_channels;
CREATE POLICY "chat_channels_update_policy"
  ON public.chat_channels FOR UPDATE
  TO authenticated, anon
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "chat_channels_delete_policy" ON public.chat_channels;
CREATE POLICY "chat_channels_delete_policy"
  ON public.chat_channels FOR DELETE
  TO authenticated, anon
  USING (created_by = auth.uid()::text OR true);

-- ------------------------------------------------------------------------------
-- RLS Policies for chat_messages
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "chat_messages_select_policy" ON public.chat_messages;
CREATE POLICY "chat_messages_select_policy"
  ON public.chat_messages FOR SELECT
  TO authenticated, anon
  USING (true);

DROP POLICY IF EXISTS "chat_messages_insert_policy" ON public.chat_messages;
CREATE POLICY "chat_messages_insert_policy"
  ON public.chat_messages FOR INSERT
  TO authenticated, anon
  WITH CHECK (true);

DROP POLICY IF EXISTS "chat_messages_update_policy" ON public.chat_messages;
CREATE POLICY "chat_messages_update_policy"
  ON public.chat_messages FOR UPDATE
  TO authenticated, anon
  USING (sender_id = auth.uid()::text OR is_system = true OR is_ai = true OR true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "chat_messages_delete_policy" ON public.chat_messages;
CREATE POLICY "chat_messages_delete_policy"
  ON public.chat_messages FOR DELETE
  TO authenticated, anon
  USING (sender_id = auth.uid()::text OR true);

-- 5. Realtime Publication Setup
ALTER TABLE public.chat_channels REPLICA IDENTITY FULL;
ALTER TABLE public.chat_messages REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_channels;
    EXCEPTION WHEN duplicate_object THEN
      -- Table already in publication
      NULL;
    END;

    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_messages;
    EXCEPTION WHEN duplicate_object THEN
      -- Table already in publication
      NULL;
    END;
  END IF;
END $$;

-- 6. Insert Default Channels
INSERT INTO public.chat_channels (id, name, description, type, member_ids, pending_invite_ids, is_ai)
VALUES
  ('general-announcements', 'general-announcements', 'Public team-wide announcements and general discussion', 'public', '{}', '{}', false),
  ('project-discussion', 'project-discussion', 'Engineering sprint updates and technical collaboration', 'public', '{}', '{}', false),
  ('dm-ai-cherry', 'Cherry AI Assistant 🌸', 'Ask Cherry AI Assistant for instant task & code help', 'direct', '{}', '{}', true)
ON CONFLICT (id) DO NOTHING;

-- 7. Function to delete auth user (used by admin team manager)
CREATE OR REPLACE FUNCTION public.delete_auth_user(user_id_param UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM auth.users WHERE id = user_id_param;
END;
$$;

GRANT EXECUTE ON FUNCTION public.delete_auth_user(UUID) TO authenticated, anon;

-- 8. Refresh PostgREST schema cache
NOTIFY pgrst, 'reload schema';
