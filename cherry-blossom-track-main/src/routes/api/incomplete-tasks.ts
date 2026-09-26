import { createServerFileRoute } from "@tanstack/react-start/server";
import { getStore, saveStore } from "@/lib/task-report-store";
import type { IncompleteTaskShare } from "@/routes/_authenticated/inbox";

export const ServerRoute = createServerFileRoute("/api/incomplete-tasks")({
  GET: async ({ request }) => {
    try {
      const url = new URL(request.url);
      const email = url.searchParams.get("email")?.toLowerCase();
      const userId = url.searchParams.get("userId");
      const isAdmin = url.searchParams.get("isAdmin") === "true";

      const store = getStore();
      let list = store.sharedIncompleteTasks;

      // If user is not admin, filter to tasks sent by this user
      if (!isAdmin && (email || userId)) {
        list = list.filter((t) => {
          const matchEmail = email && t.senderEmail?.toLowerCase() === email;
          const matchUserId = userId && t.senderId === userId;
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
        JSON.stringify({ success: false, message: err?.message || "Failed to fetch incomplete tasks." }),
        { status: 500, headers: { "Content-Type": "application/json" } }
      );
    }
  },
  POST: async ({ request }) => {
    try {
      const body = await request.json();
      const task: IncompleteTaskShare = body?.task;

      if (!task || !task.taskTitle?.trim() || !task.reasonIncomplete?.trim()) {
        return new Response(
          JSON.stringify({ success: false, message: "Task title and explanation are required." }),
          { status: 400, headers: { "Content-Type": "application/json" } }
        );
      }

      const store = getStore();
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
        dateSent: task.dateSent || new Date().toISOString().split("T")[0] || new Date().toLocaleDateString(),
        status: task.status || "Pending Admin Review",
      };

      store.sharedIncompleteTasks = [
        sanitizedTask,
        ...store.sharedIncompleteTasks.filter((t) => t.id !== sanitizedTask.id),
      ];
      saveStore(store);

      return new Response(
        JSON.stringify({ success: true, task: sanitizedTask, message: "Incomplete task alert saved successfully." }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    } catch (err: any) {
      console.error("[API Incomplete Tasks POST Error]", err);
      return new Response(
        JSON.stringify({ success: false, message: err?.message || "Failed to save incomplete task." }),
        { status: 500, headers: { "Content-Type": "application/json" } }
      );
    }
  },
  PATCH: async ({ request }) => {
    try {
      const body = await request.json();
      const { id, status } = body;

      if (!id || !status) {
        return new Response(
          JSON.stringify({ success: false, message: "Task ID and updated status are required." }),
          { status: 400, headers: { "Content-Type": "application/json" } }
        );
      }

      const store = getStore();
      let updatedTask: IncompleteTaskShare | null = null;
      store.sharedIncompleteTasks = store.sharedIncompleteTasks.map((t) => {
        if (t.id === id) {
          updatedTask = { ...t, status };
          return updatedTask;
        }
        return t;
      });

      if (!updatedTask) {
        return new Response(
          JSON.stringify({ success: false, message: `Task with id ${id} not found.` }),
          { status: 404, headers: { "Content-Type": "application/json" } }
        );
      }

      saveStore(store);

      return new Response(
        JSON.stringify({ success: true, task: updatedTask, message: "Task status updated successfully." }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    } catch (err: any) {
      console.error("[API Incomplete Tasks PATCH Error]", err);
      return new Response(
        JSON.stringify({ success: false, message: err?.message || "Failed to update incomplete task." }),
        { status: 500, headers: { "Content-Type": "application/json" } }
      );
    }
  },
});
