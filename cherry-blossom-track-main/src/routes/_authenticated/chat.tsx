import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  FileText,
  Forward,
  Hash,
  Image as ImageIcon,
  Loader2,
  LogOut,
  MessageSquare,
  Paperclip,
  Plus,
  RefreshCw,
  Send,
  Share2,
  Smile,
  Sparkles,
  User,
  UserCheck,
  UserPlus,
  Users,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";

import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/_authenticated/chat")({
  head: () => ({
    meta: [
      { title: "Team Chat — Cherry Bloom TeamTrack" },
      {
        name: "description",
        content:
          "Real-time group, direct, and Cherry AI Assistant team chat with group invitations, member management, and message forwarding.",
      },
      { property: "og:title", content: "Team Chat — Cherry Bloom TeamTrack" },
      {
        property: "og:description",
        content:
          "Real-time group, direct, and Cherry AI Assistant team chat with group invitations, member management, and message forwarding.",
      },
    ],
  }),
  component: ChatPage,
});

export interface ChatChannel {
  id: string;
  name: string;
  description: string;
  type: "public" | "group" | "direct";
  member_ids: string[];
  pending_invite_ids: string[];
  is_ai: boolean;
  created_by: string | null;
  created_at: string;
}

export interface ChatMessage {
  id: string;
  channel_id: string;
  sender_id: string;
  sender_name: string;
  sender_role: string;
  sender_avatar: string | null;
  content: string;
  image_url: string | null;
  file_name: string | null;
  file_data: string | null;
  is_system: boolean;
  is_ai: boolean;
  created_at: string;
}

const DEFAULT_CHANNELS: ChatChannel[] = [
  {
    id: "general-announcements",
    name: "general-announcements",
    description: "Public team-wide announcements and general discussion",
    type: "public",
    member_ids: [],
    pending_invite_ids: [],
    is_ai: false,
    created_by: null,
    created_at: new Date().toISOString(),
  },
  {
    id: "project-discussion",
    name: "project-discussion",
    description: "Engineering sprint updates and technical collaboration",
    type: "public",
    member_ids: [],
    pending_invite_ids: [],
    is_ai: false,
    created_by: null,
    created_at: new Date().toISOString(),
  },
  {
    id: "dm-ai-cherry",
    name: "Cherry AI Assistant 🌸",
    description: "Ask Cherry AI Assistant for instant task & code help",
    type: "direct",
    member_ids: [],
    pending_invite_ids: [],
    is_ai: true,
    created_by: null,
    created_at: new Date().toISOString(),
  },
];

const EMOJIS = [
  "😀",
  "😊",
  "👍",
  "🎉",
  "🔥",
  "❤️",
  "🚀",
  "👏",
  "💡",
  "✅",
  "💯",
  "⭐",
  "💪",
  "🙌",
  "🎯",
  "✨",
];

function generateCherryResponse(input: string): string {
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

// Ensure default channels exist in Supabase
async function ensureDefaultChannels() {
  try {
    for (const ch of DEFAULT_CHANNELS) {
      await supabase.from("chat_channels").upsert(
        {
          id: ch.id,
          name: ch.name,
          description: ch.description,
          type: ch.type,
          member_ids: ch.member_ids,
          pending_invite_ids: ch.pending_invite_ids,
          is_ai: ch.is_ai,
        },
        { onConflict: "id", ignoreDuplicates: true },
      );
    }
  } catch (err) {
    console.warn("Could not ensure default channels:", err);
  }
}

function ChatPage() {
  const { profile, user, session } = useAuth();
  const queryClient = useQueryClient();

  const currentUserId = profile?.user_id || user?.id || session?.user?.id || "current-user";
  const currentUserName =
    profile?.full_name ||
    (session?.user?.user_metadata ? session.user.user_metadata["full_name"] : undefined) ||
    user?.email?.split("@")[0] ||
    "You";
  const currentUserRole = String(profile?.role ?? "MEMBER");
  const currentUserAvatar = profile?.avatar_url || null;

  const [activeChannelId, setActiveChannelId] = useState<string>("general-announcements");
  const [inputText, setInputText] = useState("");
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showCreateGroupModal, setShowCreateGroupModal] = useState(false);
  const [showAddMemberModal, setShowAddMemberModal] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [aiTyping, setAiTyping] = useState(false);

  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupDesc, setNewGroupDesc] = useState("");
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [memberToAddId, setMemberToAddId] = useState<string>("");

  const [forwardingMsg, setForwardingMsg] = useState<ChatMessage | null>(null);
  const [forwardTargetId, setForwardTargetId] = useState<string>("");

  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [attachedFileName, setAttachedFileName] = useState<string | null>(null);
  const [attachedFileData, setAttachedFileData] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Ensure default channels exist on first load
  useEffect(() => {
    void ensureDefaultChannels();
  }, []);

  // Fetch all channels from Supabase
  const { data: rawChannels = [], isLoading: isLoadingChannels } = useQuery<ChatChannel[]>({
    queryKey: ["chat-channels"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("chat_channels")
        .select("*")
        .order("created_at", { ascending: true });
      if (error) {
        console.warn("chat_channels fetch error:", error);
        return DEFAULT_CHANNELS;
      }
      return (data ?? []) as ChatChannel[];
    },
    staleTime: 1000 * 30,
  });

  // Always merge default channels so none are missing
  const channels = useMemo(() => {
    const map = new Map<string, ChatChannel>();
    DEFAULT_CHANNELS.forEach((ch) => map.set(ch.id, ch));
    rawChannels.forEach((ch) => map.set(ch.id, ch));
    return Array.from(map.values());
  }, [rawChannels]);

  // Fetch messages for current channel
  const {
    data: fetchedMessages = [],
    isLoading: isLoadingMessages,
    isError: isErrorMessages,
    refetch: refetchMessages,
  } = useQuery<ChatMessage[]>({
    queryKey: ["chat-messages", activeChannelId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("chat_messages")
        .select("*")
        .eq("channel_id", activeChannelId)
        .order("created_at", { ascending: true })
        .limit(250);
      if (error) {
        console.warn("chat_messages fetch error:", error);
        return [];
      }
      return (data ?? []) as ChatMessage[];
    },
    staleTime: 1000 * 5,
  });

  // Deduplicate messages by ID
  const currentMessages = useMemo(() => {
    const seen = new Set<string>();
    const deduped: ChatMessage[] = [];
    for (const msg of fetchedMessages) {
      if (!seen.has(msg.id)) {
        seen.add(msg.id);
        deduped.push(msg);
      }
    }
    return deduped;
  }, [fetchedMessages]);

  // Fetch all real team members
  const { data: realTeamMembers = [] } = useQuery({
    queryKey: ["real-chat-team-members"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .neq("status", "Deactivated")
        .order("full_name");
      if (error) return [];
      return data ?? [];
    },
  });

  const otherTeamMembers = useMemo(
    () => realTeamMembers.filter((m) => m.user_id !== currentUserId),
    [realTeamMembers, currentUserId],
  );

  // Real-time subscription to new messages for active channel
  useEffect(() => {
    const channelName = `chat-messages-${activeChannelId}`;
    const sub = supabase
      .channel(channelName)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "chat_messages",
          filter: `channel_id=eq.${activeChannelId}`,
        },
        () => {
          void queryClient.invalidateQueries({ queryKey: ["chat-messages", activeChannelId] });
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(sub);
    };
  }, [activeChannelId, queryClient]);

  // Real-time subscription to channel changes
  useEffect(() => {
    const sub = supabase
      .channel("chat-channels-realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_channels" }, () => {
        void queryClient.invalidateQueries({ queryKey: ["chat-channels"] });
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(sub);
    };
  }, [queryClient]);

  // Scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [currentMessages.length, activeChannelId, aiTyping]);

  const activeChannel =
    channels.find((c) => c.id === activeChannelId) ??
    DEFAULT_CHANNELS.find((c) => c.id === activeChannelId) ??
    DEFAULT_CHANNELS[0]!;

  // Helper to get friendly DM display name
  const getChannelDisplayName = (ch: ChatChannel) => {
    if (ch.type === "direct" && !ch.is_ai) {
      const otherId = ch.member_ids.find((id) => id !== currentUserId);
      if (otherId) {
        const member = realTeamMembers.find((m) => m.user_id === otherId);
        if (member?.full_name) return member.full_name;
      }
    }
    return ch.name;
  };

  // Send a system message
  const sendSystemMessage = async (channelId: string, content: string) => {
    try {
      await supabase.from("chat_messages").insert({
        channel_id: channelId,
        sender_id: "system",
        sender_name: "System Notification",
        sender_role: "SYSTEM",
        content,
        is_system: true,
      });
      void queryClient.invalidateQueries({ queryKey: ["chat-messages", channelId] });
    } catch (err) {
      console.warn("System message send error:", err);
    }
  };

  // Group Creation Handler
  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName.trim()) {
      toast.error("Please enter a group name");
      return;
    }

    const cleanName = newGroupName.trim().toLowerCase().replace(/\s+/g, "-");
    const groupId = `group-${Date.now()}`;
    const memberIds = [...selectedMemberIds, currentUserId].filter(Boolean);

    const { error } = await supabase.from("chat_channels").insert({
      id: groupId,
      name: cleanName,
      description: newGroupDesc.trim() || `Custom group with ${memberIds.length} members`,
      type: "group",
      member_ids: memberIds,
      pending_invite_ids: selectedMemberIds,
      is_ai: false,
      created_by: currentUserId,
    });

    if (error) {
      toast.error("Failed to create group: " + error.message);
      return;
    }

    await sendSystemMessage(
      groupId,
      `🎉 Group #${cleanName} created by ${currentUserName}. ${selectedMemberIds.length} team member invitation(s) sent!`,
    );

    void queryClient.invalidateQueries({ queryKey: ["chat-channels"] });
    setActiveChannelId(groupId);
    setShowCreateGroupModal(false);
    setNewGroupName("");
    setNewGroupDesc("");
    setSelectedMemberIds([]);
    toast.success(`Group chat #${cleanName} created! Invites sent.`);
  };

  // Add Member to Existing Group
  const handleAddMemberToGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberToAddId || activeChannel.type !== "group") return;

    const targetMember = realTeamMembers.find((m) => m.user_id === memberToAddId);
    if (!targetMember) return;

    const currentPending = activeChannel.pending_invite_ids ?? [];
    const currentMemberIds = activeChannel.member_ids ?? [];

    if (currentMemberIds.includes(memberToAddId) || currentPending.includes(memberToAddId)) {
      toast.info("This member is already in the group or has a pending invite.");
      return;
    }

    const { error } = await supabase
      .from("chat_channels")
      .update({ pending_invite_ids: [...currentPending, memberToAddId] })
      .eq("id", activeChannelId);

    if (error) {
      toast.error("Failed to invite: " + error.message);
      return;
    }

    await sendSystemMessage(
      activeChannelId,
      `📩 ${currentUserName} invited ${targetMember.full_name || "Team Member"} to join #${activeChannel.name}. Invitation pending (Stay / Deny).`,
    );

    void queryClient.invalidateQueries({ queryKey: ["chat-channels"] });
    setShowAddMemberModal(false);
    setMemberToAddId("");
    toast.success(`Invitation sent to ${targetMember.full_name}!`);
  };

  // Accept Group Invite ("Stay")
  const handleAcceptInvite = async () => {
    const userId = currentUserId;
    if (!userId) return;

    const currentMembers = activeChannel.member_ids ?? [];
    const currentPending = activeChannel.pending_invite_ids ?? [];

    const { error } = await supabase
      .from("chat_channels")
      .update({
        member_ids: [...new Set([...currentMembers, userId])],
        pending_invite_ids: currentPending.filter((id) => id !== userId),
      })
      .eq("id", activeChannelId);

    if (error) {
      toast.error("Failed to accept invite: " + error.message);
      return;
    }

    await sendSystemMessage(
      activeChannelId,
      `✅ ${currentUserName} chose STAY and joined #${activeChannel.name}.`,
    );
    void queryClient.invalidateQueries({ queryKey: ["chat-channels"] });
    toast.success(`You confirmed STAY in #${activeChannel.name}!`);
  };

  // Decline Group Invite ("Deny") or Leave Group
  const handleDenyOrLeaveGroup = async (isLeave = false) => {
    const userId = currentUserId;
    if (!userId) return;

    const currentMembers = activeChannel.member_ids ?? [];
    const currentPending = activeChannel.pending_invite_ids ?? [];

    const { error } = await supabase
      .from("chat_channels")
      .update({
        member_ids: currentMembers.filter((id) => id !== userId),
        pending_invite_ids: currentPending.filter((id) => id !== userId),
      })
      .eq("id", activeChannelId);

    if (error) {
      toast.error("Failed to update group: " + error.message);
      return;
    }

    await sendSystemMessage(
      activeChannelId,
      isLeave
        ? `🚪 ${currentUserName} left #${activeChannel.name}.`
        : `❌ ${currentUserName} DENIED invitation to join #${activeChannel.name}.`,
    );

    void queryClient.invalidateQueries({ queryKey: ["chat-channels"] });
    toast.info(
      isLeave
        ? `You left #${activeChannel.name}`
        : `You denied invitation to #${activeChannel.name}`,
    );
    setActiveChannelId("general-announcements");
  };

  const startDirectMessage = async (member: {
    user_id: string;
    full_name: string;
    role: string;
  }) => {
    if (!currentUserId || !member.user_id) return;
    const dmId = `dm-${[currentUserId, member.user_id].sort().join("-")}`;
    const existing = channels.find((c) => c.id === dmId);
    if (!existing) {
      await supabase.from("chat_channels").upsert(
        {
          id: dmId,
          name: member.full_name || "Team Member",
          description: `Direct message with ${member.full_name || "Team Member"} (${member.role})`,
          type: "direct",
          member_ids: [currentUserId, member.user_id].filter(Boolean),
          pending_invite_ids: [],
          is_ai: false,
          created_by: currentUserId,
        },
        { onConflict: "id", ignoreDuplicates: true },
      );
      void queryClient.invalidateQueries({ queryKey: ["chat-channels"] });
    }
    setActiveChannelId(dmId);
  };

  const handleForwardMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forwardingMsg || !forwardTargetId) {
      toast.error("Please select a target channel or member");
      return;
    }

    const targetChan = channels.find((c) => c.id === forwardTargetId) || { name: "Selected Chat" };

    const { error } = await supabase.from("chat_messages").insert({
      channel_id: forwardTargetId,
      sender_id: currentUserId,
      sender_name: currentUserName,
      sender_role: currentUserRole,
      sender_avatar: currentUserAvatar,
      content: `↪️ [Forwarded from ${forwardingMsg.sender_name}]:\n${forwardingMsg.content}`,
      image_url: forwardingMsg.image_url || null,
      file_name: forwardingMsg.file_name || null,
      file_data: forwardingMsg.file_data || null,
    });

    if (error) {
      toast.error("Failed to forward message: " + error.message);
      return;
    }

    void queryClient.invalidateQueries({ queryKey: ["chat-messages", forwardTargetId] });
    toast.success(`Message forwarded successfully to #${targetChan.name}!`);
    setForwardingMsg(null);
    setForwardTargetId("");
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please select a valid image file");
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      setImagePreview(event.target?.result as string);
      toast.success("Image attached to message!");
    };
    reader.readAsDataURL(file);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAttachedFileName(file.name);
    const reader = new FileReader();
    reader.onload = (event) => {
      setAttachedFileData(event.target?.result as string);
      toast.success(`Document attached: ${file.name}`);
    };
    reader.readAsDataURL(file);
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSending) return;

    const userPrompt = inputText.trim();
    if (!userPrompt && !imagePreview && !attachedFileName) return;

    setIsSending(true);

    const isAiChannel = activeChannelId === "dm-ai-cherry" || activeChannel.is_ai;
    const mentionsCherry = userPrompt.toLowerCase().includes("cherry");

    const messagePayload = {
      channel_id: activeChannelId,
      sender_id: currentUserId,
      sender_name: currentUserName,
      sender_role: currentUserRole,
      sender_avatar: currentUserAvatar,
      content: userPrompt,
      image_url: imagePreview || null,
      file_name: attachedFileName || null,
      file_data: attachedFileData || null,
    };

    // Insert user message into Supabase
    const { error } = await supabase.from("chat_messages").insert(messagePayload);

    if (error) {
      if (
        error.message.includes("Could not find the table") ||
        error.message.includes("schema cache")
      ) {
        toast.error(
          "Table 'chat_messages' not found in Supabase schema cache. Please run the SQL migration from supabase/migrations/20240925_chat_tables.sql in your Supabase SQL Editor.",
          { duration: 7000 },
        );
      } else {
        toast.error("Failed to send message: " + error.message);
      }
      setIsSending(false);
      return;
    }

    // Immediately trigger query refresh
    void queryClient.invalidateQueries({ queryKey: ["chat-messages", activeChannelId] });

    // Clear input state
    setInputText("");
    setImagePreview(null);
    setAttachedFileName(null);
    setAttachedFileData(null);
    setShowEmojiPicker(false);
    setIsSending(false);

    // AI Response Handling
    if (isAiChannel || mentionsCherry) {
      setAiTyping(true);
      try {
        // Build recent conversation history for AI context
        const recentHistory = currentMessages.slice(-6).map((m) => ({
          role: m.is_ai ? "assistant" : "user",
          content: m.content,
        }));

        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: userPrompt || "Hello",
            conversation: recentHistory,
          }),
        });

        let aiAnswer = "";
        if (res.ok) {
          const data = await res.json();
          aiAnswer = data.message || generateCherryResponse(userPrompt || "Hello");
        } else {
          aiAnswer = generateCherryResponse(userPrompt || "Hello");
        }

        await supabase.from("chat_messages").insert({
          channel_id: activeChannelId,
          sender_id: "ai-cherry",
          sender_name: "Cherry AI Assistant 🌸",
          sender_role: "AI BOT",
          content: aiAnswer,
          is_ai: true,
        });

        void queryClient.invalidateQueries({ queryKey: ["chat-messages", activeChannelId] });
      } catch (err) {
        console.error("AI response error:", err);
        const fallbackAnswer = generateCherryResponse(userPrompt || "Hello");
        await supabase.from("chat_messages").insert({
          channel_id: activeChannelId,
          sender_id: "ai-cherry",
          sender_name: "Cherry AI Assistant 🌸",
          sender_role: "AI BOT",
          content: fallbackAnswer,
          is_ai: true,
        });
        void queryClient.invalidateQueries({ queryKey: ["chat-messages", activeChannelId] });
      } finally {
        setAiTyping(false);
      }
    }
  };

  const isPendingInviteForMe =
    activeChannel.type === "group" && activeChannel.pending_invite_ids?.includes(currentUserId);

  const isMemberOfGroup =
    activeChannel.type === "group" && activeChannel.member_ids?.includes(currentUserId);

  return (
    <AppShell
      title="Team Chat"
      description="Group channels, direct messaging, stay/deny invites & message forwarding"
    >
      <div className="grid h-[calc(100vh-12rem)] min-h-[550px] overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-card)] md:grid-cols-12">
        {/* Sidebar: Channels, AI & Direct Messages */}
        <div className="flex flex-col border-r border-border bg-muted/40 md:col-span-4 lg:col-span-3">
          <div className="flex items-center justify-between border-b border-border p-4">
            <h2 className="flex items-center gap-2 text-sm font-bold tracking-tight">
              <MessageSquare className="h-4 w-4 text-primary" /> Channels & Chats
            </h2>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setShowCreateGroupModal(true)}
              className="h-8 gap-1 text-xs"
              title="Create group chat with added members"
            >
              <Plus className="h-3.5 w-3.5" /> Group
            </Button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-6">
            {/* Public Group Chats */}
            <div className="space-y-1">
              <div className="px-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Public Team Groups
              </div>
              {channels
                .filter((c) => c.type === "public")
                .map((chan) => (
                  <button
                    key={chan.id}
                    onClick={() => setActiveChannelId(chan.id)}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                      activeChannelId === chan.id
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Hash className="h-4 w-4 shrink-0" />
                      <span className="truncate">{chan.name}</span>
                    </span>
                  </button>
                ))}
            </div>

            {/* Custom Created Groups */}
            {channels.some((c) => c.type === "group") ? (
              <div className="space-y-1">
                <div className="px-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Custom Group Chats
                </div>
                {channels
                  .filter((c) => c.type === "group")
                  .map((chan) => {
                    const isMember = chan.member_ids?.includes(currentUserId);
                    const isPending = chan.pending_invite_ids?.includes(currentUserId);
                    return (
                      <button
                        key={chan.id}
                        onClick={() => setActiveChannelId(chan.id)}
                        className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                          activeChannelId === chan.id
                            ? "bg-primary text-primary-foreground"
                            : "text-muted-foreground hover:bg-muted hover:text-foreground"
                        }`}
                      >
                        <span className="flex items-center gap-2 truncate">
                          <Users className="h-4 w-4 shrink-0" />
                          <span className="truncate">#{chan.name}</span>
                        </span>
                        {isPending && (
                          <AlertCircle className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                        )}
                        {isMember && !isPending && (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                        )}
                      </button>
                    );
                  })}
              </div>
            ) : null}

            {/* Cherry AI Assistant */}
            <div className="space-y-1">
              <div className="px-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                AI Assistant
              </div>
              {channels
                .filter((c) => c.is_ai)
                .map((chan) => (
                  <button
                    key={chan.id}
                    onClick={() => setActiveChannelId(chan.id)}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                      activeChannelId === chan.id
                        ? "bg-gradient-to-r from-primary to-pink-500 text-white shadow-sm"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 shrink-0 text-pink-400" />
                      <span className="truncate">{chan.name}</span>
                    </span>
                  </button>
                ))}
            </div>

            {/* Direct Messages */}
            {channels.some((c) => c.type === "direct" && !c.is_ai) ? (
              <div className="space-y-1">
                <div className="px-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Direct Messages
                </div>
                {channels
                  .filter((c) => c.type === "direct" && !c.is_ai)
                  .map((chan) => (
                    <button
                      key={chan.id}
                      onClick={() => setActiveChannelId(chan.id)}
                      className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                        activeChannelId === chan.id
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground"
                      }`}
                    >
                      <User className="h-4 w-4 shrink-0" />
                      <span className="truncate">{getChannelDisplayName(chan)}</span>
                    </button>
                  ))}
              </div>
            ) : null}

            {/* Team Members – Click to DM */}
            {otherTeamMembers.length > 0 ? (
              <div className="space-y-1">
                <div className="px-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Team Members (DM)
                </div>
                {otherTeamMembers.slice(0, 8).map((m) => (
                  <button
                    key={m.user_id}
                    onClick={() =>
                      startDirectMessage({
                        user_id: m.user_id,
                        full_name: m.full_name || "Team Member",
                        role: m.role || "MEMBER",
                      })
                    }
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                  >
                    {m.avatar_url ? (
                      <img
                        src={m.avatar_url}
                        alt={m.full_name || "?"}
                        className="h-5 w-5 rounded-full object-cover"
                      />
                    ) : (
                      <div className="h-5 w-5 rounded-full bg-primary/20 flex items-center justify-center text-[10px] font-bold text-primary">
                        {(m.full_name || "?")[0]?.toUpperCase()}
                      </div>
                    )}
                    <span className="truncate">{m.full_name}</span>
                    <span className="ml-auto text-[10px] opacity-60">{m.role}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>

        {/* Main Chat Area */}
        <div className="flex flex-col md:col-span-8 lg:col-span-9">
          {/* Channel Header */}
          <div className="flex items-center justify-between border-b border-border px-5 py-3">
            <div>
              <h3 className="font-bold text-sm flex items-center gap-2">
                {activeChannel.is_ai ? (
                  <Sparkles className="h-4 w-4 text-pink-400" />
                ) : activeChannel.type === "group" ? (
                  <Users className="h-4 w-4 text-primary" />
                ) : activeChannel.type === "direct" ? (
                  <User className="h-4 w-4 text-primary" />
                ) : (
                  <Hash className="h-4 w-4 text-primary" />
                )}
                {getChannelDisplayName(activeChannel)}
              </h3>
              <p className="text-xs text-muted-foreground truncate max-w-xs md:max-w-md">
                {activeChannel.description}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {activeChannel.type === "group" && (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 gap-1 text-xs"
                    onClick={() => setShowAddMemberModal(true)}
                  >
                    <UserPlus className="h-3.5 w-3.5" /> Add
                  </Button>
                  {isMemberOfGroup && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-8 gap-1 text-xs text-destructive hover:bg-destructive/10"
                      onClick={() => handleDenyOrLeaveGroup(true)}
                    >
                      <LogOut className="h-3.5 w-3.5" /> Leave
                    </Button>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Invite Banner */}
          {isPendingInviteForMe && (
            <div className="mx-4 mt-3 flex items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-900/20 px-4 py-3">
              <AlertCircle className="h-5 w-5 text-amber-500 shrink-0" />
              <div className="flex-1 text-sm">
                <span className="font-semibold">
                  You've been invited to join #{activeChannel.name}
                </span>
                <span className="text-muted-foreground"> – do you want to join?</span>
              </div>
              <Button
                size="sm"
                variant="default"
                className="h-7 gap-1 text-xs bg-emerald-500 hover:bg-emerald-600"
                onClick={handleAcceptInvite}
              >
                <UserCheck className="h-3.5 w-3.5" /> Stay
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 gap-1 text-xs text-destructive hover:bg-destructive/10"
                onClick={() => handleDenyOrLeaveGroup(false)}
              >
                <XCircle className="h-3.5 w-3.5" /> Deny
              </Button>
            </div>
          )}

          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
            {isLoadingMessages && (
              <div className="flex flex-col items-center justify-center h-full text-center py-16 text-muted-foreground">
                <Loader2 className="h-8 w-8 animate-spin text-primary mb-3" />
                <p className="text-sm font-medium">Loading messages...</p>
              </div>
            )}

            {isErrorMessages && !isLoadingMessages && (
              <div className="flex flex-col items-center justify-center h-full text-center py-16 text-destructive space-y-2">
                <AlertCircle className="h-8 w-8 mb-1" />
                <p className="text-sm font-semibold">Unable to load messages</p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => refetchMessages()}
                  className="gap-1 text-xs"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Retry
                </Button>
              </div>
            )}

            {!isLoadingMessages &&
              !isErrorMessages &&
              currentMessages.length === 0 &&
              !aiTyping && (
                <div className="flex flex-col items-center justify-center h-full text-center py-12 text-muted-foreground space-y-4">
                  {activeChannel.is_ai ? (
                    <div className="max-w-md space-y-3">
                      <div className="h-12 w-12 rounded-2xl bg-pink-100 dark:bg-pink-900/30 text-pink-500 flex items-center justify-center mx-auto">
                        <Sparkles className="h-6 w-6" />
                      </div>
                      <h4 className="text-sm font-bold text-foreground">
                        Cherry AI Assistant is Ready 🌸
                      </h4>
                      <p className="text-xs text-muted-foreground">
                        Ask anything about reports, attendance tracking, domain tasks, or coding
                        help:
                      </p>
                      <div className="flex flex-wrap gap-2 justify-center pt-2">
                        {[
                          "How do I submit domain task reports?",
                          "How is team attendance tracked?",
                          "Help me write a React hook",
                          "Show workspace summary",
                        ].map((prompt) => (
                          <button
                            key={prompt}
                            onClick={() => {
                              setInputText(prompt);
                            }}
                            className="rounded-full border border-border bg-card px-3 py-1.5 text-xs text-foreground hover:border-primary hover:text-primary transition-colors text-left"
                          >
                            💬 {prompt}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <>
                      <MessageSquare className="h-12 w-12 mb-2 opacity-30" />
                      <div>
                        <p className="text-sm font-medium">No messages yet</p>
                        <p className="text-xs opacity-70 mt-1">
                          Be the first to say something in #{getChannelDisplayName(activeChannel)}!
                        </p>
                      </div>
                    </>
                  )}
                </div>
              )}

            {currentMessages.map((msg) => {
              const isMe = msg.sender_id === currentUserId;
              const isSystem = msg.is_system;
              const isAi = msg.is_ai;

              if (isSystem) {
                return (
                  <div key={msg.id} className="flex justify-center">
                    <span className="rounded-full bg-muted px-4 py-1 text-[11px] text-muted-foreground font-medium border border-border">
                      {msg.content}
                    </span>
                  </div>
                );
              }

              return (
                <div key={msg.id} className={`flex gap-3 ${isMe ? "flex-row-reverse" : ""}`}>
                  {/* Avatar */}
                  <div className="shrink-0">
                    {isAi ? (
                      <div className="h-8 w-8 rounded-full bg-gradient-to-br from-pink-400 to-primary flex items-center justify-center">
                        <Bot className="h-4 w-4 text-white" />
                      </div>
                    ) : msg.sender_avatar ? (
                      <img
                        src={msg.sender_avatar}
                        alt={msg.sender_name}
                        className="h-8 w-8 rounded-full object-cover border border-border"
                      />
                    ) : (
                      <div
                        className={`h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold ${
                          isMe
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted text-foreground border border-border"
                        }`}
                      >
                        {(msg.sender_name || "?")[0]?.toUpperCase()}
                      </div>
                    )}
                  </div>

                  {/* Message Bubble */}
                  <div
                    className={`max-w-[70%] space-y-1 ${isMe ? "items-end" : "items-start"} flex flex-col`}
                  >
                    <div
                      className={`flex items-center gap-2 text-xs ${isMe ? "flex-row-reverse" : ""}`}
                    >
                      <span className="font-semibold text-foreground">
                        {isMe ? "You" : msg.sender_name}
                      </span>
                      <span className="text-muted-foreground/60 text-[10px]">
                        {msg.sender_role}
                      </span>
                      <span className="text-muted-foreground/60 text-[10px]">
                        {new Date(msg.created_at).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    <div
                      className={`rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                        isAi
                          ? "bg-gradient-to-br from-pink-50 to-primary/5 dark:from-pink-900/20 dark:to-primary/10 border border-pink-200/50 dark:border-pink-700/30 text-foreground"
                          : isMe
                            ? "bg-primary text-primary-foreground rounded-tr-sm"
                            : "bg-muted text-foreground border border-border rounded-tl-sm"
                      }`}
                    >
                      {msg.image_url && (
                        <img
                          src={msg.image_url}
                          alt="Attachment"
                          className="max-w-full rounded-lg mb-2 max-h-48 object-cover"
                        />
                      )}
                      {msg.file_name && (
                        <div className="flex items-center gap-2 text-xs mb-2 opacity-80">
                          <FileText className="h-3.5 w-3.5" />
                          <span>{msg.file_name}</span>
                        </div>
                      )}
                      <span className="whitespace-pre-wrap break-words">{msg.content}</span>
                    </div>
                    {/* Forward button */}
                    {!isSystem && (
                      <button
                        onClick={() => setForwardingMsg(msg)}
                        className="text-[10px] text-muted-foreground hover:text-primary flex items-center gap-1 transition-colors"
                      >
                        <Forward className="h-3 w-3" /> Forward
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {/* AI Typing Indicator */}
            {aiTyping && (
              <div className="flex gap-3">
                <div className="h-8 w-8 rounded-full bg-gradient-to-br from-pink-400 to-primary flex items-center justify-center shrink-0">
                  <Bot className="h-4 w-4 text-white" />
                </div>
                <div className="rounded-2xl rounded-tl-sm bg-muted border border-border px-4 py-2.5">
                  <div className="flex gap-1 items-center h-4">
                    <span className="h-2 w-2 rounded-full bg-primary/60 animate-bounce [animation-delay:0ms]" />
                    <span className="h-2 w-2 rounded-full bg-primary/60 animate-bounce [animation-delay:150ms]" />
                    <span className="h-2 w-2 rounded-full bg-primary/60 animate-bounce [animation-delay:300ms]" />
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Image Preview / File Preview */}
          {(imagePreview || attachedFileName) && (
            <div className="mx-5 mb-2 flex items-center gap-3 rounded-xl border border-border bg-muted/60 px-4 py-2 text-xs">
              {imagePreview && (
                <img
                  src={imagePreview}
                  alt="preview"
                  className="h-12 w-12 rounded-lg object-cover"
                />
              )}
              {attachedFileName && (
                <span className="flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5" /> {attachedFileName}
                </span>
              )}
              <button
                onClick={() => {
                  setImagePreview(null);
                  setAttachedFileName(null);
                  setAttachedFileData(null);
                }}
                className="ml-auto text-muted-foreground hover:text-destructive"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Emoji Picker */}
          {showEmojiPicker && (
            <div className="mx-5 mb-2 flex flex-wrap gap-2 rounded-xl border border-border bg-card p-3">
              {EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  className="text-lg hover:scale-125 transition-transform"
                  onClick={() => {
                    setInputText((prev) => prev + emoji);
                    setShowEmojiPicker(false);
                  }}
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}

          {/* Message Input */}
          <div className="border-t border-border p-4">
            <form onSubmit={handleSendMessage} className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowEmojiPicker((p) => !p)}
                className="shrink-0 text-muted-foreground hover:text-primary transition-colors"
                title="Emoji"
              >
                <Smile className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className="shrink-0 text-muted-foreground hover:text-primary transition-colors"
                title="Attach image"
              >
                <ImageIcon className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="shrink-0 text-muted-foreground hover:text-primary transition-colors"
                title="Attach file"
              >
                <Paperclip className="h-5 w-5" />
              </button>

              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleImageSelect}
              />
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                onChange={handleFileSelect}
              />

              <Input
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder={`Message #${getChannelDisplayName(activeChannel)}...`}
                className="flex-1 text-sm"
                disabled={isSending}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void handleSendMessage(e as unknown as React.FormEvent);
                  }
                }}
              />

              <Button
                type="submit"
                size="sm"
                className="shrink-0 gap-1"
                disabled={isSending || (!inputText.trim() && !imagePreview && !attachedFileName)}
              >
                {isSending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </Button>
            </form>
          </div>
        </div>
      </div>

      {/* Create Group Modal */}
      {showCreateGroupModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-card rounded-2xl shadow-xl border border-border w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold flex items-center gap-2">
                <Users className="h-5 w-5 text-primary" /> Create Group Chat
              </h3>
              <Button variant="ghost" size="sm" onClick={() => setShowCreateGroupModal(false)}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            <form onSubmit={handleCreateGroup} className="space-y-4">
              <div className="space-y-1">
                <Label htmlFor="groupName">Group Name</Label>
                <Input
                  id="groupName"
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  placeholder="e.g., Design Team"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="groupDesc">Description (optional)</Label>
                <Input
                  id="groupDesc"
                  value={newGroupDesc}
                  onChange={(e) => setNewGroupDesc(e.target.value)}
                  placeholder="What's this group about?"
                />
              </div>

              <div className="space-y-2">
                <Label>Add Members</Label>
                <div className="max-h-40 overflow-y-auto space-y-2 border border-border rounded-lg p-2">
                  {otherTeamMembers.length === 0 && (
                    <p className="text-xs text-muted-foreground p-2">
                      No other team members found.
                    </p>
                  )}
                  {otherTeamMembers.map((m) => (
                    <label
                      key={m.user_id}
                      className="flex items-center gap-3 px-2 py-1 rounded cursor-pointer hover:bg-muted"
                    >
                      <input
                        type="checkbox"
                        checked={selectedMemberIds.includes(m.user_id)}
                        onChange={(e) =>
                          setSelectedMemberIds((prev) =>
                            e.target.checked
                              ? [...prev, m.user_id]
                              : prev.filter((id) => id !== m.user_id),
                          )
                        }
                        className="rounded"
                      />
                      <div className="flex-1 text-sm">
                        <span className="font-medium">{m.full_name}</span>
                        <span className="text-muted-foreground ml-2 text-xs">{m.role}</span>
                      </div>
                    </label>
                  ))}
                </div>
                {selectedMemberIds.length > 0 && (
                  <p className="text-xs text-muted-foreground">
                    {selectedMemberIds.length} member(s) selected
                  </p>
                )}
              </div>

              <div className="flex gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1"
                  onClick={() => setShowCreateGroupModal(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" className="flex-1 gap-1">
                  <Plus className="h-4 w-4" /> Create Group
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Member Modal */}
      {showAddMemberModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-card rounded-2xl shadow-xl border border-border w-full max-w-sm p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold flex items-center gap-2">
                <UserPlus className="h-5 w-5 text-primary" /> Invite to Group
              </h3>
              <Button variant="ghost" size="sm" onClick={() => setShowAddMemberModal(false)}>
                <X className="h-4 w-4" />
              </Button>
            </div>
            <form onSubmit={handleAddMemberToGroup} className="space-y-4">
              <div className="space-y-2">
                <Label>Select Member</Label>
                <select
                  className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm"
                  value={memberToAddId}
                  onChange={(e) => setMemberToAddId(e.target.value)}
                  required
                >
                  <option value="">— Select team member —</option>
                  {otherTeamMembers
                    .filter(
                      (m) =>
                        !activeChannel.member_ids?.includes(m.user_id) &&
                        !activeChannel.pending_invite_ids?.includes(m.user_id),
                    )
                    .map((m) => (
                      <option key={m.user_id} value={m.user_id}>
                        {m.full_name} ({m.role})
                      </option>
                    ))}
                </select>
              </div>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1"
                  onClick={() => setShowAddMemberModal(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" className="flex-1 gap-1">
                  <Share2 className="h-4 w-4" /> Send Invite
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Forward Message Modal */}
      {forwardingMsg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-card rounded-2xl shadow-xl border border-border w-full max-w-sm p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold flex items-center gap-2">
                <Forward className="h-5 w-5 text-primary" /> Forward Message
              </h3>
              <Button variant="ghost" size="sm" onClick={() => setForwardingMsg(null)}>
                <X className="h-4 w-4" />
              </Button>
            </div>
            <div className="rounded-lg bg-muted border border-border px-3 py-2 text-xs text-muted-foreground line-clamp-3">
              {forwardingMsg.content || "(media attachment)"}
            </div>
            <form onSubmit={handleForwardMessage} className="space-y-4">
              <div className="space-y-2">
                <Label>Forward to</Label>
                <select
                  className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm"
                  value={forwardTargetId}
                  onChange={(e) => setForwardTargetId(e.target.value)}
                  required
                >
                  <option value="">— Select destination —</option>
                  {channels
                    .filter((c) => c.id !== activeChannelId && !c.is_ai)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.type === "group" || c.type === "public" ? "#" : ""}
                        {c.name}
                      </option>
                    ))}
                </select>
              </div>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1"
                  onClick={() => setForwardingMsg(null)}
                >
                  Cancel
                </Button>
                <Button type="submit" className="flex-1 gap-1">
                  <Forward className="h-4 w-4" /> Forward
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
