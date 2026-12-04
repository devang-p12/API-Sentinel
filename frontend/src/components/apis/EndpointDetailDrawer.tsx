import { useState } from "react"
import { Link } from "react-router-dom"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  HealthStatusBadge,
  getHttpMethodBadgeClass,
  formatRelativeTime,
} from "@/components/common/HealthStatusBadge"
import { api, type ApiEndpointHealthItem } from "@/lib/api"
import { HugeiconsIcon } from "@hugeicons/react"
import { PlayIcon, ArrowRight01Icon } from "@hugeicons/core-free-icons"

interface EndpointDetailDrawerProps {
  endpoint: ApiEndpointHealthItem | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onRefreshRequested: () => Promise<void>
}

export function EndpointDetailDrawer({
  endpoint,
  open,
  onOpenChange,
  onRefreshRequested,
}: EndpointDetailDrawerProps) {
  const [isRunning, setIsRunning] = useState(false)
  const [runMessage, setRunMessage] = useState<string | null>(null)

  if (!endpoint) return null

  const handleRunProbe = async () => {
    try {
      setIsRunning(true)
      setRunMessage(null)
      const res = await api.triggerMonitorRun(endpoint.id)
      if (res?.execution) {
        const ex = res.execution
        setRunMessage(
          `${ex.status} · HTTP ${ex.statusCode ?? "—"} · ${ex.durationMs ?? ex.latencyMs ?? 0} ms`,
        )
      } else {
        setRunMessage("Probe queued for execution.")
      }
      await onRefreshRequested()
    } catch (err: any) {
      setRunMessage(err?.message || "Failed to execute probe.")
    } finally {
      setIsRunning(false)
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-xl overflow-y-auto rounded-none border-l border-border p-0"
      >
        <SheetHeader className="p-4 border-b border-border bg-muted/20 space-y-2">
          <div className="flex items-center gap-2 pr-8 flex-wrap">
            <Badge
              variant="outline"
              className={`rounded-none font-mono text-[10px] font-semibold ${getHttpMethodBadgeClass(
                endpoint.method,
              )}`}
            >
              {endpoint.method}
            </Badge>
            <SheetTitle className="font-mono text-sm font-semibold truncate">
              {endpoint.path}
            </SheetTitle>
            <HealthStatusBadge status={endpoint.status} />
          </div>
          <SheetDescription className="text-xs font-mono space-y-1">
            <span className="block text-foreground font-sans font-medium">
              {endpoint.name} ({endpoint.environmentName})
            </span>
            <span className="block truncate text-muted-foreground">{endpoint.fullUrl}</span>
          </SheetDescription>
        </SheetHeader>

        <div className="p-4 space-y-5">
          {/* Status Reason */}
          <div className="p-3 border border-border bg-muted/20 text-xs space-y-1">
            <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground block">
              Health Evaluation
            </span>
            <p className="text-foreground">{endpoint.statusReason}</p>
            {endpoint.errorMessage && (
              <p className="text-rose-500 font-mono text-[11px] pt-1">
                Latest Error: {endpoint.errorMessage}
              </p>
            )}
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                onClick={handleRunProbe}
                disabled={isRunning}
                className="rounded-none gap-1.5"
              >
                <HugeiconsIcon icon={PlayIcon} className="size-3.5" />
                <span>{isRunning ? "Running Probe..." : "Run Probe Now"}</span>
              </Button>
              <Link
                to={`/monitors/${endpoint.id}`}
                className={buttonVariants({
                  variant: "outline",
                  size: "sm",
                  className: "rounded-none gap-1.5",
                })}
              >
                <span>Full Monitor View</span>
                <HugeiconsIcon icon={ArrowRight01Icon} className="size-3.5" />
              </Link>
            </div>
            {runMessage && (
              <span className="text-[11px] font-mono text-muted-foreground">
                {runMessage}
              </span>
            )}
          </div>

          {/* Endpoint Telemetry Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="p-2.5 border border-border bg-card">
              <span className="text-[10px] font-mono text-muted-foreground block">
                Availability
              </span>
              <span className="text-sm font-bold font-mono">
                {endpoint.status === "UNKNOWN" ? "—" : `${endpoint.availabilityPct}%`}
              </span>
            </div>
            <div className="p-2.5 border border-border bg-card">
              <span className="text-[10px] font-mono text-muted-foreground block">
                Latest Latency
              </span>
              <span className="text-sm font-bold font-mono">
                {endpoint.responseTimeMs !== null ? `${endpoint.responseTimeMs} ms` : "—"}
              </span>
            </div>
            <div className="p-2.5 border border-border bg-card">
              <span className="text-[10px] font-mono text-muted-foreground block">
                Interval / Timeout
              </span>
              <span className="text-sm font-bold font-mono">
                {endpoint.intervalSeconds}s / {Math.round(endpoint.timeoutMs / 1000)}s
              </span>
            </div>
            <div className="p-2.5 border border-border bg-card">
              <span className="text-[10px] font-mono text-muted-foreground block">
                Expected / Auth
              </span>
              <span className="text-sm font-bold font-mono">
                {endpoint.expectedStatus} · {endpoint.authType}
              </span>
            </div>
          </div>

          {/* Recent Executions */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold uppercase tracking-wider font-mono text-muted-foreground">
                Recent Executions ({endpoint.recentExecutions.length})
              </h4>
              <span className="text-[11px] font-mono text-muted-foreground">
                Next: {endpoint.isActive ? formatRelativeTime(endpoint.nextExecutionAt) : "Paused"}
              </span>
            </div>

            {endpoint.recentExecutions.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted-foreground border border-border border-dashed">
                No executions recorded for this endpoint yet. Trigger a manual probe above.
              </div>
            ) : (
              <div className="border border-border overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/30 hover:bg-muted/30">
                      <TableHead className="text-[11px] font-mono">Time</TableHead>
                      <TableHead className="text-[11px] font-mono">Status</TableHead>
                      <TableHead className="text-[11px] font-mono">HTTP</TableHead>
                      <TableHead className="text-[11px] font-mono text-right">Latency</TableHead>
                      <TableHead className="text-[11px] font-mono">Error</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {endpoint.recentExecutions.map((exec) => (
                      <TableRow key={exec.id} className="hover:bg-muted/20">
                        <TableCell
                          className="font-mono text-[11px] text-muted-foreground whitespace-nowrap"
                          title={new Date(exec.executedAt).toLocaleString()}
                        >
                          {formatRelativeTime(exec.executedAt)}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={`rounded-none text-[10px] font-mono ${
                              exec.status === "SUCCESS"
                                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-500"
                                : "border-rose-500/30 bg-rose-500/10 text-rose-500"
                            }`}
                          >
                            {exec.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-mono text-[11px]">
                          {exec.statusCode ?? "—"}
                        </TableCell>
                        <TableCell className="text-right font-mono text-[11px]">
                          {exec.responseTimeMs} ms
                        </TableCell>
                        <TableCell className="font-mono text-[11px] text-rose-500 max-w-[180px] truncate">
                          {exec.errorMessage || "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}
