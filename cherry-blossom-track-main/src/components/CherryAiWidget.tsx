import { useEffect, useRef, useState } from "react";
import { Bot, Send, Sparkles, X, Minimize2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export interface WidgetMessage {
  id: string;
  sender: "user" | "ai";
  text: string;
  timestamp: string;
}

const KNOWLEDGE_BASE: { keywords: string[]; answer: string }[] = [
  // Platform & TeamTrack
  {
    keywords: ["report", "task", "submit", "upload report", "file"],
    answer:
      "🌸 **Cherry AI:** To submit a domain progress report:\n1. Click **Reports & Tasks** in the left sidebar.\n2. Click the **Submit Domain Report** button.\n3. Enter your title, select your domain (Frontend/Backend/AI/UIUX), list completed tasks (one per line), and attach files if needed.",
  },
  {
    keywords: ["attendance", "check in", "check out", "login", "logout", "hours"],
    answer:
      "🌸 **Cherry AI:** Attendance & working duration are calculated in real-time:\n• Go to **My Dashboard** or **Attendance** to log your check-in or check-out.\n• Supports **Office**, **Remote**, and **Hybrid** working types.\n• Admins can monitor live working hours across the team.",
  },
  {
    keywords: ["profile", "avatar", "photo", "picture", "delete profile", "account"],
    answer:
      "🌸 **Cherry AI:** On your **Profile** page, you can:\n• Upload or change your custom photo avatar.\n• View your **Workflow Allocation Pie Chart** & growth quote.\n• Edit your default working type.\n• Delete your profile account in the Danger Zone if needed.",
  },
  {
    keywords: ["admin", "individual", "send report"],
    answer:
      "🌸 **Cherry AI:** Admins have live oversight on the **Admin Dashboard**:\n• See live online status and average worked hours.\n• Click **Send Report** next to any member to send individual feedback or assigned tasks directly!",
  },
  // Frontend Domain
  {
    keywords: ["frontend", "react", "vite", "tailwind", "css", "router", "typescript"],
    answer:
      "🌸 **Cherry AI (Frontend Domain):**\n• Built with **React 19**, **TanStack Router** (file-based routes), **Vite 8**, **Tailwind CSS v4**, and **TypeScript**.\n• Components use CSS variables for theme switching and rich glassmorphism surface cards.",
  },
  // Backend Domain
  {
    keywords: ["backend", "supabase", "database", "postgres", "sql", "rls", "auth", "drizzle"],
    answer:
      "🌸 **Cherry AI (Backend Domain):**\n• Powered by **Supabase PostgreSQL** & **Drizzle ORM**.\n• Row Level Security (RLS) protects `profiles`, `attendance`, and `work_sessions` tables.\n• Password reset uses `resetPasswordForEmail` with secure token redirect.",
  },
  // AI / ML Domain
  {
    keywords: ["aiml", "ai", "ml", "machine learning", "model", "python", "anomaly"],
    answer:
      "🌸 **Cherry AI (AI/ML Domain):**\n• Tracks attendance pattern shifts using Isolation Forest models.\n• Processes working timestamp features to flag anomalies and compute team productivity metrics.",
  },
  // DevOps Domain
  {
    keywords: [
      "devops",
      "docker",
      "ci",
      "cd",
      "deploy",
      "pipeline",
      "infrastructure",
      "cloud",
      "kubernetes",
    ],
    answer:
      "🌸 **Cherry AI (DevOps Domain):**\n• Infrastructure & CI/CD pipeline management, containerized deployments with Docker, automated build scripts, and cloud server orchestration.",
  },
  // UI / UX Domain
  {
    keywords: ["uiux", "ui", "ux", "design", "font", "color", "theme"],
    answer:
      "🌸 **Cherry AI (UI/UX Domain):**\n• Styled with curated Manrope typography, smooth dark mode contrast, and vibrant status pills.\n• Implements intuitive workflow cards, pie charts, and micro-interactions for a premium experience.",
  },
];

export function CherryAiWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [inputText, setInputText] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [messages, setMessages] = useState<WidgetMessage[]>(() => {
    const saved = localStorage.getItem("cherry_widget_messages");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        // Fallback initial
      }
    }
    return [
      {
        id: "w-msg-1",
        sender: "ai",
        text: "Hello! 🌸 I am Cherry AI Assistant. Ask me any question about Frontend, Backend, AI/ML, UI/UX, or TeamTrack features!",
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      },
    ];
  });

  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages.length, isOpen, isTyping]);

  const saveMessages = (msgs: WidgetMessage[]) => {
    setMessages(msgs);
    localStorage.setItem("cherry_widget_messages", JSON.stringify(msgs));
  };

  const getTrainedAnswer = (query: string): string => {
    const lower = query.toLowerCase();
    for (const item of KNOWLEDGE_BASE) {
      if (item.keywords.some((k) => lower.includes(k))) {
        return item.answer;
      }
    }
    return `🌸 **Cherry AI:** Thanks for asking! For "${query}", I recommend checking the **Reports & Tasks**, **Attendance**, or **Profile** tabs. Feel free to specify if your question is about Frontend, Backend, AI/ML, or UI/UX!`;
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const query = inputText.trim();
    if (!query) return;

    const timeStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const userMsg: WidgetMessage = {
      id: `w-user-${Date.now()}`,
      sender: "user",
      text: query,
      timestamp: timeStr,
    };

    const nextMsgs = [...messages, userMsg];
    saveMessages(nextMsgs);
    setInputText("");
    setIsTyping(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: query,
          conversation: messages.slice(-6).map((m) => ({ role: m.sender, text: m.text })),
        }),
      });

      let aiReplyText = "";
      if (res.ok) {
        const data = await res.json();
        aiReplyText = data.message || getTrainedAnswer(query);
      } else {
        aiReplyText = getTrainedAnswer(query);
      }

      const aiMsg: WidgetMessage = {
        id: `w-ai-${Date.now()}`,
        sender: "ai",
        text: aiReplyText,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };
      saveMessages([...nextMsgs, aiMsg]);
    } catch {
      const fallbackMsg: WidgetMessage = {
        id: `w-ai-${Date.now()}`,
        sender: "ai",
        text: getTrainedAnswer(query),
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };
      saveMessages([...nextMsgs, fallbackMsg]);
    } finally {
      setIsTyping(false);
    }
  };

  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end">
      {/* Floating Chatbot Window */}
      {isOpen ? (
        <div className="mb-4 h-[490px] w-96 max-w-[calc(100vw-2rem)] flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl transition-all duration-300 animate-in fade-in slide-in-from-bottom-4">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-border bg-gradient-to-r from-primary to-purple-600 px-4 py-3 text-primary-foreground">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20 text-lg">
                🌸
              </div>
              <div>
                <h3 className="text-sm font-bold leading-none">Cherry AI Assistant</h3>
                <span className="text-[10px] opacity-90">
                  Trained on Frontend, Backend, AI/ML & UI/UX
                </span>
              </div>
            </div>
            <button
              onClick={() => setIsOpen(false)}
              className="rounded-lg p-1 text-primary-foreground/80 hover:bg-white/20 hover:text-white transition-colors"
              title="Close chat"
            >
              <Minimize2 className="h-4 w-4" />
            </button>
          </div>

          {/* Messages Feed */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-muted/20 text-xs">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex gap-2 ${m.sender === "user" ? "flex-row-reverse" : "flex-row"}`}
              >
                {m.sender === "ai" ? (
                  <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-primary-foreground font-bold shrink-0 text-xs shadow-sm">
                    🌸
                  </div>
                ) : null}

                <div
                  className={`max-w-[80%] rounded-2xl p-3 space-y-1 ${
                    m.sender === "user"
                      ? "bg-primary text-primary-foreground rounded-tr-none"
                      : "bg-card border border-border text-foreground rounded-tl-none shadow-sm"
                  }`}
                >
                  <p className="leading-relaxed whitespace-pre-wrap">{m.text}</p>
                  <p className="text-[9px] opacity-70 text-right">{m.timestamp}</p>
                </div>
              </div>
            ))}

            {isTyping ? (
              <div className="flex items-center gap-2 text-muted-foreground italic pl-2 text-xs">
                <Bot className="h-3.5 w-3.5 text-primary animate-pulse" />
                <span>Cherry AI is generating answer…</span>
              </div>
            ) : null}
            <div ref={chatEndRef} />
          </div>

          {/* Form Input */}
          <form
            onSubmit={handleSend}
            className="flex items-center gap-2 border-t border-border bg-card p-3"
          >
            <Input
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Ask Cherry AI a question..."
              className="text-xs flex-1"
            />
            <Button type="submit" size="icon" className="h-9 w-9 shrink-0">
              <Send className="h-4 w-4" />
            </Button>
          </form>
        </div>
      ) : null}

      {/* Floating Circular Trigger Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="group relative flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-tr from-primary via-purple-600 to-pink-500 text-primary-foreground shadow-2xl transition-all duration-300 hover:scale-110 active:scale-95 focus:outline-none"
        title="Open Cherry AI Assistant"
      >
        <span className="text-2xl transition-transform group-hover:rotate-12">🌸</span>
        <span className="absolute -top-1 -right-1 flex h-4 w-4">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75"></span>
          <span className="relative inline-flex h-4 w-4 rounded-full bg-emerald-500 border-2 border-card"></span>
        </span>
      </button>
    </div>
  );
}
