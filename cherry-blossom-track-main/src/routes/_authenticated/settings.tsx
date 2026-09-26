import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";

import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useDepartments } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({
    meta: [
      { title: "Settings — Cherry Bloom TeamTrack" },
      { name: "description", content: "Account security and workspace settings." },
      { property: "og:title", content: "Settings — Cherry Bloom TeamTrack" },
      { property: "og:description", content: "Account security and workspace settings." },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const { isAdmin } = useAuth();
  const [pw, setPw] = useState("");
  const [dept, setDept] = useState("");
  const { data: depts = [], refetch } = useDepartments();

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    if (pw.length < 8) { toast.error("Password must be at least 8 characters"); return; }
    const { error } = await supabase.auth.updateUser({ password: pw });
    if (error) { toast.error(error.message); return; }
    setPw("");
    toast.success("Password updated");
  }

  async function addDept(e: React.FormEvent) {
    e.preventDefault();
    if (!dept.trim()) return;
    const { error } = await supabase.from("departments").insert({ name: dept.trim() });
    if (error) { toast.error(error.message); return; }
    setDept("");
    void refetch();
    toast.success("Department added");
  }

  async function removeDept(id: string) {
    const { error } = await supabase.from("departments").delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    void refetch();
  }

  return (
    <AppShell title="Settings" description="Security and workspace preferences">
      <div className="grid gap-6 md:grid-cols-2">
        <form onSubmit={changePassword} className="surface-card space-y-4 p-6">
          <h2 className="font-bold">Change password</h2>
          <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="New password"
            className="w-full rounded-lg border border-border bg-card px-3 py-2" />
          <Button type="submit">Update password</Button>
        </form>
        {isAdmin && (
          <div className="surface-card space-y-4 p-6">
            <h2 className="font-bold">Departments</h2>
            <form onSubmit={addDept} className="flex gap-2">
              <input value={dept} maxLength={60} onChange={(e) => setDept(e.target.value)} placeholder="New department"
                className="flex-1 rounded-lg border border-border bg-card px-3 py-2" />
              <Button type="submit">Add</Button>
            </form>
            <ul className="divide-y divide-border text-sm">
              {depts.map((d) => (
                <li key={d.id} className="flex items-center justify-between py-2">
                  {d.name}
                  <Button variant="outline" size="sm" onClick={() => removeDept(d.id)}>Remove</Button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </AppShell>
  );
}
