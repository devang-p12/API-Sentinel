import { Badge } from "@/components/ui/badge"
import type { HealthStatusValue } from "@/lib/api"

interface HealthStatusBadgeProps {
  status?: HealthStatusValue | string | null
  size?: "sm" | "md"
  className?: string
}

const STATUS_CONFIG: Record<
  HealthStatusValue,
  { label: string; badgeClass: string; dotClass: string }
> = {
  HEALTHY: {
    label: "HEALTHY",
    badgeClass: "border-emerald-500/30 bg-emerald-500/10 text-emerald-500",
    dotClass: "bg-emerald-500",
  },
  DEGRADED: {
    label: "DEGRADED",
    badgeClass: "border-amber-500/30 bg-amber-500/10 text-amber-500",
    dotClass: "bg-amber-500",
  },
  DOWN: {
    label: "DOWN",
    badgeClass: "border-rose-500/30 bg-rose-500/10 text-rose-500",
    dotClass: "bg-rose-500",
  },
  UNKNOWN: {
    label: "UNKNOWN",
    badgeClass: "border-border bg-muted/60 text-muted-foreground",
    dotClass: "bg-muted-foreground/60",
  },
}

export function HealthStatusBadge({
  status,
  size = "sm",
  className = "",
}: HealthStatusBadgeProps) {
  const normalized = (status?.toUpperCase() || "UNKNOWN") as HealthStatusValue
  const cfg = STATUS_CONFIG[normalized] || STATUS_CONFIG.UNKNOWN

  return (
    <Badge
      variant="outline"
      className={`rounded-none font-mono font-semibold inline-flex items-center gap-1.5 ${
        size === "sm" ? "text-[10px] px-1.5 py-0.5" : "text-[11px] px-2 py-0.5"
      } ${cfg.badgeClass} ${className}`}
    >
      <span
        className={`size-1.5 rounded-full shrink-0 ${cfg.dotClass} ${
          normalized === "DOWN" ? "animate-pulse" : ""
        }`}
      />
      <span>{cfg.label}</span>
    </Badge>
  )
}

export function getHttpMethodBadgeClass(method?: string | null): string {
  switch ((method || "").toUpperCase()) {
    case "GET":
      return "bg-blue-500/10 text-blue-500 border-blue-500/20"
    case "POST":
      return "bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
    case "PUT":
      return "bg-amber-500/10 text-amber-500 border-amber-500/20"
    case "PATCH":
      return "bg-orange-500/10 text-orange-500 border-orange-500/20"
    case "DELETE":
      return "bg-rose-500/10 text-rose-500 border-rose-500/20"
    default:
      return "bg-muted text-muted-foreground border-border"
  }
}

export function formatRelativeTime(isoString?: string | null): string {
  if (!isoString) return "Never"
  const date = new Date(isoString)
  if (isNaN(date.getTime())) return "—"
  const diffMs = Date.now() - date.getTime()
  const absSec = Math.floor(Math.abs(diffMs) / 1000)

  if (diffMs < 0) {
    if (absSec < 60) return `in ${absSec}s`
    const mins = Math.floor(absSec / 60)
    if (mins < 60) return `in ${mins}m`
    const hrs = Math.floor(mins / 60)
    return `in ${hrs}h`
  }

  if (absSec < 10) return "just now"
  if (absSec < 60) return `${absSec}s ago`
  const mins = Math.floor(absSec / 60)
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  return `${days}d ago`
}
