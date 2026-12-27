import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  KeyRound,
  Loader2,
  LogIn,
  MailCheck,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { toast } from "sonner";

import { CherryLogo } from "@/components/CherryLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import type { Enums } from "@/integrations/supabase/types";
import { WORKING_TYPES, type WorkingType } from "@/lib/attendance";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Sign in — Cherry Bloom TeamTrack" },
      {
        name: "description",
        content:
          "Sign in to Cherry Bloom TeamTrack to check in, track working hours and manage your team in real time.",
      },
      { property: "og:title", content: "Sign in — Cherry Bloom TeamTrack" },
      {
        property: "og:description",
        content: "Real-time team attendance and work management for growing teams.",
      },
    ],
  }),
  component: LoginPage,
});

const ROLES: Enums<"app_role">[] = ["ADMIN", "FRONTEND", "BACKEND", "AIML", "UIUX"];

const DEFAULT_DEPARTMENTS = [
  { id: "dept-fe", name: "Frontend Development" },
  { id: "dept-be", name: "Backend Services" },
  { id: "dept-aiml", name: "AI/ML Intelligence" },
  { id: "dept-devops", name: "DevOps Engineering" },
  { id: "dept-uiux", name: "UI/UX Design" },
  { id: "dept-admin", name: "Management & Operations" },
];

function getCooldownRemaining(emailKey: string): number {
  if (typeof window === "undefined" || !emailKey) return 0;
  try {
    const raw = localStorage.getItem(`teamtrack_resend_cooldown_${emailKey}`);
    if (!raw) return 0;
    const expiresAt = parseInt(raw, 10);
    if (isNaN(expiresAt)) return 0;
    const remaining = Math.ceil((expiresAt - Date.now()) / 1000);
    return remaining > 0 ? remaining : 0;
  } catch {
    return 0;
  }
}

function setCooldownForEmail(emailKey: string, seconds: number = 60) {
  if (typeof window === "undefined" || !emailKey) return;
  try {
    const expiresAt = Date.now() + seconds * 1000;
    localStorage.setItem(`teamtrack_resend_cooldown_${emailKey}`, expiresAt.toString());
  } catch {}
}

function LoginPage() {
  const navigate = useNavigate();
  const { session, profile, loading } = useAuth();
  const [mode, setMode] = useState<"signin" | "signup" | "forgot" | "verify">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<Enums<"app_role">>("FRONTEND");
  const [workingType, setWorkingType] = useState<WorkingType>("Office");
  const [departmentId, setDepartmentId] = useState<string>("dept-fe");
  const [busy, setBusy] = useState(false);

  // Email verification & Resend state
  const [otpToken, setOtpToken] = useState("");
  const [resending, setResending] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  const normalizedEmail = useMemo(() => email.trim().toLowerCase(), [email]);

  const { data: dbDepartments = [] } = useQuery({
    queryKey: ["departments"],
    queryFn: async () => {
      const { data, error } = await supabase.from("departments").select("*").order("name");
      if (error) return [];
      return data ?? [];
    },
  });

  const departments = dbDepartments.length > 0 ? dbDepartments : DEFAULT_DEPARTMENTS;

  // Check URL hash/params for auth errors or verification tokens on load
  useEffect(() => {
    if (typeof window === "undefined") return;

    // Check hash for error from Supabase auth callback
    const hash = window.location.hash;
    if (hash && (hash.includes("error=") || hash.includes("error_description="))) {
      const params = new URLSearchParams(hash.replace(/^#/, ""));
      const errorDesc =
        params.get("error_description") ||
        params.get("error") ||
        "The verification link is invalid or has expired.";

      // Replace URL state cleanly to remove hash
      window.history.replaceState(null, "", window.location.pathname);

      toast.error(decodeURIComponent(errorDesc.replace(/\+/g, " ")));
      setMode("verify");
    }
  }, []);

  // Update cooldown timer whenever email or mode changes
  useEffect(() => {
    if (!normalizedEmail) {
      setCooldown(0);
      return;
    }
    const remaining = getCooldownRemaining(normalizedEmail);
    setCooldown(remaining);
  }, [normalizedEmail, mode]);

  // Live countdown ticker
  useEffect(() => {
    if (cooldown <= 0) return;
    const interval = setInterval(() => {
      setCooldown((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [cooldown]);

  // Navigate when authenticated
  useEffect(() => {
    if (!loading && session) {
      void navigate({ to: profile?.role === "ADMIN" ? "/admin" : "/dashboard", replace: true });
    }
  }, [loading, session, profile?.role, navigate]);

  async function handleResendVerification() {
    if (!normalizedEmail) {
      toast.error("Please enter your email address first.");
      return;
    }
    if (cooldown > 0) {
      toast.warning(`Please wait ${cooldown} seconds before requesting another email.`);
      return;
    }
    if (resending || busy) return;

    setResending(true);
    try {
      // 1. Call custom backend email verification endpoint
      const res = await fetch("/api/send-verification-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: normalizedEmail, fullName: fullName.trim() }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || data.success === false) {
        if (res.status === 429 && data.cooldownRemaining) {
          setCooldownForEmail(normalizedEmail, data.cooldownRemaining);
          setCooldown(data.cooldownRemaining);
          toast.warning(`Please wait ${data.cooldownRemaining} seconds before requesting another email.`);
          return;
        }
        throw new Error(data.message || "Failed to resend verification email.");
      }

      // 2. Also trigger Supabase Auth resend in background (best-effort)
      try {
        await supabase.auth.resend({
          type: "signup",
          email: normalizedEmail,
          options: {
            emailRedirectTo: `${window.location.origin}/`,
          },
        });
      } catch {}

      setCooldownForEmail(normalizedEmail, 60);
      setCooldown(60);
      toast.success("Verification code resent! Please check your inbox and Spam folder.");
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to resend verification email.";
      toast.error(message);
    } finally {
      setResending(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    const token = otpToken.trim();
    if (!normalizedEmail) {
      toast.error("Please enter your email address.");
      return;
    }
    if (!token) {
      toast.error("Please enter the 6-digit verification code.");
      return;
    }
    if (verifyingOtp || busy) return;

    setVerifyingOtp(true);
    try {
      // 1. Call backend verify-otp endpoint
      const res = await fetch("/api/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: normalizedEmail, code: token }),
      });
      const data = await res.json().catch(() => ({}));

      // 2. Also try Supabase verifyOtp
      let supabaseVerified = false;
      try {
        const sbRes = await supabase.auth.verifyOtp({
          email: normalizedEmail,
          token,
          type: "signup",
        });
        if (sbRes.data?.session) {
          supabaseVerified = true;
        }
      } catch {}

      if (!res.ok && !supabaseVerified) {
        throw new Error(data?.message || "Invalid or expired verification code.");
      }

      toast.success("Email verified successfully! Welcome to Cherry Bloom TeamTrack.");
      setMode("signin");
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Invalid or expired verification code.";
      toast.error(message);
    } finally {
      setVerifyingOtp(false);
    }
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;

    const cleanFullName = fullName.trim();

    if (!normalizedEmail) {
      toast.error("Please enter a valid email address.");
      return;
    }

    setBusy(true);
    try {
      if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) {
          if (
            error.status === 429 ||
            error.message?.toLowerCase().includes("rate limit") ||
            error.message?.toLowerCase().includes("security purposes")
          ) {
            setCooldownForEmail(normalizedEmail, 60);
            setCooldown(60);
            toast.warning("Password reset rate limit reached. Please wait 60 seconds.");
            return;
          }
          throw error;
        }
        setCooldownForEmail(normalizedEmail, 60);
        setCooldown(60);
        toast.success("Reset link sent! Check your inbox and Spam folder.");
        setMode("signin");
      } else if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });

        if (error) {
          // Check if email is unconfirmed
          if (
            error.message?.toLowerCase().includes("email not confirmed") ||
            error.message?.toLowerCase().includes("not confirmed")
          ) {
            toast.warning("Your email is not verified yet. We have opened the verification screen for you.");
            // Also trigger OTP dispatch so user receives the code
            try {
              void fetch("/api/send-verification-otp", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email: normalizedEmail, fullName: cleanFullName }),
              });
            } catch {}
            setMode("verify");
            return;
          }
          throw error;
        }

        toast.success("Welcome back");
      } else {
        // Sign up mode
        const { data, error } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/`,
            data: {
              full_name: cleanFullName,
              role,
              working_type: workingType,
              department: departments.find((d) => d.id === departmentId)?.name ?? null,
            },
          },
        });

        if (error) {
          // Handle rate limit error
          if (
            error.status === 429 ||
            error.message?.toLowerCase().includes("rate limit") ||
            error.message?.toLowerCase().includes("security purposes")
          ) {
            setCooldownForEmail(normalizedEmail, 60);
            setCooldown(60);
            toast.warning("Signup rate limit reached. If you already signed up, please verify your email below.");
            setMode("verify");
            return;
          }
          throw error;
        }

        // If user already exists in auth.users, identities array is empty
        if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          toast.info("An account with this email already exists. If you haven't verified it yet, you can enter your code or resend below.");
          setMode("verify");
          return;
        }

        if (data.user) {
          try {
            await supabase.from("profiles").upsert(
              {
                user_id: data.user.id,
                email: normalizedEmail,
                full_name: cleanFullName,
                role,
                working_type: workingType,
                department_id: departmentId || null,
                status: "Offline",
              },
              { onConflict: "user_id" },
            );
            await supabase.from("user_roles").upsert(
              {
                user_id: data.user.id,
                role,
              },
              { onConflict: "user_id, role" },
            );
          } catch (syncErr) {
            console.warn("Profile sync on signup:", syncErr);
          }
        }

        // Check if email confirmation is required (no session returned)
        if (!data.session) {
          // Send verification OTP code via backend
          try {
            await fetch("/api/send-verification-otp", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ email: normalizedEmail, fullName: cleanFullName }),
            });
          } catch (otpErr) {
            console.warn("Failed to dispatch initial OTP:", otpErr);
          }

          setCooldownForEmail(normalizedEmail, 60);
          setCooldown(60);
          toast.success("Account created! Please check your email for the verification code.");
          setMode("verify");
        } else {
          toast.success("Account created and signed in!");
        }
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-card)] md:grid-cols-2">
        <div className="hidden flex-col justify-between bg-primary p-8 text-primary-foreground md:flex">
          <CherryLogo showText={false} size="lg" className="opacity-95" />
          <div>
            <h2 className="text-2xl font-extrabold leading-tight">Cherry Bloom TeamTrack</h2>
            <p className="mt-3 text-sm leading-relaxed opacity-90">
              Check in, track real working hours and see who is online across the team — updated
              live, straight from your team's own records.
            </p>
          </div>
          <ul className="space-y-2 text-sm opacity-90">
            <li>• Real check-in and check-out timestamps</li>
            <li>• Office, Remote and Hybrid working types</li>
            <li>• Live admin view of the whole team</li>
          </ul>
        </div>

        <div className="p-8">
          <CherryLogo className="md:hidden" />

          {mode === "verify" ? (
            <div>
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <MailCheck className="h-6 w-6" />
              </div>
              <h1 className="mt-4 text-2xl font-bold tracking-tight">Verify your email</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                We sent a 6-digit verification code to:
              </p>
              <div className="mt-2 rounded-lg bg-muted/60 p-3 text-sm font-semibold text-foreground break-all border border-border/70">
                {email || "your email address"}
              </div>

              {/* Tips for Gmail users */}
              <div className="mt-4 rounded-xl border border-amber-200/70 bg-amber-50/70 p-3 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                <div className="flex items-start gap-2">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-semibold">Gmail delivery tips:</p>
                    <ul className="list-disc pl-3.5 space-y-0.5">
                      <li>Check your <strong>Spam</strong> and <strong>Promotions</strong> folders if it does not appear in Primary inbox.</li>
                      <li>Enter the 6-digit code below to activate your account instantly.</li>
                    </ul>
                  </div>
                </div>
              </div>

              {/* Direct OTP Code Entry Form */}
              <form className="mt-5 space-y-3" onSubmit={handleVerifyOtp}>
                <div className="space-y-1.5">
                  <Label htmlFor="otpToken" className="text-xs font-semibold">
                    Enter 6-digit verification code:
                  </Label>
                  <div className="flex gap-2">
                    <Input
                      id="otpToken"
                      value={otpToken}
                      onChange={(e) => setOtpToken(e.target.value)}
                      placeholder="123456"
                      maxLength={8}
                      className="text-center font-mono text-lg tracking-widest font-bold"
                      required
                    />
                    <Button
                      type="submit"
                      disabled={verifyingOtp || !otpToken.trim()}
                      className="shrink-0"
                    >
                      {verifyingOtp ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4" />
                      )}
                      Verify Code
                    </Button>
                  </div>
                </div>
              </form>

              {/* Resend Action with Cooldown */}
              <div className="mt-6 space-y-3 border-t border-border/80 pt-5">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Didn't receive the email?</span>
                  {cooldown > 0 ? (
                    <span className="flex items-center gap-1 font-medium text-amber-600 dark:text-amber-400">
                      <Clock className="h-3.5 w-3.5" />
                      Cooldown: {cooldown}s
                    </span>
                  ) : null}
                </div>

                <Button
                  type="button"
                  variant="outline"
                  onClick={handleResendVerification}
                  disabled={resending || cooldown > 0 || busy}
                  className="w-full justify-center gap-2"
                >
                  {resending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <RefreshCw className="h-4 w-4" />
                  )}
                  {cooldown > 0
                    ? `Resend verification code (${cooldown}s)`
                    : "Resend verification code"}
                </Button>
              </div>

              <div className="mt-6 flex items-center justify-between border-t border-border/80 pt-4 text-xs">
                <button
                  type="button"
                  onClick={() => setMode("signup")}
                  className="inline-flex items-center gap-1 font-medium text-muted-foreground hover:text-foreground"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Change email
                </button>
                <button
                  type="button"
                  onClick={() => setMode("signin")}
                  className="font-semibold text-primary hover:underline"
                >
                  Back to Sign in
                </button>
              </div>
            </div>
          ) : (
            <>
              <h1 className="mt-6 text-2xl font-bold tracking-tight md:mt-0">
                {mode === "signin"
                  ? "Sign in"
                  : mode === "forgot"
                    ? "Reset your password"
                    : "Create your account"}
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {mode === "signin"
                  ? "Use your work email to continue."
                  : mode === "forgot"
                    ? "Enter your email and we'll send you a reset link."
                    : "Set up your team profile in a few seconds."}
              </p>

              <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
                {mode === "signup" ? (
                  <div className="space-y-2">
                    <Label htmlFor="fullName">Full name</Label>
                    <Input
                      id="fullName"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Ada Lovelace"
                      required
                    />
                  </div>
                ) : null}

                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    required
                  />
                </div>

                {mode !== "forgot" ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="password">Password</Label>
                      {mode === "signin" ? (
                        <button
                          type="button"
                          className="text-xs font-semibold text-primary hover:underline"
                          onClick={() => setMode("forgot")}
                        >
                          Forgot password?
                        </button>
                      ) : null}
                    </div>
                    <Input
                      id="password"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      minLength={6}
                      required
                    />
                  </div>
                ) : null}

                {mode === "signup" ? (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label>Role</Label>
                      <Select value={role} onValueChange={(v) => setRole(v as Enums<"app_role">)}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {ROLES.map((r) => (
                            <SelectItem key={r} value={r}>
                              {r}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Working type</Label>
                      <Select
                        value={workingType}
                        onValueChange={(v) => setWorkingType(v as WorkingType)}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {WORKING_TYPES.map((w) => (
                            <SelectItem key={w} value={w}>
                              {w}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2 sm:col-span-2">
                      <Label>Department</Label>
                      <Select value={departmentId} onValueChange={setDepartmentId}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select a department" />
                        </SelectTrigger>
                        <SelectContent>
                          {departments.map((d) => (
                            <SelectItem key={d.id} value={d.id}>
                              {d.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                ) : null}

                <Button type="submit" className="w-full" disabled={busy}>
                  {busy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : mode === "forgot" ? (
                    <KeyRound className="h-4 w-4" />
                  ) : (
                    <LogIn className="h-4 w-4" />
                  )}
                  {mode === "signin"
                    ? "Sign in"
                    : mode === "forgot"
                      ? "Send reset link"
                      : "Create account"}
                </Button>
              </form>

              <div className="mt-6 flex flex-col gap-2 text-center text-sm text-muted-foreground">
                {mode === "signin" ? (
                  <>
                    <p>
                      New to the team?{" "}
                      <button
                        type="button"
                        className="font-semibold text-primary hover:underline"
                        onClick={() => setMode("signup")}
                      >
                        Create an account
                      </button>
                    </p>
                    <p className="text-xs">
                      Need to verify your email?{" "}
                      <button
                        type="button"
                        className="font-semibold text-primary hover:underline"
                        onClick={() => setMode("verify")}
                      >
                        Verification & Resend
                      </button>
                    </p>
                  </>
                ) : mode === "forgot" ? (
                  <p>
                    Remembered your password?{" "}
                    <button
                      type="button"
                      className="font-semibold text-primary hover:underline"
                      onClick={() => setMode("signin")}
                    >
                      Back to Sign in
                    </button>
                  </p>
                ) : (
                  <p>
                    Already have an account?{" "}
                    <button
                      type="button"
                      className="font-semibold text-primary hover:underline"
                      onClick={() => setMode("signin")}
                    >
                      Sign in
                    </button>
                  </p>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
