import { useState } from "react"
import { Link } from "react-router-dom"
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card"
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
import { EndpointDetailDrawer } from "@/components/apis/EndpointDetailDrawer"
import { api, type ApiEndpointHealthItem } from "@/lib/api"
import { HugeiconsIcon } from "@hugeicons/react"
import { PlayIcon, ArrowRight01Icon } from "@hugeicons/core-free-icons"

interface ApiMonitorsTabProps {
  apiId: string
  monitors: ApiEndpointHealthItem[]
  onRefreshRequested: () => Promise<void>
}

export function ApiMonitorsTab({
  apiId,
  monitors,
  onRefreshRequested,
}: ApiMonitorsTabProps) {
  const [runningId, setRunningId] = useState<string | null>(null)
  const [togglingId, setTogglingId] = useState<string | null>(null)
  const [selectedMonitorId, setSelectedMonitorId] = useState<string | null>(null)

  const selectedMonitor = monitors.find((m) => m.id === selectedMonitorId) || null

  const handleToggle = async (e: React.MouseEvent, mon: ApiEndpointHealthItem) => {
    e.stopPropagation()
    try {
      setTogglingId(mon.id)
      await api.toggleMonitor(mon.id, !mon.isActive)
      await onRefreshRequested()
    } catch (err: any) {
      alert(err?.message || "Failed to toggle monitor.")
    } finally {
      setTogglingId(null)
    }
  }

  const handleRunNow = async (e: React.MouseEvent, monId: string) => {
    e.stopPropagation()
    try {
      setRunningId(monId)
      await api.triggerMonitorRun(monId)
      await onRefreshRequested()
    } catch (err: any) {
      alert(err?.message || "Failed to trigger monitor execution.")
    } finally {
      setRunningId(null)
    }
  }

  return (
    <div className="space-y-4">
      <Card className="rounded-none border-border">
        <CardHeader className="py-3 px-4 border-b border-border bg-muted/20 flex flex-row items-center justify-between gap-2">
          <div>
            <CardTitle className="text-sm font-semibold">
              Configured Monitors ({monitors.length})
            </CardTitle>
            <CardDescription className="text-xs">
              Schedules, authentication, expected status assertions, timeouts, and next execution times.
            </CardDescription>
          </div>
          <Link
            to={`/monitors?apiId=${apiId}`}
            className={buttonVariants({
              variant: "outline",
              size: "xs",
              className: "rounded-none gap-1 shrink-0",
            })}
          >
            <span>Manage in Monitors</span>
            <HugeiconsIcon icon={ArrowRight01Icon} className="size-3" />
          </Link>
        </CardHeader>

        <CardContent className="p-0">
          {monitors.length === 0 ? (
            <div className="p-10 text-center text-xs text-muted-foreground space-y-3">
              <p>No monitors are configured for this API yet.</p>
              <Link
                to="/monitors"
                className={buttonVariants({ size: "sm", className: "rounded-none" })}
              >
                Create Monitor
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/30 hover:bg-muted/30">
                    <TableHead className="text-xs font-mono">Monitor / Endpoint</TableHead>
                    <TableHead className="text-xs font-mono">Environment</TableHead>
                    <TableHead className="text-xs font-mono">Interval</TableHead>
                    <TableHead className="text-xs font-mono">Auth Type</TableHead>
                    <TableHead className="text-xs font-mono">Expected Status</TableHead>
                    <TableHead className="text-xs font-mono">Timeout</TableHead>
                    <TableHead className="text-xs font-mono">Last Execution</TableHead>
                    <TableHead className="text-xs font-mono">Next Scheduled</TableHead>
                    <TableHead className="text-xs font-mono text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {monitors.map((mon) => (
                    <TableRow
                      key={mon.id}
                      onClick={() => setSelectedMonitorId(mon.id)}
                      className="cursor-pointer hover:bg-muted/40 transition-colors"
                    >
                      <TableCell>
                        <div className="flex flex-col gap-0.5">
                          <div className="flex items-center gap-1.5">
                            <span className="font-medium text-xs text-foreground">
                              {mon.name}
                            </span>
                            <HealthStatusBadge status={mon.status} />
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Badge
                              variant="outline"
                              className={`rounded-none text-[9px] font-mono px-1 py-0 ${getHttpMethodBadgeClass(
                                mon.method,
                              )}`}
                            >
                              {mon.method}
                            </Badge>
                            <span className="font-mono text-[11px] text-muted-foreground">
                              {mon.path}
                            </span>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="rounded-none text-[10px] font-mono">
                          {mon.environmentName}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        {mon.intervalSeconds}s
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="rounded-none text-[10px] font-mono">
                          {mon.authType}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        HTTP {mon.expectedStatus}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {mon.timeoutMs} ms
                      </TableCell>
                      <TableCell
                        className="font-mono text-xs text-muted-foreground"
                        title={
                          mon.lastExecutionAt
                            ? new Date(mon.lastExecutionAt).toLocaleString()
                            : "Never executed"
                        }
                      >
                        {formatRelativeTime(mon.lastExecutionAt)}
                      </TableCell>
                      <TableCell
                        className="font-mono text-xs"
                        title={
                          mon.nextExecutionAt
                            ? new Date(mon.nextExecutionAt).toLocaleString()
                            : "Schedule paused"
                        }
                      >
                        {mon.isActive ? (
                          <span className="text-foreground">
                            {formatRelativeTime(mon.nextExecutionAt)}
                          </span>
                        ) : (
                          <Badge
                            variant="outline"
                            className="rounded-none text-[10px] font-mono text-muted-foreground"
                          >
                            Paused
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="outline"
                            size="xs"
                            disabled={runningId === mon.id}
                            onClick={(e) => handleRunNow(e, mon.id)}
                            className="h-6 px-2 rounded-none gap-1 text-[10px] font-mono"
                          >
                            <HugeiconsIcon icon={PlayIcon} className="size-2.5" />
                            <span>{runningId === mon.id ? "..." : "Run"}</span>
                          </Button>
                          <Button
                            variant="ghost"
                            size="xs"
                            disabled={togglingId === mon.id}
                            onClick={(e) => handleToggle(e, mon)}
                            className="h-6 px-2 rounded-none text-[10px] font-mono"
                          >
                            {mon.isActive ? "Pause" : "Enable"}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <EndpointDetailDrawer
        endpoint={selectedMonitor}
        open={Boolean(selectedMonitor)}
        onOpenChange={(open) => {
          if (!open) setSelectedMonitorId(null)
        }}
        onRefreshRequested={onRefreshRequested}
      />
    </div>
  )
}
