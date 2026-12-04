import { useState, useEffect, useCallback } from "react"
import { Link, useNavigate } from "react-router-dom"
import {
  api,
  type HealthOverviewResponse,
  type HealthOverviewRow,
  type HealthStatusValue,
} from "@/lib/api"
import { PageContainer } from "@/components/layout/PageContainer"
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card"
import { Button, buttonVariants } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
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
import { HugeiconsIcon } from "@hugeicons/react"
import {
  Activity01Icon,
  ApiIcon,
  AlertCircleIcon,
  ArrowRight01Icon,
  ArrowLeft01Icon,
  ArrowReloadHorizontalIcon,
  Search01Icon,
} from "@hugeicons/core-free-icons"

const HTTP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"] as const

export function DashboardPage() {
  const navigate = useNavigate()

  const [overview, setOverview] = useState<HealthOverviewResponse | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Table Filters & View
  const [view, setView] = useState<"endpoints" | "services">("endpoints")
  const [searchInput, setSearchInput] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [environmentFilter, setEnvironmentFilter] = useState("ALL")
  const [methodFilter, setMethodFilter] = useState("ALL")
  const [statusFilter, setStatusFilter] = useState<"ALL" | HealthStatusValue>("ALL")
  const [sortBy, setSortBy] = useState<"responseTime" | "lastChecked" | "apiName" | "status">("lastChecked")
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc")
  const [page, setPage] = useState(1)
  const pageSize = 15

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput)
      setPage(1)
    }, 200)
    return () => clearTimeout(timer)
  }, [searchInput])

  const loadHealthOverview = useCallback(
    async (background = false) => {
      try {
        if (background) {
          setIsRefreshing(true)
        } else {
          setIsLoading(true)
        }
        setError(null)
        const data = await api.getHealthOverview({
          search: debouncedSearch || undefined,
          environment: environmentFilter !== "ALL" ? environmentFilter : undefined,
          method: methodFilter !== "ALL" ? methodFilter : undefined,
          status: statusFilter !== "ALL" ? statusFilter : undefined,
          view,
          sortBy,
          sortOrder,
          page,
          limit: pageSize,
        })
        setOverview(data)
      } catch (err: any) {
        console.error("Failed to load application health overview:", err)
        setError(err?.message || "Failed to load application health overview.")
      } finally {
        setIsLoading(false)
        setIsRefreshing(false)
      }
    },
    [
      debouncedSearch,
      environmentFilter,
      methodFilter,
      statusFilter,
      view,
      sortBy,
      sortOrder,
      page,
    ],
  )

  useEffect(() => {
    loadHealthOverview(false)
    const interval = setInterval(() => loadHealthOverview(true), 15000)
    return () => clearInterval(interval)
  }, [loadHealthOverview])

  const handleSort = (column: "responseTime" | "lastChecked" | "apiName" | "status") => {
    if (sortBy === column) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"))
    } else {
      setSortBy(column)
      setSortOrder(column === "apiName" ? "asc" : "desc")
    }
    setPage(1)
  }

  const clearFilters = () => {
    setSearchInput("")
    setDebouncedSearch("")
    setEnvironmentFilter("ALL")
    setMethodFilter("ALL")
    setStatusFilter("ALL")
    setPage(1)
  }

  const hasActiveFilters =
    Boolean(debouncedSearch) ||
    environmentFilter !== "ALL" ||
    methodFilter !== "ALL" ||
    statusFilter !== "ALL"

  const summary = overview?.summary
  const totalApis = summary?.totalApis ?? 0
  const totalEndpoints = summary?.totalEndpoints ?? 0
  const healthyEndpoints = summary?.healthyEndpoints ?? 0
  const degradedEndpoints = summary?.degradedEndpoints ?? 0
  const downEndpoints = summary?.downEndpoints ?? 0
  const unknownEndpoints = summary?.unknownEndpoints ?? 0
  const activeIncidents = summary?.activeIncidents ?? 0
  const issuesCount = degradedEndpoints + downEndpoints

  const rows: HealthOverviewRow[] = overview?.items ?? []
  const pagination = overview?.pagination ?? {
    page: 1,
    limit: pageSize,
    total: 0,
    totalPages: 1,
  }
  const envFacets = overview?.facets?.environments ?? []
  const methodFacets =
    overview?.facets?.methods && overview.facets.methods.length > 0
      ? overview.facets.methods
      : [...HTTP_METHODS]

  const sortIndicator = (col: string) => {
    if (sortBy !== col) return "↕"
    return sortOrder === "asc" ? "↑" : "↓"
  }

  return (
    <PageContainer
      title="Application Health"
      description="Real-time operational health across registered API services and their monitored endpoints."
      breadcrumbs={[{ label: "Sentinel", href: "/dashboard" }, { label: "Application Health" }]}
      action={
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => loadHealthOverview(true)}
            disabled={isRefreshing}
            className="gap-1.5"
          >
            <HugeiconsIcon
              icon={ArrowReloadHorizontalIcon}
              className={`size-3.5 ${isRefreshing ? "animate-spin" : ""}`}
            />
            <span>Refresh</span>
          </Button>
          <Link
            to="/apis"
            className={buttonVariants({ size: "sm", className: "gap-1.5" })}
          >
            <HugeiconsIcon icon={ApiIcon} className="size-3.5" />
            <span>Register API</span>
          </Link>
          <Link
            to="/monitors"
            className={buttonVariants({ variant: "outline", size: "sm", className: "gap-1.5" })}
          >
            <HugeiconsIcon icon={Activity01Icon} className="size-3.5" />
            <span>Configure Monitor</span>
          </Link>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Clickable Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Link
            to="/monitoring/apis"
            className="group block focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Card className="rounded-none border-border h-full transition-colors group-hover:border-foreground/50 group-hover:bg-muted/20">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardDescription className="text-xs uppercase font-mono tracking-wider">
                    Total Endpoints
                  </CardDescription>
                  <HugeiconsIcon
                    icon={ArrowRight01Icon}
                    className="size-3.5 text-muted-foreground group-hover:text-foreground group-hover:translate-x-0.5 transition-all"
                  />
                </div>
                <CardTitle className="text-2xl font-bold font-mono">
                  {isLoading && !overview ? "—" : totalEndpoints}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <span className="text-[11px] text-muted-foreground font-mono">
                  {totalEndpoints > 0
                    ? `${totalApis} registered APIs · ${unknownEndpoints} unknown`
                    : `${totalApis} registered APIs · no endpoints`}
                </span>
              </CardContent>
            </Card>
          </Link>

          <Link
            to="/monitoring/apis?status=healthy"
            className="group block focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Card className="rounded-none border-border h-full transition-colors group-hover:border-foreground/50 group-hover:bg-muted/20">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardDescription className="text-xs uppercase font-mono tracking-wider">
                    Healthy Endpoints
                  </CardDescription>
                  <HugeiconsIcon
                    icon={ArrowRight01Icon}
                    className="size-3.5 text-muted-foreground group-hover:text-foreground group-hover:translate-x-0.5 transition-all"
                  />
                </div>
                <CardTitle className="text-2xl font-bold font-mono text-emerald-500">
                  {isLoading && !overview ? "—" : healthyEndpoints}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <span className="text-[11px] text-muted-foreground">
                  {healthyEndpoints > 0
                    ? "Passing all recent health probes"
                    : totalEndpoints > 0
                      ? "No endpoints currently verified healthy"
                      : "Awaiting health checks"}
                </span>
              </CardContent>
            </Card>
          </Link>

          <Link
            to="/monitoring/apis?status=down,degraded"
            className="group block focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Card className="rounded-none border-border h-full transition-colors group-hover:border-foreground/50 group-hover:bg-muted/20">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardDescription className="text-xs uppercase font-mono tracking-wider">
                    Issues / Degraded
                  </CardDescription>
                  <HugeiconsIcon
                    icon={ArrowRight01Icon}
                    className="size-3.5 text-muted-foreground group-hover:text-foreground group-hover:translate-x-0.5 transition-all"
                  />
                </div>
                <CardTitle
                  className={`text-2xl font-bold font-mono ${
                    issuesCount > 0 ? "text-amber-500" : "text-muted-foreground"
                  }`}
                >
                  {isLoading && !overview ? "—" : issuesCount}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <span className="text-[11px] text-muted-foreground font-mono">
                  {issuesCount > 0
                    ? `${downEndpoints} down · ${degradedEndpoints} degraded`
                    : "No failing or degraded endpoints"}
                </span>
              </CardContent>
            </Card>
          </Link>

          <Link
            to="/incidents"
            className="group block focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Card className="rounded-none border-border h-full transition-colors group-hover:border-foreground/50 group-hover:bg-muted/20">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardDescription className="text-xs uppercase font-mono tracking-wider">
                    Active Incidents
                  </CardDescription>
                  <HugeiconsIcon
                    icon={ArrowRight01Icon}
                    className="size-3.5 text-muted-foreground group-hover:text-foreground group-hover:translate-x-0.5 transition-all"
                  />
                </div>
                <CardTitle
                  className={`text-2xl font-bold font-mono ${
                    activeIncidents > 0 ? "text-rose-500" : "text-emerald-500"
                  }`}
                >
                  {isLoading && !overview ? "—" : activeIncidents}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {activeIncidents > 0 ? (
                  <Badge
                    variant="outline"
                    className="rounded-none text-[10px] border-rose-500/30 text-rose-500 bg-rose-500/10 font-mono"
                  >
                    Requires attention
                  </Badge>
                ) : (
                  <Badge
                    variant="outline"
                    className="rounded-none text-[10px] border-emerald-500/30 text-emerald-500 bg-emerald-500/10 font-mono"
                  >
                    No open incidents
                  </Badge>
                )}
              </CardContent>
            </Card>
          </Link>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="p-3 bg-destructive/10 border border-destructive/30 text-destructive text-xs flex items-center justify-between">
            <span>{error}</span>
            <Button
              variant="outline"
              size="xs"
              onClick={() => loadHealthOverview(false)}
              className="rounded-none"
            >
              Retry
            </Button>
          </div>
        )}

        {/* API Health Overview Section */}
        <Card className="rounded-none border-border">
          <CardHeader className="border-b border-border bg-muted/20 py-3 px-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <CardTitle className="text-sm font-semibold">API Health Overview</CardTitle>
                <CardDescription className="text-xs">
                  {view === "endpoints"
                    ? "Individual monitored endpoints grouped with their parent registered API service. Click any row to inspect the API dashboard."
                    : "Aggregated service-level health across all registered APIs. Click any row to open the API dashboard."}
                </CardDescription>
              </div>

              {/* View Mode Switcher: Monitored Endpoints vs API Services */}
              <div className="inline-flex border border-border bg-background p-0.5 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => {
                    setView("endpoints")
                    setPage(1)
                  }}
                  className={`px-2.5 py-1 text-[11px] font-mono transition-colors ${
                    view === "endpoints"
                      ? "bg-foreground text-background font-semibold"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Monitored Endpoints ({summary?.totalEndpoints ?? 0})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setView("services")
                    setPage(1)
                  }}
                  className={`px-2.5 py-1 text-[11px] font-mono transition-colors ${
                    view === "services"
                      ? "bg-foreground text-background font-semibold"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  API Services ({totalApis})
                </button>
              </div>
            </div>

            {/* Filter Controls */}
            <div className="flex flex-col lg:flex-row gap-2 items-stretch lg:items-center justify-between">
              <div className="flex flex-wrap flex-1 gap-2 items-center">
                <div className="relative flex-1 min-w-[200px] max-w-sm">
                  <HugeiconsIcon
                    icon={Search01Icon}
                    className="size-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"
                  />
                  <Input
                    placeholder="Search API service or endpoint..."
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    className="text-xs pl-8 h-8 rounded-none"
                  />
                </div>

                <select
                  aria-label="Filter by environment"
                  value={environmentFilter}
                  onChange={(e) => {
                    setEnvironmentFilter(e.target.value)
                    setPage(1)
                  }}
                  className="h-8 px-2.5 text-xs bg-background border border-input rounded-none focus:outline-none focus:border-ring font-mono"
                >
                  <option value="ALL">All Environments</option>
                  {envFacets.map((env) => (
                    <option key={env} value={env}>
                      {env}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by HTTP method"
                  value={methodFilter}
                  onChange={(e) => {
                    setMethodFilter(e.target.value)
                    setPage(1)
                  }}
                  className="h-8 px-2.5 text-xs bg-background border border-input rounded-none focus:outline-none focus:border-ring font-mono"
                >
                  <option value="ALL">All Methods</option>
                  {methodFacets.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by status"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value as any)
                    setPage(1)
                  }}
                  className="h-8 px-2.5 text-xs bg-background border border-input rounded-none focus:outline-none focus:border-ring font-mono"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="HEALTHY">Healthy</option>
                  <option value="DEGRADED">Degraded</option>
                  <option value="DOWN">Down</option>
                  <option value="UNKNOWN">Unknown</option>
                </select>

                {hasActiveFilters && (
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={clearFilters}
                    className="h-8 px-2 text-xs font-mono text-muted-foreground hover:text-foreground"
                  >
                    Clear
                  </Button>
                )}
              </div>

              <div className="text-[11px] font-mono text-muted-foreground self-end lg:self-auto">
                {pagination.total} {pagination.total === 1 ? "result" : "results"}
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {isLoading && !overview ? (
              <div className="p-12 text-center text-xs text-muted-foreground font-mono">
                Evaluating real-time health across API services and endpoints...
              </div>
            ) : totalApis === 0 ? (
              <div className="py-12 px-6 flex flex-col items-center justify-center text-center space-y-3">
                <div className="size-10 rounded-full bg-muted flex items-center justify-center text-muted-foreground">
                  <HugeiconsIcon icon={ApiIcon} className="size-5" />
                </div>
                <div className="space-y-1 max-w-md">
                  <h3 className="font-heading font-semibold text-sm text-foreground">
                    No API Services Registered
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Register an API service and attach monitors to track endpoint latency, availability, and incidents in real time.
                  </p>
                </div>
                <Link
                  to="/apis"
                  className={buttonVariants({ size: "sm", className: "gap-1.5" })}
                >
                  <span>Register First API</span>
                  <HugeiconsIcon icon={ArrowRight01Icon} className="size-3.5" />
                </Link>
              </div>
            ) : rows.length === 0 ? (
              <div className="p-12 text-center text-xs text-muted-foreground space-y-3">
                <p>No APIs or endpoints match your current filters.</p>
                <Button variant="outline" size="xs" onClick={clearFilters} className="rounded-none">
                  Clear Filters
                </Button>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/30 hover:bg-muted/30">
                        <TableHead className="text-xs font-mono">
                          <button
                            type="button"
                            onClick={() => handleSort("apiName")}
                            className="inline-flex items-center gap-1 hover:text-foreground"
                          >
                            <span>API / Service Name</span>
                            <span className="text-[10px] opacity-60">{sortIndicator("apiName")}</span>
                          </button>
                        </TableHead>
                        <TableHead className="text-xs font-mono">Environment</TableHead>
                        <TableHead className="text-xs font-mono">HTTP Method</TableHead>
                        <TableHead className="text-xs font-mono">Endpoint</TableHead>
                        <TableHead className="text-xs font-mono">
                          <button
                            type="button"
                            onClick={() => handleSort("status")}
                            className="inline-flex items-center gap-1 hover:text-foreground"
                          >
                            <span>Current Status</span>
                            <span className="text-[10px] opacity-60">{sortIndicator("status")}</span>
                          </button>
                        </TableHead>
                        <TableHead className="text-xs font-mono text-right">
                          <button
                            type="button"
                            onClick={() => handleSort("responseTime")}
                            className="inline-flex items-center gap-1 hover:text-foreground ml-auto"
                          >
                            <span>Response Time</span>
                            <span className="text-[10px] opacity-60">{sortIndicator("responseTime")}</span>
                          </button>
                        </TableHead>
                        <TableHead className="text-xs font-mono text-right">
                          <button
                            type="button"
                            onClick={() => handleSort("lastChecked")}
                            className="inline-flex items-center gap-1 hover:text-foreground ml-auto"
                          >
                            <span>Last Checked</span>
                            <span className="text-[10px] opacity-60">{sortIndicator("lastChecked")}</span>
                          </button>
                        </TableHead>
                        <TableHead className="text-xs font-mono text-right">Active Incidents</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.map((row) => {
                        const targetUrl = row.monitorId
                          ? `/monitoring/apis/${row.apiId}`
                          : `/monitoring/apis/${row.apiId}`
                        return (
                          <TableRow
                            key={row.id}
                            onClick={() => navigate(targetUrl)}
                            className="cursor-pointer hover:bg-muted/40 transition-colors"
                          >
                            <TableCell>
                              <div className="flex flex-col gap-0.5">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-medium text-xs text-foreground">
                                    {row.apiName}
                                  </span>
                                  {row.rowType === "ENDPOINT" && (
                                    <Badge
                                      variant="outline"
                                      className="rounded-none text-[9px] font-mono px-1 py-0 text-muted-foreground"
                                    >
                                      SVC: {row.apiHealth}
                                    </Badge>
                                  )}
                                </div>
                                <span className="text-[10px] font-mono text-muted-foreground">
                                  {row.service ? `${row.service} · ` : ""}
                                  {row.serviceEndpointCount}{" "}
                                  {row.serviceEndpointCount === 1 ? "endpoint" : "endpoints"}
                                </span>
                              </div>
                            </TableCell>

                            <TableCell>
                              {row.environmentName ? (
                                <Badge
                                  variant="secondary"
                                  className="rounded-none text-[10px] font-mono"
                                >
                                  {row.environmentName}
                                </Badge>
                              ) : (
                                <span className="text-xs text-muted-foreground font-mono">—</span>
                              )}
                            </TableCell>

                            <TableCell>
                              {row.method ? (
                                <Badge
                                  variant="outline"
                                  className={`rounded-none text-[10px] font-mono font-semibold ${getHttpMethodBadgeClass(
                                    row.method,
                                  )}`}
                                >
                                  {row.method}
                                </Badge>
                              ) : (
                                <span className="text-xs text-muted-foreground font-mono">—</span>
                              )}
                            </TableCell>

                            <TableCell className="max-w-[260px]">
                              {row.rowType === "ENDPOINT" ? (
                                <div className="flex flex-col gap-0.5 min-w-0">
                                  <span className="font-mono text-xs text-foreground truncate">
                                    {row.endpoint}
                                  </span>
                                  {row.monitorName && (
                                    <span className="text-[10px] text-muted-foreground truncate">
                                      Endpoint: {row.monitorName}
                                      {!row.isActive ? " (Paused)" : ""}
                                    </span>
                                  )}
                                </div>
                              ) : row.rowType === "SERVICE" ? (
                                <span className="text-xs font-mono text-muted-foreground">
                                  {row.endpoint}
                                </span>
                              ) : (
                                <span className="text-xs italic text-muted-foreground">
                                  No monitored endpoints configured
                                </span>
                              )}
                            </TableCell>

                            <TableCell title={row.statusReason}>
                              <HealthStatusBadge status={row.status} />
                            </TableCell>

                            <TableCell className="text-right font-mono text-xs">
                              {row.responseTimeMs !== null ? (
                                <span
                                  className={
                                    row.responseTimeMs > 3000
                                      ? "text-rose-500 font-semibold"
                                      : row.responseTimeMs > 1000
                                        ? "text-amber-500 font-semibold"
                                        : "text-foreground"
                                  }
                                >
                                  {row.responseTimeMs} ms
                                </span>
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </TableCell>

                            <TableCell
                              className="text-right font-mono text-xs text-muted-foreground"
                              title={
                                row.lastCheckedAt
                                  ? new Date(row.lastCheckedAt).toLocaleString()
                                  : "No checks recorded"
                              }
                            >
                              {formatRelativeTime(row.lastCheckedAt)}
                            </TableCell>

                            <TableCell className="text-right">
                              {row.activeIncidents > 0 ? (
                                <Badge
                                  variant="outline"
                                  className="rounded-none text-[10px] font-mono border-rose-500/30 bg-rose-500/10 text-rose-500"
                                >
                                  {row.activeIncidents} open
                                </Badge>
                              ) : (
                                <span className="text-xs font-mono text-muted-foreground">0</span>
                              )}
                            </TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                </div>

                {/* Pagination */}
                {pagination.totalPages > 1 && (
                  <div className="flex items-center justify-between px-4 py-2.5 border-t border-border bg-muted/10 text-xs font-mono">
                    <span className="text-muted-foreground">
                      Page {pagination.page} of {pagination.totalPages} · {pagination.total} total
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Button
                        variant="outline"
                        size="xs"
                        disabled={pagination.page <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        className="rounded-none gap-1"
                      >
                        <HugeiconsIcon icon={ArrowLeft01Icon} className="size-3" />
                        <span>Previous</span>
                      </Button>
                      <Button
                        variant="outline"
                        size="xs"
                        disabled={pagination.page >= pagination.totalPages}
                        onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                        className="rounded-none gap-1"
                      >
                        <span>Next</span>
                        <HugeiconsIcon icon={ArrowRight01Icon} className="size-3" />
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>

        {/* Quick Navigation Strip */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card className="rounded-none border-border">
            <CardHeader className="pb-2">
              <div className="flex items-center gap-2">
                <HugeiconsIcon icon={ApiIcon} className="size-4 text-primary" />
                <CardTitle className="text-sm font-semibold">Service Catalog</CardTitle>
              </div>
              <CardDescription className="text-xs">
                Manage APIs across Development, Staging, and Production environments.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link
                to="/monitoring/apis"
                className={buttonVariants({ variant: "ghost", size: "xs", className: "w-full justify-between" })}
              >
                <span>Browse API Directory</span>
                <HugeiconsIcon icon={ArrowRight01Icon} className="size-3" />
              </Link>
            </CardContent>
          </Card>

          <Card className="rounded-none border-border">
            <CardHeader className="pb-2">
              <div className="flex items-center gap-2">
                <HugeiconsIcon icon={Activity01Icon} className="size-4 text-primary" />
                <CardTitle className="text-sm font-semibold">Automated Probing</CardTitle>
              </div>
              <CardDescription className="text-xs">
                Set recurring intervals, HTTP assertions, and timeout constraints.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link
                to="/monitors"
                className={buttonVariants({ variant: "ghost", size: "xs", className: "w-full justify-between" })}
              >
                <span>Go to Monitors</span>
                <HugeiconsIcon icon={ArrowRight01Icon} className="size-3" />
              </Link>
            </CardContent>
          </Card>

          <Card className="rounded-none border-border">
            <CardHeader className="pb-2">
              <div className="flex items-center gap-2">
                <HugeiconsIcon icon={AlertCircleIcon} className="size-4 text-primary" />
                <CardTitle className="text-sm font-semibold">Incident Lifecycle</CardTitle>
              </div>
              <CardDescription className="text-xs">
                Consecutive failure tracking and automated outage escalation.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link
                to="/incidents"
                className={buttonVariants({ variant: "ghost", size: "xs", className: "w-full justify-between" })}
              >
                <span>Go to Incidents</span>
                <HugeiconsIcon icon={ArrowRight01Icon} className="size-3" />
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>
    </PageContainer>
  )
}
