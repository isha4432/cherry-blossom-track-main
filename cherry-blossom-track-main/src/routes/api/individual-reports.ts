import { createServerFileRoute } from "@tanstack/react-start/server";
import { getStore, saveStore } from "@/lib/task-report-store";
import type { IndividualReport } from "@/routes/_authenticated/admin";

export const ServerRoute = createServerFileRoute("/api/individual-reports")({
  GET: async ({ request }) => {
    try {
      const url = new URL(request.url);
      const email = url.searchParams.get("email")?.toLowerCase();
      const userId = url.searchParams.get("userId");
      const isAdmin = url.searchParams.get("isAdmin") === "true";

      const store = getStore();
      let list = store.individualReports;

      // If specific recipient requested and not global admin view, filter to intended recipient
      if (!isAdmin && (email || userId)) {
        list = list.filter((r) => {
          const matchEmail = email && r.recipientEmail?.toLowerCase() === email;
          const matchUserId = userId && r.recipientUserId && r.recipientUserId === userId;
          return matchEmail || matchUserId;
        });
      }

      return new Response(JSON.stringify({ success: true, individualReports: list }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    } catch (err: any) {
      console.error("[API Individual Reports GET Error]", err);
      return new Response(
        JSON.stringify({ success: false, message: err?.message || "Failed to fetch individual reports." }),
        { status: 500, headers: { "Content-Type": "application/json" } }
      );
    }
  },
  POST: async ({ request }) => {
    try {
      const body = await request.json();
      const report: IndividualReport = body?.report;

      if (!report || !report.recipientEmail?.trim() || !report.title?.trim()) {
        return new Response(
          JSON.stringify({ success: false, message: "Recipient email and report title are required." }),
          { status: 400, headers: { "Content-Type": "application/json" } }
        );
      }

      const store = getStore();
      const sanitizedReport: IndividualReport = {
        id: report.id || `ind-${Date.now()}`,
        recipientEmail: report.recipientEmail.trim().toLowerCase(),
        recipientName: report.recipientName?.trim() || report.recipientEmail.trim(),
        recipientUserId: report.recipientUserId,
        senderEmail: report.senderEmail,
        senderName: report.senderName,
        senderUserId: report.senderUserId,
        title: report.title.trim(),
        feedback: report.feedback?.trim() || "Good overall sprint performance.",
        rating: report.rating || "Meets Expectations",
        assignedTasks: report.assignedTasks?.trim() || "",
        dateSent: report.dateSent || new Date().toISOString().split("T")[0] || new Date().toLocaleDateString(),
      };

      // Prepend to individual reports and persist
      store.individualReports = [
        sanitizedReport,
        ...store.individualReports.filter((r) => r.id !== sanitizedReport.id),
      ];
      saveStore(store);

      return new Response(
        JSON.stringify({ success: true, report: sanitizedReport, message: "Individual report delivered successfully." }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    } catch (err: any) {
      console.error("[API Individual Reports POST Error]", err);
      return new Response(
        JSON.stringify({ success: false, message: err?.message || "Failed to save individual report." }),
        { status: 500, headers: { "Content-Type": "application/json" } }
      );
    }
  },
});
