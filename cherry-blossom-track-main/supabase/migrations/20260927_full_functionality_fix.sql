-- ==============================================================================
-- Cherry Blossom TeamTrack - Full Functionality, Admin Management & Cleanup Migration
-- Migration: 20260927_full_functionality_fix.sql
-- Description: Complete schema fix, roles, profile sync trigger, attendance,
--              work sessions, RLS policies, and secure account deletion / admin RPCs.
-- ==============================================================================

-- 1. Create Enums if they do not exist
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'app_role') THEN
    CREATE TYPE public.app_role AS ENUM ('ADMIN', 'FRONTEND', 'BACKEND', 'AIML', 'UIUX');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'working_type') THEN
    CREATE TYPE public.working_type AS ENUM ('Office', 'Remote', 'Hybrid');
  END IF;
END $$;

-- 2. Departments Table
CREATE TABLE IF NOT EXISTS public.departments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.departments TO authenticated, anon;
GRANT ALL ON public.departments TO service_role;
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;

-- 3. User Roles Table (Source of truth for permissions)
CREATE TABLE IF NOT EXISTS public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  role public.app_role NOT NULL DEFAULT 'FRONTEND',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT user_roles_user_role_key UNIQUE (user_id, role)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_roles TO authenticated, anon;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- 4. Profiles Table
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE,
  full_name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  avatar_url TEXT,
  role public.app_role NOT NULL DEFAULT 'FRONTEND',
  department_id UUID REFERENCES public.departments(id) ON DELETE SET NULL,
  joining_date DATE NOT NULL DEFAULT CURRENT_DATE,
  working_type public.working_type NOT NULL DEFAULT 'Office',
  status TEXT NOT NULL DEFAULT 'Offline',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS profiles_lower_email_idx ON public.profiles (LOWER(TRIM(email)));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated, anon;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- 5. Attendance Table
CREATE TABLE IF NOT EXISTS public.attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  login_time TIMESTAMPTZ,
  logout_time TIMESTAMPTZ,
  working_type public.working_type NOT NULL DEFAULT 'Office',
  status TEXT NOT NULL DEFAULT 'Present',
  total_working_seconds INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT attendance_user_date_key UNIQUE (user_id, date)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.attendance TO authenticated, anon;
GRANT ALL ON public.attendance TO service_role;
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;

-- 6. Work Sessions Table
CREATE TABLE IF NOT EXISTS public.work_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  login_time TIMESTAMPTZ NOT NULL DEFAULT now(),
  logout_time TIMESTAMPTZ,
  working_type public.working_type NOT NULL DEFAULT 'Office',
  status TEXT NOT NULL DEFAULT 'Active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.work_sessions TO authenticated, anon;
GRANT ALL ON public.work_sessions TO service_role;
ALTER TABLE public.work_sessions ENABLE ROW LEVEL SECURITY;

-- 7. Helper Functions: Role & Admin Checks
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role
    UNION
    SELECT 1 FROM public.profiles WHERE user_id = _user_id AND role = _role
  );
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_role(auth.uid(), 'ADMIN'::public.app_role);
$$;

GRANT EXECUTE ON FUNCTION public.has_role(UUID, public.app_role) TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, anon, service_role;

-- 8. Trigger: Auto updated_at timestamp
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_set_updated_at ON public.profiles;
CREATE TRIGGER profiles_set_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 9. Trigger: New User Sync on Auth Signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _role public.app_role;
  _working_type public.working_type;
  _dept_id UUID;
  _full_name TEXT;
BEGIN
  -- Safe role extraction
  BEGIN
    _role := COALESCE(NEW.raw_user_meta_data->>'role', 'FRONTEND')::public.app_role;
  EXCEPTION WHEN others THEN
    _role := 'FRONTEND';
  END;

  -- Safe working type extraction
  BEGIN
    _working_type := COALESCE(NULLIF(NEW.raw_user_meta_data->>'working_type',''), 'Office')::public.working_type;
  EXCEPTION WHEN others THEN
    _working_type := 'Office';
  END;

  -- Full name
  _full_name := COALESCE(
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'name',
    split_part(NEW.email, '@', 1)
  );

  -- Department resolution if provided
  IF NEW.raw_user_meta_data->>'department' IS NOT NULL THEN
    SELECT id INTO _dept_id FROM public.departments
    WHERE name = (NEW.raw_user_meta_data->>'department')
    LIMIT 1;
  END IF;

  -- Upsert Profile
  INSERT INTO public.profiles (
    user_id,
    full_name,
    email,
    role,
    department_id,
    working_type,
    status
  )
  VALUES (
    NEW.id,
    _full_name,
    LOWER(TRIM(COALESCE(NEW.email, ''))),
    _role,
    _dept_id,
    _working_type,
    'Offline'
  )
  ON CONFLICT (user_id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    email = EXCLUDED.email,
    role = EXCLUDED.role,
    department_id = COALESCE(EXCLUDED.department_id, profiles.department_id),
    working_type = EXCLUDED.working_type,
    updated_at = now();

  -- Upsert User Role
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, _role)
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- 10. Secure Account Deletion Function
CREATE OR REPLACE FUNCTION public.delete_user_account(user_id_to_delete UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _caller UUID;
  _is_admin BOOLEAN;
  _admin_count INT;
  _target_is_admin BOOLEAN;
BEGIN
  _caller := auth.uid();
  _is_admin := public.is_admin();

  -- Authorization check: user must be deleting themselves OR caller must be admin
  IF _caller IS NULL OR (_caller <> user_id_to_delete AND NOT _is_admin) THEN
    RAISE EXCEPTION 'Unauthorized: You can only delete your own account.';
  END IF;

  -- Protect against deleting the last remaining admin
  SELECT public.has_role(user_id_to_delete, 'ADMIN'::public.app_role) INTO _target_is_admin;
  IF _target_is_admin THEN
    SELECT count(DISTINCT user_id) INTO _admin_count
    FROM public.user_roles
    WHERE role = 'ADMIN';

    IF _admin_count <= 1 THEN
      RAISE EXCEPTION 'Cannot delete the last administrator account. Promote another admin first.';
    END IF;
  END IF;

  -- 1. Delete user attendance records
  DELETE FROM public.attendance WHERE user_id = user_id_to_delete;

  -- 2. Delete user work sessions
  DELETE FROM public.work_sessions WHERE user_id = user_id_to_delete;

  -- 3. Delete user roles
  DELETE FROM public.user_roles WHERE user_id = user_id_to_delete;

  -- 4. Delete user profile
  DELETE FROM public.profiles WHERE user_id = user_id_to_delete;

  -- 5. Anonymize/Clean chat records where this user is sender or creator
  UPDATE public.chat_messages
  SET sender_name = 'Former Member', sender_avatar = NULL
  WHERE sender_id = user_id_to_delete::TEXT;

  -- 6. Delete auth user record
  DELETE FROM auth.users WHERE id = user_id_to_delete;

  RETURN jsonb_build_object('success', true, 'deleted_user_id', user_id_to_delete);
END;
$$;

GRANT EXECUTE ON FUNCTION public.delete_user_account(UUID) TO authenticated, service_role;

-- 11. Admin Manage Member Profile Function
CREATE OR REPLACE FUNCTION public.admin_update_member_profile(
  target_user_id UUID,
  p_full_name TEXT,
  p_role public.app_role,
  p_department_id UUID DEFAULT NULL,
  p_working_type public.working_type DEFAULT 'Office',
  p_status TEXT DEFAULT 'Offline'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Administrator privileges required.';
  END IF;

  -- Update profiles table
  UPDATE public.profiles
  SET
    full_name = p_full_name,
    role = p_role,
    department_id = p_department_id,
    working_type = p_working_type,
    status = p_status,
    updated_at = now()
  WHERE user_id = target_user_id;

  -- Sync user_roles table
  DELETE FROM public.user_roles WHERE user_id = target_user_id;
  INSERT INTO public.user_roles (user_id, role)
  VALUES (target_user_id, p_role)
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN jsonb_build_object('success', true, 'user_id', target_user_id);
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_update_member_profile(UUID, TEXT, public.app_role, UUID, public.working_type, TEXT) TO authenticated, service_role;

-- 12. Admin Remove Team Member Function (Deactivates membership, preserves attendance audit)
CREATE OR REPLACE FUNCTION public.admin_remove_team_member(target_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _caller UUID;
  _target_is_admin BOOLEAN;
  _admin_count INT;
BEGIN
  _caller := auth.uid();
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Administrator privileges required.';
  END IF;

  IF _caller = target_user_id THEN
    RAISE EXCEPTION 'You cannot remove your own administrator membership from this panel.';
  END IF;

  SELECT public.has_role(target_user_id, 'ADMIN'::public.app_role) INTO _target_is_admin;
  IF _target_is_admin THEN
    SELECT count(DISTINCT user_id) INTO _admin_count
    FROM public.user_roles
    WHERE role = 'ADMIN';

    IF _admin_count <= 1 THEN
      RAISE EXCEPTION 'Cannot remove the last administrator account.';
    END IF;
  END IF;

  -- Mark profile as Deactivated/Removed
  UPDATE public.profiles
  SET
    status = 'Deactivated',
    updated_at = now()
  WHERE user_id = target_user_id;

  -- Close any active work sessions
  UPDATE public.work_sessions
  SET logout_time = now(), status = 'Completed'
  WHERE user_id = target_user_id AND logout_time IS NULL;

  RETURN jsonb_build_object('success', true, 'user_id', target_user_id);
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_remove_team_member(UUID) TO authenticated, service_role;

-- 13. Comprehensive Row Level Security (RLS) Policies

-- Departments Policies
DROP POLICY IF EXISTS "departments readable by authenticated" ON public.departments;
CREATE POLICY "departments readable by authenticated" ON public.departments
  FOR SELECT TO authenticated, anon USING (true);

DROP POLICY IF EXISTS "admins manage departments" ON public.departments;
CREATE POLICY "admins manage departments" ON public.departments
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- User Roles Policies
DROP POLICY IF EXISTS "user_roles_select_policy" ON public.user_roles;
CREATE POLICY "user_roles_select_policy" ON public.user_roles
  FOR SELECT TO authenticated, anon USING (true);

DROP POLICY IF EXISTS "user_roles_admin_manage" ON public.user_roles;
CREATE POLICY "user_roles_admin_manage" ON public.user_roles
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Profiles Policies
-- All authenticated members can view profiles for team collaboration, chat, attendance, and admin management
DROP POLICY IF EXISTS "read own profile" ON public.profiles;
DROP POLICY IF EXISTS "profiles_select_policy" ON public.profiles;
CREATE POLICY "profiles_select_policy" ON public.profiles
  FOR SELECT TO authenticated, anon USING (true);

DROP POLICY IF EXISTS "insert own profile" ON public.profiles;
DROP POLICY IF EXISTS "profiles_insert_policy" ON public.profiles;
CREATE POLICY "profiles_insert_policy" ON public.profiles
  FOR INSERT TO authenticated, anon
  WITH CHECK (user_id = auth.uid() OR public.is_admin() OR auth.uid() IS NULL);

DROP POLICY IF EXISTS "update own profile" ON public.profiles;
DROP POLICY IF EXISTS "profiles_update_policy" ON public.profiles;
CREATE POLICY "profiles_update_policy" ON public.profiles
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid() OR public.is_admin())
  WITH CHECK (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "admins delete profiles" ON public.profiles;
DROP POLICY IF EXISTS "profiles_delete_policy" ON public.profiles;
CREATE POLICY "profiles_delete_policy" ON public.profiles
  FOR DELETE TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

-- Attendance Policies
-- Ordinary members read only their own; Admins read all attendance records
DROP POLICY IF EXISTS "read own attendance" ON public.attendance;
DROP POLICY IF EXISTS "attendance_select_policy" ON public.attendance;
CREATE POLICY "attendance_select_policy" ON public.attendance
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "insert own attendance" ON public.attendance;
DROP POLICY IF EXISTS "attendance_insert_policy" ON public.attendance;
CREATE POLICY "attendance_insert_policy" ON public.attendance
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "update own attendance" ON public.attendance;
DROP POLICY IF EXISTS "attendance_update_policy" ON public.attendance;
CREATE POLICY "attendance_update_policy" ON public.attendance
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid() OR public.is_admin())
  WITH CHECK (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "admins delete attendance" ON public.attendance;
DROP POLICY IF EXISTS "attendance_delete_policy" ON public.attendance;
CREATE POLICY "attendance_delete_policy" ON public.attendance
  FOR DELETE TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

-- Work Sessions Policies
DROP POLICY IF EXISTS "read own sessions" ON public.work_sessions;
DROP POLICY IF EXISTS "work_sessions_select_policy" ON public.work_sessions;
CREATE POLICY "work_sessions_select_policy" ON public.work_sessions
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "insert own sessions" ON public.work_sessions;
DROP POLICY IF EXISTS "work_sessions_insert_policy" ON public.work_sessions;
CREATE POLICY "work_sessions_insert_policy" ON public.work_sessions
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "update own sessions" ON public.work_sessions;
DROP POLICY IF EXISTS "work_sessions_update_policy" ON public.work_sessions;
CREATE POLICY "work_sessions_update_policy" ON public.work_sessions
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid() OR public.is_admin())
  WITH CHECK (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "work_sessions_delete_policy" ON public.work_sessions;
CREATE POLICY "work_sessions_delete_policy" ON public.work_sessions
  FOR DELETE TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

-- 14. Realtime Publication Setup
ALTER TABLE public.attendance REPLICA IDENTITY FULL;
ALTER TABLE public.work_sessions REPLICA IDENTITY FULL;
ALTER TABLE public.profiles REPLICA IDENTITY FULL;
ALTER TABLE public.user_roles REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.attendance;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.work_sessions;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.user_roles;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END $$;

-- 15. Default Departments Seed
INSERT INTO public.departments (name) VALUES
  ('Engineering'),
  ('Frontend Development'),
  ('Backend Services'),
  ('AI / ML Intelligence'),
  ('DevOps & Cloud'),
  ('UI / UX Design'),
  ('Management & Operations')
ON CONFLICT (name) DO NOTHING;

-- 16. Backfill Profiles & Roles for any existing auth.users without profiles
INSERT INTO public.profiles (user_id, full_name, email, role, working_type, status)
SELECT
  id,
  COALESCE(raw_user_meta_data->>'full_name', raw_user_meta_data->>'name', split_part(email, '@', 1)),
  COALESCE(email, ''),
  COALESCE(NULLIF(raw_user_meta_data->>'role', '')::public.app_role, 'FRONTEND'::public.app_role),
  COALESCE(NULLIF(raw_user_meta_data->>'working_type', '')::public.working_type, 'Office'::public.working_type),
  'Offline'
FROM auth.users
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO public.user_roles (user_id, role)
SELECT
  id,
  COALESCE(NULLIF(raw_user_meta_data->>'role', '')::public.app_role, 'FRONTEND'::public.app_role)
FROM auth.users
ON CONFLICT (user_id, role) DO NOTHING;

-- 17. Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
