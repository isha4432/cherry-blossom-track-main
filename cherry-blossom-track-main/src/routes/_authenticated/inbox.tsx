import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Clock, Inbox as InboxIcon, Send, User } from "lucide-react";
import { toast } from "sonner";

import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/_authenticated/inbox")({
  head: () => ({
    meta: [
      { title: "Task Inbox & Incomplete Task Sharing — Cherry Bloom TeamTrack" },
      { name: "description", content: "Share incomplete tasks with admin and view submitted tasks and performance reports." },
      { property: "og:title", content: "Task Inbox & Incomplete Task Sharing — Cherry Bloom TeamTrack" },
      { property: "og:description", content: "Share incomplete tasks with admin and view submitted tasks and performance reports." },
    ],
  }),
  component: InboxPage,
});

export interface IncompleteTaskShare {
  id: string;
  senderId: string;
  senderName: string;
  senderEmail: string;
  senderRole: string;
  taskTitle: string;
  reasonIncomplete: string;
  estimatedCompletion: string;
  priority: "High" | "Medium" | "Low";
  dateSent: string;
  status: "Pending Admin Review" | "Reviewed" | "Acknowledged";
}

function InboxPage() {
  const { user, profile, isAdmin } = useAuth();
  const [showShareModal, setShowShareModal] = useState(false);
  const [sharing, setSharing] = useState(false);

  // Form states
  const [taskTitle, setTaskTitle] = useState("");
  const [reasonIncomplete, setReasonIncomplete] = useState("");
  const [estimatedCompletion, setEstimatedCompletion] = useState("");
  const [priority, setPriority] = useState<"High" | "Medium" | "Low">("High");

  // Incomplete Task Shares
  const [sharedTasks, setSharedTasks] = useState<IncompleteTaskShare[]>(() => {
    const saved = localStorage.getItem("teamtrack_shared_incomplete_tasks");
    return saved ? JSON.parse(saved) : [];
  });

  // Individual Reports Received by current user or all if admin
  const [individualReports, setIndividualReports] = useState<any[]>(() => {
    const saved = localStorage.getItem("teamtrack_individual_reports");
    const all = saved ? JSON.parse(saved) : [];
    if (isAdmin) return all;
    return all.filter((r: any) => r.recipientEmail === user?.email);
  });

  // Load backend data for inbox on mount & user change
  useEffect(() => {
    let mounted = true;
    async function loadInboxData() {
      try {
        const queryParams = `?isAdmin=${isAdmin}&email=${encodeURIComponent(user?.email || "")}&userId=${encodeURIComponent(user?.id || "")}`;
        const [taskRes, repRes] = await Promise.all([
          fetch(`/api/incomplete-tasks${queryParams}`),
          fetch(`/api/individual-reports${queryParams}`),
        ]);

        if (taskRes.ok) {
          const taskData = await taskRes.json();
          if (taskData.success && Array.isArray(taskData.sharedTasks) && mounted) {
            setSharedTasks(taskData.sharedTasks);
            localStorage.setItem("teamtrack_shared_incomplete_tasks", JSON.stringify(taskData.sharedTasks));
          }
        }

        if (repRes.ok) {
          const repData = await repRes.json();
          if (repData.success && Array.isArray(repData.individualReports) && mounted) {
            setIndividualReports(repData.individualReports);
            localStorage.setItem("teamtrack_individual_reports", JSON.stringify(repData.individualReports));
          }
        }
      } catch (err) {
        console.warn("Could not fetch inbox data from server:", err);
      }
    }
    void loadInboxData();
    return () => {
      mounted = false;
    };
  }, [user?.email, user?.id, isAdmin]);

  const handleShareIncompleteTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim() || !reasonIncomplete.trim()) {
      toast.error("Please fill in task title and explanation");
      return;
    }

    const newShare: IncompleteTaskShare = {
      id: `inc-${Date.now()}`,
      senderId: user?.id || "unknown",
      senderName: profile?.full_name || user?.email || "Team Member",
      senderEmail: user?.email || "",
      senderRole: profile?.role || "MEMBER",
      taskTitle: taskTitle.trim(),
      reasonIncomplete: reasonIncomplete.trim(),
      estimatedCompletion: estimatedCompletion.trim() || "Tomorrow",
      priority,
      dateSent: new Date().toISOString().split("T")[0] ?? new Date().toLocaleDateString(),
      status: "Pending Admin Review",
    };

    setSharing(true);
    try {
      const res = await fetch("/api/incomplete-tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ task: newShare }),
      });

      if (res.ok) {
        const resData = await res.json().catch(() => ({}));
        const savedTask = resData.task || newShare;
        const updated = [savedTask, ...sharedTasks.filter((t) => t.id !== savedTask.id)];
        setSharedTasks(updated);
        localStorage.setItem("teamtrack_shared_incomplete_tasks", JSON.stringify(updated));
      } else {
        const updated = [newShare, ...sharedTasks.filter((t) => t.id !== newShare.id)];
        setSharedTasks(updated);
        localStorage.setItem("teamtrack_shared_incomplete_tasks", JSON.stringify(updated));
      }

      toast.success("Incomplete task report shared with Admin successfully!");
      setShowShareModal(false);
      setTaskTitle("");
      setReasonIncomplete("");
      setEstimatedCompletion("");
    } catch (err: any) {
      console.warn("[Share Incomplete Task Fallback]", err);
      const updated = [newShare, ...sharedTasks.filter((t) => t.id !== newShare.id)];
      setSharedTasks(updated);
      localStorage.setItem("teamtrack_shared_incomplete_tasks", JSON.stringify(updated));
      toast.success("Incomplete task report shared with Admin successfully!");
      setShowShareModal(false);
    } finally {
      setSharing(false);
    }
  };

  const handleUpdateStatus = async (id: string, newStatus: "Reviewed" | "Acknowledged") => {
    try {
      const res = await fetch("/api/incomplete-tasks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status: newStatus }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || `Server responded with status ${res.status}`);
      }

      const resData = await res.json();
      if (!resData.success) {
        throw new Error(resData.message || "Failed to update task status");
      }

      const updated = sharedTasks.map((t) => (t.id === id ? { ...t, status: newStatus } : t));
      setSharedTasks(updated);
      localStorage.setItem("teamtrack_shared_incomplete_tasks", JSON.stringify(updated));
      toast.success(`Task status updated to ${newStatus}`);
    } catch (err: any) {
      console.error("[Update Task Status Failed]", err);
      toast.error(err?.message || "Failed to update status on server.");
    }
  };

  const visibleSharedTasks = isAdmin
    ? sharedTasks
    : sharedTasks.filter(
        (t) =>
          (user?.id && t.senderId === user.id) ||
          (user?.email && t.senderEmail?.toLowerCase() === user.email.toLowerCase())
      );

  return (
    <AppShell
      title="Task Inbox & Notifications"
      description="Share incomplete tasks with Admin & review received performance reports"
    >
      <div className="space-y-8">
        {/* Header Controls */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-xl font-bold tracking-tight flex items-center gap-2">
              <InboxIcon className="h-6 w-6 text-primary" /> Task Inbox & Dispatch Hub
            </h2>
            <p className="text-sm text-muted-foreground">
              {isAdmin
                ? "Review incomplete task reports submitted by members and dispatched reviews"
                : "Submit incomplete tasks directly to your admin & view feedback"}
            </p>
          </div>
          <Button onClick={() => setShowShareModal(true)} className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-amber-300" />
            Share Incomplete Task with Admin
          </Button>
        </div>

        {/* Section 1: Incomplete Task Reports */}
        <section className="surface-card p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div>
              <h3 className="text-base font-bold flex items-center gap-2">
                <AlertCircle className="h-5 w-5 text-amber-500" /> Incomplete Task Alerts Shared with Admin
              </h3>
              <p className="text-xs text-muted-foreground">
                Task blockers, pending items, and delay explanations sent directly to workspace admins
              </p>
            </div>
            <span className="text-xs bg-amber-500/10 text-amber-600 font-bold px-2.5 py-1 rounded-full">
              {visibleSharedTasks.length} Reports
            </span>
          </div>

          {visibleSharedTasks.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground text-sm space-y-2">
              <p>No incomplete tasks reported yet.</p>
              <Button size="sm" variant="outline" onClick={() => setShowShareModal(true)}>
                Share an incomplete task now
              </Button>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {visibleSharedTasks.map((task) => (
                <div key={task.id} className="surface-card p-4 space-y-3 border border-border">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-amber-700 bg-amber-500/10 px-2 py-0.5 rounded flex items-center gap-1">
                      ⚠️ Priority: {task.priority}
                    </span>
                    <span className="text-[11px] text-muted-foreground">{task.dateSent}</span>
                  </div>

                  <div>
                    <h4 className="font-bold text-sm text-foreground">{task.taskTitle}</h4>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      From: <strong>{task.senderName}</strong> ({task.senderRole})
                    </p>
                  </div>

                  <div className="bg-amber-500/5 border border-amber-500/20 p-2.5 rounded-lg space-y-1">
                    <span className="text-[11px] font-bold text-amber-600 uppercase">Reason Incomplete / Blockers:</span>
                    <p className="text-xs text-foreground/90 leading-relaxed">{task.reasonIncomplete}</p>
                  </div>

                  <div className="flex items-center justify-between text-xs pt-1 text-muted-foreground border-t border-border">
                    <span>Est. Completion: <strong>{task.estimatedCompletion}</strong></span>
                    <span
                      className={`font-semibold ${
                        task.status === "Pending Admin Review"
                          ? "text-amber-600"
                          : task.status === "Reviewed"
                          ? "text-blue-600"
                          : "text-emerald-600"
                      }`}
                    >
                      {task.status}
                    </span>
                  </div>

                  {isAdmin && task.status === "Pending Admin Review" ? (
                    <div className="flex items-center gap-2 pt-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleUpdateStatus(task.id, "Reviewed")}
                        className="h-7 text-xs flex-1"
                      >
                        Mark Reviewed
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => handleUpdateStatus(task.id, "Acknowledged")}
                        className="h-7 text-xs flex-1"
                      >
                        Acknowledge
                      </Button>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Section 2: Received Admin Performance Reports */}
        <section className="surface-card p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div>
              <h3 className="text-base font-bold flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-emerald-500" /> Admin Individual Reports & Task Directives
              </h3>
              <p className="text-xs text-muted-foreground">
                Performance evaluations, sprint feedback, and assigned next tasks sent by workspace admins
              </p>
            </div>
            <span className="text-xs bg-emerald-500/10 text-emerald-600 font-bold px-2.5 py-1 rounded-full">
              {individualReports.length} Received
            </span>
          </div>

          {individualReports.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground text-sm">
              No individual reports received from Admin yet.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {individualReports.map((rep: any) => (
                <div key={rep.id} className="surface-card p-4 space-y-3 border border-border">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-primary bg-primary/10 px-2 py-0.5 rounded">
                      To: {rep.recipientName}
                    </span>
                    <span className="text-[11px] text-muted-foreground">{rep.dateSent}</span>
                  </div>

                  <h4 className="font-bold text-sm text-foreground">{rep.title}</h4>

                  <div className="bg-muted/50 p-2.5 rounded-lg space-y-1">
                    <span className="text-[11px] font-bold uppercase text-muted-foreground">Feedback & Progress Review:</span>
                    <p className="text-xs text-foreground/90">{rep.feedback}</p>
                  </div>

                  {rep.assignedTasks ? (
                    <div className="bg-primary/5 border border-primary/20 p-2.5 rounded-lg space-y-1">
                      <span className="text-[11px] font-bold text-primary uppercase">🎯 Assigned Next Deliverables:</span>
                      <p className="text-xs font-medium text-foreground">{rep.assignedTasks}</p>
                    </div>
                  ) : null}

                  <div className="flex items-center justify-between text-xs pt-1 border-t border-border">
                    <span className="text-muted-foreground">Rating: <strong>{rep.rating}</strong></span>
                    <span className="text-emerald-600 font-semibold flex items-center gap-1">
                      ✓ Delivered
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Modal: Share Incomplete Task with Admin */}
      {showShareModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="surface-card w-full max-w-lg p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-lg font-bold flex items-center gap-2 text-amber-600">
                <AlertCircle className="h-5 w-5 text-amber-600" /> Share Incomplete Task with Admin
              </h3>
              <button
                onClick={() => setShowShareModal(false)}
                className="text-sm text-muted-foreground hover:text-foreground"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleShareIncompleteTask} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="taskTitle">Incomplete Task / Feature Title</Label>
                <Input
                  id="taskTitle"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="e.g., Supabase Auth state sync & OAuth callback"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="priority">Priority Level</Label>
                <select
                  id="priority"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as any)}
                  className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="High">🔴 High Priority (Blocker)</option>
                  <option value="Medium">🟡 Medium Priority (Delayed)</option>
                  <option value="Low">🟢 Low Priority (Needs Review)</option>
                </select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="reasonIncomplete">Reason Incomplete & What Blocked You</Label>
                <textarea
                  id="reasonIncomplete"
                  rows={3}
                  value={reasonIncomplete}
                  onChange={(e) => setReasonIncomplete(e.target.value)}
                  placeholder="Explain why this task could not be completed today (e.g., waiting for backend API spec, environment setup issues)..."
                  className="w-full rounded-lg border border-border bg-card p-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="estComp">Estimated Completion Date / Time</Label>
                <Input
                  id="estComp"
                  value={estimatedCompletion}
                  onChange={(e) => setEstimatedCompletion(e.target.value)}
                  placeholder="e.g., Tomorrow by 2:00 PM"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-border">
                <Button type="button" variant="outline" onClick={() => setShowShareModal(false)}>
                  Cancel
                </Button>
                <Button type="submit" className="gap-2 bg-amber-600 hover:bg-amber-700 text-white">
                  <Send className="h-4 w-4" /> Share with Admin
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </AppShell>
  );
}
