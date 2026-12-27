import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { getStore, saveStore } from "@/lib/task-report-store";
import type { IncompleteTaskShare } from "@/routes/_authenticated/inbox";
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

export const Route = createFileRoute("/api/incomplete-tasks")({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        try {
          const url = new URL(request.url);
          const email = url.searchParams.get("email")?.trim().toLowerCase();
          const userId = url.searchParams.get("userId")?.trim();
          const isAdmin = url.searchParams.get("isAdmin") === "true";

          const tasksMap = new Map<string, IncompleteTaskShare>();

          // 1. Fetch from Supabase if available
          const supabase = getSupabaseClient();
          if (supabase) {
            try {
              const { data, error } = await supabase
                .from("incomplete_tasks" as any)
                .select("*")
                .order("created_at", { ascending: false });

              if (data && !error && Array.isArray(data)) {
                for (const row of data as any[]) {
                  const mapped: IncompleteTaskShare = {
                    id: row.id,
                    senderId: row.sender_id || "unknown",
                    senderName: row.sender_name || "Team Member",
                    senderEmail: (row.sender_email || "").trim().toLowerCase(),
                    senderRole: row.sender_role || "MEMBER",
                    taskTitle: row.task_title || "",
                    reasonIncomplete: row.reason_incomplete || "",
                    estimatedCompletion: row.estimated_completion || "Tomorrow",
                    priority: row.priority || "High",
                    dateSent:
                      row.date_sent ||
                      (row.created_at
                        ? new Date(row.created_at).toISOString().split("T")[0]
                        : new Date().toISOString().split("T")[0]),
                    status: row.status || "Pending Admin Review",
                  };
                  tasksMap.set(mapped.id, mapped);
                }
              }
            } catch (sbErr) {
              console.warn("[API Incomplete Tasks DB fetch note]:", sbErr);
            }
          }

          // 2. Merge with local store
          const store = getStore();
          for (const task of store.sharedIncompleteTasks || []) {
            if (!tasksMap.has(task.id)) {
              tasksMap.set(task.id, {
                ...task,
                senderEmail: task.senderEmail?.trim().toLowerCase(),
              });
            }
          }

          let list = Array.from(tasksMap.values());

          // 3. Filter for specific user if not admin
          if (!isAdmin && (email || userId)) {
            list = list.filter((t) => {
              const tEmail = t.senderEmail?.trim().toLowerCase();
              const matchEmail = Boolean(email && tEmail && tEmail === email);
              const matchUserId = Boolean(userId && t.senderId && t.senderId === userId);
              return matchEmail || matchUserId;
            });
          }

          return new Response(JSON.stringify({ success: true, sharedTasks: list }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        } catch (err: any) {
          console.error("[API Incomplete Tasks GET Error]", err);
          return new Response(
            JSON.stringify({
              success: false,
              message: err?.message || "Failed to fetch incomplete tasks.",
            }),
            { status: 500, headers: { "Content-Type": "application/json" } },
          );
        }
      },
      POST: async ({ request }: { request: Request }) => {
        try {
          const body = await request.json();
          const task: IncompleteTaskShare = body?.task;

          if (!task || !task.taskTitle?.trim() || !task.reasonIncomplete?.trim()) {
            return new Response(
              JSON.stringify({
                success: false,
                message: "Task title and explanation are required.",
              }),
              { status: 400, headers: { "Content-Type": "application/json" } },
            );
          }

          const sanitizedTask: IncompleteTaskShare = {
            id: task.id || `inc-${Date.now()}`,
            senderId: task.senderId || "unknown",
            senderName: task.senderName?.trim() || "Team Member",
            senderEmail: task.senderEmail?.trim().toLowerCase() || "",
            senderRole: task.senderRole || "MEMBER",
            taskTitle: task.taskTitle.trim(),
            reasonIncomplete: task.reasonIncomplete.trim(),
            estimatedCompletion: task.estimatedCompletion?.trim() || "Tomorrow",
            priority: task.priority || "High",
            dateSent:
              task.dateSent ||
              new Date().toISOString().split("T")[0] ||
              new Date().toLocaleDateString(),
            status: task.status || "Pending Admin Review",
          };

          // 1. Save to Supabase table
          const supabase = getSupabaseClient();
          if (supabase) {
            try {
              await supabase.from("incomplete_tasks" as any).insert({
                sender_id: sanitizedTask.senderId,
                sender_name: sanitizedTask.senderName,
                sender_email: sanitizedTask.senderEmail,
                sender_role: sanitizedTask.senderRole,
                task_title: sanitizedTask.taskTitle,
                reason_incomplete: sanitizedTask.reasonIncomplete,
                estimated_completion: sanitizedTask.estimatedCompletion,
                priority: sanitizedTask.priority,
                date_sent: sanitizedTask.dateSent,
                status: sanitizedTask.status,
              } as any);
            } catch (dbErr) {
              console.warn("[API Incomplete Tasks DB insert note]:", dbErr);
            }
          }

          // 2. Save to local store fallback
          const store = getStore();
          store.sharedIncompleteTasks = [
            sanitizedTask,
            ...store.sharedIncompleteTasks.filter((t) => t.id !== sanitizedTask.id),
          ];
          saveStore(store);

          return new Response(
            JSON.stringify({
              success: true,
              task: sanitizedTask,
              message: "Incomplete task alert saved successfully.",
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        } catch (err: any) {
          console.error("[API Incomplete Tasks POST Error]", err);
          return new Response(
            JSON.stringify({
              success: false,
              message: err?.message || "Failed to save incomplete task.",
            }),
            { status: 500, headers: { "Content-Type": "application/json" } },
          );
        }
      },
      PATCH: async ({ request }: { request: Request }) => {
        try {
          const body = await request.json();
          const { id, status } = body;

          if (!id || !status) {
            return new Response(
              JSON.stringify({
                success: false,
                message: "Task ID and updated status are required.",
              }),
              { status: 400, headers: { "Content-Type": "application/json" } },
            );
          }

          // Update Supabase
          const supabase = getSupabaseClient();
          if (supabase) {
            try {
              await supabase
                .from("incomplete_tasks" as any)
                .update({ status } as any)
                .eq("id", id);
            } catch (dbErr) {
              console.warn("[API Incomplete Tasks DB patch note]:", dbErr);
            }
          }

          // Update local store
          const store = getStore();
          let updatedTask: IncompleteTaskShare | null = null;
          store.sharedIncompleteTasks = store.sharedIncompleteTasks.map((t) => {
            if (t.id === id) {
              updatedTask = { ...t, status };
              return updatedTask;
            }
            return t;
          });

          saveStore(store);

          return new Response(
            JSON.stringify({
              success: true,
              task: updatedTask || { id, status },
              message: "Task status updated successfully.",
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        } catch (err: any) {
          console.error("[API Incomplete Tasks PATCH Error]", err);
          return new Response(
            JSON.stringify({
              success: false,
              message: err?.message || "Failed to update incomplete task.",
            }),
            { status: 500, headers: { "Content-Type": "application/json" } },
          );
        }
      },
    },
  },
});
