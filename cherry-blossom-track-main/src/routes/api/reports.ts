import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { getStore, saveStore } from "@/lib/task-report-store";
import type { TaskReport } from "@/routes/_authenticated/reports";
import type { Database } from "@/integrations/supabase/types";

function getSupabaseClient() {
  const url = process.env["SUPABASE_URL"] || process.env["VITE_SUPABASE_URL"];
  const key =
    process.env["SUPABASE_SERVICE_ROLE_KEY"] ||
    process.env["SUPABASE_PUBLISHABLE_KEY"] ||
    process.env["VITE_SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) return null;
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export const Route = createFileRoute("/api/reports")({
  server: {
    handlers: {
      GET: async () => {
        try {
          const reportsMap = new Map<string, TaskReport>();

          // 1. Fetch from Supabase if connected
          const supabase = getSupabaseClient();
          if (supabase) {
            try {
              const { data, error } = await supabase
                .from("task_reports" as any)
                .select("*")
                .order("created_at", { ascending: false });

              if (data && !error && Array.isArray(data)) {
                for (const row of data as any[]) {
                  const mapped: TaskReport = {
                    id: row.id,
                    title: row.title || "",
                    domain: row.domain || "FRONTEND",
                    submittedBy: row.submitted_by || "Team Member",
                    userRole: row.user_role || row.domain || "FRONTEND",
                    userId: row.user_id || undefined,
                    dateSubmitted:
                      row.date_submitted ||
                      (row.created_at
                        ? new Date(row.created_at).toISOString().split("T")[0]
                        : new Date().toISOString().split("T")[0]),
                    completedTasks: Array.isArray(row.completed_tasks)
                      ? row.completed_tasks
                      : typeof row.completed_tasks === "string"
                        ? JSON.parse(row.completed_tasks)
                        : ["No new tasks completed"],
                    summary: row.summary || "",
                    status: row.status || "Completed",
                    ...(row.cause_for_no_progress ? { causeForNoProgress: row.cause_for_no_progress } : {}),
                    ...(row.attachment_name ? { attachmentName: row.attachment_name } : {}),
                    ...(row.attachment_data ? { attachmentData: row.attachment_data } : {}),
                  };
                  reportsMap.set(mapped.id, mapped);
                }
              }
            } catch (sbErr) {
              console.warn("[API Reports DB fetch note]:", sbErr);
            }
          }

          // 2. Merge with local store
          const store = getStore();
          for (const rep of store.reports || []) {
            if (!reportsMap.has(rep.id)) {
              reportsMap.set(rep.id, rep);
            }
          }

          return new Response(JSON.stringify({ success: true, reports: Array.from(reportsMap.values()) }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        } catch (err: any) {
          console.error("[API Reports GET Error]", err);
          return new Response(
            JSON.stringify({
              success: false,
              message: err?.message || "Failed to fetch domain reports.",
            }),
            { status: 500, headers: { "Content-Type": "application/json" } },
          );
        }
      },
      POST: async ({ request }: { request: Request }) => {
        try {
          const body = await request.json();
          const report: TaskReport = body?.report;

          if (!report || !report.title?.trim() || !report.domain) {
            return new Response(
              JSON.stringify({
                success: false,
                message: "Valid report title and domain are required.",
              }),
              { status: 400, headers: { "Content-Type": "application/json" } },
            );
          }

          const sanitizedReport: TaskReport = {
            id: report.id || `rep-${Date.now()}`,
            title: report.title.trim(),
            domain: report.domain,
            submittedBy: report.submittedBy || "Team Member",
            userRole: report.userRole || String(report.domain),
            userId: report.userId,
            dateSubmitted:
              report.dateSubmitted ||
              new Date().toISOString().split("T")[0] ||
              new Date().toLocaleDateString(),
            completedTasks:
              Array.isArray(report.completedTasks) && report.completedTasks.length > 0
                ? report.completedTasks
                : ["No new tasks completed"],
            summary: report.summary?.trim() || "No detailed summary provided.",
            status: report.status || "Completed",
            ...(report.causeForNoProgress
              ? { causeForNoProgress: report.causeForNoProgress.trim() }
              : {}),
            ...(report.attachmentName ? { attachmentName: report.attachmentName } : {}),
            ...(report.attachmentData ? { attachmentData: report.attachmentData } : {}),
          };

          // 1. Save to Supabase table
          const supabase = getSupabaseClient();
          if (supabase) {
            try {
              await supabase.from("task_reports" as any).insert({
                title: sanitizedReport.title,
                domain: sanitizedReport.domain,
                submitted_by: sanitizedReport.submittedBy,
                user_role: sanitizedReport.userRole,
                user_id: sanitizedReport.userId || null,
                date_submitted: sanitizedReport.dateSubmitted,
                completed_tasks: sanitizedReport.completedTasks,
                summary: sanitizedReport.summary,
                cause_for_no_progress: sanitizedReport.causeForNoProgress || null,
                status: sanitizedReport.status,
                attachment_name: sanitizedReport.attachmentName || null,
                attachment_data: sanitizedReport.attachmentData || null,
              } as any);
            } catch (dbErr) {
              console.warn("[API Reports DB insert note]:", dbErr);
            }
          }

          // 2. Save to local store fallback
          const store = getStore();
          store.reports = [
            sanitizedReport,
            ...store.reports.filter((r) => r.id !== sanitizedReport.id),
          ];
          saveStore(store);

          return new Response(
            JSON.stringify({
              success: true,
              report: sanitizedReport,
              message: "Domain report saved successfully.",
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        } catch (err: any) {
          console.error("[API Reports POST Error]", err);
          return new Response(
            JSON.stringify({
              success: false,
              message: err?.message || "Failed to save domain report.",
            }),
            { status: 500, headers: { "Content-Type": "application/json" } },
          );
        }
      },
    },
  },
});
