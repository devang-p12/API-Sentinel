import { useState, useEffect, useCallback } from "react"
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { TimeSeriesRenderer } from "@/components/dashboards/renderers/TimeSeriesRenderer"
import { api, type ApiEndpointHealthItem, type ApiMetricsResponse } from "@/lib/api"

interface ApiMetricsTabProps {
  apiId: string
  environmentId?: string
  endpoints: ApiEndpointHealthItem[]
}

const TIME_RANGES = [
  { key: "1h", label: "1 Hour" },
  { key: "6h", label: "6 Hours" },
  { key: "24h", label: "24 Hours" },
  { key: "7d", label: "7 Days" },
  { key: "30d", label: "30 Days" },
] as const

export function ApiMetricsTab({
  apiId,
  environmentId,
  endpoints,
}: ApiMetricsTabProps) {
  const [range, setRange] = useState<string>("24h")
  const [selectedMonitorId, setSelectedMonitorId] = useState<string>("ALL")
  const [metricsData, setMetricsData] = useState<ApiMetricsResponse | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadMetrics = useCallback(async () => {
    try {
      setIsLoading(true)
      setError(null)
      const res = await api.getApiMetrics(apiId, {
        range,
        environmentId: environmentId || undefined,
        monitorId: selectedMonitorId !== "ALL" ? selectedMonitorId : undefined,
      })
      setMetricsData(res)
    } catch (err: any) {
      setError(err?.message || "Failed to load API metrics.")
    } finally {
      setIsLoading(false)
    }
  }, [apiId, range, environmentId, selectedMonitorId])

  useEffect(() => {
    loadMetrics()
  }, [loadMetrics])

  return (
    <div className="space-y-4">
      {/* Controls Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 border border-border bg-card">
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-[11px] font-mono text-muted-foreground mr-2">
            Time Range:
          </span>
          {TIME_RANGES.map((r) => (
            <button
              key={r.key}
              type="button"
              onClick={() => setRange(r.key)}
              className={`px-2.5 py-1 text-xs font-mono transition-colors ${
                range === r.key
                  ? "bg-foreground text-background font-semibold"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted"
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Filter metrics by endpoint"
            value={selectedMonitorId}
            onChange={(e) => setSelectedMonitorId(e.target.value)}
            className="h-8 px-2.5 text-xs bg-background border border-input rounded-none focus:outline-none focus:border-ring font-mono"
          >
            <option value="ALL">All Endpoints</option>
            {endpoints.map((ep) => (
              <option key={ep.id} value={ep.id}>
                {ep.method} {ep.path} ({ep.environmentName})
              </option>
            ))}
          </select>

          <Button
            variant="outline"
            size="xs"
            onClick={loadMetrics}
            disabled={isLoading}
            className="h-8 px-3 rounded-none font-mono"
          >
            {isLoading ? "Loading..." : "Refresh"}
          </Button>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-center justify-between">
          <span>{error}</span>
          <Button variant="outline" size="xs" onClick={loadMetrics} className="rounded-none">
            Retry
          </Button>
        </div>
      )}

      {isLoading && !metricsData ? (
        <div className="p-12 text-center text-xs font-mono text-muted-foreground border border-border bg-card">
          Querying telemetry metrics for the selected time window...
        </div>
      ) : metricsData ? (
        <div className="space-y-4">
          {/* Row 1: Request Count & Success Rate & Error Rate */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Card className="rounded-none border-border">
              <CardHeader className="py-3 px-4 border-b border-border bg-muted/20">
                <CardTitle className="text-sm font-semibold">Request Count</CardTitle>
                <CardDescription className="text-xs">
                  Total probe executions over {range}
                </CardDescription>
              </CardHeader>
              <CardContent className="p-2 min-h-[210px]">
                <TimeSeriesRenderer
                  data={metricsData.metrics.requestCount}
                  metric="request_count"
                />
              </CardContent>
            </Card>

            <Card className="rounded-none border-border">
              <CardHeader className="py-3 px-4 border-b border-border bg-muted/20">
                <CardTitle className="text-sm font-semibold">Success Rate</CardTitle>
                <CardDescription className="text-xs">
                  Percentage of passing requests
                </CardDescription>
              </CardHeader>
              <CardContent className="p-2 min-h-[210px]">
                <TimeSeriesRenderer
                  data={metricsData.metrics.successRate}
                  metric="success_rate"
                />
              </CardContent>
            </Card>

            <Card className="rounded-none border-border">
              <CardHeader className="py-3 px-4 border-b border-border bg-muted/20">
                <CardTitle className="text-sm font-semibold">Error Rate</CardTitle>
                <CardDescription className="text-xs">
                  Percentage of failed or timed-out requests
                </CardDescription>
              </CardHeader>
              <CardContent className="p-2 min-h-[210px]">
                <TimeSeriesRenderer
                  data={metricsData.metrics.errorRate}
                  metric="error_rate"
                />
              </CardContent>
            </Card>
          </div>

          {/* Row 2: Average Latency & P50 Latency */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card className="rounded-none border-border">
              <CardHeader className="py-3 px-4 border-b border-border bg-muted/20">
                <CardTitle className="text-sm font-semibold">Average Latency</CardTitle>
                <CardDescription className="text-xs">
                  Mean response duration in milliseconds
                </CardDescription>
              </CardHeader>
              <CardContent className="p-2 min-h-[220px]">
                <TimeSeriesRenderer
                  data={metricsData.metrics.averageLatency}
                  metric="average_latency"
                />
              </CardContent>
            </Card>

            <Card className="rounded-none border-border">
              <CardHeader className="py-3 px-4 border-b border-border bg-muted/20">
                <CardTitle className="text-sm font-semibold">P50 Latency (Median)</CardTitle>
                <CardDescription className="text-xs">
                  50th percentile response duration
                </CardDescription>
              </CardHeader>
              <CardContent className="p-2 min-h-[220px]">
                <TimeSeriesRenderer
                  data={metricsData.metrics.p50Latency}
                  metric="p50_latency"
                />
              </CardContent>
            </Card>
          </div>

          {/* Row 3: P95 & P99 Tail Latency */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card className="rounded-none border-border">
              <CardHeader className="py-3 px-4 border-b border-border bg-muted/20">
                <CardTitle className="text-sm font-semibold">P95 Latency</CardTitle>
                <CardDescription className="text-xs">
                  95th percentile latency tail
                </CardDescription>
              </CardHeader>
              <CardContent className="p-2 min-h-[220px]">
                <TimeSeriesRenderer
                  data={metricsData.metrics.p95Latency}
                  metric="p95_latency"
                />
              </CardContent>
            </Card>

            <Card className="rounded-none border-border">
              <CardHeader className="py-3 px-4 border-b border-border bg-muted/20">
                <CardTitle className="text-sm font-semibold">P99 Latency</CardTitle>
                <CardDescription className="text-xs">
                  99th percentile worst-case latency
                </CardDescription>
              </CardHeader>
              <CardContent className="p-2 min-h-[220px]">
                <TimeSeriesRenderer
                  data={metricsData.metrics.p99Latency}
                  metric="p99_latency"
                />
              </CardContent>
            </Card>
          </div>
        </div>
      ) : null}
    </div>
  )
}
