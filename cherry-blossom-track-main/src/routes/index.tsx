import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Loader2, LogIn } from "lucide-react";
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

function LoginPage() {
  const navigate = useNavigate();
  const { session, profile, loading } = useAuth();
  const [mode, setMode] = useState<"signin" | "signup" | "forgot">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<Enums<"app_role">>("FRONTEND");
  const [workingType, setWorkingType] = useState<WorkingType>("Office");
  const [departmentId, setDepartmentId] = useState<string>("dept-fe");
  const [busy, setBusy] = useState(false);

  const { data: dbDepartments = [] } = useQuery({
    queryKey: ["departments"],
    queryFn: async () => {
      const { data, error } = await supabase.from("departments").select("*").order("name");
      if (error) return [];
      return data ?? [];
    },
  });

  const departments = dbDepartments.length > 0 ? dbDepartments : DEFAULT_DEPARTMENTS;

  useEffect(() => {
    if (!loading && session) {
      void navigate({ to: profile?.role === "ADMIN" ? "/admin" : "/dashboard", replace: true });
    }
  }, [loading, session, profile?.role, navigate]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        toast.success("Reset link sent. Check your email.");
        setMode("signin");
      } else if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        toast.success("Welcome back");
      } else {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: {
              full_name: fullName,
              role,
              working_type: workingType,
              department: departments.find((d) => d.id === departmentId)?.name ?? null,
            },
          },
        });
        if (error) throw error;
        if (departmentId && data.user) {
          await supabase
            .from("profiles")
            .update({ department_id: departmentId })
            .eq("user_id", data.user.id);
        }
        if (!data.session) {
          toast.success("Account created. Check your email to confirm, then sign in.");
          setMode("signin");
        } else {
          toast.success("Account created");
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
                  <Select value={workingType} onValueChange={(v) => setWorkingType(v as WorkingType)}>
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

          <p className="mt-6 text-center text-sm text-muted-foreground">
            {mode === "signin" ? (
              <>
                New to the team?{" "}
                <button
                  type="button"
                  className="font-semibold text-primary hover:underline"
                  onClick={() => setMode("signup")}
                >
                  Create an account
                </button>
              </>
            ) : mode === "forgot" ? (
              <>
                Remembered your password?{" "}
                <button
                  type="button"
                  className="font-semibold text-primary hover:underline"
                  onClick={() => setMode("signin")}
                >
                  Back to Sign in
                </button>
              </>
            ) : (
              <>
                Already have an account?{" "}
                <button
                  type="button"
                  className="font-semibold text-primary hover:underline"
                  onClick={() => setMode("signin")}
                >
                  Sign in
                </button>
              </>
            )}
          </p>
        </div>
      </div>
    </div>
  );
}
