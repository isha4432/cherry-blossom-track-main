import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";

import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { supabase } from "@/integrations/supabase/client";
import type { Enums } from "@/integrations/supabase/types";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import { computeWorkedSeconds, formatDuration } from "@/lib/attendance";
import { useAuth } from "@/lib/auth";
import { useDepartments, useTeamToday, useTicker } from "@/lib/queries";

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
  const { isAdmin, loading } = useAuth();
  const tick = useTicker();
  const [q, setQ] = useState("");
  const { data: rows = [], refetch } = useTeamToday();
  const { data: depts = [] } = useDepartments();
  useRealtimeRefresh("team-page", ["profiles", "attendance"], [["team-today"]]);

  async function update(userId: string, patch: { department_id?: string | null; role?: Enums<"app_role"> }) {
    if (!isAdmin) return;
    const { error } = await supabase.from("profiles").update(patch).eq("user_id", userId);
    if (error) { toast.error(error.message); return; }
    toast.success("Member updated");
    void refetch();
  }

  const filtered = rows.filter((r) =>
    `${r.full_name} ${r.email}`.toLowerCase().includes(q.toLowerCase()),
  );

  return (
    <AppShell title="Team Members" description="Everyone in your workspace, updated live">
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search by name or email"
        className="mb-4 w-full max-w-sm rounded-lg border border-border bg-card px-3 py-2 text-sm"
      />
      <div className="surface-card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase text-muted-foreground">
            <tr>
              <th className="p-3">Name</th><th className="p-3">Role</th><th className="p-3">Department</th>
              <th className="p-3">Type</th><th className="p-3">Status</th><th className="p-3">Today</th>
              {isAdmin && <th className="p-3 text-center">Action</th>}
            </tr>
          </thead>
          <tbody>
            {filtered.map((r) => (
              <tr key={r.id} className="border-t border-border">
                <td className="p-3">
                  <div className="flex items-center gap-3">
                    {r.avatar_url ? (
                      <img src={r.avatar_url} alt={r.full_name || "?"} className="h-9 w-9 rounded-full object-cover border border-border shrink-0" />
                    ) : (
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/20 text-xs font-bold text-primary shrink-0">
                        {(r.full_name || r.email)[0]?.toUpperCase()}
                      </div>
                    )}
                    <div>
                      <p className="font-semibold">{r.full_name || "Team Member"}</p>
                      <p className="text-xs text-muted-foreground">{r.email}</p>
                    </div>
                  </div>
                </td>
                <td className="p-3">
                  {isAdmin ? (
                    <select className="rounded border border-border bg-card px-2 py-1 text-xs" value={r.role}
                      onChange={(e) => update(r.user_id, { role: e.target.value as Enums<"app_role"> })}>
                      {ROLES.map((x) => <option key={x}>{x}</option>)}
                    </select>
                  ) : (
                    <span className="font-medium text-foreground">{r.role}</span>
                  )}
                </td>
                <td className="p-3">
                  {isAdmin ? (
                    <select className="rounded border border-border bg-card px-2 py-1 text-xs" value={r.department_id ?? ""}
                      onChange={(e) => update(r.user_id, { department_id: e.target.value || null })}>
                      <option value="">—</option>
                      {depts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                  ) : (
                    <span className="text-muted-foreground">{depts.find(d => d.id === r.department_id)?.name ?? "—"}</span>
                  )}
                </td>
                <td className="p-3">{r.working_type}</td>
                <td className="p-3"><StatusBadge status={r.status} /></td>
                <td className="p-3 tabular-nums">{formatDuration(computeWorkedSeconds(r.attendance, new Date(tick)))}</td>
                {isAdmin && (
                  <td className="p-3 text-center">
                    <button
                      onClick={async () => {
                        if (confirm(`Are you sure you want to remove user "${r.full_name || r.email}" from the team?`)) {
                          const { error } = await supabase.from("profiles").delete().eq("user_id", r.user_id);
                          if (error) { toast.error(error.message); }
                          else { toast.success("User removed successfully"); void refetch(); }
                        }
                      }}
                      className="text-xs font-semibold text-destructive hover:underline"
                    >
                      Remove
                    </button>
                  </td>
                )}
              </tr>
            ))}
            {!filtered.length && <tr><td colSpan={6} className="p-6 text-center text-muted-foreground">No members found.</td></tr>}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}
