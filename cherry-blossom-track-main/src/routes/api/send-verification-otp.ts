import { createFileRoute } from "@tanstack/react-router";
import { sendVerificationEmail } from "@/lib/email-service";
import {
  checkRateLimit,
  createVerificationRecord,
  generateVerificationCode,
} from "@/lib/verification-store";

export const Route = createFileRoute("/api/send-verification-otp")({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        try {
          const body = await request.json().catch(() => ({}));
          const email = body?.email ? String(body.email).trim().toLowerCase() : "";
          const fullName = body?.fullName ? String(body.fullName).trim() : "Team Member";

          if (!email || !email.includes("@")) {
            return new Response(
              JSON.stringify({
                success: false,
                message: "Please provide a valid email address.",
              }),
              { status: 400, headers: { "Content-Type": "application/json" } },
            );
          }

          // 1. Check rate limit / cooldown
          const rateLimit = checkRateLimit(email);
          if (!rateLimit.allowed) {
            return new Response(
              JSON.stringify({
                success: false,
                message: `Please wait ${rateLimit.cooldownRemaining} seconds before requesting another verification email.`,
                cooldownRemaining: rateLimit.cooldownRemaining,
              }),
              { status: 429, headers: { "Content-Type": "application/json" } },
            );
          }

          // 2. Generate secure 6-digit code
          const code = generateVerificationCode();

          // 3. Save to store with 15-min expiry and 60s cooldown
          await createVerificationRecord(email, code, fullName);

          // 4. Send email via Email Service (Resend / SMTP / Diagnostics)
          const sendResult = await sendVerificationEmail({
            email,
            code,
            fullName,
          });

          if (!sendResult.success) {
            return new Response(
              JSON.stringify({
                success: false,
                message: sendResult.error || "Failed to deliver email through provider.",
                provider: sendResult.provider,
              }),
              { status: 500, headers: { "Content-Type": "application/json" } },
            );
          }

          const isDev = sendResult.provider === "development";
          return new Response(
            JSON.stringify({
              success: true,
              message: isDev
                ? "Verification code generated in development mode. To deliver real emails to Gmail, please configure RESEND_API_KEY in your .env file."
                : "Verification code sent to your Gmail inbox! Please check your inbox and Spam folder.",
              cooldownSeconds: 60,
              provider: sendResult.provider,
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        } catch (err: unknown) {
          const errorMsg = err instanceof Error ? err.message : "Internal server error";
          console.error("[API send-verification-otp error]:", err);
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
