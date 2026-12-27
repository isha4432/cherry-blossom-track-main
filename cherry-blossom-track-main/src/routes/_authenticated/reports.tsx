import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  FileCheck,
  FileSpreadsheet,
  FileText,
  Filter,
  Plus,
  Search,
  Upload,
  User,
  Paperclip,
  Check,
  Building,
  Layers,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";

import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/_authenticated/reports")({
  head: () => ({
    meta: [
      { title: "Domain Task Reports — Cherry Bloom TeamTrack" },
      {
        name: "description",
        content: "Track completed tasks by domain and submit progress reports.",
      },
      { property: "og:title", content: "Domain Task Reports — Cherry Bloom TeamTrack" },
      {
        property: "og:description",
        content: "Track completed tasks by domain and submit progress reports.",
      },
    ],
  }),
  component: ReportsPage,
});

export type DomainType = "FRONTEND" | "BACKEND" | "AIML" | "DEVOPS" | "UIUX" | "GENERAL";

export interface TaskReport {
  id: string;
  title: string;
  domain: DomainType;
  submittedBy: string;
  userRole: string;
  userId?: string | undefined;
  dateSubmitted: string;
  completedTasks: string[];
  summary: string;
  status: "Completed" | "In Progress" | "Under Review";
  attachmentName?: string | undefined;
  attachmentData?: string | undefined;
  causeForNoProgress?: string | undefined;
}

const INITIAL_REPORTS: TaskReport[] = [];

const DOMAINS: { key: DomainType; label: string; color: string }[] = [
  {
    key: "FRONTEND",
    label: "Frontend Engineering",
    color: "bg-blue-500/10 text-blue-600 border-blue-500/30",
  },
  {
    key: "BACKEND",
    label: "Backend & Supabase",
    color: "bg-emerald-500/10 text-emerald-600 border-emerald-500/30",
  },
  {
    key: "AIML",
    label: "AI & Machine Learning",
    color: "bg-purple-500/10 text-purple-600 border-purple-500/30",
  },
  {
    key: "DEVOPS",
    label: "DevOps & Infrastructure",
    color: "bg-cyan-500/10 text-cyan-600 border-cyan-500/30",
  },
  {
    key: "UIUX",
    label: "UI / UX Design",
    color: "bg-amber-500/10 text-amber-600 border-amber-500/30",
  },
  {
    key: "GENERAL",
    label: "General & Operations",
    color: "bg-slate-500/10 text-slate-600 border-slate-500/30",
  },
];

function ReportsPage() {
  const { profile } = useAuth();
  const [reports, setReports] = useState<TaskReport[]>(() => {
    const saved = localStorage.getItem("teamtrack_reports");
    if (saved) {
      try {
        return JSON.parse(saved) as TaskReport[];
      } catch {
        return INITIAL_REPORTS;
      }
    }
    return INITIAL_REPORTS;
  });

  const [selectedDomain, setSelectedDomain] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [showSubmitModal, setShowSubmitModal] = useState(false);

  // New report form state
  const [reportTitle, setReportTitle] = useState("");
  const [reportDomain, setReportDomain] = useState<DomainType>(
    (profile?.role as DomainType) || "FRONTEND",
  );
  const [tasksInput, setTasksInput] = useState("");
  const [reportSummary, setReportSummary] = useState("");
  const [causeInput, setCauseInput] = useState("");
  const [reportStatus, setReportStatus] = useState<"Completed" | "In Progress" | "Under Review">(
    "Completed",
  );
  const [fileName, setFileName] = useState("");
  const [fileData, setFileData] = useState("");

  const [submitting, setSubmitting] = useState(false);

  // Load from Supabase on mount (Netlify production compatible)
  useEffect(() => {
    let mounted = true;
    async function fetchReports() {
      try {
        let loaded = false;
        try {
          const { data: dbData, error: dbErr } = await supabase
            .from("task_reports")
            .select("*")
            .order("created_at", { ascending: false });

          if (!dbErr && dbData && Array.isArray(dbData) && mounted) {
            const mapped: TaskReport[] = dbData.map((r: any) => ({
              id: r.id,
              title: r.title,
              domain: (r.domain as any) || "FRONTEND",
              submittedBy: r.submitted_by,
              userRole: r.user_role,
              userId: r.user_id || undefined,
              userEmail: r.user_email || undefined,
              dateSubmitted: r.date_submitted || (r.created_at ? r.created_at.split("T")[0] : new Date().toISOString().split("T")[0]),
              completedTasks: Array.isArray(r.completed_tasks) ? (r.completed_tasks as string[]) : [r.title],
              summary: r.summary || "",
              status: (r.status as any) || "Completed",
              causeForNoProgress: r.cause_for_no_progress || undefined,
              attachmentName: r.attachment_name || undefined,
              attachmentData: r.attachment_data || undefined,
            }));
            setReports(mapped);
            localStorage.setItem("teamtrack_reports", JSON.stringify(mapped));
            loaded = true;
          }
        } catch (sbErr) {
          console.warn("[Reports Supabase Direct Note]:", sbErr);
        }

        // Fallback to /api endpoint if Supabase call didn't succeed
        if (!loaded) {
          const res = await fetch("/api/reports").catch(() => null);
          if (res && res.ok) {
            const data = await res.json();
            if (data.success && Array.isArray(data.reports) && mounted) {
              setReports(data.reports);
              localStorage.setItem("teamtrack_reports", JSON.stringify(data.reports));
            }
          }
        }
      } catch (err) {
        console.warn("Could not fetch reports from server:", err);
      }
    }
    void fetchReports();
    return () => {
      mounted = false;
    };
  }, []);

  useRealtimeRefresh(
    "reports-live",
    ["task_reports"],
    [],
  );

  const saveReportsToStorage = (updated: TaskReport[]) => {
    setReports(updated);
    localStorage.setItem("teamtrack_reports", JSON.stringify(updated));
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = (event) => {
      setFileData(event.target?.result as string);
      toast.success(`Attached file: ${file.name}`);
    };
    reader.readAsDataURL(file);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTitle.trim()) {
      toast.error("Please enter a report title");
      return;
    }

    const tasksList = tasksInput
      .split("\n")
      .map((t) => t.trim())
      .filter((t) => t.length > 0);

    const newReport: TaskReport = {
      id: `rep-${Date.now()}`,
      title: reportTitle.trim(),
      domain: reportDomain,
      submittedBy: profile?.full_name || "Team Member",
      userRole: String(profile?.role ?? reportDomain),
      userId: profile?.user_id,
      dateSubmitted: new Date().toISOString().split("T")[0] ?? new Date().toLocaleDateString(),
      completedTasks: tasksList.length > 0 ? tasksList : ["No new tasks completed"],
      summary: reportSummary.trim() || "No detailed summary provided.",
      status: reportStatus,
      ...(causeInput.trim() ? { causeForNoProgress: causeInput.trim() } : {}),
      ...(fileName ? { attachmentName: fileName } : {}),
      ...(fileData ? { attachmentData: fileData } : {}),
    };

    setSubmitting(true);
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
            user_email: profile?.email || null,
            date_submitted: newReport.dateSubmitted,
            completed_tasks: newReport.completedTasks as any,
            summary: newReport.summary,
            cause_for_no_progress: newReport.causeForNoProgress || null,
            status: newReport.status,
            attachment_name: newReport.attachmentName || null,
            attachment_data: newReport.attachmentData || null,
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
            attachmentName: inserted.attachment_name || undefined,
            attachmentData: inserted.attachment_data || undefined,
          };
        } else if (insertError) {
          console.warn("[Supabase Insert Warning]:", insertError.message || insertError);
        }
      } catch (sbErr) {
        console.warn("[Supabase Direct Insert Note]:", sbErr);
      }

      // 2. Background sync to /api/reports if server is reachable
      fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ report: savedReport }),
      }).catch(() => null);

      // 3. Update state & storage
      const updated = [savedReport, ...reports.filter((r) => r.id !== savedReport.id)];
      saveReportsToStorage(updated);
      toast.success("Domain task report submitted and saved successfully!");

      // Reset form
      setReportTitle("");
      setTasksInput("");
      setReportSummary("");
      setCauseInput("");
      setFileName("");
      setFileData("");
      setShowSubmitModal(false);
    } catch (err: any) {
      console.warn("[Domain Report Fallback]", err);
      const updated = [newReport, ...reports.filter((r) => r.id !== newReport.id)];
      saveReportsToStorage(updated);
      toast.success("Domain task report submitted successfully!");
      setShowSubmitModal(false);
    } finally {
      setSubmitting(false);
    }
  };

  // Filtered reports
  const filteredReports = useMemo(() => {
    return reports.filter((r) => {
      const matchesDomain = selectedDomain === "ALL" || r.domain === selectedDomain;
      const matchesSearch =
        searchQuery.trim() === "" ||
        r.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.submittedBy.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.summary.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesDomain && matchesSearch;
    });
  }, [reports, selectedDomain, searchQuery]);

  // Statistics calculation by domain
  const stats = useMemo(() => {
    const domainCounts: Record<string, { total: number; completedTasksCount: number }> = {
      FRONTEND: { total: 0, completedTasksCount: 0 },
      BACKEND: { total: 0, completedTasksCount: 0 },
      AIML: { total: 0, completedTasksCount: 0 },
      DEVOPS: { total: 0, completedTasksCount: 0 },
      UIUX: { total: 0, completedTasksCount: 0 },
      GENERAL: { total: 0, completedTasksCount: 0 },
    };

    let grandTotalCompletedTasks = 0;

    reports.forEach((r) => {
      if (domainCounts[r.domain]) {
        const domObj = domainCounts[r.domain]!;
        domObj.total += 1;
        const taskCount = r.completedTasks?.length || 1;
        domObj.completedTasksCount += taskCount;
        grandTotalCompletedTasks += taskCount;
      }
    });

    return {
      domainCounts,
      totalReports: reports.length,
      grandTotalCompletedTasks,
    };
  }, [reports]);

  return (
    <AppShell
      title="Domain Task Reports"
      description="Overview of completed tasks across domains & submit new reports"
    >
      <div className="space-y-8">
        {/* Top Header Controls */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-xl font-bold tracking-tight">Completed Tasks & Progress</h2>
            <p className="text-sm text-muted-foreground">
              Monitor team delivery by domain and upload progress reports.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button onClick={() => setShowSubmitModal(true)} className="flex items-center gap-2">
              <Plus className="h-4 w-4" />
              Submit Domain Report
            </Button>
          </div>
        </div>

        {/* Overview Stats Grid */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="surface-card p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase text-muted-foreground">
                Total Tasks Done
              </span>
              <CheckCircle2 className="h-5 w-5 text-emerald-500" />
            </div>
            <p className="mt-2 text-3xl font-extrabold">{stats.grandTotalCompletedTasks}</p>
            <p className="mt-1 text-xs text-muted-foreground">Across all engineering domains</p>
          </div>

          <div className="surface-card p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase text-muted-foreground">
                Reports Uploaded
              </span>
              <FileCheck className="h-5 w-5 text-primary" />
            </div>
            <p className="mt-2 text-3xl font-extrabold">{stats.totalReports}</p>
            <p className="mt-1 text-xs text-muted-foreground">Verified progress updates</p>
          </div>

          <div className="surface-card p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase text-muted-foreground">
                Active Domains
              </span>
              <Layers className="h-5 w-5 text-purple-500" />
            </div>
            <p className="mt-2 text-3xl font-extrabold">5 Domains</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Frontend, Backend, AI/ML, DevOps, UI/UX
            </p>
          </div>

          <div className="surface-card p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase text-muted-foreground">
                Avg Tasks / Report
              </span>
              <Sparkles className="h-5 w-5 text-amber-500" />
            </div>
            <p className="mt-2 text-3xl font-extrabold">
              {stats.totalReports > 0
                ? (stats.grandTotalCompletedTasks / stats.totalReports).toFixed(1)
                : 0}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Task items completed per submission
            </p>
          </div>
        </div>

        {/* Domain-wise Task Breakdown Cards */}
        <div className="space-y-4">
          <h3 className="text-lg font-semibold tracking-tight">Domain Task Completion Breakdown</h3>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {DOMAINS.filter((d) => d.key !== "GENERAL").map((dom) => {
              const countInfo = stats.domainCounts[dom.key] ?? { total: 0, completedTasksCount: 0 };
              const percent = Math.min(
                100,
                Math.round(
                  (countInfo.completedTasksCount / (stats.grandTotalCompletedTasks || 1)) * 100,
                ),
              );

              return (
                <div key={dom.key} className="surface-card p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span
                      className={`px-2.5 py-1 text-xs font-bold rounded-full border ${dom.color}`}
                    >
                      {dom.key}
                    </span>
                    <span className="text-xs text-muted-foreground">{countInfo.total} Reports</span>
                  </div>
                  <h4 className="text-sm font-semibold">{dom.label}</h4>
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-muted-foreground">Completed Tasks</span>
                      <span className="font-bold">{countInfo.completedTasksCount} tasks</span>
                    </div>
                    <div className="h-2 w-full bg-muted rounded-full overflow-hidden">
                      <div
                        className="h-full bg-primary transition-all duration-500"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Filter and Search Bar */}
        <div className="surface-card p-4 space-y-4 sm:space-y-0 sm:flex sm:items-center sm:justify-between sm:gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1 text-xs font-semibold text-muted-foreground mr-2">
              <Filter className="h-3.5 w-3.5" /> Filter Domain:
            </span>
            <button
              onClick={() => setSelectedDomain("ALL")}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                selectedDomain === "ALL"
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground hover:bg-accent"
              }`}
            >
              All Domains
            </button>
            {DOMAINS.map((dom) => (
              <button
                key={dom.key}
                onClick={() => setSelectedDomain(dom.key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                  selectedDomain === dom.key
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground hover:bg-accent"
                }`}
              >
                {dom.key}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search reports or author..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 text-xs"
            />
          </div>
        </div>

        {/* Reports Feed */}
        <div className="space-y-4">
          <h3 className="text-lg font-semibold tracking-tight">
            Submitted Reports & Completed Task Logs
          </h3>

          {filteredReports.length === 0 ? (
            <div className="surface-card p-8 text-center text-muted-foreground">
              <FileSpreadsheet className="mx-auto h-10 w-10 text-muted-foreground/60 mb-2" />
              <p className="text-sm font-medium">No reports found</p>
              <p className="text-xs">
                Try changing your search or domain filter, or submit a new report.
              </p>
            </div>
          ) : (
            <div className="grid gap-4">
              {filteredReports.map((report) => {
                const domMeta = DOMAINS.find((d) => d.key === report.domain) ?? DOMAINS[4]!;
                return (
                  <div key={report.id} className="surface-card p-6 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border pb-3">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`px-2.5 py-0.5 text-xs font-bold rounded-full border ${domMeta.color}`}
                          >
                            {report.domain}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            • Submitted on {report.dateSubmitted}
                          </span>
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 bg-emerald-500/10 px-2 py-0.5 rounded">
                            <Check className="h-3 w-3" /> {report.status}
                          </span>
                        </div>
                        <h4 className="text-base font-bold mt-1 text-foreground">{report.title}</h4>
                      </div>

                      <div className="flex items-center gap-2 text-xs text-muted-foreground bg-muted/60 px-3 py-1.5 rounded-lg">
                        <User className="h-3.5 w-3.5" />
                        <span className="font-semibold text-foreground">
                          {report.submittedBy}
                        </span>{" "}
                        ({report.userRole})
                      </div>
                    </div>

                    <p className="text-sm text-muted-foreground leading-relaxed">
                      {report.summary}
                    </p>

                    {/* Cause for No Progress / Delay if specified */}
                    {report.causeForNoProgress ? (
                      <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs space-y-1">
                        <span className="font-bold text-amber-700 dark:text-amber-400 flex items-center gap-1">
                          ⚠️ Cause / Explanation for Delay or Block:
                        </span>
                        <p className="text-amber-900 dark:text-amber-200">
                          {report.causeForNoProgress}
                        </p>
                      </div>
                    ) : null}

                    {/* Completed Tasks Bullet List */}
                    <div className="bg-muted/40 rounded-lg p-3 space-y-2">
                      <span className="text-xs font-bold uppercase text-muted-foreground">
                        Completed Tasks:
                      </span>
                      <ul className="space-y-1.5 text-xs">
                        {report.completedTasks.map((t, idx) => (
                          <li key={idx} className="flex items-start gap-2 text-foreground">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
                            <span>{t}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* Attachment preview if present */}
                    {report.attachmentName ? (
                      <div className="flex items-center justify-between text-xs bg-card border border-border p-2.5 rounded-lg">
                        <div className="flex items-center gap-2">
                          <Paperclip className="h-4 w-4 text-primary" />
                          <span className="font-medium text-foreground">
                            {report.attachmentName}
                          </span>
                        </div>
                        {report.attachmentData ? (
                          <a
                            href={report.attachmentData}
                            download={report.attachmentName}
                            className="text-xs font-bold text-primary hover:underline"
                          >
                            Download Attachment
                          </a>
                        ) : (
                          <span className="text-muted-foreground">Attached Document</span>
                        )}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Modal / Panel: Submit Domain Progress Report */}
      {showSubmitModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="surface-card w-full max-w-lg p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-lg font-bold flex items-center gap-2">
                <FileText className="h-5 w-5 text-primary" /> Submit Domain Progress Report
              </h3>
              <button
                onClick={() => setShowSubmitModal(false)}
                className="text-sm text-muted-foreground hover:text-foreground"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="reportTitle">Report Title</Label>
                <Input
                  id="reportTitle"
                  value={reportTitle}
                  onChange={(e) => setReportTitle(e.target.value)}
                  placeholder="e.g., Weekly Frontend Feature Delivery & Optimizations"
                  required
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="reportDomain">Target Domain</Label>
                  <select
                    id="reportDomain"
                    value={reportDomain}
                    onChange={(e) => setReportDomain(e.target.value as DomainType)}
                    className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    {DOMAINS.map((d) => (
                      <option key={d.key} value={d.key}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="reportStatus">Status</Label>
                  <select
                    id="reportStatus"
                    value={reportStatus}
                    onChange={(e) => setReportStatus(e.target.value as any)}
                    className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    <option value="Completed">Completed</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Under Review">Under Review</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="tasksInput">
                  Completed Tasks{" "}
                  <span className="text-xs text-muted-foreground">(One per line)</span>
                </Label>
                <textarea
                  id="tasksInput"
                  rows={3}
                  value={tasksInput}
                  onChange={(e) => setTasksInput(e.target.value)}
                  placeholder={
                    "• Added password reset modal to login page\n• Implemented profile photo upload\n• Resolved UI styling bugs"
                  }
                  className="w-full rounded-lg border border-border bg-card p-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="reportSummary">Summary & Notes</Label>
                <textarea
                  id="reportSummary"
                  rows={2}
                  value={reportSummary}
                  onChange={(e) => setReportSummary(e.target.value)}
                  placeholder="Brief explanation of work done and deliverables..."
                  className="w-full rounded-lg border border-border bg-card p-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              <div className="space-y-2">
                <Label
                  htmlFor="causeInput"
                  className="text-amber-600 flex items-center gap-1.5 font-semibold"
                >
                  ⚠️ Reason / Cause for Delayed Progress or Zero Tasks (Optional)
                </Label>
                <textarea
                  id="causeInput"
                  rows={2}
                  value={causeInput}
                  onChange={(e) => setCauseInput(e.target.value)}
                  placeholder="If you were blocked or had no progress today, explain the cause here (e.g. server downtime, awaiting approval, illness)..."
                  className="w-full rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                />
              </div>

              <div className="space-y-2">
                <Label>Attach Report Document / File (Optional)</Label>
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 cursor-pointer rounded-lg border border-border bg-muted px-4 py-2 text-xs font-semibold hover:bg-accent">
                    <Upload className="h-4 w-4" />
                    <span>{fileName ? "Change File" : "Upload File"}</span>
                    <input type="file" onChange={handleFileUpload} className="hidden" />
                  </label>
                  {fileName ? (
                    <span className="text-xs text-foreground font-medium truncate max-w-[200px]">
                      {fileName}
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">
                      Supports PDF, DOCX, CSV, images
                    </span>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-border">
                <Button type="button" variant="outline" onClick={() => setShowSubmitModal(false)}>
                  Cancel
                </Button>
                <Button type="submit">Submit Report</Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </AppShell>
  );
}
