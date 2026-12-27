import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  Edit3,
  Filter,
  Inbox,
  Loader2,
  MoreHorizontal,
  Search,
  Shield,
  Trash2,
  UserCheck,
  UserMinus,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { AppShell } from "@/components/AppShell";
import { RolePill, StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import { supabase } from "@/integrations/supabase/client";
import type { Enums } from "@/integrations/supabase/types";
import { computeWorkedSeconds, formatDuration, WORKING_TYPES, type WorkingType } from "@/lib/attendance";
import { useAuth } from "@/lib/auth";
import { useDepartments, useTeamToday, useTicker, type TeamRow } from "@/lib/queries";

const ROLES: Enums<"app_role">[] = ["ADMIN", "FRONTEND", "BACKEND", "AIML", "UIUX"];

export const Route = createFileRoute("/_authenticated/team")({
  head: () => ({
    meta: [
      { title: "Team Members — Cherry Bloom TeamTrack" },
      { name: "description", content: "Manage team members, roles and departments." },
      { property: "og:title", content: "Team Members — Cherry Bloom TeamTrack" },
      { property: "og:description", content: "Manage team members, roles and departments." },
    ],
  }),
  component: TeamPage,
});

function TeamPage() {
  const { user, isAdmin } = useAuth();
  const queryClient = useQueryClient();
  const tick = useTicker();
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("ALL");
  const [deptFilter, setDeptFilter] = useState<string>("ALL");

  const { data: rows = [], isLoading, refetch } = useTeamToday();
  const { data: depts = [] } = useDepartments();

  useRealtimeRefresh("team-page", ["profiles", "attendance", "user_roles"], [["team-today"]]);

  // Edit Member Modal State
  const [editingMember, setEditingMember] = useState<TeamRow | null>(null);
  const [editFullName, setEditFullName] = useState("");
  const [editRole, setEditRole] = useState<Enums<"app_role">>("FRONTEND");
  const [editDeptId, setEditDeptId] = useState<string>("");
  const [editWorkingType, setEditWorkingType] = useState<WorkingType>("Office");
  const [editStatus, setEditStatus] = useState<string>("Offline");
  const [savingEdit, setSavingEdit] = useState(false);

  // Remove Member Modal State
  const [removingMember, setRemovingMember] = useState<TeamRow | null>(null);
  const [removingBusy, setRemovingBusy] = useState(false);

  const openEditModal = (member: TeamRow) => {
    setEditingMember(member);
    setEditFullName(member.full_name || "");
    setEditRole(member.role || "FRONTEND");
    setEditDeptId(member.department_id || "");
    setEditWorkingType(member.working_type || "Office");
    setEditStatus(member.status || "Offline");
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember || !isAdmin) return;

    if (!editFullName.trim()) {
      toast.error("Full name is required.");
      return;
    }

    setSavingEdit(true);
    try {
      // 1. Attempt using database RPC if available
      let rpcSuccess = false;
      try {
        const { error: rpcErr } = await (supabase.rpc as any)("admin_update_member_profile", {
          target_user_id: editingMember.user_id,
          p_full_name: editFullName.trim(),
          p_role: editRole,
          p_department_id: editDeptId || null,
          p_working_type: editWorkingType,
          p_status: editStatus,
        });
        if (!rpcErr) rpcSuccess = true;
      } catch {}

      // 2. Direct Supabase update fallback
      if (!rpcSuccess) {
        const { error: profErr } = await supabase
          .from("profiles")
          .update({
            full_name: editFullName.trim(),
            role: editRole,
            department_id: editDeptId || null,
            working_type: editWorkingType,
            status: editStatus,
            updated_at: new Date().toISOString(),
          })
          .eq("user_id", editingMember.user_id);

        if (profErr) throw profErr;

        // Sync role
        try {
          await supabase
            .from("user_roles")
            .upsert({ user_id: editingMember.user_id, role: editRole }, { onConflict: "user_id, role" });
        } catch {}
      }

      toast.success(`Member "${editFullName}" updated successfully.`);
      setEditingMember(null);
      await queryClient.invalidateQueries({ queryKey: ["team-today"] });
      await refetch();
    } catch (err: any) {
      toast.error(err instanceof Error ? err.message : "Failed to update member.");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmRemove = async () => {
    if (!removingMember || !isAdmin) return;

    if (removingMember.user_id === user?.id) {
      toast.error("You cannot remove your own administrator membership.");
      return;
    }

    setRemovingBusy(true);
    try {
      let rpcSuccess = false;
      try {
        const { error: rpcErr } = await (supabase.rpc as any)("admin_remove_team_member", {
          target_user_id: removingMember.user_id,
        });
        if (!rpcErr) rpcSuccess = true;
      } catch {}

      if (!rpcSuccess) {
        // Mark profile as Deactivated while preserving attendance logs
        const { error: profErr } = await supabase
          .from("profiles")
          .update({
            status: "Deactivated",
            updated_at: new Date().toISOString(),
          })
          .eq("user_id", removingMember.user_id);

        if (profErr) throw profErr;
      }

      toast.success(
        `Member "${removingMember.full_name || removingMember.email}" removed from active workspace.`,
      );
      setRemovingMember(null);
      await queryClient.invalidateQueries({ queryKey: ["team-today"] });
      await queryClient.invalidateQueries({ queryKey: ["attendance-history"] });
      await refetch();
    } catch (err: any) {
      toast.error(err instanceof Error ? err.message : "Failed to remove member.");
    } finally {
      setRemovingBusy(false);
    }
  };

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      if (r.status === "Deactivated") return false;
      const matchSearch =
        !searchQuery.trim() ||
        `${r.full_name} ${r.email} ${r.role} ${r.department || ""}`
          .toLowerCase()
          .includes(searchQuery.toLowerCase());
      const matchRole = roleFilter === "ALL" || r.role === roleFilter;
      const matchDept = deptFilter === "ALL" || r.department_id === deptFilter;
      return matchSearch && matchRole && matchDept;
    });
  }, [rows, searchQuery, roleFilter, deptFilter]);

  return (
    <AppShell
      title="Team Members"
      description="Manage registered workspace members, edit details, and oversee roles."
    >
      <div className="space-y-6">
        {/* Header Filters & Search Bar */}
        <div className="surface-card p-4 space-y-4 sm:space-y-0 sm:flex sm:items-center sm:justify-between sm:gap-4">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search member by name, email, or role..."
              className="pl-9 text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Filter className="h-3.5 w-3.5" /> Filter:
            </div>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="ALL">All Roles</option>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>

            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="ALL">All Departments</option>
              {depts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>

            {(searchQuery || roleFilter !== "ALL" || deptFilter !== "ALL") && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearchQuery("");
                  setRoleFilter("ALL");
                  setDeptFilter("ALL");
                }}
                className="h-8 text-xs"
              >
                Clear
              </Button>
            )}
          </div>
        </div>

        {/* Team Members Table */}
        <div className="surface-card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase text-muted-foreground border-b border-border">
              <tr>
                <th className="p-3">Member</th>
                <th className="p-3">Role</th>
                <th className="p-3">Department</th>
                <th className="p-3">Working Type</th>
                <th className="p-3">Status</th>
                <th className="p-3">Today Worked</th>
                {isAdmin && <th className="p-3 text-center">Admin Actions</th>}
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => {
                const live = Boolean(r.attendance?.login_time && !r.attendance.logout_time);
                return (
                  <tr
                    key={r.id}
                    className="border-t border-border/60 hover:bg-muted/40 transition-colors"
                  >
                    <td className="p-3">
                      <div className="flex items-center gap-3">
                        {r.avatar_url ? (
                          <img
                            src={r.avatar_url}
                            alt={r.full_name || "?"}
                            className="h-9 w-9 rounded-full object-cover border border-border shrink-0"
                          />
                        ) : (
                          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/20 text-xs font-bold text-primary shrink-0">
                            {(r.full_name || r.email)[0]?.toUpperCase()}
                          </div>
                        )}
                        <div>
                          <p className="font-semibold text-foreground flex items-center gap-1.5">
                            {r.full_name || "Team Member"}
                            {r.user_id === user?.id && (
                              <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-primary/10 text-primary">
                                You
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-muted-foreground">{r.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="p-3">
                      <RolePill role={r.role} />
                    </td>
                    <td className="p-3 text-xs">
                      <span className="text-foreground/90 font-medium">
                        {depts.find((d) => d.id === r.department_id)?.name ?? r.department ?? "—"}
                      </span>
                    </td>
                    <td className="p-3 text-xs">
                      <span className="inline-flex items-center px-2 py-0.5 rounded font-medium bg-muted text-foreground">
                        {r.working_type}
                      </span>
                    </td>
                    <td className="p-3">
                      <StatusBadge status={live ? "Online" : r.status || "Offline"} />
                    </td>
                    <td className="p-3 tabular-nums font-semibold text-xs">
                      {formatDuration(computeWorkedSeconds(r.attendance, new Date(tick)))}
                    </td>
                    {isAdmin && (
                      <td className="p-3 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openEditModal(r)}
                            className="h-7 px-2.5 text-xs gap-1"
                            title="Edit Member Details"
                          >
                            <Edit3 className="h-3 w-3 text-primary" />
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setRemovingMember(r)}
                            disabled={r.user_id === user?.id}
                            className="h-7 px-2 text-xs font-semibold text-destructive hover:bg-destructive/10"
                            title={
                              r.user_id === user?.id
                                ? "You cannot remove yourself"
                                : "Remove from Workspace"
                            }
                          >
                            <Trash2 className="h-3 w-3" />
                            Remove
                          </Button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
              {!isLoading && filtered.length === 0 && (
                <tr>
                  <td colSpan={isAdmin ? 7 : 6} className="p-12 text-center text-muted-foreground">
                    <Inbox className="h-8 w-8 mx-auto text-muted-foreground/50 mb-2" />
                    <p className="font-semibold text-foreground">No team members found</p>
                    <p className="text-xs">Try clearing filters or search query.</p>
                  </td>
                </tr>
              )}
              {isLoading && (
                <tr>
                  <td
                    colSpan={isAdmin ? 7 : 6}
                    className="p-8 text-center text-muted-foreground text-xs"
                  >
                    Loading team members…
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Admin Edit Member */}
      {editingMember ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="surface-card w-full max-w-lg p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Edit3 className="h-5 w-5 text-primary" />
                <h3 className="text-lg font-bold">Edit Team Member</h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="text-muted-foreground hover:text-foreground p-1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="editName">Full Name</Label>
                <Input
                  id="editName"
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  placeholder="Full Name"
                  required
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="editRoleSelect">Role / Domain</Label>
                  <select
                    id="editRoleSelect"
                    value={editRole}
                    onChange={(e) => setEditRole(e.target.value as Enums<"app_role">)}
                    className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="editDeptSelect">Department</Label>
                  <select
                    id="editDeptSelect"
                    value={editDeptId}
                    onChange={(e) => setEditDeptId(e.target.value)}
                    className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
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

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="editWorkTypeSelect">Working Type</Label>
                  <select
                    id="editWorkTypeSelect"
                    value={editWorkingType}
                    onChange={(e) => setEditWorkingType(e.target.value as WorkingType)}
                    className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    {WORKING_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="editStatusSelect">Membership / Activity Status</Label>
                  <select
                    id="editStatusSelect"
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value)}
                    className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    <option value="Online">Online</option>
                    <option value="Offline">Offline</option>
                    <option value="Away">Away</option>
                    <option value="Deactivated">Deactivated</option>
                  </select>
                </div>
              </div>

              <div className="pt-3 border-t border-border flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditingMember(null)}
                  disabled={savingEdit}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={savingEdit}>
                  {savingEdit ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}
                  {savingEdit ? "Saving…" : "Save Member Changes"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Modal: Admin Remove Member Confirmation */}
      {removingMember ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="surface-card w-full max-w-md p-6 space-y-4 shadow-2xl border border-destructive/30">
            <div className="flex items-center gap-3 text-destructive border-b border-border pb-3">
              <UserMinus className="h-6 w-6" />
              <h3 className="text-lg font-bold">Remove Team Member?</h3>
            </div>

            <div className="space-y-2 text-sm text-muted-foreground">
              <p>
                Are you sure you want to remove{" "}
                <strong className="text-foreground">
                  {removingMember.full_name || removingMember.email}
                </strong>{" "}
                from active workspace membership?
              </p>
              <div className="rounded-lg bg-muted/60 p-3 text-xs space-y-1">
                <p className="font-semibold text-foreground">Important Distinction:</p>
                <p>
                  • Removing from team deactivates their active workspace privileges while{" "}
                  <strong>preserving all historical attendance records and logs</strong> for audit
                  retention.
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-border">
              <Button
                type="button"
                variant="outline"
                onClick={() => setRemovingMember(null)}
                disabled={removingBusy}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={handleConfirmRemove}
                disabled={removingBusy}
                className="gap-1.5"
              >
                {removingBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
                {removingBusy ? "Removing…" : "Yes, Remove Member"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </AppShell>
  );
}
