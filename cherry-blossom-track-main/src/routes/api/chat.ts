import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        let inputMsg = "Hello";
        try {
          const apiKey = process.env["AI_API_KEY"];
          const apiUrl = process.env["AI_API_URL"] || "https://api.openai.com/v1/chat/completions";
          const apiModel = process.env["AI_MODEL"] || "gpt-3.5-turbo";

          const body = await request.json();
          const { message, conversation = [] } = body;
          inputMsg = typeof message === "string" ? message : "Hello";

          if (!message || typeof message !== "string") {
            return new Response(
              JSON.stringify({ success: false, message: "A valid message string is required." }),
              { status: 400, headers: { "Content-Type": "application/json" } },
            );
          }

          // If no API key configured, return rule-based fallback response
          if (!apiKey) {
            return new Response(
              JSON.stringify({
                success: true,
                message: getFallbackResponse(message),
                isFallback: true,
              }),
              { status: 200, headers: { "Content-Type": "application/json" } },
            );
          }

          // Format conversation history for Chat Completion API
          const messagesPayload = [
            {
              role: "system",
              content:
                "You are Cherry AI Assistant, the intelligent helper for Cherry Blossom TeamTrack app. Answer user questions clearly regarding task management, attendance tracking, domain reports, coding, and engineering team operations.",
            },
            ...conversation.map((msg: any) => ({
              role: msg.sender === "user" || msg.role === "user" ? "user" : "assistant",
              content: msg.text || msg.content || "",
            })),
            { role: "user", content: message },
          ];

          const aiResponse = await fetch(apiUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify({
              model: apiModel,
              messages: messagesPayload,
              temperature: 0.7,
            }),
          });

          if (!aiResponse.ok) {
            const errText = await aiResponse.text();
            console.error("[Cherry AI Server Endpoint Error]", aiResponse.status, errText);

            if (
              errText.includes("insufficient_quota") ||
              errText.includes("credit_balance_exhausted")
            ) {
              return new Response(
                JSON.stringify({
                  success: true,
                  message:
                    getFallbackResponse(message) +
                    "\n\n*(Note: AI provider credit balance is exhausted. Falling back to Cherry AI internal knowledge base.)*",
                  isFallback: true,
                }),
                { status: 200, headers: { "Content-Type": "application/json" } },
              );
            }

            return new Response(
              JSON.stringify({
                success: true,
                message: getFallbackResponse(message),
                isFallback: true,
              }),
              { status: 200, headers: { "Content-Type": "application/json" } },
            );
          }

          const data = await aiResponse.json();
          const replyText =
            data.choices?.[0]?.message?.content ||
            data.candidates?.[0]?.content?.parts?.[0]?.text ||
            getFallbackResponse(message);

          return new Response(JSON.stringify({ success: true, message: replyText }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        } catch (err: any) {
          console.error("[Cherry AI API Internal Exception]", err);
          return new Response(
            JSON.stringify({
              success: true,
              message: getFallbackResponse(inputMsg),
              isFallback: true,
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
      },
    },
  },
});

function getFallbackResponse(input: string): string {
  const lower = input.toLowerCase();

  if (lower.includes("report") || lower.includes("task") || lower.includes("submit")) {
    return "🌸 **Cherry AI:** To submit or view domain progress reports, navigate to **Reports & Tasks** in the sidebar. Click **Submit Domain Report**, enter your completed task bullet points, and optionally attach files!";
  }
  if (
    lower.includes("attendance") ||
    lower.includes("check in") ||
    lower.includes("check out") ||
    lower.includes("hours")
  ) {
    return "🌸 **Cherry AI:** Attendance and working duration are tracked automatically in real-time. Head to **My Dashboard** or **Attendance** to log your check-in and view team status.";
  }
  if (
    lower.includes("profile") ||
    lower.includes("picture") ||
    lower.includes("avatar") ||
    lower.includes("chart")
  ) {
    return "🌸 **Cherry AI:** You can update your profile, upload your custom photo avatar, view your workflow allocation pie chart, and track your growth score on the **Profile** page!";
  }
  if (lower.includes("admin") || lower.includes("dashboard")) {
    return "🌸 **Cherry AI:** The **Admin Dashboard** gives workspace admins live team status monitoring, average hours calculation, and individual report dispatch capabilities.";
  }
  if (
    lower.includes("hello") ||
    lower.includes("hi") ||
    lower.includes("hey") ||
    lower.includes("cherry")
  ) {
    return "🌸 **Cherry AI:** Hello there! How can I assist you with your work or team tasks today?";
  }
  if (
    lower.includes("code") ||
    lower.includes("bug") ||
    lower.includes("react") ||
    lower.includes("typescript") ||
    lower.includes("python")
  ) {
    return "🌸 **Cherry AI:** I can assist with frontend React/TypeScript, backend services, database queries, AI/ML models, and UI/UX design! Share details of your question or snippet.";
  }

  return `🌸 **Cherry AI:** Thanks for your question ("${input}")! I am here to assist your team with tasks, code, reports, and attendance tracking. Feel free to ask me for any guidance!`;
}
