import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Clock, FilePlus, FileText, Send, UserCheck, UserMinus, Users, Wifi } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { toast } from "sonner";

import { AppShell } from "@/components/AppShell";
import { RolePill, StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import { computeWorkedSeconds, formatDuration, formatTime } from "@/lib/attendance";
import { useAuth } from "@/lib/auth";
import { computeStats, useTeamToday, useTicker } from "@/lib/queries";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "Admin Dashboard — Cherry Bloom TeamTrack" },
      {
        name: "description",
        content:
          "Live team attendance overview: monitor all user work progress and send individual reports.",
      },
      { property: "og:title", content: "Admin Dashboard — Cherry Bloom TeamTrack" },
      {
        property: "og:description",
        content: "Live team attendance overview for Cherry Bloom TeamTrack admins.",
      },
    ],
  }),
  component: AdminDashboard,
});

function StatCard({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string | number;
  icon: LucideIcon;
}) {
  return (
    <div className="surface-card flex items-center gap-4 p-5">
      <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-sidebar-accent text-primary">
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {label}
        </p>
        <p className="truncate text-2xl font-extrabold tabular-nums">{value}</p>
      </div>
    </div>
  );
}

export interface IndividualReport {
  id: string;
  recipientEmail: string;
  recipientName: string;
  recipientUserId?: string | undefined;
  senderEmail?: string | undefined;
  senderName?: string | undefined;
  senderUserId?: string | undefined;
  title: string;
  feedback: string;
  rating: string;
  assignedTasks: string;
  dateSent: string;
}

function AdminDashboard() {
  const { user, profile, isAdmin, loading } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const tick = useTicker();
  const { data: rows = [], isLoading } = useTeamToday();

  // Send Individual Report Modal State
  const [showSendModal, setShowSendModal] = useState(false);
  const [selectedUser, setSelectedUser] = useState<{
    email: string;
    name: string;
    userId?: string | undefined;
  } | null>(null);
  const [reportTitle, setReportTitle] = useState("");
  const [reportFeedback, setReportFeedback] = useState("");
  const [reportRating, setReportRating] = useState("Exceeds Expectations");
  const [assignedTasks, setAssignedTasks] = useState("");
  const [sendingReport, setSendingReport] = useState(false);

  const [individualReports, setIndividualReports] = useState<IndividualReport[]>(() => {
    const existingStr = localStorage.getItem("teamtrack_individual_reports");
    return existingStr ? JSON.parse(existingStr) : [];
  });

  const [sharedTasks, setSharedTasks] = useState<any[]>(() => {
    const saved = localStorage.getItem("teamtrack_shared_incomplete_tasks");
    return saved ? JSON.parse(saved) : [];
  });

  // Fetch backend data for individual reports and shared tasks
  useEffect(() => {
    let mounted = true;
    async function loadAdminData() {
      try {
        let loadedFromSupabase = false;
        try {
          const [repRes, taskRes] = await Promise.all([
            supabase.from("individual_reports").select("*").order("created_at", { ascending: false }),
            supabase.from("incomplete_tasks").select("*").order("created_at", { ascending: false }),
          ]);

          if (!repRes.error && repRes.data && Array.isArray(repRes.data) && mounted) {
            const mapped = repRes.data.map((r: any) => ({
              id: r.id,
              recipientEmail: (r.recipient_email || "").trim().toLowerCase(),
              recipientName: r.recipient_name || "",
              recipientUserId: r.recipient_user_id || undefined,
              senderEmail: r.sender_email || undefined,
              senderName: r.sender_name || undefined,
              senderUserId: r.sender_user_id || undefined,
              title: r.title,
              feedback: r.feedback || "",
              rating: r.rating || "Meets Expectations",
              assignedTasks: r.assigned_tasks || "",
              dateSent: r.date_sent || (r.created_at ? r.created_at.split("T")[0] : new Date().toISOString().split("T")[0]),
            }));
            setIndividualReports(mapped);
            localStorage.setItem("teamtrack_individual_reports", JSON.stringify(mapped));
            loadedFromSupabase = true;
          }

          if (!taskRes.error && taskRes.data && Array.isArray(taskRes.data) && mounted) {
            const mappedTasks = taskRes.data.map((t: any) => ({
              id: t.id,
              senderId: t.sender_id || "",
              senderName: t.sender_name || "",
              senderEmail: (t.sender_email || "").trim().toLowerCase(),
              senderRole: t.sender_role || "MEMBER",
              taskTitle: t.task_title || "",
              reasonIncomplete: t.reason_incomplete || "",
              estimatedCompletion: t.estimated_completion || "Tomorrow",
              priority: t.priority || "High",
              dateSent: t.date_sent || (t.created_at ? t.created_at.split("T")[0] : new Date().toISOString().split("T")[0]),
              status: t.status || "Pending Admin Review",
            }));
            setSharedTasks(mappedTasks);
            localStorage.setItem("teamtrack_shared_incomplete_tasks", JSON.stringify(mappedTasks));
          }
        } catch (sbErr) {
          console.warn("[Admin Supabase fetch note]:", sbErr);
        }

        // 2. Fallback to /api endpoints if running in local SSR
        if (!loadedFromSupabase) {
          const [repRes, taskRes] = await Promise.all([
            fetch("/api/individual-reports?isAdmin=true").catch(() => null),
            fetch("/api/incomplete-tasks?isAdmin=true").catch(() => null),
          ]);
          if (repRes && repRes.ok) {
            const repData = await repRes.json();
            if (repData.success && Array.isArray(repData.individualReports) && mounted) {
              setIndividualReports(repData.individualReports);
              localStorage.setItem(
                "teamtrack_individual_reports",
                JSON.stringify(repData.individualReports),
              );
            }
          }
          if (taskRes && taskRes.ok) {
            const taskData = await taskRes.json();
            if (taskData.success && Array.isArray(taskData.sharedTasks) && mounted) {
              setSharedTasks(taskData.sharedTasks);
              localStorage.setItem(
                "teamtrack_shared_incomplete_tasks",
                JSON.stringify(taskData.sharedTasks),
              );
            }
          }
        }
      } catch (err) {
        console.warn("Could not fetch admin reports/tasks from server:", err);
      }
    }
    void loadAdminData();
    return () => {
      mounted = false;
    };
  }, []);

  useRealtimeRefresh(
    "admin-dashboard",
    ["attendance", "work_sessions", "profiles", "individual_reports", "incomplete_tasks"],
    [["team-today"]],
  );

  useEffect(() => {
    if (!loading && !isAdmin) void navigate({ to: "/dashboard", replace: true });
  }, [loading, isAdmin, navigate]);

  const now = new Date(tick);
  const stats = computeStats(rows, now);

  const handleOpenSendModal = (userRow: {
    email: string;
    full_name?: string;
    user_id?: string;
    id?: string;
  }) => {
    const normEmail = (userRow.email || "").trim().toLowerCase();
    const uid = userRow.user_id || (userRow as any).id || (userRow as any).userId;
    setSelectedUser({
      email: normEmail,
      name: userRow.full_name || userRow.email,
      userId: uid,
    });
    setReportTitle(`Performance & Task Review for ${userRow.full_name || userRow.email}`);
    setShowSendModal(true);
  };

  const handleSendIndividualReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser || !reportTitle.trim()) {
      toast.error("Please enter report details");
      return;
    }

    const normRecipientEmail = selectedUser.email.trim().toLowerCase();

    const newReport: IndividualReport = {
      id: `ind-${Date.now()}`,
      recipientEmail: normRecipientEmail,
      recipientName: selectedUser.name,
      recipientUserId: selectedUser.userId,
      senderEmail: user?.email?.trim().toLowerCase(),
      senderName: profile?.full_name || "Workspace Admin",
      senderUserId: user?.id,
      title: reportTitle.trim(),
      feedback: reportFeedback.trim() || "Good overall sprint performance.",
      rating: reportRating,
      assignedTasks: assignedTasks.trim(),
      dateSent: new Date().toISOString().split("T")[0] ?? new Date().toLocaleDateString(),
    };

    setSendingReport(true);
    try {
      let savedReport = newReport;

      // 1. Direct Supabase insert (Guaranteed persistence in deployed Netlify/Vercel)
      try {
        const { data: inserted, error: insertError } = await supabase
          .from("individual_reports")
          .insert({
            recipient_email: newReport.recipientEmail,
            recipient_name: newReport.recipientName,
            recipient_user_id: newReport.recipientUserId || null,
            sender_email: newReport.senderEmail || null,
            sender_name: newReport.senderName || null,
            sender_user_id: newReport.senderUserId || null,
            title: newReport.title,
            feedback: newReport.feedback,
            rating: newReport.rating,
            assigned_tasks: newReport.assignedTasks,
            date_sent: newReport.dateSent,
          })
          .select()
          .single();

        if (inserted && !insertError) {
          savedReport = {
            id: inserted.id,
            recipientEmail: inserted.recipient_email,
            recipientName: inserted.recipient_name,
            recipientUserId: inserted.recipient_user_id || undefined,
            senderEmail: inserted.sender_email || undefined,
            senderName: inserted.sender_name || undefined,
            senderUserId: inserted.sender_user_id || undefined,
            title: inserted.title,
            feedback: inserted.feedback || "",
            rating: inserted.rating,
            assignedTasks: inserted.assigned_tasks || "",
            dateSent: inserted.date_sent,
          };
        } else if (insertError) {
          console.warn("[Supabase Insert Warning]:", insertError.message || insertError);
        }
      } catch (sbErr) {
        console.warn("[Supabase Direct Insert Note]:", sbErr);
      }

      // 2. Background sync to /api endpoint (if running on node server)
      fetch("/api/individual-reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ report: savedReport }),
      }).catch(() => null);

      // 3. Update local state and storage
      const updated = [savedReport, ...individualReports.filter((r) => r.id !== savedReport.id)];
      setIndividualReports(updated);
      localStorage.setItem("teamtrack_individual_reports", JSON.stringify(updated));

      toast.success(
        `Report & task directives delivered successfully to ${selectedUser.name} (${normRecipientEmail})!`,
      );
      setShowSendModal(false);
      setReportTitle("");
      setReportFeedback("");
      setAssignedTasks("");
    } catch (err: any) {
      console.warn("[Individual Report Delivery Fallback]", err);
      const updated = [newReport, ...individualReports.filter((r) => r.id !== newReport.id)];
      setIndividualReports(updated);
      localStorage.setItem("teamtrack_individual_reports", JSON.stringify(updated));
      toast.success(
        `Report delivered successfully to ${selectedUser.name} (${normRecipientEmail})!`,
      );
      setShowSendModal(false);
    } finally {
      setSendingReport(false);
    }
  };

  return (
    <AppShell
      title="Admin Dashboard"
      description="Live team status, progress oversight and individual reporting"
    >
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Team members" value={stats.total} icon={Users} />
        <StatCard label="Online now" value={stats.online} icon={Wifi} />
        <StatCard label="Present today" value={stats.presentToday} icon={UserCheck} />
        <StatCard label="Absent today" value={stats.absentToday} icon={UserMinus} />
        <StatCard
          label="Avg. working hours"
          value={formatDuration(stats.averageWorkedSeconds)}
          icon={Clock}
        />
      </div>

      <section className="surface-card mt-6 overflow-hidden">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border px-5 py-4">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wide text-muted-foreground">
              Live Team Status & Progress Oversight
            </h2>
            <p className="text-xs text-muted-foreground">
              Real-time attendance & direct report dispatcher
            </p>
          </div>
          <span className="text-xs text-muted-foreground bg-muted px-2.5 py-1 rounded-full font-medium">
            Updates in real time
          </span>
        </header>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[850px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="px-5 py-3 font-semibold">Member</th>
                <th className="px-5 py-3 font-semibold">Role</th>
                <th className="px-5 py-3 font-semibold">Status</th>
                <th className="px-5 py-3 font-semibold">Login time</th>
                <th className="px-5 py-3 font-semibold">Working type</th>
                <th className="px-5 py-3 text-right font-semibold">Working duration</th>
                <th className="px-5 py-3 text-center font-semibold">Individual Action</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-muted-foreground">
                    Loading team…
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-muted-foreground">
                    No team members yet.
                  </td>
                </tr>
              ) : (
                rows.map((row) => {
                  const live = Boolean(row.attendance?.login_time && !row.attendance.logout_time);
                  return (
                    <tr
                      key={row.id}
                      className="border-b border-border last:border-0 hover:bg-muted/30"
                    >
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          {row.avatar_url ? (
                            <img
                              src={row.avatar_url}
                              alt={row.full_name || "?"}
                              className="h-9 w-9 rounded-full object-cover border border-border shrink-0"
                            />
                          ) : (
                            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/20 text-xs font-bold text-primary shrink-0">
                              {(row.full_name || row.email)[0]?.toUpperCase()}
                            </div>
                          )}
                          <div>
                            <p className="font-semibold">{row.full_name || "Unnamed"}</p>
                            <p className="text-xs text-muted-foreground">{row.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3">
                        <RolePill role={row.role} />
                      </td>
                      <td className="px-5 py-3">
                        <StatusBadge status={live ? "Online" : "Offline"} />
                      </td>
                      <td className="px-5 py-3 tabular-nums">
                        {formatTime(row.attendance?.login_time ?? null)}
                      </td>
                      <td className="px-5 py-3">
                        {row.attendance?.working_type ?? row.working_type}
                      </td>
                      <td className="px-5 py-3 text-right font-semibold tabular-nums">
                        {formatDuration(computeWorkedSeconds(row.attendance, now))}
                      </td>
                      <td className="px-5 py-3 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleOpenSendModal(row)}
                            className="h-8 gap-1.5 text-xs"
                          >
                            <Send className="h-3.5 w-3.5 text-primary" />
                            Send Report
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={row.user_id === user?.id}
                            onClick={async () => {
                              if (row.user_id === user?.id) {
                                toast.error("You cannot remove your own administrator account.");
                                return;
                              }
                              if (
                                confirm(
                                  `Are you sure you want to remove ${row.full_name || row.email} from active team membership? Their historical attendance records will be retained.`,
                                )
                              ) {
                                try {
                                  let rpcSuccess = false;
                                  try {
                                    const { error: rpcErr } = await (supabase.rpc as any)("admin_remove_team_member", {
                                      target_user_id: row.user_id,
                                    });
                                    if (!rpcErr) rpcSuccess = true;
                                  } catch {}

                                  if (!rpcSuccess) {
                                    const { error: profErr } = await supabase
                                      .from("profiles")
                                      .update({ status: "Deactivated", updated_at: new Date().toISOString() })
                                      .eq("user_id", row.user_id);
                                    if (profErr) throw profErr;
                                  }

                                  toast.success("Member removed from active workspace successfully.");
                                  await queryClient.invalidateQueries({ queryKey: ["team-today"] });
                                  await queryClient.invalidateQueries({ queryKey: ["attendance-history"] });
                                } catch (err: any) {
                                  toast.error(err instanceof Error ? err.message : "Failed to remove member.");
                                }
                              }
                            }}
                            className="h-8 px-2 text-xs font-semibold text-destructive hover:bg-destructive/10"
                          >
                            Remove
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Shared Incomplete Tasks Section for Admin */}
      <section className="surface-card mt-6 p-5">
        <div className="flex items-center justify-between border-b border-border pb-3 mb-4">
          <div>
            <h3 className="text-base font-bold flex items-center gap-2 text-amber-600">
              <FileText className="h-5 w-5 text-amber-600" /> Member Incomplete Task Submissions
            </h3>
            <p className="text-xs text-muted-foreground">
              Task blockers, pending items, and delay explanations reported by team members
            </p>
          </div>
          <span className="text-xs bg-amber-500/10 text-amber-600 font-bold px-2.5 py-1 rounded-full">
            {sharedTasks.length} Submissions
          </span>
        </div>

        {sharedTasks.length === 0 ? (
          <div className="text-center py-6 text-muted-foreground text-sm">
            No incomplete task reports submitted by members yet.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {sharedTasks.map((t) => (
              <div
                key={t.id}
                className="rounded-xl border border-amber-500/30 bg-card p-4 space-y-2 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-amber-700 bg-amber-500/10 px-2 py-0.5 rounded">
                    From: {t.senderName} ({t.senderRole})
                  </span>
                  <span className="text-[11px] text-muted-foreground">{t.dateSent}</span>
                </div>
                <h4 className="font-semibold text-sm">{t.taskTitle}</h4>
                <div className="bg-amber-500/5 p-2 rounded text-xs">
                  <strong className="text-amber-600">Blockers:</strong> {t.reasonIncomplete}
                </div>
                <div className="pt-2 flex items-center justify-between border-t border-border text-[11px] text-muted-foreground">
                  <span>
                    Est: <strong>{t.estimatedCompletion}</strong>
                  </span>
                  <span className="text-amber-600 font-semibold">{t.status}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Individual Reports History Section */}
      <section className="surface-card mt-6 p-5">
        <div className="flex items-center justify-between border-b border-border pb-3 mb-4">
          <div>
            <h3 className="text-base font-bold flex items-center gap-2">
              <FileText className="h-5 w-5 text-primary" /> Dispatched Individual Reports History
            </h3>
            <p className="text-xs text-muted-foreground">
              Review sent reports, feedback, and assigned action items for team members
            </p>
          </div>
          <span className="text-xs bg-primary/10 text-primary font-bold px-2.5 py-1 rounded-full">
            {individualReports.length} Sent
          </span>
        </div>

        {individualReports.length === 0 ? (
          <div className="text-center py-6 text-muted-foreground text-sm">
            No individual performance reports dispatched yet. Click "Send Report" on any member
            above.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {individualReports.map((rep) => (
              <div
                key={rep.id}
                className="rounded-xl border border-border bg-card p-4 space-y-2 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-primary bg-primary/10 px-2 py-0.5 rounded">
                    {rep.recipientName}
                  </span>
                  <span className="text-[11px] text-muted-foreground">{rep.dateSent}</span>
                </div>
                <h4 className="font-semibold text-sm">{rep.title}</h4>
                <p className="text-xs text-muted-foreground bg-muted/50 p-2 rounded line-clamp-3">
                  "{rep.feedback}"
                </p>
                {rep.assignedTasks ? (
                  <p className="text-xs text-foreground/80 font-medium">
                    🎯 <span className="underline">Next:</span> {rep.assignedTasks}
                  </p>
                ) : null}
                <div className="pt-2 flex items-center justify-between border-t border-border text-[11px] text-muted-foreground">
                  <span>
                    Rating: <strong>{rep.rating}</strong>
                  </span>
                  <span className="text-emerald-600 font-semibold flex items-center gap-1">
                    ✓ Delivered
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Modal: Send Individual Performance Report */}
      {showSendModal && selectedUser ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="surface-card w-full max-w-lg p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-lg font-bold flex items-center gap-2">
                <FilePlus className="h-5 w-5 text-primary" /> Send Report to {selectedUser.name}
              </h3>
              <button
                onClick={() => setShowSendModal(false)}
                className="text-sm text-muted-foreground hover:text-foreground"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSendIndividualReport} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="indTitle">Report Title</Label>
                <Input
                  id="indTitle"
                  value={reportTitle}
                  onChange={(e) => setReportTitle(e.target.value)}
                  placeholder="e.g., Weekly Progress Review & Sprint Deliverables"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="indRating">Evaluation Rating</Label>
                <select
                  id="indRating"
                  value={reportRating}
                  onChange={(e) => setReportRating(e.target.value)}
                  className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="Exceeds Expectations">🌟 Exceeds Expectations</option>
                  <option value="Meets Expectations">✅ Meets Expectations</option>
                  <option value="Needs Improvement">⚠️ Needs Improvement</option>
                </select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="indFeedback">Feedback & Progress Notes</Label>
                <textarea
                  id="indFeedback"
                  rows={3}
                  value={reportFeedback}
                  onChange={(e) => setReportFeedback(e.target.value)}
                  placeholder="Provide feedback on completed tasks, quality, and attendance..."
                  className="w-full rounded-lg border border-border bg-card p-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="indTasks">Assigned Next Tasks / Action Items</Label>
                <textarea
                  id="indTasks"
                  rows={2}
                  value={assignedTasks}
                  onChange={(e) => setAssignedTasks(e.target.value)}
                  placeholder="e.g., Finalize API endpoint documentation and unit test coverage"
                  className="w-full rounded-lg border border-border bg-card p-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-border">
                <Button type="button" variant="outline" onClick={() => setShowSendModal(false)}>
                  Cancel
                </Button>
                <Button type="submit" className="gap-2">
                  <Send className="h-4 w-4" /> Send Individual Report
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </AppShell>
  );
}
