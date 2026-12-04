import { useState } from "react"
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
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
import type { ApiEndpointHealthItem } from "@/lib/api"

interface ApiEndpointsTabProps {
  endpoints: ApiEndpointHealthItem[]
  onRefreshRequested: () => Promise<void>
}

export function ApiEndpointsTab({ endpoints, onRefreshRequested }: ApiEndpointsTabProps) {
  const [selectedEndpointId, setSelectedEndpointId] = useState<string | null>(null)

  const selectedEndpoint =
    endpoints.find((ep) => ep.id === selectedEndpointId) || null

  return (
    <div className="space-y-4">
      <Card className="rounded-none border-border">
        <CardHeader className="py-3 px-4 border-b border-border bg-muted/20">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-sm font-semibold">
                Monitored Endpoints ({endpoints.length})
              </CardTitle>
              <CardDescription className="text-xs">
                Click any endpoint row to open its detailed monitoring view and execution history.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {endpoints.length === 0 ? (
            <div className="p-10 text-center text-xs text-muted-foreground">
              No monitored endpoints configured for this API yet. Add a monitor from the Monitors page or Settings tab.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/30 hover:bg-muted/30">
                    <TableHead className="text-xs font-mono">Method</TableHead>
                    <TableHead className="text-xs font-mono">Path</TableHead>
                    <TableHead className="text-xs font-mono">Environment</TableHead>
                    <TableHead className="text-xs font-mono">Status</TableHead>
                    <TableHead className="text-xs font-mono text-right">Response Time</TableHead>
                    <TableHead className="text-xs font-mono text-right">Last Execution</TableHead>
                    <TableHead className="text-xs font-mono">Error Message</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {endpoints.map((ep) => (
                    <TableRow
                      key={ep.id}
                      onClick={() => setSelectedEndpointId(ep.id)}
                      className="cursor-pointer hover:bg-muted/40 transition-colors"
                    >
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={`rounded-none text-[10px] font-mono font-semibold ${getHttpMethodBadgeClass(
                            ep.method,
                          )}`}
                        >
                          {ep.method}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col gap-0.5">
                          <span className="font-mono text-xs text-foreground">
                            {ep.path}
                          </span>
                          <span className="text-[10px] text-muted-foreground">
                            {ep.name}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="rounded-none text-[10px] font-mono">
                          {ep.environmentName}
                        </Badge>
                      </TableCell>
                      <TableCell title={ep.statusReason}>
                        <HealthStatusBadge status={ep.status} />
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs">
                        {ep.responseTimeMs !== null ? `${ep.responseTimeMs} ms` : "—"}
                      </TableCell>
                      <TableCell
                        className="text-right font-mono text-xs text-muted-foreground"
                        title={
                          ep.lastExecutionAt
                            ? new Date(ep.lastExecutionAt).toLocaleString()
                            : "No executions yet"
                        }
                      >
                        <div className="flex flex-col items-end">
                          <span>{formatRelativeTime(ep.lastExecutionAt)}</span>
                          {ep.lastStatusCode !== null && (
                            <span className="text-[10px] opacity-75">
                              HTTP {ep.lastStatusCode}
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="max-w-[260px]">
                        {ep.errorMessage ? (
                          <span
                            className="font-mono text-[11px] text-rose-500 block truncate"
                            title={ep.errorMessage}
                          >
                            {ep.errorMessage}
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground font-mono">—</span>
                        )}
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
        endpoint={selectedEndpoint}
        open={Boolean(selectedEndpoint)}
        onOpenChange={(open) => {
          if (!open) setSelectedEndpointId(null)
        }}
        onRefreshRequested={onRefreshRequested}
      />
    </div>
  )
}
