import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { AlertTriangle, KeyRound, Loader2, ShieldAlert, Trash2, UserX } from "lucide-react";
import { toast } from "sonner";

import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useDepartments } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({
    meta: [
      { title: "Settings — Cherry Bloom TeamTrack" },
      { name: "description", content: "Account security, workspace settings and account management." },
      { property: "og:title", content: "Settings — Cherry Bloom TeamTrack" },
      { property: "og:description", content: "Account security, workspace settings and account management." },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const { isAdmin, deleteAccount } = useAuth();
  const navigate = useNavigate();
  const [pw, setPw] = useState("");
  const [changingPw, setChangingPw] = useState(false);
  const [dept, setDept] = useState("");
  const [addingDept, setAddingDept] = useState(false);
  const { data: depts = [], refetch } = useDepartments();

  // Delete Account State
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    if (pw.length < 8) {
      toast.error("Password must be at least 8 characters");
      return;
    }
    setChangingPw(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: pw });
      if (error) throw error;
      setPw("");
      toast.success("Password updated successfully");
    } catch (err: any) {
      toast.error(err instanceof Error ? err.message : "Failed to update password");
    } finally {
      setChangingPw(false);
    }
  }

  async function addDept(e: React.FormEvent) {
    e.preventDefault();
    if (!dept.trim()) return;
    setAddingDept(true);
    try {
      const { error } = await supabase.from("departments").insert({ name: dept.trim() });
      if (error) throw error;
      setDept("");
      void refetch();
      toast.success("Department added successfully");
    } catch (err: any) {
      toast.error(err instanceof Error ? err.message : "Failed to add department");
    } finally {
      setAddingDept(false);
    }
  }

  async function removeDept(id: string) {
    const { error } = await supabase.from("departments").delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    void refetch();
    toast.success("Department removed");
  }

  async function handleDeleteAccount() {
    if (deleteConfirmText.trim().toUpperCase() !== "DELETE") {
      toast.error('Please type "DELETE" into the box to confirm account deletion.');
      return;
    }

    setDeleting(true);
    try {
      await deleteAccount();
      toast.success("Your account has been deleted successfully.");
      void navigate({ to: "/", replace: true });
    } catch (err: any) {
      toast.error(err instanceof Error ? err.message : "Failed to delete account");
    } finally {
      setDeleting(false);
      setShowDeleteModal(false);
      setDeleteConfirmText("");
    }
  }

  return (
    <AppShell title="Settings" description="Security, workspace preferences and account management">
      <div className="space-y-6">
        <div className="grid gap-6 md:grid-cols-2">
          {/* Change Password Card */}
          <form onSubmit={changePassword} className="surface-card space-y-4 p-6">
            <div className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-primary" />
              <h2 className="font-bold text-base">Change Password</h2>
            </div>
            <p className="text-xs text-muted-foreground">
              Update your login password to keep your TeamTrack account secure.
            </p>
            <div className="space-y-2">
              <Label htmlFor="newPasswordInput">New Password</Label>
              <Input
                id="newPasswordInput"
                type="password"
                value={pw}
                onChange={(e) => setPw(e.target.value)}
                placeholder="Enter new password (min. 8 characters)"
                minLength={8}
                required
              />
            </div>
            <Button type="submit" disabled={changingPw}>
              {changingPw ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}
              {changingPw ? "Updating…" : "Update Password"}
            </Button>
          </form>

          {/* Departments Management Card for Admin */}
          {isAdmin ? (
            <div className="surface-card space-y-4 p-6">
              <h2 className="font-bold text-base">Workspace Departments</h2>
              <p className="text-xs text-muted-foreground">
                Manage organization divisions available for team members.
              </p>
              <form onSubmit={addDept} className="flex gap-2">
                <Input
                  value={dept}
                  maxLength={60}
                  onChange={(e) => setDept(e.target.value)}
                  placeholder="New department name"
                  className="flex-1"
                />
                <Button type="submit" disabled={addingDept}>
                  {addingDept ? "Adding…" : "Add"}
                </Button>
              </form>
              <ul className="divide-y divide-border text-sm max-h-48 overflow-y-auto">
                {depts.map((d) => (
                  <li key={d.id} className="flex items-center justify-between py-2">
                    <span className="font-medium text-foreground">{d.name}</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => removeDept(d.id)}
                      className="text-destructive hover:bg-destructive/10 text-xs h-7"
                    >
                      Remove
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="surface-card space-y-4 p-6 flex flex-col justify-center">
              <div className="flex items-center gap-2 text-muted-foreground">
                <ShieldAlert className="h-5 w-5 text-primary" />
                <h3 className="font-semibold text-sm">Workspace Information</h3>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                You are registered as a workspace team member. Workspace settings and department
                structures are managed by workspace administrators.
              </p>
            </div>
          )}
        </div>

        {/* Danger Zone: Delete Account */}
        <div className="surface-card border border-destructive/30 p-6 space-y-4">
          <div className="flex items-center gap-3">
            <AlertTriangle className="h-5 w-5 text-destructive shrink-0" />
            <div>
              <h3 className="text-base font-bold text-destructive">Danger Zone: Delete Account</h3>
              <p className="text-xs text-muted-foreground">
                Permanently delete your account, personal attendance logs, and sign out of the workspace.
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
              <UserX className="h-4 w-4" /> Delete Account
            </Button>
          </div>
        </div>
      </div>

      {/* Confirmation Modal: Delete Account */}
      {showDeleteModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="surface-card w-full max-w-md p-6 space-y-4 shadow-2xl border border-destructive/40">
            <div className="flex items-center gap-3 text-destructive border-b border-border pb-3">
              <AlertTriangle className="h-6 w-6" />
              <h3 className="text-lg font-bold">Permanently Delete Account?</h3>
            </div>

            <div className="space-y-3 text-sm text-muted-foreground leading-relaxed">
              <p>
                Are you sure you want to delete your account? This action is{" "}
                <strong className="text-destructive">permanent and irreversible</strong>. Your user
                profile, active sessions, and personal attendance history will be completely erased.
              </p>
              <div className="space-y-1.5 pt-1">
                <Label htmlFor="settingsConfirmDeleteInput" className="text-xs font-semibold text-foreground">
                  To confirm, type <span className="font-mono font-bold text-destructive">DELETE</span> below:
                </Label>
                <Input
                  id="settingsConfirmDeleteInput"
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
                onClick={handleDeleteAccount}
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
