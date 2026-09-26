import { supabase } from "@/integrations/supabase/client";
import type { Enums, Tables } from "@/integrations/supabase/types";

export type WorkingType = Enums<"working_type">;
export type Attendance = Tables<"attendance">;
export type WorkSession = Tables<"work_sessions">;

export const WORKING_TYPES: WorkingType[] = ["Office", "Remote", "Hybrid"];

export function todayISO(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  return new Date(now.getTime() - offset * 60_000).toISOString().slice(0, 10);
}

/** Seconds worked today: closed sessions + the live one, computed from real timestamps. */
export function computeWorkedSeconds(record: Attendance | null, now: Date = new Date()): number {
  if (!record) return 0;
  const base = record.total_working_seconds ?? 0;
  if (record.login_time && !record.logout_time) {
    const started = new Date(record.login_time).getTime();
    return base + Math.max(0, Math.floor((now.getTime() - started) / 1000));
  }
  return base;
}

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

export function formatTime(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function isCheckedIn(record: Attendance | null): boolean {
  return Boolean(record && record.login_time && !record.logout_time);
}

export async function fetchTodayAttendance(userId: string): Promise<Attendance | null> {
  const { data, error } = await supabase
    .from("attendance")
    .select("*")
    .eq("user_id", userId)
    .eq("date", todayISO())
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function checkIn(userId: string, workingType: WorkingType): Promise<void> {
  const now = new Date().toISOString();
  const date = todayISO();
  const existing = await fetchTodayAttendance(userId);

  if (existing) {
    const { error } = await supabase
      .from("attendance")
      .update({
        login_time: now,
        logout_time: null,
        working_type: workingType,
        status: "Present",
      })
      .eq("id", existing.id);
    if (error) throw error;
  } else {
    const { error } = await supabase.from("attendance").insert({
      user_id: userId,
      date,
      login_time: now,
      working_type: workingType,
      status: "Present",
      total_working_seconds: 0,
    });
    if (error) throw error;
  }

  const { error: sessionError } = await supabase.from("work_sessions").insert({
    user_id: userId,
    login_time: now,
    working_type: workingType,
    status: "Active",
  });
  if (sessionError) throw sessionError;

  const { error: profileError } = await supabase
    .from("profiles")
    .update({ status: "Online", working_type: workingType })
    .eq("user_id", userId);
  if (profileError) throw profileError;
}

export async function checkOut(userId: string): Promise<void> {
  const now = new Date();
  const nowISO = now.toISOString();
  const record = await fetchTodayAttendance(userId);
  if (!record || !record.login_time || record.logout_time) return;

  const worked = computeWorkedSeconds(record, now);

  const { error } = await supabase
    .from("attendance")
    .update({
      logout_time: nowISO,
      total_working_seconds: worked,
      status: "Present",
    })
    .eq("id", record.id);
  if (error) throw error;

  const { data: openSessions } = await supabase
    .from("work_sessions")
    .select("id")
    .eq("user_id", userId)
    .is("logout_time", null);

  if (openSessions?.length) {
    const { error: sessionError } = await supabase
      .from("work_sessions")
      .update({ logout_time: nowISO, status: "Completed" })
      .in(
        "id",
        openSessions.map((s) => s.id),
      );
    if (sessionError) throw sessionError;
  }

  const { error: profileError } = await supabase
    .from("profiles")
    .update({ status: "Offline" })
    .eq("user_id", userId);
  if (profileError) throw profileError;
}
