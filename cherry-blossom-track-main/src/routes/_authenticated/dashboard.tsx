import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileCheck,
  FileText,
  ListTodo,
  LogIn,
  LogOut,
  MapPin,
  Send,
  Sparkles,
  Target,
  Timer,
  UserCheck,
} from "lucide-react";
import { toast } from "sonner";

import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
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
import type { IndividualReport } from "./admin";
import type { TaskReport } from "./reports";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "My Dashboard — Cherry Bloom TeamTrack" },
      {
        name: "description",
        content: "Check in, track live working hours, log daily tasks and view admin directives.",
      },
      { property: "og:title", content: "My Dashboard — Cherry Bloom TeamTrack" },
      {
        property: "og:description",
        content: "Your personal attendance, daily task box and working hours.",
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

  // Individual Task Box Form State
  const [taskTitle, setTaskTitle] = useState("");
  const [taskItems, setTaskItems] = useState("");
  const [taskSummary, setTaskSummary] = useState("");
  const [taskBlocker, setTaskBlocker] = useState("");
  const [submittingTasks, setSubmittingTasks] = useState(false);

  // Individual Reports from Admin
  const [adminReports, setAdminReports] = useState<IndividualReport[]>([]);
  const [loadingAdminReports, setLoadingAdminReports] = useState(true);

  // Today's logged reports
  const [myReports, setMyReports] = useState<TaskReport[]>([]);

  // Attendance Queries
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
    ["attendance", "work_sessions", "individual_reports", "task_reports"],
    [
      ["my-attendance", user?.id ?? ""],
      ["my-attendance-week", user?.id ?? ""],
    ],
  );

  // Fetch admin directives and my logged tasks
  useEffect(() => {
    let active = true;
    async function fetchDashboardData() {
      if (!user?.email && !user?.id) return;
      const userEmail = (user.email || "").trim().toLowerCase();
      const userId = user.id;

      try {
        setLoadingAdminReports(true);
        let loadedFromSupabase = false;

        // 1. Direct Supabase Query (Netlify production compatible)
        try {
          const [repRes, taskRes] = await Promise.all([
            supabase.from("individual_reports").select("*").order("created_at", { ascending: false }),
            supabase.from("task_reports").select("*").order("created_at", { ascending: false }),
          ]);

          if (!repRes.error && repRes.data && Array.isArray(repRes.data) && active) {
            const myDirectives = repRes.data
              .filter((r: any) => {
                const rEmail = (r.recipient_email || "").trim().toLowerCase();
                const rUid = r.recipient_user_id;
                return (userEmail && rEmail === userEmail) || (userId && rUid === userId);
              })
              .map((r: any) => ({
                id: r.id,
                recipientEmail: r.recipient_email,
                recipientName: r.recipient_name,
                recipientUserId: r.recipient_user_id || undefined,
                senderEmail: r.sender_email || undefined,
                senderName: r.sender_name || undefined,
                senderUserId: r.sender_user_id || undefined,
                title: r.title,
                feedback: r.feedback || "",
                rating: r.rating || "Meets Expectations",
                assignedTasks: r.assigned_tasks || "",
                dateSent: r.date_sent || (r.created_at ? r.created_at.split("T")[0] : todayISO()),
              }));

            setAdminReports(myDirectives);
            loadedFromSupabase = true;
          }

          if (!taskRes.error && taskRes.data && Array.isArray(taskRes.data) && active) {
            const todayStr = todayISO();
            const myTaskList: TaskReport[] = taskRes.data
              .filter(
                (r: any) =>
                  r.user_id === userId ||
                  (r.user_email && r.user_email.toLowerCase() === userEmail) ||
                  (r.submitted_by && profile?.full_name && r.submitted_by === profile.full_name),
              )
              .map((r: any) => ({
                id: r.id,
                title: r.title,
                domain: (r.domain as any) || "FRONTEND",
                submittedBy: r.submitted_by,
                userRole: r.user_role,
                userId: r.user_id || undefined,
                userEmail: r.user_email || undefined,
                dateSubmitted: r.date_submitted || todayStr,
                completedTasks: Array.isArray(r.completed_tasks)
                  ? (r.completed_tasks as string[])
                  : [r.title],
                summary: r.summary || "",
                status: (r.status as any) || "Completed",
                causeForNoProgress: r.cause_for_no_progress || undefined,
                attachmentName: r.attachment_name || undefined,
                attachmentData: r.attachment_data || undefined,
              }));

            setMyReports(myTaskList);
          }
        } catch (sbErr) {
          console.warn("[Dashboard Supabase Direct Note]:", sbErr);
        }

        // 2. Fallback to /api endpoints if Supabase returned nothing or in local SSR
        if (!loadedFromSupabase) {
          const repRes = await fetch(
            `/api/individual-reports?email=${encodeURIComponent(userEmail)}&userId=${encodeURIComponent(userId)}`,
          ).catch(() => null);
          if (repRes && repRes.ok) {
            const data = await repRes.json();
            if (data.success && Array.isArray(data.individualReports) && active) {
              const myDirectives = data.individualReports.filter((r: IndividualReport) => {
                const rEmail = r.recipientEmail?.trim().toLowerCase();
                const matchEmail = Boolean(userEmail && rEmail && rEmail === userEmail);
                const matchUserId = Boolean(userId && r.recipientUserId && r.recipientUserId === userId);
                return matchEmail || matchUserId;
              });
              setAdminReports(myDirectives);
            }
          }

          const tasksRes = await fetch("/api/reports").catch(() => null);
          if (tasksRes && tasksRes.ok) {
            const tData = await tasksRes.json();
            if (tData.success && Array.isArray(tData.reports) && active) {
              const todayStr = todayISO();
              const filtered = tData.reports.filter(
                (r: TaskReport) =>
                  r.userId === userId ||
                  (r.userEmail && r.userEmail.toLowerCase() === userEmail) ||
                  (r.submittedBy && profile?.full_name && r.submittedBy === profile.full_name),
              );
              setMyReports(filtered);
            }
          }
        }
      } catch (err) {
        console.warn("[Dashboard Data Fetch Error]:", err);
      } finally {
        if (active) setLoadingAdminReports(false);
      }
    }

    void fetchDashboardData();
    return () => {
      active = false;
    };
  }, [user?.email, user?.id, profile?.full_name]);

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

  // Handle submitting individual task report from the Task Box
  async function handleSubmitTaskBox(e: React.FormEvent) {
    e.preventDefault();
    if (!taskTitle.trim() && !taskItems.trim()) {
      toast.error("Please enter your task title or task list");
      return;
    }

    const items = taskItems
      .split("\n")
      .map((t) => t.trim().replace(/^[-•*]\s*/, ""))
      .filter((t) => t.length > 0);

    const title = taskTitle.trim() || `Daily Task Log - ${todayISO()}`;

    const newReport: TaskReport = {
      id: `rep-${Date.now()}`,
      title,
      domain: (profile?.role as any) || "FRONTEND",
      submittedBy: profile?.full_name || user?.email || "Team Member",
      userRole: String(profile?.role || "FRONTEND"),
      userId: user?.id,
      userEmail: user?.email || "",
      dateSubmitted: todayISO(),
      completedTasks: items.length > 0 ? items : [title],
      summary: taskSummary.trim() || "Daily task report submitted from dashboard task box.",
      status: "Completed",
      ...(taskBlocker.trim() ? { causeForNoProgress: taskBlocker.trim() } : {}),
    };

    setSubmittingTasks(true);
    try {
      let savedReport = newReport;

      // 1. Direct Supabase insert (Netlify production compatible)
      try {
        const { data: inserted, error: insertError } = await supabase
          .from("task_reports")
          .insert({
            title: newReport.title,
            domain: newReport.domain,
            submitted_by: newReport.submittedBy,
            user_role: newReport.userRole,
            user_id: newReport.userId || null,
            user_email: newReport.userEmail || null,
            date_submitted: newReport.dateSubmitted,
            completed_tasks: newReport.completedTasks as any,
            summary: newReport.summary,
            cause_for_no_progress: newReport.causeForNoProgress || null,
            status: newReport.status,
          })
          .select()
          .single();

        if (inserted && !insertError) {
          savedReport = {
            id: inserted.id,
            title: inserted.title,
            domain: (inserted.domain as any) || "FRONTEND",
            submittedBy: inserted.submitted_by,
            userRole: inserted.user_role,
            userId: inserted.user_id || undefined,
            userEmail: inserted.user_email || undefined,
            dateSubmitted: inserted.date_submitted,
            completedTasks: Array.isArray(inserted.completed_tasks)
              ? (inserted.completed_tasks as string[])
              : [inserted.title],
            summary: inserted.summary || "",
            status: (inserted.status as any) || "Completed",
            causeForNoProgress: inserted.cause_for_no_progress || undefined,
          };
        }
      } catch (sbErr) {
        console.warn("[Task Box Supabase Direct Note]:", sbErr);
      }

      // 2. Background sync to /api/reports if server is present
      fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ report: savedReport }),
      }).catch(() => null);

      // 3. Update local state and storage
      setMyReports((prev) => [savedReport, ...prev.filter((p) => p.id !== savedReport.id)]);

      // 4. Update localStorage cache
      try {
        const saved = localStorage.getItem("teamtrack_reports");
        const existing: TaskReport[] = saved ? JSON.parse(saved) : [];
        localStorage.setItem(
          "teamtrack_reports",
          JSON.stringify([savedReport, ...existing.filter((e) => e.id !== savedReport.id)]),
        );
      } catch {}

      toast.success("Daily task report logged & submitted to Admin successfully!");
      setTaskTitle("");
      setTaskItems("");
      setTaskSummary("");
      setTaskBlocker("");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to submit task report";
      toast.error(msg);
    } finally {
      setSubmittingTasks(false);
    }
  }

  return (
    <AppShell
      title={`Hello, ${profile?.full_name?.split(" ")[0] || "there"}`}
      description={`Today · ${todayISO()}`}
    >
      <div className="space-y-6">
        {/* Row 1: Attendance Card & Recent History */}
        <div className="grid gap-6 lg:grid-cols-3">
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

        {/* Row 2: Received Admin Directives / Individual Reports Highlight */}
        {adminReports.length > 0 ? (
          <section className="surface-card p-6 border-l-4 border-l-primary space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
              <div>
                <h3 className="text-base font-bold flex items-center gap-2 text-foreground">
                  <Target className="h-5 w-5 text-primary" /> Reports & Task Directives Received from Admin
                </h3>
                <p className="text-xs text-muted-foreground">
                  Feedback, sprint ratings, and assigned tasks delivered directly to you
                </p>
              </div>
              <span className="text-xs bg-primary/10 text-primary font-bold px-2.5 py-1 rounded-full">
                {adminReports.length} Directive{adminReports.length === 1 ? "" : "s"}
              </span>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {adminReports.map((report) => (
                <div key={report.id} className="rounded-xl border border-border bg-card p-4 space-y-3 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold bg-primary/10 text-primary px-2.5 py-0.5 rounded">
                      From: {report.senderName || "Workspace Admin"}
                    </span>
                    <span className="text-[11px] text-muted-foreground">{report.dateSent}</span>
                  </div>

                  <h4 className="text-sm font-bold text-foreground">{report.title}</h4>

                  {report.feedback ? (
                    <div className="rounded-lg bg-muted/50 p-2.5 text-xs text-foreground/90 space-y-0.5">
                      <span className="font-semibold text-muted-foreground text-[10px] uppercase">
                        Admin Feedback:
                      </span>
                      <p>{report.feedback}</p>
                    </div>
                  ) : null}

                  {report.assignedTasks ? (
                    <div className="rounded-lg bg-primary/5 border border-primary/20 p-2.5 text-xs space-y-1">
                      <span className="font-bold text-primary text-[11px] uppercase flex items-center gap-1">
                        🎯 Assigned Next Deliverables:
                      </span>
                      <p className="font-medium text-foreground">{report.assignedTasks}</p>
                    </div>
                  ) : null}

                  <div className="flex items-center justify-between text-xs pt-1 border-t border-border">
                    <span className="text-muted-foreground">
                      Rating: <strong className="text-foreground">{report.rating}</strong>
                    </span>
                    <span className="text-emerald-600 font-semibold flex items-center gap-1">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Received
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {/* Row 3: Individual Task Box & Work Log */}
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Task Box Input Form */}
          <section className="surface-card p-6 lg:col-span-2 space-y-4">
            <div className="border-b border-border pb-3">
              <h3 className="text-base font-bold flex items-center gap-2 text-foreground">
                <ListTodo className="h-5 w-5 text-primary" /> Daily Individual Task Box
              </h3>
              <p className="text-xs text-muted-foreground">
                Log completed items, active deliverables, and share progress reports directly with your team and Admin
              </p>
            </div>

            <form onSubmit={handleSubmitTaskBox} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="taskTitle" className="text-xs font-semibold">
                  Today's Focus / Report Title
                </Label>
                <Input
                  id="taskTitle"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="e.g., Attendance real-time sync & unit testing"
                  className="text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="taskItems" className="text-xs font-semibold flex items-center justify-between">
                  <span>Completed & Active Tasks</span>
                  <span className="text-[11px] text-muted-foreground font-normal">(One task per line)</span>
                </Label>
                <textarea
                  id="taskItems"
                  rows={4}
                  value={taskItems}
                  onChange={(e) => setTaskItems(e.target.value)}
                  placeholder="• Fixed email verification token sync&#10;• Implemented 60-second cooldown timer&#10;• Completed responsive UI adjustments"
                  className="w-full rounded-lg border border-border bg-card p-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary font-mono text-xs leading-relaxed"
                  required
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="taskSummary" className="text-xs font-semibold">
                    Work Summary & Key Notes (Optional)
                  </Label>
                  <textarea
                    id="taskSummary"
                    rows={2}
                    value={taskSummary}
                    onChange={(e) => setTaskSummary(e.target.value)}
                    placeholder="Brief highlights or links to commits/PRs..."
                    className="w-full rounded-lg border border-border bg-card p-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="taskBlocker" className="text-xs font-semibold text-amber-600 flex items-center gap-1">
                    <AlertCircle className="h-3.5 w-3.5" /> Blockers / Delays (Optional)
                  </Label>
                  <textarea
                    id="taskBlocker"
                    rows={2}
                    value={taskBlocker}
                    onChange={(e) => setTaskBlocker(e.target.value)}
                    placeholder="Describe any blockers delaying tasks today..."
                    className="w-full rounded-lg border border-amber-500/30 bg-amber-500/5 p-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <Button type="submit" disabled={submittingTasks} className="gap-2">
                  <Send className="h-4 w-4" />
                  {submittingTasks ? "Submitting..." : "Log & Submit Task Report"}
                </Button>
              </div>
            </form>
          </section>

          {/* Today's Logged Tasks Sidebar */}
          <section className="surface-card p-6 space-y-4">
            <div className="border-b border-border pb-3">
              <h3 className="text-sm font-bold flex items-center gap-2 text-foreground uppercase tracking-wide">
                <FileCheck className="h-4 w-4 text-emerald-600" /> Today's Submitted Logs
              </h3>
              <p className="text-xs text-muted-foreground">Your recent submissions</p>
            </div>

            {myReports.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground text-xs space-y-2">
                <FileText className="h-8 w-8 mx-auto text-muted-foreground/50" />
                <p>No task reports submitted yet today.</p>
                <p className="text-[11px]">Use the task box on the left to log your work!</p>
              </div>
            ) : (
              <div className="space-y-3 max-h-[360px] overflow-y-auto pr-1">
                {myReports.map((report) => (
                  <div key={report.id} className="rounded-lg border border-border bg-card p-3 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-foreground truncate max-w-[180px]">
                        {report.title}
                      </span>
                      <span className="text-[10px] text-muted-foreground">{report.dateSubmitted}</span>
                    </div>

                    <ul className="space-y-1 text-muted-foreground">
                      {report.completedTasks.slice(0, 3).map((t, idx) => (
                        <li key={idx} className="flex items-start gap-1.5 text-[11px] text-foreground">
                          <CheckCircle2 className="h-3 w-3 text-emerald-500 shrink-0 mt-0.5" />
                          <span className="truncate">{t}</span>
                        </li>
                      ))}
                      {report.completedTasks.length > 3 ? (
                        <li className="text-[10px] text-primary font-medium pl-4">
                          +{report.completedTasks.length - 3} more tasks
                        </li>
                      ) : null}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </AppShell>
  );
}
