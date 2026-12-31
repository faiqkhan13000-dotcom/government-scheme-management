import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export const portalDate = () => new Intl.DateTimeFormat("en-GB", {
  weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Karachi",
}).format(new Date());

export function displayLabel(value: string) {
  return value.toLowerCase().replaceAll("_", " ").replace(/^./, (char) => char.toUpperCase());
}

const statusColors: Record<string, string> = {
  IN_PROGRESS: "bg-blue-50 text-blue-800",
  COMPLETED: "bg-emerald-50 text-emerald-800",
  APPROVED: "bg-emerald-50 text-emerald-800",
  SUBMITTED: "bg-sky-50 text-sky-800",
  UNDER_REVIEW: "bg-amber-50 text-amber-900",
  OVERDUE: "bg-red-50 text-red-800",
  REJECTED: "bg-red-50 text-red-800",
  RESOLVED: "bg-emerald-50 text-emerald-800",
  OK: "bg-emerald-50 text-emerald-800",
  DELAYED: "bg-red-50 text-red-800",
  BLOCKED: "bg-red-50 text-red-800",
  PLANNING: "bg-violet-50 text-violet-800",
  PENDING: "bg-amber-50 text-amber-900",
  ON_HOLD: "bg-amber-50 text-amber-900",
};

export function StatusBadge({ status }: { status: string }) {
  const label = status === "ONGOING" ? "IN_PROGRESS" : status;
  return (
    <Badge variant="secondary" className={cn("h-6 gap-1.5 px-2.5 text-xs", statusColors[label])}>
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {status === "ONGOING" ? "In Progress" : label === "OK" ? "OK" : displayLabel(label)}
    </Badge>
  );
}

export function PageTitle({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div className="min-w-0 flex-1 basis-80">
        <h1 className="page-title">{title}</h1>
        {subtitle && <p className="mt-1.5 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {children}
    </header>
  );
}
