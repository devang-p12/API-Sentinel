import { useState, useEffect, useCallback } from "react"
import { useParams, useSearchParams, Link } from "react-router-dom"
import {
  api,
  type Api,
  type ApiDetailsResponse,
  type Environment,
} from "@/lib/api"
import { PageContainer } from "@/components/layout/PageContainer"
import { Card, CardContent } from "@/components/ui/card"
import { Button, buttonVariants } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import {
  HealthStatusBadge,
  formatRelativeTime,
} from "@/components/common/HealthStatusBadge"
import { ApiOverviewTab } from "@/components/apis/ApiOverviewTab"
import { ApiEndpointsTab } from "@/components/apis/ApiEndpointsTab"
import { ApiMonitorsTab } from "@/components/apis/ApiMonitorsTab"
import { ApiMetricsTab } from "@/components/apis/ApiMetricsTab"
import { ApiIncidentsTab } from "@/components/apis/ApiIncidentsTab"
import { ApiSettingsTab } from "@/components/apis/ApiSettingsTab"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  ApiIcon,
  ArrowLeft01Icon,
  ArrowReloadHorizontalIcon,
  FlashIcon,
  PlayIcon,
} from "@hugeicons/core-free-icons"

const VALID_TABS = [
  "overview",
  "endpoints",
  "monitors",
  "metrics",
  "incidents",
  "settings",
] as const
type TabKey = (typeof VALID_TABS)[number]

export function ApiDetailPage() {
  const { apiId, id } = useParams<{ apiId?: string; id?: string }>()
  const targetApiId = apiId || id
  const [searchParams, setSearchParams] = useSearchParams()

  const rawTab = searchParams.get("tab") || "overview"
  const activeTab: TabKey = VALID_TABS.includes(rawTab as TabKey)
    ? (rawTab as TabKey)
    : "overview"
  const selectedEnvId = searchParams.get("env") || ""

  const [service, setService] = useState<Api | null>(null)
  const [environments, setEnvironments] = useState<Environment[]>([])
  const [details, setDetails] = useState<ApiDetailsResponse | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadData = useCallback(
    async (background = false) => {
      if (!targetApiId) return
      try {
        if (background) {
          setIsRefreshing(true)
        } else {
          setIsLoading(true)
        }
        setError(null)
        const [apiData, envsData, detailsData] = await Promise.all([
          api.getApi(targetApiId),
          api.getApiEnvironments(targetApiId),
          api.getApiDetails(targetApiId, selectedEnvId || undefined),
        ])
        setService(apiData)
        setEnvironments(envsData)
        setDetails(detailsData)
      } catch (err: any) {
        console.error("Failed to load API dashboard:", err)
        setError(err?.message || "Failed to load API details")
      } finally {
        setIsLoading(false)
        setIsRefreshing(false)
      }
    },
    [targetApiId, selectedEnvId],
  )

  useEffect(() => {
    loadData(false)
  }, [loadData])

  const handleTabChange = (nextTab: string) => {
    const next = new URLSearchParams(searchParams)
    if (nextTab === "overview") {
      next.delete("tab")
    } else {
      next.set("tab", nextTab)
    }
    setSearchParams(next, { replace: true })
  }

  const handleEnvironmentChange = (nextEnvId: string) => {
    const next = new URLSearchParams(searchParams)
    if (!nextEnvId) {
      next.delete("env")
    } else {
      next.set("env", nextEnvId)
    }
    setSearchParams(next, { replace: true })
  }

  const endpoints = details?.endpoints ?? []
  const currentEnv =
    details?.overview?.currentEnvironment ||
    (selectedEnvId
      ? environments.find((e) => e.id === selectedEnvId) || null
      : environments[0] || null)

  const monitoringConfig = details?.overview?.monitoringConfig

  return (
    <PageContainer
      title={details?.api.name || service?.name || `API: ${targetApiId || "Unknown"}`}
      description={
        details?.api.description ||
        service?.description ||
        "Service health telemetry, endpoint probes, historical metrics, incidents, and configuration."
      }
      breadcrumbs={[
        { label: "Sentinel", href: "/dashboard" },
        { label: "APIs", href: "/monitoring/apis" },
        { label: details?.api.name || service?.name || targetApiId || "Detail" },
      ]}
      action={
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/dashboard"
            className={buttonVariants({ variant: "outline", size: "sm", className: "gap-1.5 rounded-none" })}
          >
            <HugeiconsIcon icon={ArrowLeft01Icon} className="size-3.5" />
            <span>Overview</span>
          </Link>
          <Button
            variant="outline"
            size="sm"
            onClick={() => loadData(true)}
            disabled={isRefreshing}
            className="gap-1.5 rounded-none"
          >
            <HugeiconsIcon
              icon={ArrowReloadHorizontalIcon}
              className={`size-3.5 ${isRefreshing ? "animate-spin" : ""}`}
            />
            <span>Refresh</span>
          </Button>
          <Link
            to={`/api-tester?apiId=${targetApiId}`}
            className={buttonVariants({ variant: "outline", size: "sm", className: "gap-1.5 rounded-none" })}
          >
            <HugeiconsIcon icon={PlayIcon} className="size-3.5" />
            <span>Tester</span>
          </Link>
          <Link
            to={`/load-tests/new?apiId=${targetApiId}`}
            className={buttonVariants({ variant: "outline", size: "sm", className: "gap-1.5 rounded-none" })}
          >
            <HugeiconsIcon icon={FlashIcon} className="size-3.5" />
            <span>Load Test</span>
          </Link>
        </div>
      }
    >
      <div className="space-y-6">
        {error && (
          <Card className="rounded-none border-destructive/40 bg-destructive/5">
            <CardContent className="p-4 flex items-center justify-between text-xs text-destructive">
              <span>{error}</span>
              <Button
                variant="outline"
                size="xs"
                onClick={() => loadData(false)}
                className="rounded-none"
              >
                Retry
              </Button>
            </CardContent>
          </Card>
        )}

        {isLoading && !details && (
          <div className="p-12 text-center text-xs font-mono text-muted-foreground border border-border bg-card">
            Loading API health dashboard...
          </div>
        )}

        {details && service && (
          <>
            {/* Service Header Metadata Card */}
            <Card className="rounded-none border-border">
              <CardContent className="p-4 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="size-9 rounded-none border border-border bg-muted/40 flex items-center justify-center shrink-0">
                      <HugeiconsIcon icon={ApiIcon} className="size-4 text-foreground" />
                    </div>
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-heading font-semibold text-base text-foreground">
                          {details.api.name}
                        </span>
                        {details.api.service && (
                          <Badge variant="outline" className="rounded-none text-[10px] font-mono">
                            svc: {details.api.service}
                          </Badge>
                        )}
                        <HealthStatusBadge status={details.overview.health} size="md" />
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {details.overview.healthReason}
                      </p>
                    </div>
                  </div>

                  {/* Environment Scope Selector */}
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] font-mono text-muted-foreground">
                      Environment:
                    </span>
                    <select
                      aria-label="Select API environment"
                      value={selectedEnvId}
                      onChange={(e) => handleEnvironmentChange(e.target.value)}
                      className="h-8 px-2.5 text-xs bg-background border border-input rounded-none font-mono"
                    >
                      <option value="">All Environments ({environments.length})</option>
                      {environments.map((env) => (
                        <option key={env.id} value={env.id}>
                          {env.name} ({env.type || "DEV"})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Required Header Fields Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-3 border-t border-border text-xs">
                  <div className="p-2.5 bg-muted/20 border border-border">
                    <span className="text-[10px] font-mono uppercase text-muted-foreground block">
                      Base URL
                    </span>
                    <span
                      className="font-mono text-xs text-foreground block truncate"
                      title={details.overview.baseUrl || currentEnv?.baseUrl || "Not configured"}
                    >
                      {details.overview.baseUrl || currentEnv?.baseUrl || "Not configured"}
                    </span>
                  </div>

                  <div className="p-2.5 bg-muted/20 border border-border">
                    <span className="text-[10px] font-mono uppercase text-muted-foreground block">
                      Current Environment
                    </span>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className="font-mono text-xs font-medium text-foreground">
                        {selectedEnvId && currentEnv
                          ? currentEnv.name
                          : currentEnv
                            ? `${currentEnv.name} (Primary)`
                            : "None"}
                      </span>
                      {currentEnv?.type && (
                        <Badge variant="secondary" className="rounded-none text-[9px] font-mono px-1 py-0">
                          {currentEnv.type}
                        </Badge>
                      )}
                    </div>
                  </div>

                  <div className="p-2.5 bg-muted/20 border border-border">
                    <span className="text-[10px] font-mono uppercase text-muted-foreground block">
                      Last Successful Check
                    </span>
                    <span
                      className="font-mono text-xs text-emerald-500 block mt-0.5"
                      title={
                        details.overview.lastSuccessfulCheck
                          ? new Date(details.overview.lastSuccessfulCheck).toLocaleString()
                          : "No successful checks recorded"
                      }
                    >
                      {formatRelativeTime(details.overview.lastSuccessfulCheck)}
                    </span>
                  </div>

                  <div className="p-2.5 bg-muted/20 border border-border">
                    <span className="text-[10px] font-mono uppercase text-muted-foreground block">
                      Last Failed Check
                    </span>
                    <span
                      className={`font-mono text-xs block mt-0.5 ${
                        details.overview.lastFailedCheck ? "text-rose-500" : "text-muted-foreground"
                      }`}
                      title={
                        details.overview.lastFailedCheck
                          ? new Date(details.overview.lastFailedCheck).toLocaleString()
                          : "No failed checks recorded"
                      }
                    >
                      {formatRelativeTime(details.overview.lastFailedCheck)}
                    </span>
                  </div>

                  <div className="p-2.5 bg-muted/20 border border-border">
                    <span className="text-[10px] font-mono uppercase text-muted-foreground block">
                      Monitoring Configuration
                    </span>
                    <span className="font-mono text-xs text-foreground block mt-0.5">
                      {monitoringConfig
                        ? `${monitoringConfig.activeMonitors}/${monitoringConfig.totalMonitors} active${
                            monitoringConfig.minIntervalSeconds
                              ? ` · ${monitoringConfig.minIntervalSeconds}s`
                              : ""
                          }`
                        : `${endpoints.length} monitors`}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* 6-Tab Navigation */}
            <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-4">
              <TabsList className="w-full justify-start border border-border bg-card p-1 overflow-x-auto">
                <TabsTrigger value="overview" className="px-3 py-1.5 font-mono text-xs">
                  Overview
                </TabsTrigger>
                <TabsTrigger value="endpoints" className="px-3 py-1.5 font-mono text-xs">
                  Endpoints ({endpoints.length})
                </TabsTrigger>
                <TabsTrigger value="monitors" className="px-3 py-1.5 font-mono text-xs">
                  Monitors ({endpoints.length})
                </TabsTrigger>
                <TabsTrigger value="metrics" className="px-3 py-1.5 font-mono text-xs">
                  Metrics
                </TabsTrigger>
                <TabsTrigger value="incidents" className="px-3 py-1.5 font-mono text-xs">
                  Incidents ({details.incidents.activeIncidents.length})
                </TabsTrigger>
                <TabsTrigger value="settings" className="px-3 py-1.5 font-mono text-xs">
                  Settings
                </TabsTrigger>
              </TabsList>

              <TabsContent value="overview">
                <ApiOverviewTab details={details} />
              </TabsContent>

              <TabsContent value="endpoints">
                <ApiEndpointsTab
                  endpoints={endpoints}
                  onRefreshRequested={() => loadData(true)}
                />
              </TabsContent>

              <TabsContent value="monitors">
                <ApiMonitorsTab
                  apiId={details.api.id}
                  monitors={endpoints}
                  onRefreshRequested={() => loadData(true)}
                />
              </TabsContent>

              <TabsContent value="metrics">
                <ApiMetricsTab
                  apiId={details.api.id}
                  environmentId={selectedEnvId || undefined}
                  endpoints={endpoints}
                />
              </TabsContent>

              <TabsContent value="incidents">
                <ApiIncidentsTab
                  apiId={details.api.id}
                  environmentId={selectedEnvId || undefined}
                />
              </TabsContent>

              <TabsContent value="settings">
                <ApiSettingsTab
                  apiRecord={service}
                  environments={environments}
                  endpoints={endpoints}
                  onUpdated={() => loadData(true)}
                />
              </TabsContent>
            </Tabs>
          </>
        )}
      </div>
    </PageContainer>
  )
}
