import { createServerFileRoute } from "@tanstack/react-start/server";
import { getStore, saveStore } from "@/lib/task-report-store";
import type { TaskReport } from "@/routes/_authenticated/reports";

export const ServerRoute = createServerFileRoute("/api/reports")({
  GET: async () => {
    try {
      const store = getStore();
      return new Response(JSON.stringify({ success: true, reports: store.reports }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    } catch (err: any) {
      console.error("[API Reports GET Error]", err);
      return new Response(
        JSON.stringify({ success: false, message: err?.message || "Failed to fetch domain reports." }),
        { status: 500, headers: { "Content-Type": "application/json" } }
      );
    }
  },
  POST: async ({ request }) => {
    try {
      const body = await request.json();
      const report: TaskReport = body?.report;

      if (!report || !report.title?.trim() || !report.domain) {
        return new Response(
          JSON.stringify({ success: false, message: "Valid report title and domain are required." }),
          { status: 400, headers: { "Content-Type": "application/json" } }
        );
      }

      const store = getStore();
      const sanitizedReport: TaskReport = {
        id: report.id || `rep-${Date.now()}`,
        title: report.title.trim(),
        domain: report.domain,
        submittedBy: report.submittedBy || "Team Member",
        userRole: report.userRole || String(report.domain),
        userId: report.userId,
        dateSubmitted: report.dateSubmitted || new Date().toISOString().split("T")[0] || new Date().toLocaleDateString(),
        completedTasks: Array.isArray(report.completedTasks) && report.completedTasks.length > 0
          ? report.completedTasks
          : ["No new tasks completed"],
        summary: report.summary?.trim() || "No detailed summary provided.",
        status: report.status || "Completed",
        ...(report.causeForNoProgress ? { causeForNoProgress: report.causeForNoProgress.trim() } : {}),
        ...(report.attachmentName ? { attachmentName: report.attachmentName } : {}),
        ...(report.attachmentData ? { attachmentData: report.attachmentData } : {}),
      };

      // Prepend to reports list and persist
      store.reports = [sanitizedReport, ...store.reports.filter((r) => r.id !== sanitizedReport.id)];
      saveStore(store);

      return new Response(
        JSON.stringify({ success: true, report: sanitizedReport, message: "Domain report saved successfully." }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    } catch (err: any) {
      console.error("[API Reports POST Error]", err);
      return new Response(
        JSON.stringify({ success: false, message: err?.message || "Failed to save domain report." }),
        { status: 500, headers: { "Content-Type": "application/json" } }
      );
    }
  },
});
