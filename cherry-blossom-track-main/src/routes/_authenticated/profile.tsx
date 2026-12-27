import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  Image as ImageIcon,
  Loader2,
  PieChart as PieChartIcon,
  Quote,
  Sparkles,
  Trash2,
  Upload,
  UserX,
} from "lucide-react";
import { Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { toast } from "sonner";

import { AppShell } from "@/components/AppShell";
import { RolePill, StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import type { Enums } from "@/integrations/supabase/types";
import { WORKING_TYPES, type WorkingType } from "@/lib/attendance";
import { useAuth } from "@/lib/auth";
import { useDepartments } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/profile")({
  head: () => ({
    meta: [
      { title: "My Profile — Cherry Bloom TeamTrack" },
      {
        name: "description",
        content:
          "View and edit your TeamTrack profile, upload avatar, and track workflow analytics.",
      },
      { property: "og:title", content: "My Profile — Cherry Bloom TeamTrack" },
      {
        property: "og:description",
        content:
          "View and edit your TeamTrack profile, upload avatar, and track workflow analytics.",
      },
    ],
  }),
  component: ProfilePage,
});

const WORKFLOW_PIE_DATA = [
  { name: "Completed Tasks", value: 45, color: "#10b981" },
  { name: "In Progress", value: 25, color: "#3b82f6" },
  { name: "Code Reviews", value: 18, color: "#8b5cf6" },
  { name: "Documentation", value: 12, color: "#f59e0b" },
];

const CAPABILITY_QUOTES = [
  '"Small daily improvements over time lead to stunning long-term capability." — Robin Sharma',
  '"Continuous effort – not strength or intelligence – is the key to unlocking your true potential." — Winston Churchill',
  '"We are what we repeatedly do. Excellence, then, is not an act, but a habit." — Aristotle',
  '"The secret of getting ahead is getting started. Every task solved expands your domain mastery."',
];

function ProfilePage() {
  const { profile, isAdmin, refreshProfile, updateProfile, signOut, deleteAccount } = useAuth();
  const navigate = useNavigate();
  const { data: depts = [] } = useDepartments();
  const [name, setName] = useState("");
  const [type, setType] = useState<WorkingType>("Office");
  const [avatarUrl, setAvatarUrl] = useState<string>("");
  const [role, setRole] = useState<Enums<"app_role">>("FRONTEND");
  const [departmentId, setDepartmentId] = useState<string>("");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [quoteIndex] = useState(() => Math.floor(Math.random() * CAPABILITY_QUOTES.length));

  useEffect(() => {
    if (profile) {
      setName(profile.full_name || "");
      setType(profile.working_type || "Office");
      setAvatarUrl(profile.avatar_url || "");
      setRole(profile.role || "FRONTEND");
      setDepartmentId(profile.department_id || "");
    }
  }, [profile]);

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Please select a valid image file");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image file size should be less than 5MB");
      return;
    }

    setUploading(true);
    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result as string;
      if (result) {
        setAvatarUrl(result);
        toast.success("Image loaded! Click 'Save changes' to keep it.");
      }
      setUploading(false);
    };
    reader.onerror = () => {
      toast.error("Failed to read image file");
      setUploading(false);
    };
    reader.readAsDataURL(file);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Please enter a valid full name");
      return;
    }
    setSaving(true);
    try {
      await updateProfile({
        full_name: name.trim(),
        working_type: type,
        avatar_url: avatarUrl || null,
        ...(isAdmin ? { role, department_id: departmentId || null } : {}),
      });
      toast.success("Profile saved successfully!");
      await refreshProfile();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save profile");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteProfile() {
    if (!profile) return;
    if (deleteConfirmText.trim().toUpperCase() !== "DELETE") {
      toast.error('Please type "DELETE" to confirm permanent account removal.');
      return;
    }

    setDeleting(true);
    try {
      await deleteAccount();
      toast.success("Your account has been deleted permanently.");
      void navigate({ to: "/", replace: true });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to delete account");
    } finally {
      setDeleting(false);
      setShowDeleteModal(false);
      setDeleteConfirmText("");
    }
  }

  const dept = depts.find((d) => d.id === profile?.department_id)?.name ?? "Not assigned";
  const initials = name
    ? name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2)
    : "U";

  return (
    <AppShell
      title="Profile & Analytics"
      description="Manage personal details, avatar, and workflow capability analytics"
    >
      <div className="space-y-6">
        {/* Top Grid: Profile Card & Edit Form */}
        <div className="grid gap-6 md:grid-cols-3">
          {/* Left Card: Summary & Avatar Preview */}
          <div className="surface-card flex flex-col items-center p-6 text-center space-y-4 md:col-span-1">
            <div
              className="relative group cursor-pointer"
              onClick={() => fileInputRef.current?.click()}
            >
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={name || "Profile"}
                  className="h-28 w-28 rounded-full object-cover border-4 border-primary/20 shadow-md"
                />
              ) : (
                <div className="flex h-28 w-28 items-center justify-center rounded-full bg-primary/10 text-2xl font-bold text-primary border-4 border-primary/20">
                  {initials}
                </div>
              )}
              <div className="absolute inset-0 flex items-center justify-center rounded-full bg-black/40 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                <Camera className="h-6 w-6" />
              </div>
            </div>

            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
              >
                {uploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                Upload Picture
              </Button>
              {avatarUrl ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-destructive hover:bg-destructive/10"
                  onClick={() => {
                    setAvatarUrl("");
                    toast.info("Avatar removed. Click 'Save changes' to apply.");
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              ) : null}
            </div>

            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileSelect}
              accept="image/*"
              className="hidden"
            />

            <div className="w-full space-y-2 border-t border-border pt-4 text-left text-sm">
              <p className="text-lg font-bold text-foreground text-center">{profile?.full_name}</p>
              <p className="text-muted-foreground text-center text-xs">{profile?.email}</p>
              <div className="flex justify-center gap-2 pt-2">
                {profile && <RolePill role={profile.role} />}
                <StatusBadge status={profile?.status} />
              </div>
              <div className="pt-3 space-y-1 text-xs text-muted-foreground">
                <p>
                  Department: <span className="font-semibold text-foreground">{dept}</span>
                </p>
                <p>
                  Joined:{" "}
                  <span className="font-semibold text-foreground">{profile?.joining_date}</span>
                </p>
              </div>
            </div>
          </div>

          {/* Right Form: Details & Settings */}
          <form onSubmit={save} className="surface-card space-y-5 p-6 md:col-span-2">
            <h2 className="text-lg font-semibold tracking-tight">Edit Profile Information</h2>

            <div className="space-y-2">
              <Label htmlFor="fullName">Full Name</Label>
              <Input
                id="fullName"
                value={name}
                maxLength={100}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your full name"
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="workingType">Default Working Type</Label>
              <select
                id="workingType"
                value={type}
                onChange={(e) => setType(e.target.value as WorkingType)}
                className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              >
                {WORKING_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            {isAdmin && (
              <div className="grid gap-4 sm:grid-cols-2 pt-2 border-t border-border">
                <div className="space-y-2">
                  <Label
                    htmlFor="adminRoleSelect"
                    className="text-primary font-bold flex items-center gap-1.5 text-xs"
                  >
                    Admin: Edit Member Role
                  </Label>
                  <select
                    id="adminRoleSelect"
                    value={role}
                    onChange={(e) => setRole(e.target.value as Enums<"app_role">)}
                    className="w-full rounded-lg border border-primary/40 bg-card px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    <option value="ADMIN">ADMIN</option>
                    <option value="FRONTEND">FRONTEND</option>
                    <option value="BACKEND">BACKEND</option>
                    <option value="AIML">AIML</option>
                    <option value="UIUX">UIUX</option>
                  </select>
                </div>

                <div className="space-y-2">
                  <Label
                    htmlFor="adminDeptSelect"
                    className="text-primary font-bold flex items-center gap-1.5 text-xs"
                  >
                    Admin: Edit Department
                  </Label>
                  <select
                    id="adminDeptSelect"
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                    className="w-full rounded-lg border border-primary/40 bg-card px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    <option value="">— Unassigned —</option>
                    {depts.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="avatarUrlInput">Avatar Image URL (Optional)</Label>
              <div className="flex gap-2">
                <Input
                  id="avatarUrlInput"
                  type="url"
                  value={avatarUrl}
                  onChange={(e) => setAvatarUrl(e.target.value)}
                  placeholder="https://example.com/avatar.jpg or upload above"
                />
                <Button type="button" variant="outline" size="icon" title="Preview image">
                  <ImageIcon className="h-4 w-4" />
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Upload an image file above or paste a valid photo link.
              </p>
            </div>

            <div className="pt-2 flex items-center justify-between">
              <Button type="submit" disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {saving ? "Saving changes…" : "Save changes"}
              </Button>
            </div>
          </form>
        </div>

        {/* Workflow Analytics & Capability Growth Section */}
        <div className="grid gap-6 md:grid-cols-2">
          {/* Workflow Pie Chart */}
          <div className="surface-card p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-base font-bold flex items-center gap-2">
                <PieChartIcon className="h-5 w-5 text-primary" /> Workflow Allocation Breakdown
              </h3>
              <span className="text-xs text-muted-foreground font-medium">Task Distribution</span>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={WORKFLOW_PIE_DATA}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={90}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {WORKFLOW_PIE_DATA.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value) => [`${value}%`, "Allocation"]}
                    contentStyle={{
                      backgroundColor: "var(--card)",
                      borderColor: "var(--border)",
                      borderRadius: "8px",
                    }}
                  />
                  <Legend verticalAlign="bottom" height={36} iconType="circle" />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Capability Growth & Motivation Quote */}
          <div className="surface-card p-6 flex flex-col justify-between space-y-4 bg-gradient-to-br from-card via-card to-primary/5">
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <h3 className="text-base font-bold flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-amber-500" /> Capability & Growth Quote
                </h3>
                <span className="px-2.5 py-0.5 text-xs font-extrabold rounded-full bg-emerald-500/10 text-emerald-600 border border-emerald-500/30">
                  Level 8.8 High Performance
                </span>
              </div>

              <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 my-2">
                <div className="flex gap-3">
                  <Quote className="h-8 w-8 text-primary shrink-0 opacity-40" />
                  <p className="text-sm font-medium italic text-foreground leading-relaxed">
                    {CAPABILITY_QUOTES[quoteIndex]}
                  </p>
                </div>
              </div>

              <div className="space-y-2 pt-2">
                <div className="flex justify-between text-xs font-semibold">
                  <span>Capability Growth Index</span>
                  <span className="text-primary font-bold">88% Capacity</span>
                </div>
                <div className="h-2.5 w-full bg-muted rounded-full overflow-hidden">
                  <div className="h-full bg-gradient-to-r from-primary to-purple-500 w-[88%] rounded-full" />
                </div>
                <p className="text-xs text-muted-foreground">
                  Your work output across completed domain tasks and attendance is currently in the
                  top tier. Keep building momentum!
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Danger Zone: Delete Profile */}
        <div className="surface-card border-destructive/30 p-6 space-y-4">
          <div className="flex items-center gap-3">
            <AlertTriangle className="h-5 w-5 text-destructive shrink-0" />
            <div>
              <h3 className="text-base font-bold text-destructive">Danger Zone: Delete Profile</h3>
              <p className="text-xs text-muted-foreground">
                Permanently delete your profile account data and sign out.
              </p>
            </div>
          </div>

          <div className="pt-2 border-t border-border flex justify-end">
            <Button
              type="button"
              variant="destructive"
              onClick={() => setShowDeleteModal(true)}
              className="gap-2"
            >
              <UserX className="h-4 w-4" /> Delete Profile Account
            </Button>
          </div>
        </div>
      </div>

      {/* Confirmation Modal: Delete Profile */}
      {showDeleteModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="surface-card w-full max-w-md p-6 space-y-4 shadow-2xl border-destructive/40">
            <div className="flex items-center gap-3 text-destructive border-b border-border pb-3">
              <AlertTriangle className="h-6 w-6" />
              <h3 className="text-lg font-bold">Permanently Delete Account?</h3>
            </div>

            <div className="space-y-3 text-sm text-muted-foreground leading-relaxed">
              <p>
                This action is <strong className="text-destructive">permanent and irreversible</strong>.
                All your profile details, active work sessions, and personal attendance history will be
                permanently purged from Cherry Bloom TeamTrack.
              </p>
              <div className="space-y-1.5 pt-1">
                <Label htmlFor="confirmDeleteInput" className="text-xs font-semibold text-foreground">
                  To confirm, type <span className="font-mono font-bold text-destructive">DELETE</span> below:
                </Label>
                <Input
                  id="confirmDeleteInput"
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                  placeholder="Type DELETE"
                  className="font-mono text-sm"
                  autoFocus
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-border">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setShowDeleteModal(false);
                  setDeleteConfirmText("");
                }}
                disabled={deleting}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={deleting || deleteConfirmText.trim().toUpperCase() !== "DELETE"}
                onClick={handleDeleteProfile}
                className="gap-2"
              >
                {deleting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
                {deleting ? "Deleting Account…" : "Permanently Delete Account"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </AppShell>
  );
}
