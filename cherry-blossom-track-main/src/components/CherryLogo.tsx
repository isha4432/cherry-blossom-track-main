import cherryLogo from "@/assets/cherry-logo.png";
import { cn } from "@/lib/utils";

export function CherryLogo({
  className,
  showText = true,
  size = "md",
}: {
  className?: string;
  showText?: boolean;
  size?: "sm" | "md" | "lg";
}) {
  const box = size === "lg" ? "h-12 w-12" : size === "sm" ? "h-8 w-8" : "h-10 w-10";

  return (
    <div className={cn("flex items-center gap-3", className)}>
      <span
        className={cn(
          "flex items-center justify-center overflow-hidden rounded-xl bg-primary text-primary-foreground",
          box,
        )}
      >
        <img src={cherryLogo} alt="Cherry Bloom TeamTrack" className="h-full w-full object-cover" />
      </span>
      {showText ? (
        <span className="leading-tight">
          <span className="block text-base font-extrabold tracking-tight text-foreground">
            Cherry Bloom
          </span>
          <span className="block text-xs font-medium text-muted-foreground">TeamTrack</span>
        </span>
      ) : null}
    </div>
  );
}
