import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { computeWorkedSeconds, todayISO, type Attendance } from "@/lib/attendance";

export type TeamRow = Tables<"profiles"> & {
  attendance: Attendance | null;
  department: string | null;
};

/** Re-renders every second so live durations tick without extra network calls. */
export function useTicker(): number {
  const [tick, setTick] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return tick;
}

export function useDepartments() {
  return useQuery({
    queryKey: ["departments"],
    queryFn: async () => {
      const { data, error } = await supabase.from("departments").select("*").order("name");
      if (error) throw error;
      return data;
    },
  });
}

export function useTeamToday() {
  return useQuery({
    queryKey: ["team-today"],
    queryFn: async (): Promise<TeamRow[]> => {
      const [
        { data: profiles, error },
        { data: attendance, error: attErr },
        { data: departments },
      ] = await Promise.all([
        supabase.from("profiles").select("*").neq("status", "Deactivated").order("full_name"),
        supabase.from("attendance").select("*").eq("date", todayISO()),
        supabase.from("departments").select("*"),
      ]);
      if (error) throw error;
      if (attErr) throw attErr;

      const byUser = new Map((attendance ?? []).map((a) => [a.user_id, a]));
      const deptById = new Map((departments ?? []).map((d) => [d.id, d.name]));

      return (profiles ?? []).map((p) => ({
        ...p,
        attendance: byUser.get(p.user_id) ?? null,
        department: p.department_id ? (deptById.get(p.department_id) ?? null) : null,
      }));
    },
  });
}

export type TeamStats = {
  total: number;
  online: number;
  presentToday: number;
  absentToday: number;
  averageWorkedSeconds: number;
};

export function computeStats(rows: TeamRow[], now: Date = new Date()): TeamStats {
  const total = rows.length;
  const online = rows.filter((r) => r.attendance?.login_time && !r.attendance.logout_time).length;
  const presentToday = rows.filter((r) => Boolean(r.attendance?.login_time)).length;
  const workedTotals = rows
    .filter((r) => Boolean(r.attendance?.login_time))
    .map((r) => computeWorkedSeconds(r.attendance, now));
  const averageWorkedSeconds = workedTotals.length
    ? Math.round(workedTotals.reduce((sum, v) => sum + v, 0) / workedTotals.length)
    : 0;

  return {
    total,
    online,
    presentToday,
    absentToday: total - presentToday,
    averageWorkedSeconds,
  };
}
