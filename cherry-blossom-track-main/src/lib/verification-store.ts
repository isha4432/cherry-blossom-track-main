/**
 * Cherry Bloom TeamTrack - Verification Code Store & Rate Limiter
 * Manages generation, cooldown timing, expiry, and verification validation.
 */

import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export interface VerificationRecord {
  email: string;
  code: string;
  fullName?: string;
  createdAt: number;
  expiresAt: number;
  resendAvailableAt: number;
  verified: boolean;
  attempts: number;
}

// In-memory cache to guarantee fast lookups and support environments without direct DB writes
const memoryStore = new Map<string, VerificationRecord>();

const COOLDOWN_SECONDS = 60;
const EXPIRY_MINUTES = 15;
const MAX_ATTEMPTS = 5;

/**
 * Generates a secure random 6-digit numeric verification code (100000 - 999999).
 */
export function generateVerificationCode(): string {
  // Use crypto for cryptographically secure random integers
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const array = new Uint32Array(1);
    crypto.getRandomValues(array);
    const code = 100000 + (array[0]! % 900000);
    return code.toString();
  }
  return Math.floor(100000 + Math.random() * 900000).toString();
}

/**
 * Checks if a cooldown is currently active for the given email.
 */
export function checkRateLimit(email: string): {
  allowed: boolean;
  cooldownRemaining: number;
} {
  const normalized = email.trim().toLowerCase();
  const existing = memoryStore.get(normalized);

  if (!existing) {
    return { allowed: true, cooldownRemaining: 0 };
  }

  const now = Date.now();
  if (now < existing.resendAvailableAt) {
    const remaining = Math.ceil((existing.resendAvailableAt - now) / 1000);
    return { allowed: false, cooldownRemaining: remaining };
  }

  return { allowed: true, cooldownRemaining: 0 };
}

/**
 * Stores a new verification code record.
 */
export async function createVerificationRecord(
  email: string,
  code: string,
  fullName?: string,
): Promise<VerificationRecord> {
  const normalized = email.trim().toLowerCase();
  const now = Date.now();

  const record: VerificationRecord = {
    email: normalized,
    code,
    fullName: fullName || "Team Member",
    createdAt: now,
    expiresAt: now + EXPIRY_MINUTES * 60 * 1000,
    resendAvailableAt: now + COOLDOWN_SECONDS * 1000,
    verified: false,
    attempts: 0,
  };

  memoryStore.set(normalized, record);

  // Best-effort persist to Supabase if credentials are present
  try {
    const supabaseUrl = process.env["SUPABASE_URL"] || process.env["VITE_SUPABASE_URL"];
    const supabaseKey =
      process.env["SUPABASE_SERVICE_ROLE_KEY"] ||
      process.env["SUPABASE_PUBLISHABLE_KEY"] ||
      process.env["VITE_SUPABASE_PUBLISHABLE_KEY"];

    if (supabaseUrl && supabaseKey) {
      const supabase = createClient<Database>(supabaseUrl, supabaseKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      await supabase.from("email_verification_codes" as any).insert({
        email: normalized,
        code,
        expires_at: new Date(record.expiresAt).toISOString(),
        resend_available_at: new Date(record.resendAvailableAt).toISOString(),
        verified: false,
        attempts: 0,
      } as any);
    }
  } catch (dbErr) {
    // Non-fatal if table doesn't exist yet, in-memory store handles it
    console.warn("[VerificationStore] Optional DB persistence note:", dbErr);
  }

  return record;
}

/**
 * Verifies a submitted code against the stored record.
 */
export async function verifyCode(
  email: string,
  submittedCode: string,
): Promise<{
  valid: boolean;
  message: string;
}> {
  const normalized = email.trim().toLowerCase();
  const cleanCode = submittedCode.trim();

  let record = memoryStore.get(normalized);

  // Fallback check in Supabase if not in memory
  if (!record) {
    try {
      const supabaseUrl = process.env["SUPABASE_URL"] || process.env["VITE_SUPABASE_URL"];
      const supabaseKey =
        process.env["SUPABASE_SERVICE_ROLE_KEY"] ||
        process.env["SUPABASE_PUBLISHABLE_KEY"] ||
        process.env["VITE_SUPABASE_PUBLISHABLE_KEY"];

      if (supabaseUrl && supabaseKey) {
        const supabase = createClient<Database>(supabaseUrl, supabaseKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        });

        const { data } = await supabase
          .from("email_verification_codes" as any)
          .select("*")
          .eq("email", normalized)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (data) {
          const row = data as any;
          record = {
            email: row.email,
            code: row.code,
            createdAt: new Date(row.created_at).getTime(),
            expiresAt: new Date(row.expires_at).getTime(),
            resendAvailableAt: new Date(row.resend_available_at).getTime(),
            verified: row.verified,
            attempts: row.attempts || 0,
          };
          memoryStore.set(normalized, record);
        }
      }
    } catch {}
  }

  if (!record) {
    return {
      valid: false,
      message: "No active verification code found for this email. Please request a new code.",
    };
  }

  if (record.verified) {
    return {
      valid: true,
      message: "This email address has already been verified. You can sign in now.",
    };
  }

  const now = Date.now();
  if (now > record.expiresAt) {
    return {
      valid: false,
      message: "This verification code has expired. Please request a new one.",
    };
  }

  if (record.attempts >= MAX_ATTEMPTS) {
    return {
      valid: false,
      message: "Too many incorrect attempts. Please request a new verification code.",
    };
  }

  record.attempts += 1;

  if (record.code !== cleanCode) {
    const remainingAttempts = MAX_ATTEMPTS - record.attempts;
    return {
      valid: false,
      message: `Invalid verification code. (${remainingAttempts} attempt${remainingAttempts === 1 ? "" : "s"} remaining)`,
    };
  }

  // Code matches!
  record.verified = true;
  memoryStore.set(normalized, record);

  // Update DB if possible
  try {
    const supabaseUrl = process.env["SUPABASE_URL"] || process.env["VITE_SUPABASE_URL"];
    const supabaseKey =
      process.env["SUPABASE_SERVICE_ROLE_KEY"] ||
      process.env["SUPABASE_PUBLISHABLE_KEY"] ||
      process.env["VITE_SUPABASE_PUBLISHABLE_KEY"];

    if (supabaseUrl && supabaseKey) {
      const supabase = createClient<Database>(supabaseUrl, supabaseKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      await supabase
        .from("email_verification_codes" as any)
        .update({ verified: true } as any)
        .eq("email", normalized)
        .eq("code", cleanCode);
    }
  } catch {}

  return {
    valid: true,
    message: "Email verified successfully!",
  };
}
