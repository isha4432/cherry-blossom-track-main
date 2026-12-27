import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { verifyCode } from "@/lib/verification-store";
import type { Database } from "@/integrations/supabase/types";

export const Route = createFileRoute("/api/verify-otp")({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        try {
          const body = await request.json().catch(() => ({}));
          const email = body?.email ? String(body.email).trim().toLowerCase() : "";
          const code = body?.code ? String(body.code).trim() : "";

          if (!email || !code) {
            return new Response(
              JSON.stringify({
                success: false,
                message: "Email address and 6-digit verification code are required.",
              }),
              { status: 400, headers: { "Content-Type": "application/json" } },
            );
          }

          // 1. Verify code against store
          const result = await verifyCode(email, code);

          if (!result.valid) {
            return new Response(
              JSON.stringify({
                success: false,
                message: result.message,
              }),
              { status: 400, headers: { "Content-Type": "application/json" } },
            );
          }

          // 2. Best-effort confirm in Supabase if service role key is available
          try {
            const supabaseUrl = process.env["SUPABASE_URL"] || process.env["VITE_SUPABASE_URL"];
            const serviceKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];

            if (supabaseUrl && serviceKey) {
              const adminSupabase = createClient<Database>(supabaseUrl, serviceKey, {
                auth: { persistSession: false, autoRefreshToken: false },
              });

              // Search for user by email in auth
              const { data: usersData } = await adminSupabase.auth.admin.listUsers();
              const targetUser = usersData?.users?.find(
                (u) => u.email?.toLowerCase() === email,
              );

              if (targetUser?.id) {
                await adminSupabase.auth.admin.updateUserById(targetUser.id, {
                  email_confirm: true,
                });
              }
            }
          } catch (adminErr) {
            console.warn("[API verify-otp admin update note]:", adminErr);
          }

          return new Response(
            JSON.stringify({
              success: true,
              message: "Email successfully verified! You can sign in now.",
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        } catch (err: unknown) {
          const errorMsg = err instanceof Error ? err.message : "Internal server error";
          console.error("[API verify-otp error]:", err);
          return new Response(
            JSON.stringify({
              success: false,
              message: errorMsg,
            }),
            { status: 500, headers: { "Content-Type": "application/json" } },
          );
        }
      },
    },
  },
});
