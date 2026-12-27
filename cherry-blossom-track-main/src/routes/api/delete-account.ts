import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export const Route = createFileRoute("/api/delete-account")({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        try {
          const authHeader = request.headers.get("authorization");
          if (!authHeader || !authHeader.startsWith("Bearer ")) {
            return new Response(
              JSON.stringify({ success: false, message: "Unauthorized: Missing authentication token." }),
              { status: 401, headers: { "Content-Type": "application/json" } }
            );
          }

          const token = authHeader.replace("Bearer ", "").trim();
          const SUPABASE_URL = process.env["SUPABASE_URL"] || process.env["VITE_SUPABASE_URL"];
          const SUPABASE_PUBLISHABLE_KEY = process.env["SUPABASE_PUBLISHABLE_KEY"] || process.env["VITE_SUPABASE_PUBLISHABLE_KEY"];
          const SUPABASE_SERVICE_ROLE_KEY = process.env["SUPABASE_SERVICE_ROLE_KEY"];

          if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
            return new Response(
              JSON.stringify({ success: false, message: "Server Supabase configuration missing." }),
              { status: 500, headers: { "Content-Type": "application/json" } }
            );
          }

          // Verify caller JWT using Supabase client
          const userClient = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
            global: { headers: { Authorization: `Bearer ${token}` } },
            auth: { persistSession: false, autoRefreshToken: false },
          });

          const { data: { user }, error: authError } = await userClient.auth.getUser(token);
          if (authError || !user) {
            return new Response(
              JSON.stringify({ success: false, message: "Unauthorized: Invalid or expired session." }),
              { status: 401, headers: { "Content-Type": "application/json" } }
            );
          }

          const body = await request.json().catch(() => ({}));
          const targetUserId = body?.userId || user.id;

          // Check if caller is deleting self or is admin
          const isSelf = targetUserId === user.id;
          let isAdmin = false;

          const { data: callerProfile } = await userClient
            .from("profiles")
            .select("role")
            .eq("user_id", user.id)
            .maybeSingle();

          if (callerProfile?.role === "ADMIN") {
            isAdmin = true;
          }

          if (!isSelf && !isAdmin) {
            return new Response(
              JSON.stringify({ success: false, message: "Forbidden: You can only delete your own account." }),
              { status: 403, headers: { "Content-Type": "application/json" } }
            );
          }

          // Use admin client if service role key exists, or DB RPC
          if (SUPABASE_SERVICE_ROLE_KEY) {
            const adminClient = createClient<Database>(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
              auth: { persistSession: false, autoRefreshToken: false },
            });

            // Check if target is sole admin
            const { data: targetProfile } = await adminClient
              .from("profiles")
              .select("role")
              .eq("user_id", targetUserId)
              .maybeSingle();

            if (targetProfile?.role === "ADMIN") {
              const { count } = await adminClient
                .from("profiles")
                .select("id", { count: "exact", head: true })
                .eq("role", "ADMIN");

              if (count !== null && count <= 1) {
                return new Response(
                  JSON.stringify({
                    success: false,
                    message: "Cannot delete the last remaining administrator account. Promote another admin first.",
                  }),
                  { status: 400, headers: { "Content-Type": "application/json" } }
                );
              }
            }

            // Cleanup user data
            await adminClient.from("attendance").delete().eq("user_id", targetUserId);
            await adminClient.from("work_sessions").delete().eq("user_id", targetUserId);
            await adminClient.from("user_roles").delete().eq("user_id", targetUserId);
            await adminClient.from("profiles").delete().eq("user_id", targetUserId);
            await adminClient.from("chat_messages").update({ sender_name: "Former Member", sender_avatar: null }).eq("sender_id", targetUserId);

            // Delete auth user
            const { error: delAuthErr } = await adminClient.auth.admin.deleteUser(targetUserId);
            if (delAuthErr) {
              console.error("[Delete Account Admin Error]", delAuthErr);
            }
          } else {
            // Fallback to database RPC
            const { error: rpcError } = await (userClient.rpc as any)("delete_user_account", {
              user_id_to_delete: targetUserId,
            });

            if (rpcError) {
              return new Response(
                JSON.stringify({ success: false, message: rpcError.message }),
                { status: 400, headers: { "Content-Type": "application/json" } }
              );
            }
          }

          return new Response(
            JSON.stringify({ success: true, message: "Account deleted successfully." }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        } catch (err: any) {
          console.error("[API Delete Account Exception]", err);
          return new Response(
            JSON.stringify({ success: false, message: err?.message || "Internal server error deleting account." }),
            { status: 500, headers: { "Content-Type": "application/json" } }
          );
        }
      },
    },
  },
});
