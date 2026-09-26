import { cn } from "@/lib/utils";

export function StatusBadge({ status }: { status: string | null | undefined }) {
  const online = status === "Online";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold",
        online ? "bg-sage text-sage-foreground" : "bg-muted text-muted-foreground",
      )}
    >
      <span
        className={cn("h-1.5 w-1.5 rounded-full", online ? "bg-success" : "bg-muted-foreground/60")}
      />
      {online ? "Online" : "Offline"}
    </span>
  );
}

export function RolePill({ role }: { role: string }) {
  return (
    <span className="inline-flex items-center rounded-full bg-beige px-2.5 py-1 text-xs font-semibold text-beige-foreground">
      {role}
    </span>
  );
}
