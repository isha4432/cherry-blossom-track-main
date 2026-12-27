-- ==============================================================================
-- Cherry Blossom TeamTrack - Task Reports, Individual Reports & Inbox Tables
-- Migration: 20260928_task_reports_and_inbox.sql
-- Description: Creates individual_reports, task_reports, and incomplete_tasks tables.
-- ==============================================================================

-- 1. Individual Reports Table (Reports/Directives sent by Admin to specific team members)
CREATE TABLE IF NOT EXISTS public.individual_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_email TEXT NOT NULL,
  recipient_name TEXT NOT NULL,
  recipient_user_id UUID,
  sender_email TEXT,
  sender_name TEXT,
  sender_user_id UUID,
  title TEXT NOT NULL,
  feedback TEXT DEFAULT '',
  rating TEXT NOT NULL DEFAULT 'Meets Expectations',
  assigned_tasks TEXT DEFAULT '',
  date_sent DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_individual_reports_recipient 
  ON public.individual_reports (LOWER(TRIM(recipient_email)));

CREATE INDEX IF NOT EXISTS idx_individual_reports_recipient_uid 
  ON public.individual_reports (recipient_user_id);

CREATE INDEX IF NOT EXISTS idx_individual_reports_created 
  ON public.individual_reports (created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.individual_reports TO authenticated, anon;
GRANT ALL ON public.individual_reports TO service_role;
ALTER TABLE public.individual_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read individual_reports" ON public.individual_reports;
CREATE POLICY "Allow public read individual_reports" ON public.individual_reports FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow public insert individual_reports" ON public.individual_reports;
CREATE POLICY "Allow public insert individual_reports" ON public.individual_reports FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public update individual_reports" ON public.individual_reports;
CREATE POLICY "Allow public update individual_reports" ON public.individual_reports FOR UPDATE USING (true);

-- 2. Domain Task Reports Table (Completed tasks logs and summaries)
CREATE TABLE IF NOT EXISTS public.task_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  domain TEXT NOT NULL DEFAULT 'FRONTEND',
  submitted_by TEXT NOT NULL,
  user_role TEXT NOT NULL DEFAULT 'FRONTEND',
  user_id UUID,
  user_email TEXT,
  date_submitted DATE NOT NULL DEFAULT CURRENT_DATE,
  completed_tasks JSONB NOT NULL DEFAULT '[]'::jsonb,
  summary TEXT DEFAULT '',
  cause_for_no_progress TEXT,
  status TEXT NOT NULL DEFAULT 'Completed',
  attachment_name TEXT,
  attachment_data TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_task_reports_domain ON public.task_reports (domain);
CREATE INDEX IF NOT EXISTS idx_task_reports_user ON public.task_reports (user_id);
CREATE INDEX IF NOT EXISTS idx_task_reports_created ON public.task_reports (created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.task_reports TO authenticated, anon;
GRANT ALL ON public.task_reports TO service_role;
ALTER TABLE public.task_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read task_reports" ON public.task_reports;
CREATE POLICY "Allow public read task_reports" ON public.task_reports FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow public insert task_reports" ON public.task_reports;
CREATE POLICY "Allow public insert task_reports" ON public.task_reports FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public update task_reports" ON public.task_reports;
CREATE POLICY "Allow public update task_reports" ON public.task_reports FOR UPDATE USING (true);

-- 3. Incomplete Task Shares Table (Blockers and pending tasks shared by members with Admin)
CREATE TABLE IF NOT EXISTS public.incomplete_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id TEXT,
  sender_name TEXT NOT NULL,
  sender_email TEXT NOT NULL,
  sender_role TEXT NOT NULL DEFAULT 'MEMBER',
  task_title TEXT NOT NULL,
  reason_incomplete TEXT NOT NULL,
  estimated_completion TEXT DEFAULT 'Tomorrow',
  priority TEXT NOT NULL DEFAULT 'High',
  date_sent DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL DEFAULT 'Pending Admin Review',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_incomplete_tasks_sender ON public.incomplete_tasks (LOWER(TRIM(sender_email)));
CREATE INDEX IF NOT EXISTS idx_incomplete_tasks_status ON public.incomplete_tasks (status);
CREATE INDEX IF NOT EXISTS idx_incomplete_tasks_created ON public.incomplete_tasks (created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.incomplete_tasks TO authenticated, anon;
GRANT ALL ON public.incomplete_tasks TO service_role;
ALTER TABLE public.incomplete_tasks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read incomplete_tasks" ON public.incomplete_tasks;
CREATE POLICY "Allow public read incomplete_tasks" ON public.incomplete_tasks FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow public insert incomplete_tasks" ON public.incomplete_tasks;
CREATE POLICY "Allow public insert incomplete_tasks" ON public.incomplete_tasks FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public update incomplete_tasks" ON public.incomplete_tasks;
CREATE POLICY "Allow public update incomplete_tasks" ON public.incomplete_tasks FOR UPDATE USING (true);
