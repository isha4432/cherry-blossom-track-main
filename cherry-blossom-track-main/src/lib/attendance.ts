import { supabase } from "@/integrations/supabase/client";
import type { Enums, Tables } from "@/integrations/supabase/types";

export type WorkingType = Enums<"working_type">;
export type Attendance = Tables<"attendance">;
export type WorkSession = Tables<"work_sessions">;

export const WORKING_TYPES: WorkingType[] = ["Office", "Remote", "Hybrid"];

/** Returns local date in YYYY-MM-DD format based on client local time */
export function todayISO(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Seconds worked today: closed session seconds + the live active session computed from timestamps */
export function computeWorkedSeconds(record: Attendance | null, now: Date = new Date()): number {
  if (!record) return 0;
  const base = record.total_working_seconds ?? 0;
  if (record.login_time && !record.logout_time) {
    const started = new Date(record.login_time).getTime();
    if (isNaN(started)) return base;
    const liveElapsed = Math.max(0, Math.floor((now.getTime() - started) / 1000));
    return base + liveElapsed;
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
  const d = new Date(value);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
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

  // Prevent duplicate active check-in
  if (existing && existing.login_time && !existing.logout_time) {
    throw new Error("You are already checked in. Please check out first before checking in again.");
  }

  if (existing) {
    // Re-checking in on the same date: start new session while preserving previous accumulated seconds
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
    // First check-in of the day
    const { error } = await supabase.from("attendance").insert({
      user_id: userId,
      date,
      login_time: now,
      logout_time: null,
      working_type: workingType,
      status: "Present",
      total_working_seconds: 0,
    });
    if (error) throw error;
  }

  // Record active work session
  const { error: sessionError } = await supabase.from("work_sessions").insert({
    user_id: userId,
    login_time: now,
    working_type: workingType,
    status: "Active",
  });
  if (sessionError) console.warn("Work session creation note:", sessionError);

  // Update profile status to Online
  const { error: profileError } = await supabase
    .from("profiles")
    .update({ status: "Online", working_type: workingType })
    .eq("user_id", userId);
  if (profileError) console.warn("Profile status update note:", profileError);
}

export async function checkOut(userId: string): Promise<void> {
  const now = new Date();
  const nowISO = now.toISOString();
  const record = await fetchTodayAttendance(userId);

  if (!record || !record.login_time || record.logout_time) {
    throw new Error("No active check-in found to check out from.");
  }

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

  // Close all open work sessions for this user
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
    if (sessionError) console.warn("Work session close note:", sessionError);
  }

  // Update profile status to Offline
  const { error: profileError } = await supabase
    .from("profiles")
    .update({ status: "Offline" })
    .eq("user_id", userId);
  if (profileError) console.warn("Profile status update note:", profileError);
}
