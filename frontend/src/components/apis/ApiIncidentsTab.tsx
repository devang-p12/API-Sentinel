import { useState, useEffect, useCallback } from "react"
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
import { IncidentDetailSheet } from "@/components/incidents/IncidentDetailSheet"
import { formatRelativeTime } from "@/components/common/HealthStatusBadge"
import { api, type ApiIncidentsResponse } from "@/lib/api"

interface ApiIncidentsTabProps {
  apiId: string
  environmentId?: string
}

export function ApiIncidentsTab({ apiId, environmentId }: ApiIncidentsTabProps) {
  const [data, setData] = useState<ApiIncidentsResponse | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(null)

  const loadIncidents = useCallback(async () => {
    try {
      setIsLoading(true)
      setError(null)
      const res = await api.getApiIncidents(apiId, environmentId)
      setData(res)
    } catch (err: any) {
      setError(err?.message || "Failed to load API incidents and alerts.")
    } finally {
      setIsLoading(false)
    }
  }, [apiId, environmentId])

  useEffect(() => {
    loadIncidents()
  }, [loadIncidents])

  const getIncidentBadge = (status: string) => {
    if (status === "OPEN") {
      return "border-rose-500/30 bg-rose-500/10 text-rose-500"
    }
    if (status === "ACKNOWLEDGED") {
      return "border-amber-500/30 bg-amber-500/10 text-amber-500"
    }
    return "border-emerald-500/30 bg-emerald-500/10 text-emerald-500"
  }

  const getSeverityBadge = (severity: string) => {
    if (severity === "CRITICAL" || severity === "HIGH") {
      return "border-rose-500/30 bg-rose-500/10 text-rose-500"
    }
    if (severity === "WARNING") {
      return "border-amber-500/30 bg-amber-500/10 text-amber-500"
    }
    return "border-border bg-muted text-muted-foreground"
  }

  if (isLoading && !data) {
    return (
      <div className="p-10 text-center text-xs font-mono text-muted-foreground border border-border bg-card">
        Loading incidents and alert rules for this API...
      </div>
    )
  }

  if (error) {
    return (
      <div className="p-4 bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-center justify-between">
        <span>{error}</span>
        <Button variant="outline" size="xs" onClick={loadIncidents} className="rounded-none">
          Retry
        </Button>
      </div>
    )
  }

  const incidents = data?.incidents ?? []
  const alertRules = data?.alertRules ?? []
  const alertEvents = data?.alertEvents ?? []

  return (
    <div className="space-y-6">
      {/* Incidents Table */}
      <Card className="rounded-none border-border">
        <CardHeader className="py-3 px-4 border-b border-border bg-muted/20 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-sm font-semibold">
              Incidents ({incidents.length})
            </CardTitle>
            <CardDescription className="text-xs">
              Click an incident row to view timeline events, alerts, or acknowledge/resolve.
            </CardDescription>
          </div>
          <Link
            to="/incidents"
            className={buttonVariants({ variant: "outline", size: "xs", className: "rounded-none" })}
          >
            All Incidents
          </Link>
        </CardHeader>
        <CardContent className="p-0">
          {incidents.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted-foreground">
              No incidents recorded for this API.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/30 hover:bg-muted/30">
                    <TableHead className="text-xs font-mono">Title</TableHead>
                    <TableHead className="text-xs font-mono">Environment</TableHead>
                    <TableHead className="text-xs font-mono">Severity</TableHead>
                    <TableHead className="text-xs font-mono">Status</TableHead>
                    <TableHead className="text-xs font-mono text-right">Started</TableHead>
                    <TableHead className="text-xs font-mono text-right">Resolved</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {incidents.map((inc) => (
                    <TableRow
                      key={inc.id}
                      onClick={() => setSelectedIncidentId(inc.id)}
                      className="cursor-pointer hover:bg-muted/40 transition-colors"
                    >
                      <TableCell>
                        <div className="flex flex-col gap-0.5">
                          <span className="font-medium text-xs text-foreground">
                            {inc.title}
                          </span>
                          {inc.description && (
                            <span className="text-[11px] text-muted-foreground truncate max-w-md">
                              {inc.description}
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="rounded-none text-[10px] font-mono">
                          {inc.environment?.name || "—"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={`rounded-none text-[10px] font-mono ${getSeverityBadge(
                            inc.severity,
                          )}`}
                        >
                          {inc.severity}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={`rounded-none text-[10px] font-mono ${getIncidentBadge(
                            inc.status,
                          )}`}
                        >
                          {inc.status}
                        </Badge>
                      </TableCell>
                      <TableCell
                        className="text-right font-mono text-xs text-muted-foreground"
                        title={new Date(inc.startedAt).toLocaleString()}
                      >
                        {formatRelativeTime(inc.startedAt)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs text-muted-foreground">
                        {inc.resolvedAt ? formatRelativeTime(inc.resolvedAt) : "Active"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Alert Rules & Recent Alert Events */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="rounded-none border-border">
          <CardHeader className="py-3 px-4 border-b border-border bg-muted/20 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-sm font-semibold">
                Associated Alert Rules ({alertRules.length})
              </CardTitle>
              <CardDescription className="text-xs">
                Threshold rules monitoring this API service.
              </CardDescription>
            </div>
            <Link
              to="/alert-rules"
              className={buttonVariants({ variant: "outline", size: "xs", className: "rounded-none" })}
            >
              Manage Rules
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {alertRules.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted-foreground">
                No alert rules configured for this API.
              </div>
            ) : (
              <div className="divide-y divide-border">
                {alertRules.map((rule) => (
                  <Link
                    key={rule.id}
                    to={`/alert-rules/${rule.id}`}
                    className="flex items-center justify-between p-3 hover:bg-muted/30 transition-colors"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-foreground truncate">
                          {rule.name}
                        </span>
                        <Badge
                          variant="outline"
                          className={`rounded-none text-[10px] font-mono ${getSeverityBadge(
                            rule.severity,
                          )}`}
                        >
                          {rule.severity}
                        </Badge>
                      </div>
                      <span className="text-[11px] font-mono text-muted-foreground block">
                        {rule.metric} {rule.condition} {rule.threshold} · Every {rule.evaluationInterval}s
                      </span>
                    </div>
                    <Badge
                      variant={rule.enabled ? "secondary" : "outline"}
                      className="rounded-none text-[10px] font-mono shrink-0"
                    >
                      {rule.enabled ? "Enabled" : "Disabled"}
                    </Badge>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-none border-border">
          <CardHeader className="py-3 px-4 border-b border-border bg-muted/20">
            <CardTitle className="text-sm font-semibold">
              Recent Alert Events ({alertEvents.length})
            </CardTitle>
            <CardDescription className="text-xs">
              Firing and recovery alert transitions for this API.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {alertEvents.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted-foreground">
                No alert events triggered for this API.
              </div>
            ) : (
              <div className="divide-y divide-border max-h-[360px] overflow-y-auto">
                {alertEvents.map((evt) => (
                  <div key={evt.id} className="p-3 space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Badge
                          variant="outline"
                          className={`rounded-none text-[10px] font-mono ${
                            evt.type === "FIRING"
                              ? "border-rose-500/30 bg-rose-500/10 text-rose-500"
                              : evt.type === "RESOLVED"
                                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-500"
                                : "border-border bg-muted text-muted-foreground"
                          }`}
                        >
                          {evt.type}
                        </Badge>
                        <span className="font-medium text-foreground">
                          {evt.alertRule?.name || "Alert Rule"}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-muted-foreground">
                        {formatRelativeTime(evt.createdAt)}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground font-mono">
                      {evt.message}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <IncidentDetailSheet
        incidentId={selectedIncidentId}
        open={Boolean(selectedIncidentId)}
        onOpenChange={(open) => {
          if (!open) setSelectedIncidentId(null)
        }}
        onIncidentUpdated={loadIncidents}
      />
    </div>
  )
}
