import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Clock, LogIn, LogOut, MapPin, Timer } from "lucide-react";
import { toast } from "sonner";

import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import { supabase } from "@/integrations/supabase/client";
import {
  WORKING_TYPES,
  checkIn,
  checkOut,
  computeWorkedSeconds,
  fetchTodayAttendance,
  formatDuration,
  formatTime,
  isCheckedIn,
  todayISO,
  type WorkingType,
} from "@/lib/attendance";
import { useAuth } from "@/lib/auth";
import { useTicker } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "My Dashboard — Cherry Bloom TeamTrack" },
      {
        name: "description",
        content: "Check in, check out and follow your live working duration for today.",
      },
      { property: "og:title", content: "My Dashboard — Cherry Bloom TeamTrack" },
      {
        property: "og:description",
        content: "Your personal attendance and working hours in Cherry Bloom TeamTrack.",
      },
    ],
  }),
  component: MemberDashboard,
});

function MemberDashboard() {
  const { user, profile } = useAuth();
  const queryClient = useQueryClient();
  const tick = useTicker();
  const [workingType, setWorkingType] = useState<WorkingType>("Office");
  const [busy, setBusy] = useState(false);

  const { data: today } = useQuery({
    queryKey: ["my-attendance", user?.id],
    enabled: Boolean(user?.id),
    queryFn: () => fetchTodayAttendance(user!.id),
  });

  const { data: weekly = [] } = useQuery({
    queryKey: ["my-attendance-week", user?.id],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("attendance")
        .select("*")
        .eq("user_id", user!.id)
        .order("date", { ascending: false })
        .limit(7);
      if (error) throw error;
      return data;
    },
  });

  useRealtimeRefresh(
    "member-dashboard",
    ["attendance", "work_sessions"],
    [
      ["my-attendance", user?.id ?? ""],
      ["my-attendance-week", user?.id ?? ""],
    ],
  );

  const now = new Date(tick);
  const active = isCheckedIn(today ?? null);
  const worked = computeWorkedSeconds(today ?? null, now);

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ["my-attendance", user?.id] });
    await queryClient.invalidateQueries({ queryKey: ["my-attendance-week", user?.id] });
    await queryClient.invalidateQueries({ queryKey: ["team-today"] });
  }

  async function handleCheckIn() {
    if (!user) return;
    setBusy(true);
    try {
      await checkIn(user.id, workingType);
      toast.success(`Checked in · ${workingType}`);
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Check-in failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleCheckOut() {
    if (!user) return;
    setBusy(true);
    try {
      await checkOut(user.id);
      toast.success("Checked out");
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Check-out failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell
      title={`Hello, ${profile?.full_name?.split(" ")[0] || "there"}`}
      description={`Today · ${todayISO()}`}
    >
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="surface-card p-6 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Current status
              </p>
              <div className="mt-2 flex items-center gap-3">
                <StatusBadge status={active ? "Online" : "Offline"} />
                <span className="text-sm text-muted-foreground">
                  {active ? `Working · ${today?.working_type}` : "Not checked in"}
                </span>
              </div>
            </div>
            <div className="text-right">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Working duration
              </p>
              <p className="text-3xl font-extrabold tabular-nums">{formatDuration(worked)}</p>
            </div>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-border bg-muted/50 p-4">
              <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <LogIn className="h-3.5 w-3.5" /> Login time
              </p>
              <p className="mt-1 text-lg font-bold tabular-nums">
                {formatTime(today?.login_time ?? null)}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/50 p-4">
              <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <LogOut className="h-3.5 w-3.5" /> Logout time
              </p>
              <p className="mt-1 text-lg font-bold tabular-nums">
                {formatTime(today?.logout_time ?? null)}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/50 p-4">
              <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <MapPin className="h-3.5 w-3.5" /> Working type
              </p>
              <p className="mt-1 text-lg font-bold">{today?.working_type ?? workingType}</p>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-end gap-3">
            <div className="w-48">
              <p className="mb-1.5 text-xs font-semibold text-muted-foreground">Working type</p>
              <Select
                value={workingType}
                onValueChange={(v) => setWorkingType(v as WorkingType)}
                disabled={active}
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
            {active ? (
              <Button variant="outline" onClick={handleCheckOut} disabled={busy}>
                <LogOut className="h-4 w-4" /> Check out
              </Button>
            ) : (
              <Button onClick={handleCheckIn} disabled={busy}>
                <LogIn className="h-4 w-4" /> Check in
              </Button>
            )}
          </div>
        </section>

        <section className="surface-card p-6">
          <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-muted-foreground">
            <Timer className="h-4 w-4" /> Last 7 records
          </h2>
          <ul className="mt-4 space-y-3">
            {weekly.length === 0 ? (
              <li className="text-sm text-muted-foreground">No attendance recorded yet.</li>
            ) : (
              weekly.map((row) => (
                <li key={row.id} className="flex items-center justify-between gap-3 text-sm">
                  <div>
                    <p className="font-semibold">{row.date}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatTime(row.login_time)} – {formatTime(row.logout_time)}
                    </p>
                  </div>
                  <span className="flex items-center gap-1.5 font-semibold tabular-nums">
                    <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                    {formatDuration(computeWorkedSeconds(row, now))}
                  </span>
                </li>
              ))
            )}
          </ul>
        </section>
      </div>
    </AppShell>
  );
}
