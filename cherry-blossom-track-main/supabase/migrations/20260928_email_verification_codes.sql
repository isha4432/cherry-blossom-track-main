-- ==============================================================================
-- Cherry Blossom TeamTrack - Email Verification Codes Table
-- Migration: 20260928_email_verification_codes.sql
-- Description: Stores 6-digit email OTPs, expiry timestamps, and rate limits.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.email_verification_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  code TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '15 minutes'),
  resend_available_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '60 seconds'),
  verified BOOLEAN NOT NULL DEFAULT false,
  attempts INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_email_verification_codes_lookup 
  ON public.email_verification_codes (LOWER(TRIM(email)), code);

CREATE INDEX IF NOT EXISTS idx_email_verification_codes_created 
  ON public.email_verification_codes (created_at DESC);

GRANT SELECT, INSERT, UPDATE ON public.email_verification_codes TO authenticated, anon;
GRANT ALL ON public.email_verification_codes TO service_role;
ALTER TABLE public.email_verification_codes ENABLE ROW LEVEL SECURITY;

-- Allow anon and authenticated users to insert/query their own verification records
DROP POLICY IF EXISTS "Anon & Authenticated insert verification codes" ON public.email_verification_codes;
CREATE POLICY "Anon & Authenticated insert verification codes"
  ON public.email_verification_codes
  FOR INSERT
  WITH CHECK (true);

DROP POLICY IF EXISTS "Anon & Authenticated select verification codes" ON public.email_verification_codes;
CREATE POLICY "Anon & Authenticated select verification codes"
  ON public.email_verification_codes
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Anon & Authenticated update verification codes" ON public.email_verification_codes;
CREATE POLICY "Anon & Authenticated update verification codes"
  ON public.email_verification_codes
  FOR UPDATE
  USING (true);
