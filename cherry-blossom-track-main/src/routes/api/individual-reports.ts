import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { getStore, saveStore } from "@/lib/task-report-store";
import type { Database } from "@/integrations/supabase/types";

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

export const Route = createFileRoute("/api/individual-reports")({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        try {
          const url = new URL(request.url);
          const email = url.searchParams.get("email")?.trim().toLowerCase();
          const userId = url.searchParams.get("userId")?.trim();
          const isAdmin = url.searchParams.get("isAdmin") === "true";

          const reportsMap = new Map<string, IndividualReport>();

          // 1. Fetch from Supabase if connected
          const supabase = getSupabaseClient();
          if (supabase) {
            try {
              let query = supabase.from("individual_reports" as any).select("*").order("created_at", { ascending: false });
              const { data, error } = await query;
              if (data && !error && Array.isArray(data)) {
                for (const row of data as any[]) {
                  const mapped: IndividualReport = {
                    id: row.id,
                    recipientEmail: (row.recipient_email || row.recipientEmail || "").trim().toLowerCase(),
                    recipientName: row.recipient_name || row.recipientName || "",
                    recipientUserId: row.recipient_user_id || row.recipientUserId || undefined,
                    senderEmail: row.sender_email || row.senderEmail || undefined,
                    senderName: row.sender_name || row.senderName || undefined,
                    senderUserId: row.sender_user_id || row.senderUserId || undefined,
                    title: row.title || "",
                    feedback: row.feedback || "",
                    rating: row.rating || "Meets Expectations",
                    assignedTasks: row.assigned_tasks || row.assignedTasks || "",
                    dateSent: row.date_sent || (row.created_at ? new Date(row.created_at).toISOString().split("T")[0] : new Date().toISOString().split("T")[0]),
                  };
                  reportsMap.set(mapped.id, mapped);
                }
              }
            } catch (sbErr) {
              console.warn("[API Individual Reports DB fetch note]:", sbErr);
            }
          }

          // 2. Merge with local file store
          const store = getStore();
          for (const rep of store.individualReports || []) {
            if (!reportsMap.has(rep.id)) {
              reportsMap.set(rep.id, {
                ...rep,
                recipientEmail: rep.recipientEmail?.trim().toLowerCase(),
              });
            }
          }

          let list = Array.from(reportsMap.values());

          // 3. Filter for specific recipient if not admin
          if (!isAdmin && (email || userId)) {
            list = list.filter((r) => {
              const rEmail = r.recipientEmail?.trim().toLowerCase();
              const matchEmail = Boolean(email && rEmail && rEmail === email);
              const matchUserId = Boolean(userId && r.recipientUserId && r.recipientUserId === userId);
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
            JSON.stringify({
              success: false,
              message: err?.message || "Failed to fetch individual reports.",
            }),
            { status: 500, headers: { "Content-Type": "application/json" } },
          );
        }
      },
      POST: async ({ request }: { request: Request }) => {
        try {
          const body = await request.json();
          const report: IndividualReport = body?.report;

          if (!report || !report.recipientEmail?.trim() || !report.title?.trim()) {
            return new Response(
              JSON.stringify({
                success: false,
                message: "Recipient email and report title are required.",
              }),
              { status: 400, headers: { "Content-Type": "application/json" } },
            );
          }

          const sanitizedReport: IndividualReport = {
            id: report.id || `ind-${Date.now()}`,
            recipientEmail: report.recipientEmail.trim().toLowerCase(),
            recipientName: report.recipientName?.trim() || report.recipientEmail.trim(),
            recipientUserId: report.recipientUserId || undefined,
            senderEmail: report.senderEmail?.trim() || undefined,
            senderName: report.senderName?.trim() || "Workspace Admin",
            senderUserId: report.senderUserId || undefined,
            title: report.title.trim(),
            feedback: report.feedback?.trim() || "Good overall sprint performance.",
            rating: report.rating || "Meets Expectations",
            assignedTasks: report.assignedTasks?.trim() || "",
            dateSent:
              report.dateSent ||
              new Date().toISOString().split("T")[0] ||
              new Date().toLocaleDateString(),
          };

          // 1. Save to Supabase table
          const supabase = getSupabaseClient();
          if (supabase) {
            try {
              await supabase.from("individual_reports" as any).insert({
                recipient_email: sanitizedReport.recipientEmail,
                recipient_name: sanitizedReport.recipientName,
                recipient_user_id: sanitizedReport.recipientUserId || null,
                sender_email: sanitizedReport.senderEmail || null,
                sender_name: sanitizedReport.senderName || null,
                sender_user_id: sanitizedReport.senderUserId || null,
                title: sanitizedReport.title,
                feedback: sanitizedReport.feedback,
                rating: sanitizedReport.rating,
                assigned_tasks: sanitizedReport.assignedTasks,
                date_sent: sanitizedReport.dateSent,
              } as any);
            } catch (dbErr) {
              console.warn("[API Individual Reports DB insert note]:", dbErr);
            }
          }

          // 2. Save to local store fallback
          const store = getStore();
          store.individualReports = [
            sanitizedReport,
            ...store.individualReports.filter((r) => r.id !== sanitizedReport.id),
          ];
          saveStore(store);

          return new Response(
            JSON.stringify({
              success: true,
              report: sanitizedReport,
              message: "Individual report delivered successfully.",
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        } catch (err: any) {
          console.error("[API Individual Reports POST Error]", err);
          return new Response(
            JSON.stringify({
              success: false,
              message: err?.message || "Failed to save individual report.",
            }),
            { status: 500, headers: { "Content-Type": "application/json" } },
          );
        }
      },
    },
  },
});
