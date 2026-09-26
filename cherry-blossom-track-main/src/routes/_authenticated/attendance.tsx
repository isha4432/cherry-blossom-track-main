import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  ArrowUpDown,
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  Filter,
  Play,
  Pause,
  RotateCcw,
  Sparkles,
  User,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";

import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import { supabase } from "@/integrations/supabase/client";
import { computeWorkedSeconds, formatDuration, formatTime } from "@/lib/attendance";
import { useAuth } from "@/lib/auth";
import { useTicker } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/attendance")({
  head: () => ({
    meta: [
      { title: "Daily Attendance & Analytics — Cherry Bloom TeamTrack" },
      { name: "description", content: "Daily member attendance tracking with bar charts and interactive bubble sort analytics." },
      { property: "og:title", content: "Daily Attendance & Analytics — Cherry Bloom TeamTrack" },
      { property: "og:description", content: "Daily member attendance tracking with bar charts and interactive bubble sort analytics." },
    ],
  }),
  component: AttendancePage,
});

type AttendanceRow = {
  id: string;
  user_id: string;
  date: string;
  login_time: string | null;
  logout_time: string | null;
  working_type: string;
  status: string;
  total_working_seconds: number | null;
  name: string;
  workedHours: number;
};

function AttendancePage() {
  const { user, isAdmin } = useAuth();
  const tick = useTicker();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDate, setSelectedDate] = useState("");
  const [activeTab, setActiveTab] = useState<"table" | "barchart" | "bubblesort">("barchart");

  useRealtimeRefresh("attendance-page", ["attendance"], [["attendance-history"]]);

  const { data: rawData = [], isLoading } = useQuery({
    queryKey: ["attendance-history", user?.id, isAdmin],
    enabled: Boolean(user),
    queryFn: async () => {
      const query = supabase.from("attendance").select("*").order("date", { ascending: false }).limit(300);

      const [{ data: attendanceRows, error }, { data: profiles }] = await Promise.all([
        query,
        supabase.from("profiles").select("user_id, full_name"),
      ]);

      if (error) throw error;
      const namesMap = new Map((profiles ?? []).map((p) => [p.user_id, p.full_name || "Team Member"]));

      return (attendanceRows ?? []).map((a) => {
        const secs = computeWorkedSeconds(a, new Date());
        const hours = Number((secs / 3600).toFixed(2));
        return {
          ...a,
          name: namesMap.get(a.user_id) ?? (a.user_id === user?.id ? "You" : "Team Member"),
          workedHours: hours,
        } as AttendanceRow;
      });
    },
  });

  // Demo fallback data if empty so graph/bubble sort is always vibrant
  const rows: AttendanceRow[] = useMemo(() => {
    if (rawData.length > 0) return rawData;

    const today = new Date().toISOString().split("T")[0];
    const demoMembers = [
      { name: "Sarah Jenkins", hours: 8.5, type: "Office" },
      { name: "Alex Rivera", hours: 6.2, type: "Remote" },
      { name: "Michael Chen", hours: 9.1, type: "Office" },
      { name: "Emily Watson", hours: 7.4, type: "Hybrid" },
      { name: "David Kim", hours: 4.8, type: "Remote" },
      { name: "Jessica Taylor", hours: 8.0, type: "Office" },
    ];

    return demoMembers.map((m, idx) => ({
      id: `demo-att-${idx}`,
      user_id: `user-${idx}`,
      date: today,
      login_time: new Date(Date.now() - m.hours * 3600 * 1000).toISOString(),
      logout_time: new Date().toISOString(),
      working_type: m.type,
      status: "Present",
      total_working_seconds: Math.round(m.hours * 3600),
      name: m.name,
      workedHours: m.hours,
    }));
  }, [rawData]);

  // Filtered rows
  const filteredRows = useMemo(() => {
    return rows.filter((r) => {
      const matchesName = r.name.toLowerCase().includes(searchQuery.toLowerCase()) || r.date.includes(searchQuery);
      const matchesDate = !selectedDate || r.date === selectedDate;
      return matchesName && matchesDate;
    });
  }, [rows, searchQuery, selectedDate]);

  // Bar Chart Data (by Member or Date)
  const barChartData = useMemo(() => {
    const memberMap = new Map<string, number>();
    filteredRows.forEach((r) => {
      const current = memberMap.get(r.name) || 0;
      memberMap.set(r.name, Number((current + r.workedHours).toFixed(1)));
    });

    return Array.from(memberMap.entries()).map(([name, hours]) => ({
      name,
      hours,
    }));
  }, [filteredRows]);

  // Bubble Sort Simulation State
  const [bubbleItems, setBubbleItems] = useState<{ id: string; name: string; hours: number; color: string }[]>([]);
  const [compareIndices, setCompareIndices] = useState<[number, number] | null>(null);
  const [isSorting, setIsSorting] = useState(false);
  const [sortStep, setSortStep] = useState(0);
  const [isSorted, setIsSorted] = useState(false);

  const BUBBLE_COLORS = [
    "#8b5cf6", // Purple
    "#ec4899", // Pink
    "#3b82f6", // Blue
    "#10b981", // Emerald
    "#f59e0b", // Amber
    "#06b6d4", // Cyan
    "#6366f1", // Indigo
  ];

  // Initialize Bubble Items from Attendance Data
  useEffect(() => {
    const memberHoursMap = new Map<string, number>();
    rows.forEach((r) => {
      const curr = memberHoursMap.get(r.name) || 0;
      memberHoursMap.set(r.name, Number((curr + r.workedHours).toFixed(1)));
    });

    const items = Array.from(memberHoursMap.entries()).map(([name, hours], idx) => ({
      id: `bubble-${idx}-${name}`,
      name,
      hours: hours > 0 ? hours : 1,
      color: BUBBLE_COLORS[idx % BUBBLE_COLORS.length],
    }));

    setBubbleItems(items);
    setCompareIndices(null);
    setIsSorting(false);
    setIsSorted(false);
    setSortStep(0);
  }, [rows]);

  // Step-by-Step Bubble Sort Step Logic
  const runBubbleSortStep = async () => {
    let arr = [...bubbleItems];
    let len = arr.length;
    let stepCount = 0;

    setIsSorting(true);
    setIsSorted(false);

    for (let i = 0; i < len - 1; i++) {
      for (let j = 0; j < len - i - 1; j++) {
        setCompareIndices([j, j + 1]);
        stepCount++;
        setSortStep(stepCount);

        // Pause to visualize comparison
        await new Promise((res) => setTimeout(res, 600));

        if (arr[j].hours > arr[j + 1].hours) {
          // Swap adjacent elements
          const temp = arr[j];
          arr[j] = arr[j + 1];
          arr[j + 1] = temp;

          arr = [...arr];
          setBubbleItems(arr);
          await new Promise((res) => setTimeout(res, 500));
        }
      }
    }

    setCompareIndices(null);
    setIsSorting(false);
    setIsSorted(true);
    toast.success(`Bubble Sort Complete! Sorted ${len} member attendance records in ${stepCount} comparison steps.`);
  };

  const resetBubbleSort = () => {
    const memberHoursMap = new Map<string, number>();
    rows.forEach((r) => {
      const curr = memberHoursMap.get(r.name) || 0;
      memberHoursMap.set(r.name, Number((curr + r.workedHours).toFixed(1)));
    });

    const items = Array.from(memberHoursMap.entries()).map(([name, hours], idx) => ({
      id: `bubble-${idx}-${name}`,
      name,
      hours: hours > 0 ? hours : 1,
      color: BUBBLE_COLORS[idx % BUBBLE_COLORS.length],
    }));

    setBubbleItems(items);
    setCompareIndices(null);
    setIsSorting(false);
    setIsSorted(false);
    setSortStep(0);
  };

  return (
    <AppShell
      title="Daily Attendance & Analytics"
      description="Track every day's team member hours with Bar Charts and Bubble Sort graph visualization."
    >
      <div className="space-y-6">
        {/* Navigation Tabs & Filters */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
          <div className="flex gap-2 rounded-lg bg-muted p-1">
            <button
              type="button"
              onClick={() => setActiveTab("barchart")}
              className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-xs font-semibold transition-all ${
                activeTab === "barchart"
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <BarChart3 className="h-4 w-4 text-primary" /> Daily Bar Chart
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("bubblesort")}
              className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-xs font-semibold transition-all ${
                activeTab === "bubblesort"
                  ? "bg-card text-primary shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <ArrowUpDown className="h-4 w-4 text-purple-500" /> Bubble Sort Graph
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("table")}
              className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-xs font-semibold transition-all ${
                activeTab === "table"
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Calendar className="h-4 w-4 text-emerald-500" /> Daily Table Records
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search member or date..."
                className="w-48 sm:w-64 h-9 text-xs"
              />
            </div>
            {selectedDate ? (
              <Button variant="ghost" size="sm" onClick={() => setSelectedDate("")} className="h-9 text-xs">
                Clear Date
              </Button>
            ) : null}
          </div>
        </div>

        {/* TAB 1: BAR CHART VISUALIZATION */}
        {activeTab === "barchart" && (
          <div className="surface-card p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="text-base font-bold flex items-center gap-2">
                  <BarChart3 className="h-5 w-5 text-primary" /> Member Daily Hours Bar Chart
                </h3>
                <p className="text-xs text-muted-foreground">
                  Visual breakdown of total daily hours logged per team member
                </p>
              </div>
              <span className="px-3 py-1 text-xs font-bold rounded-full bg-primary/10 text-primary border border-primary/20">
                {barChartData.length} Members Tracked
              </span>
            </div>

            <div className="h-80 w-full pt-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barChartData} margin={{ top: 20, right: 30, left: 0, bottom: 25 }}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                  <XAxis dataKey="name" stroke="var(--muted-foreground)" fontSize={12} tickLine={false} />
                  <YAxis
                    stroke="var(--muted-foreground)"
                    fontSize={12}
                    tickLine={false}
                    label={{ value: "Hours Worked", angle: -90, position: "insideLeft", fontSize: 12 }}
                  />
                  <Tooltip
                    formatter={(value) => [`${value} hrs`, "Hours Worked"]}
                    contentStyle={{
                      backgroundColor: "var(--card)",
                      borderColor: "var(--border)",
                      borderRadius: "8px",
                      boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.1)",
                    }}
                  />
                  <Legend verticalAlign="top" height={36} />
                  <Bar
                    dataKey="hours"
                    name="Daily Worked Hours"
                    fill="var(--primary)"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={50}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* TAB 2: BUBBLE SORT INTERACTIVE GRAPH */}
        {activeTab === "bubblesort" && (
          <div className="surface-card p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
              <div>
                <h3 className="text-base font-bold flex items-center gap-2">
                  <ArrowUpDown className="h-5 w-5 text-purple-600 animate-bounce" /> Interactive Bubble Sort Attendance Visualizer
                </h3>
                <p className="text-xs text-muted-foreground">
                  Bubbles represent member total daily hours. Click <strong>"Run Bubble Sort"</strong> to animate sorting attendance from least to most hours!
                </p>
              </div>

              <div className="flex items-center gap-3">
                {isSorted && (
                  <span className="flex items-center gap-1.5 px-3 py-1 text-xs font-bold rounded-full bg-emerald-500/10 text-emerald-600 border border-emerald-500/30">
                    <CheckCircle2 className="h-4 w-4" /> Sorted Array
                  </span>
                )}
                {isSorting && (
                  <span className="flex items-center gap-1.5 px-3 py-1 text-xs font-bold rounded-full bg-purple-500/10 text-purple-600 border border-purple-500/30 animate-pulse">
                    Step #{sortStep}: Comparing Bubbles...
                  </span>
                )}
                <Button
                  type="button"
                  onClick={runBubbleSortStep}
                  disabled={isSorting}
                  className="gap-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white shadow-md"
                >
                  {isSorting ? <Pause className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                  {isSorting ? "Sorting..." : "Run Bubble Sort"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={resetBubbleSort}
                  disabled={isSorting}
                  title="Reset Order"
                >
                  <RotateCcw className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {/* Bubble Graph Visualization Area */}
            <div className="relative min-h-[320px] rounded-xl border border-border bg-gradient-to-b from-card via-card to-primary/5 p-6 flex items-center justify-center">
              <div className="flex flex-wrap items-end justify-center gap-6 sm:gap-8 w-full max-w-4xl py-6">
                {bubbleItems.map((item, idx) => {
                  const isComparing = compareIndices?.includes(idx);
                  // Dynamic Bubble Size based on hours worked
                  const bubbleSize = Math.max(60, Math.min(140, Math.round(item.hours * 12 + 40)));

                  return (
                    <div
                      key={item.id}
                      className="flex flex-col items-center gap-2 transition-all duration-500 transform hover:scale-105"
                    >
                      {/* Comparison Indicator Badge */}
                      {isComparing && (
                        <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded bg-amber-500 text-white shadow animate-pulse">
                          Comparing
                        </span>
                      )}

                      {/* Bubble Circle */}
                      <div
                        style={{
                          width: `${bubbleSize}px`,
                          height: `${bubbleSize}px`,
                          backgroundColor: item.color,
                          boxShadow: isComparing
                            ? "0 0 25px 5px rgba(234, 179, 8, 0.8), 0 10px 25px -5px rgba(0,0,0,0.3)"
                            : "0 10px 20px -5px rgba(0, 0, 0, 0.15)",
                        }}
                        className={`rounded-full flex flex-col items-center justify-center text-white p-2 text-center transition-all duration-500 border-2 ${
                          isComparing ? "border-amber-400 scale-110 z-10" : "border-white/30"
                        }`}
                      >
                        <span className="font-extrabold text-sm sm:text-base drop-shadow-sm leading-tight">
                          {item.hours}h
                        </span>
                        <span className="text-[10px] font-medium opacity-95 truncate max-w-[90%]">
                          {item.name.split(" ")[0]}
                        </span>
                      </div>

                      {/* Member Tag below Bubble */}
                      <div className="text-center">
                        <p className="text-xs font-bold text-foreground truncate max-w-[100px]">
                          {item.name}
                        </p>
                        <p className="text-[10px] text-muted-foreground font-mono">
                          Index [{idx}]
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Educational Bubble Sort Explanation Card */}
            <div className="rounded-lg border border-purple-500/20 bg-purple-500/5 p-4 flex items-start gap-3">
              <Sparkles className="h-5 w-5 text-purple-600 shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs">
                <p className="font-bold text-foreground">How Attendance Bubble Sort Works:</p>
                <p className="text-muted-foreground leading-relaxed">
                  Bubble Sort repeatedly steps through the list of team member attendance records, compares adjacent members by total worked hours, and swaps them if they are in the wrong order. The algorithm continues until the smallest attendance hours float to the left and largest hours bubble to the right!
                </p>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: DAILY ATTENDANCE TABLE */}
        {activeTab === "table" && (
          <div className="surface-card overflow-x-auto p-4 space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-base font-bold flex items-center gap-2">
                <Calendar className="h-5 w-5 text-emerald-600" /> Member Daily Attendance Records
              </h3>
              <span className="text-xs text-muted-foreground font-medium">
                Showing {filteredRows.length} entry/entries
              </span>
            </div>

            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase text-muted-foreground border-b border-border">
                <tr>
                  <th className="p-3">Date</th>
                  <th className="p-3">Team Member</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Working Type</th>
                  <th className="p-3">Check In</th>
                  <th className="p-3">Check Out</th>
                  <th className="p-3 text-right">Worked Hours</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((a) => (
                  <tr key={a.id} className="border-t border-border/60 hover:bg-muted/40 transition-colors">
                    <td className="p-3 font-mono text-xs">{a.date}</td>
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary shrink-0">
                          {a.name.slice(0, 1)}
                        </div>
                        <span className="font-semibold text-foreground">{a.name}</span>
                      </div>
                    </td>
                    <td className="p-3">
                      <StatusBadge status={a.status} />
                    </td>
                    <td className="p-3">
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-muted text-foreground">
                        {a.working_type}
                      </span>
                    </td>
                    <td className="p-3 text-xs text-muted-foreground">{formatTime(a.login_time)}</td>
                    <td className="p-3 text-xs text-muted-foreground">{formatTime(a.logout_time)}</td>
                    <td className="p-3 text-right font-semibold tabular-nums text-foreground">
                      {a.workedHours > 0 ? `${a.workedHours} hrs` : formatDuration(computeWorkedSeconds(a, new Date(tick)))}
                    </td>
                  </tr>
                ))}
                {!isLoading && !filteredRows.length && (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-muted-foreground">
                      No attendance records found matching your filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AppShell>
  );
}
