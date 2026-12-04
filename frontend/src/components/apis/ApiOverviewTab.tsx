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
import { TimeSeriesRenderer } from "@/components/dashboards/renderers/TimeSeriesRenderer"
import { HealthStatusBadge } from "@/components/common/HealthStatusBadge"
import type { ApiDetailsResponse, MetricQueryResult } from "@/lib/api"

interface ApiOverviewTabProps {
  details: ApiDetailsResponse
}

export function ApiOverviewTab({ details }: ApiOverviewTabProps) {
  const { overview, performance, environments } = details
  const hasChecks = (overview.totalChecks ?? 0) > 0 || overview.health !== "UNKNOWN"

  const latencySeriesData: MetricQueryResult = {
    metric: "average_latency",
    metricName: "Response Time History",
    unit: "ms",
    timeRange: {
      from:
        performance.latencyGraph[0]?.timestamp ||
        new Date(Date.now() - 24 * 3600 * 1000).toISOString(),
      to:
        performance.latencyGraph[performance.latencyGraph.length - 1]?.timestamp ||
        new Date().toISOString(),
    },
    summary: {
      current: overview.averageLatencyMs ?? null,
      min: details.monitoring?.responseTimes?.minMs ?? null,
      max: details.monitoring?.responseTimes?.maxMs ?? null,
      avg: overview.averageLatencyMs ?? null,
      total: overview.totalChecks ?? 0,
      label: `${overview.averageLatencyMs ?? 0} ms`,
    },
    timeSeries: performance.latencyGraph
      .filter((p) => p.avgMs > 0 || p.p95Ms > 0)
      .map((p) => ({
        timestamp: p.timestamp,
        value: p.avgMs,
      })),
  }

  const availabilitySeriesData: MetricQueryResult = {
    metric: "availability",
    metricName: "Availability History",
    unit: "%",
    timeRange: {
      from:
        performance.availabilityGraph[0]?.timestamp ||
        new Date(Date.now() - 24 * 3600 * 1000).toISOString(),
      to:
        performance.availabilityGraph[performance.availabilityGraph.length - 1]?.timestamp ||
        new Date().toISOString(),
    },
    summary: {
      current: hasChecks ? overview.availabilityPct : null,
      min: undefined,
      max: undefined,
      avg: hasChecks ? overview.availabilityPct : undefined,
      total: overview.totalChecks ?? 0,
      label: hasChecks ? `${overview.availabilityPct}%` : "No Data",
    },
    timeSeries: hasChecks
      ? performance.availabilityGraph.map((p) => ({
          timestamp: p.timestamp,
          value: p.availabilityPct,
        }))
      : [],
  }

  const stats = [
    {
      label: "Availability",
      value: hasChecks ? `${overview.availabilityPct}%` : "—",
      accent:
        !hasChecks
          ? "text-muted-foreground"
          : overview.availabilityPct >= 99
            ? "text-emerald-500"
            : overview.availabilityPct >= 95
              ? "text-amber-500"
              : "text-rose-500",
      sub: hasChecks ? `${overview.totalChecks ?? 0} recent checks` : "No monitoring history",
    },
    {
      label: "Avg Response Time",
      value: hasChecks ? `${overview.averageLatencyMs} ms` : "—",
      accent: "text-foreground",
      sub: `Min ${details.monitoring?.responseTimes?.minMs ?? 0} ms · Max ${details.monitoring?.responseTimes?.maxMs ?? 0} ms`,
    },
    {
      label: "P50 Latency",
      value: hasChecks ? `${overview.p50LatencyMs ?? details.monitoring?.responseTimes?.p50Ms ?? 0} ms` : "—",
      accent: "text-foreground",
      sub: "Median latency",
    },
    {
      label: "P95 Latency",
      value: hasChecks ? `${overview.p95LatencyMs} ms` : "—",
      accent: overview.p95LatencyMs > 1000 ? "text-amber-500" : "text-foreground",
      sub: "95th percentile tail",
    },
    {
      label: "P99 Latency",
      value: hasChecks ? `${overview.p99LatencyMs ?? details.monitoring?.responseTimes?.p99Ms ?? 0} ms` : "—",
      accent:
        (overview.p99LatencyMs ?? details.monitoring?.responseTimes?.p99Ms ?? 0) > 3000
          ? "text-rose-500"
          : "text-foreground",
      sub: "99th percentile tail",
    },
    {
      label: "Success Rate",
      value: hasChecks
        ? `${overview.requestSuccessRatePct ?? Number((100 - overview.errorRatePct).toFixed(1))}%`
        : "—",
      accent: "text-emerald-500",
      sub: "Passing HTTP & SLA assertions",
    },
    {
      label: "Error Rate",
      value: hasChecks ? `${overview.errorRatePct}%` : "—",
      accent: overview.errorRatePct > 0 ? "text-rose-500" : "text-muted-foreground",
      sub: `${overview.consecutiveFailures} consecutive failures`,
    },
  ]

  return (
    <div className="space-y-6">
      {/* KPI Metrics Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {stats.map((s) => (
          <Card key={s.label} className="rounded-none border-border">
            <CardContent className="p-3.5 space-y-1">
              <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground block">
                {s.label}
              </span>
              <span className={`text-lg font-bold font-mono block ${s.accent}`}>
                {s.value}
              </span>
              <span className="text-[10px] text-muted-foreground block truncate">
                {s.sub}
              </span>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Response Time & Availability History Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="rounded-none border-border">
          <CardHeader className="py-3 px-4 border-b border-border bg-muted/20">
            <CardTitle className="text-sm font-semibold">Response Time History (24h)</CardTitle>
            <CardDescription className="text-xs">
              Average round-trip latency across recorded probes in 2-hour buckets.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-2 min-h-[220px]">
            <TimeSeriesRenderer data={latencySeriesData} metric="average_latency" />
          </CardContent>
        </Card>

        <Card className="rounded-none border-border">
          <CardHeader className="py-3 px-4 border-b border-border bg-muted/20">
            <CardTitle className="text-sm font-semibold">Availability History (24h)</CardTitle>
            <CardDescription className="text-xs">
              Percentage of successful health checks over time.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-2 min-h-[220px]">
            <TimeSeriesRenderer data={availabilitySeriesData} metric="availability" />
          </CardContent>
        </Card>
      </div>

      {/* Environment Comparison Table */}
      <Card className="rounded-none border-border">
        <CardHeader className="py-3 px-4 border-b border-border bg-muted/20">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-sm font-semibold">Environment Health Matrix</CardTitle>
              <CardDescription className="text-xs">
                Real-time comparison across configured deployment environments.
              </CardDescription>
            </div>
            <Badge variant="outline" className="rounded-none font-mono text-[10px]">
              Reliability Score: {overview.reliabilityScore} ({overview.reliabilityGrade})
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {environments.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted-foreground">
              No environments configured for this API yet. Add one in the Settings tab.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/30 hover:bg-muted/30">
                    <TableHead className="text-xs font-mono">Environment</TableHead>
                    <TableHead className="text-xs font-mono">Base URL</TableHead>
                    <TableHead className="text-xs font-mono">Status</TableHead>
                    <TableHead className="text-xs font-mono text-right">Availability</TableHead>
                    <TableHead className="text-xs font-mono text-right">Avg Latency</TableHead>
                    <TableHead className="text-xs font-mono text-right">P95 Latency</TableHead>
                    <TableHead className="text-xs font-mono text-right">Error Rate</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {environments.map((env) => (
                    <TableRow key={env.environmentId} className="hover:bg-muted/20">
                      <TableCell className="font-medium text-xs">
                        <div className="flex items-center gap-2">
                          <span>{env.environmentName}</span>
                          <Badge variant="secondary" className="rounded-none text-[10px] font-mono">
                            {env.environmentType}
                          </Badge>
                        </div>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {env.baseUrl || "—"}
                      </TableCell>
                      <TableCell>
                        <HealthStatusBadge status={env.health} />
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs">
                        {env.health === "UNKNOWN" ? "—" : `${env.availability}%`}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs">
                        {env.health === "UNKNOWN" ? "—" : `${env.latency} ms`}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs">
                        {env.health === "UNKNOWN" ? "—" : `${env.p95} ms`}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs">
                        {env.health === "UNKNOWN" ? "—" : `${env.errors}%`}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
