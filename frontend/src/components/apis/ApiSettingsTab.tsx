import { useState, useEffect, type FormEvent } from "react"
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet"
import { getHttpMethodBadgeClass } from "@/components/common/HealthStatusBadge"
import {
  api,
  type Api,
  type ApiEndpointHealthItem,
  type Environment,
  type EnvironmentType,
  type HttpMethod,
} from "@/lib/api"

interface ApiSettingsTabProps {
  apiRecord: Api
  environments: Environment[]
  endpoints: ApiEndpointHealthItem[]
  onUpdated: () => Promise<void>
}

const ENV_TYPES: EnvironmentType[] = [
  "DEVELOPMENT",
  "UAT",
  "STAGING",
  "PRODUCTION",
  "CUSTOM",
]

const HTTP_METHODS: HttpMethod[] = [
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS",
]

export function ApiSettingsTab({
  apiRecord,
  environments,
  endpoints,
  onUpdated,
}: ApiSettingsTabProps) {
  // 1. API General Configuration State
  const [name, setName] = useState(apiRecord.name || "")
  const [service, setService] = useState(apiRecord.service || "")
  const [description, setDescription] = useState(apiRecord.description || "")
  const [isSavingApi, setIsSavingApi] = useState(false)
  const [apiSaveMsg, setApiSaveMsg] = useState<string | null>(null)
  const [apiSaveErr, setApiSaveErr] = useState<string | null>(null)

  useEffect(() => {
    setName(apiRecord.name || "")
    setService(apiRecord.service || "")
    setDescription(apiRecord.description || "")
  }, [apiRecord])

  const handleSaveApi = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      setApiSaveErr("API name is required.")
      return
    }
    try {
      setIsSavingApi(true)
      setApiSaveErr(null)
      setApiSaveMsg(null)
      await api.updateApi(apiRecord.id, {
        name: name.trim(),
        service: service.trim() || undefined,
        description: description.trim() || undefined,
      })
      setApiSaveMsg("API configuration saved.")
      await onUpdated()
    } catch (err: any) {
      setApiSaveErr(err?.message || "Failed to update API configuration.")
    } finally {
      setIsSavingApi(false)
    }
  }

  // 2. Environment Drawer State
  const [envDrawerOpen, setEnvDrawerOpen] = useState(false)
  const [editingEnv, setEditingEnv] = useState<Environment | null>(null)
  const [envName, setEnvName] = useState("")
  const [envType, setEnvType] = useState<EnvironmentType>("DEVELOPMENT")
  const [envBaseUrl, setEnvBaseUrl] = useState("")
  const [envVariablesJson, setEnvVariablesJson] = useState("{}")
  const [isSavingEnv, setIsSavingEnv] = useState(false)
  const [envError, setEnvError] = useState<string | null>(null)
  const [deletingEnvId, setDeletingEnvId] = useState<string | null>(null)

  const openAddEnvDrawer = () => {
    setEditingEnv(null)
    setEnvName("")
    setEnvType("DEVELOPMENT")
    setEnvBaseUrl("")
    setEnvVariablesJson("{}")
    setEnvError(null)
    setEnvDrawerOpen(true)
  }

  const openEditEnvDrawer = (env: Environment) => {
    setEditingEnv(env)
    setEnvName(env.name || "")
    setEnvType(env.type || "DEVELOPMENT")
    setEnvBaseUrl(env.baseUrl || "")
    setEnvVariablesJson(JSON.stringify(env.variables || {}, null, 2))
    setEnvError(null)
    setEnvDrawerOpen(true)
  }

  const handleSaveEnv = async (e: FormEvent) => {
    e.preventDefault()
    if (!envName.trim() || !envBaseUrl.trim()) {
      setEnvError("Environment name and base URL are required.")
      return
    }
    let parsedVars: Record<string, any> = {}
    try {
      const trimmed = envVariablesJson.trim()
      parsedVars = trimmed ? JSON.parse(trimmed) : {}
    } catch {
      setEnvError("Environment variables / headers must be valid JSON.")
      return
    }

    try {
      setIsSavingEnv(true)
      setEnvError(null)
      if (editingEnv) {
        await api.updateEnvironment(editingEnv.id, {
          name: envName.trim(),
          type: envType,
          baseUrl: envBaseUrl.trim(),
          variables: parsedVars,
        })
      } else {
        await api.createEnvironment(apiRecord.id, {
          name: envName.trim(),
          type: envType,
          baseUrl: envBaseUrl.trim(),
          variables: parsedVars,
        })
      }
      setEnvDrawerOpen(false)
      await onUpdated()
    } catch (err: any) {
      setEnvError(err?.message || "Failed to save environment.")
    } finally {
      setIsSavingEnv(false)
    }
  }

  const handleDeleteEnv = async (envId: string) => {
    if (!window.confirm("Delete this environment and its attached monitors?")) return
    try {
      setDeletingEnvId(envId)
      await api.deleteEnvironment(envId)
      await onUpdated()
    } catch (err: any) {
      alert(err?.message || "Failed to delete environment.")
    } finally {
      setDeletingEnvId(null)
    }
  }

  // 3. Endpoint Request / Auth Settings Drawer State
  const [monDrawerOpen, setMonDrawerOpen] = useState(false)
  const [editingEndpoint, setEditingEndpoint] = useState<ApiEndpointHealthItem | null>(null)
  const [monName, setMonName] = useState("")
  const [monMethod, setMonMethod] = useState<HttpMethod>("GET")
  const [monPath, setMonPath] = useState("")
  const [monInterval, setMonInterval] = useState("60")
  const [monTimeoutMs, setMonTimeoutMs] = useState("10000")
  const [monExpectedStatus, setMonExpectedStatus] = useState("200")
  const [monAuthType, setMonAuthType] = useState<"NONE" | "BEARER" | "API_KEY" | "BASIC" | "CUSTOM">("NONE")
  const [monBearerToken, setMonBearerToken] = useState("")
  const [monApiKeyHeader, setMonApiKeyHeader] = useState("X-API-Key")
  const [monApiKeyValue, setMonApiKeyValue] = useState("")
  const [monBasicCreds, setMonBasicCreds] = useState("")
  const [monHeadersJson, setMonHeadersJson] = useState("{}")
  const [monBody, setMonBody] = useState("")
  const [monEnabled, setMonEnabled] = useState(true)
  const [isSavingMon, setIsSavingMon] = useState(false)
  const [monError, setMonError] = useState<string | null>(null)

  const openEditEndpointDrawer = (ep: ApiEndpointHealthItem) => {
    setEditingEndpoint(ep)
    setMonName(ep.name)
    setMonMethod(ep.method as HttpMethod)
    setMonPath(ep.path)
    setMonInterval(String(ep.intervalSeconds))
    setMonTimeoutMs(String(ep.timeoutMs))
    setMonExpectedStatus(String(ep.expectedStatus))
    setMonEnabled(ep.isActive)
    setMonBody(ep.body || "")

    const hdrs = { ...(ep.headers || {}) }
    const authVal = hdrs["Authorization"] || hdrs["authorization"]
    const apiKeyKey = Object.keys(hdrs).find((k) =>
      ["x-api-key", "api-key", "apikey"].includes(k.toLowerCase()),
    )

    if (authVal && String(authVal).startsWith("Bearer ")) {
      setMonAuthType("BEARER")
      setMonBearerToken(String(authVal).replace(/^Bearer\s+/i, ""))
      delete hdrs["Authorization"]
      delete hdrs["authorization"]
    } else if (authVal && String(authVal).startsWith("Basic ")) {
      setMonAuthType("BASIC")
      setMonBasicCreds(String(authVal).replace(/^Basic\s+/i, ""))
      delete hdrs["Authorization"]
      delete hdrs["authorization"]
    } else if (apiKeyKey) {
      setMonAuthType("API_KEY")
      setMonApiKeyHeader(apiKeyKey)
      setMonApiKeyValue(String(hdrs[apiKeyKey]))
      delete hdrs[apiKeyKey]
    } else if (Object.keys(hdrs).length > 0) {
      setMonAuthType("CUSTOM")
    } else {
      setMonAuthType("NONE")
    }

    setMonHeadersJson(JSON.stringify(hdrs, null, 2))
    setMonError(null)
    setMonDrawerOpen(true)
  }

  const handleSaveEndpoint = async (e: FormEvent) => {
    e.preventDefault()
    if (!editingEndpoint) return

    let extraHeaders: Record<string, string> = {}
    try {
      const trimmed = monHeadersJson.trim()
      extraHeaders = trimmed ? JSON.parse(trimmed) : {}
    } catch {
      setMonError("Additional headers must be valid JSON.")
      return
    }

    const finalHeaders: Record<string, string> = { ...extraHeaders }
    if (monAuthType === "BEARER" && monBearerToken.trim()) {
      finalHeaders["Authorization"] = `Bearer ${monBearerToken.trim()}`
    } else if (monAuthType === "BASIC" && monBasicCreds.trim()) {
      finalHeaders["Authorization"] = `Basic ${monBasicCreds.trim()}`
    } else if (monAuthType === "API_KEY" && monApiKeyHeader.trim() && monApiKeyValue.trim()) {
      finalHeaders[monApiKeyHeader.trim()] = monApiKeyValue.trim()
    }

    const intervalNum = parseInt(monInterval, 10)
    const timeoutNum = parseInt(monTimeoutMs, 10)
    const expectedNum = parseInt(monExpectedStatus, 10)

    if (isNaN(intervalNum) || intervalNum < 5) {
      setMonError("Interval must be at least 5 seconds.")
      return
    }
    if (isNaN(timeoutNum) || timeoutNum < 500 || timeoutNum >= intervalNum * 1000) {
      setMonError("Timeout (ms) must be at least 500ms and strictly less than interval * 1000.")
      return
    }
    if (isNaN(expectedNum) || expectedNum < 100 || expectedNum > 599) {
      setMonError("Expected status code must be between 100 and 599.")
      return
    }

    try {
      setIsSavingMon(true)
      setMonError(null)
      await api.updateMonitor(editingEndpoint.id, {
        name: monName.trim(),
        method: monMethod,
        endpoint: monPath.trim(),
        intervalSeconds: intervalNum,
        timeoutMs: timeoutNum,
        expectedStatusCode: expectedNum,
        isActive: monEnabled,
        headers: finalHeaders,
        body: monBody.trim() ? monBody : null,
      })
      setMonDrawerOpen(false)
      await onUpdated()
    } catch (err: any) {
      setMonError(err?.message || "Failed to update endpoint settings.")
    } finally {
      setIsSavingMon(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* 1. API Service Configuration */}
      <Card className="rounded-none border-border">
        <CardHeader className="py-3 px-4 border-b border-border bg-muted/20">
          <CardTitle className="text-sm font-semibold">API Service Configuration</CardTitle>
          <CardDescription className="text-xs">
            Update service metadata, display name, and identifier.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-4">
          <form onSubmit={handleSaveApi} className="space-y-4 max-w-2xl">
            {apiSaveErr && (
              <div className="p-2.5 bg-destructive/10 border border-destructive/20 text-destructive text-xs">
                {apiSaveErr}
              </div>
            )}
            {apiSaveMsg && (
              <div className="p-2.5 bg-emerald-500/10 border border-emerald-500/30 text-emerald-500 text-xs font-mono">
                {apiSaveMsg}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">API Name</label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="text-xs rounded-none"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">Service Slug</label>
                <Input
                  value={service}
                  onChange={(e) => setService(e.target.value)}
                  className="text-xs font-mono rounded-none"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">Description</label>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                className="text-xs rounded-none"
              />
            </div>

            <Button type="submit" size="sm" disabled={isSavingApi} className="rounded-none">
              {isSavingApi ? "Saving..." : "Save API Configuration"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* 2. Environments & Shared Auth / Headers */}
      <Card className="rounded-none border-border">
        <CardHeader className="py-3 px-4 border-b border-border bg-muted/20 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-sm font-semibold">
              Environments & Default Headers ({environments.length})
            </CardTitle>
            <CardDescription className="text-xs">
              Configure base URLs and environment-level headers or authentication tokens inherited by monitors.
            </CardDescription>
          </div>
          <Button size="xs" onClick={openAddEnvDrawer} className="rounded-none">
            Add Environment
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          {environments.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted-foreground">
              No environments configured. Add one to define a base URL and default auth headers.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/30 hover:bg-muted/30">
                    <TableHead className="text-xs font-mono">Name</TableHead>
                    <TableHead className="text-xs font-mono">Type</TableHead>
                    <TableHead className="text-xs font-mono">Base URL</TableHead>
                    <TableHead className="text-xs font-mono">Env Variables / Headers</TableHead>
                    <TableHead className="text-xs font-mono text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {environments.map((env) => {
                    const varCount = env.variables ? Object.keys(env.variables).length : 0
                    return (
                      <TableRow key={env.id} className="hover:bg-muted/20">
                        <TableCell className="text-xs font-medium">{env.name}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="rounded-none text-[10px] font-mono">
                            {env.type || "DEVELOPMENT"}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {env.baseUrl || "—"}
                        </TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {varCount} {varCount === 1 ? "key" : "keys"}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              variant="outline"
                              size="xs"
                              onClick={() => openEditEnvDrawer(env)}
                              className="h-6 px-2 rounded-none text-[11px]"
                            >
                              Edit
                            </Button>
                            <Button
                              variant="destructive"
                              size="xs"
                              disabled={deletingEnvId === env.id}
                              onClick={() => handleDeleteEnv(env.id)}
                              className="h-6 px-2 rounded-none text-[11px]"
                            >
                              {deletingEnvId === env.id ? "..." : "Delete"}
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 3. Endpoint Authentication, Headers & Request Settings */}
      <Card className="rounded-none border-border">
        <CardHeader className="py-3 px-4 border-b border-border bg-muted/20">
          <CardTitle className="text-sm font-semibold">
            Authentication, Headers & Request Settings ({endpoints.length})
          </CardTitle>
          <CardDescription className="text-xs">
            Inspect and update per-endpoint authentication, headers, request payloads, intervals, and timeouts.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {endpoints.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted-foreground">
              No monitored endpoints configured yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/30 hover:bg-muted/30">
                    <TableHead className="text-xs font-mono">Endpoint</TableHead>
                    <TableHead className="text-xs font-mono">Environment</TableHead>
                    <TableHead className="text-xs font-mono">Auth Type</TableHead>
                    <TableHead className="text-xs font-mono">Headers</TableHead>
                    <TableHead className="text-xs font-mono">Interval / Timeout</TableHead>
                    <TableHead className="text-xs font-mono text-right">Configure</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {endpoints.map((ep) => {
                    const hdrCount = Object.keys(ep.headers || {}).length
                    return (
                      <TableRow key={ep.id} className="hover:bg-muted/20">
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Badge
                              variant="outline"
                              className={`rounded-none text-[10px] font-mono ${getHttpMethodBadgeClass(
                                ep.method,
                              )}`}
                            >
                              {ep.method}
                            </Badge>
                            <div className="flex flex-col">
                              <span className="font-mono text-xs">{ep.path}</span>
                              <span className="text-[10px] text-muted-foreground">{ep.name}</span>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary" className="rounded-none text-[10px] font-mono">
                            {ep.environmentName}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="rounded-none text-[10px] font-mono">
                            {ep.authType}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {hdrCount} {hdrCount === 1 ? "header" : "headers"}
                        </TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {ep.intervalSeconds}s / {ep.timeoutMs}ms
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant="outline"
                            size="xs"
                            onClick={() => openEditEndpointDrawer(ep)}
                            className="h-6 px-2.5 rounded-none text-[11px]"
                          >
                            Edit Request & Auth
                          </Button>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Environment Slide-Over Drawer */}
      <Sheet open={envDrawerOpen} onOpenChange={setEnvDrawerOpen}>
        <SheetContent side="right" className="w-full sm:max-w-md overflow-y-auto rounded-none p-0">
          <SheetHeader className="p-4 border-b border-border bg-muted/20">
            <SheetTitle className="text-sm font-semibold">
              {editingEnv ? `Edit Environment: ${editingEnv.name}` : "Add Environment"}
            </SheetTitle>
            <SheetDescription className="text-xs">
              Configure base URL and environment-level default headers/variables (JSON).
            </SheetDescription>
          </SheetHeader>

          <form onSubmit={handleSaveEnv} className="p-4 space-y-4">
            {envError && (
              <div className="p-2.5 bg-destructive/10 border border-destructive/20 text-destructive text-xs">
                {envError}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-medium">Environment Name</label>
              <Input
                value={envName}
                onChange={(e) => setEnvName(e.target.value)}
                placeholder="production"
                className="text-xs rounded-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium">Type</label>
              <select
                value={envType}
                onChange={(e) => setEnvType(e.target.value as EnvironmentType)}
                className="w-full h-8 px-2.5 text-xs bg-background border border-input rounded-none font-mono"
              >
                {ENV_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium">Base URL</label>
              <Input
                value={envBaseUrl}
                onChange={(e) => setEnvBaseUrl(e.target.value)}
                placeholder="https://api.example.com"
                className="text-xs font-mono rounded-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium">
                Environment Headers / Variables (JSON)
              </label>
              <Textarea
                value={envVariablesJson}
                onChange={(e) => setEnvVariablesJson(e.target.value)}
                rows={5}
                className="text-xs font-mono rounded-none"
              />
              <span className="text-[10px] text-muted-foreground block">
                Keys here are merged as default request headers for probes in this environment.
              </span>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setEnvDrawerOpen(false)}
                className="rounded-none"
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={isSavingEnv} className="rounded-none">
                {isSavingEnv ? "Saving..." : "Save Environment"}
              </Button>
            </div>
          </form>
        </SheetContent>
      </Sheet>

      {/* Endpoint Request & Auth Slide-Over Drawer */}
      <Sheet open={monDrawerOpen} onOpenChange={setMonDrawerOpen}>
        <SheetContent side="right" className="w-full sm:max-w-lg overflow-y-auto rounded-none p-0">
          <SheetHeader className="p-4 border-b border-border bg-muted/20">
            <SheetTitle className="text-sm font-semibold">
              Endpoint Request & Auth Settings
            </SheetTitle>
            <SheetDescription className="text-xs font-mono">
              {editingEndpoint?.name} · {editingEndpoint?.environmentName}
            </SheetDescription>
          </SheetHeader>

          <form onSubmit={handleSaveEndpoint} className="p-4 space-y-4">
            {monError && (
              <div className="p-2.5 bg-destructive/10 border border-destructive/20 text-destructive text-xs">
                {monError}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-medium">Monitor Name</label>
              <Input
                value={monName}
                onChange={(e) => setMonName(e.target.value)}
                className="text-xs rounded-none"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1.5">
                <label className="text-xs font-medium">HTTP Method</label>
                <select
                  value={monMethod}
                  onChange={(e) => setMonMethod(e.target.value as HttpMethod)}
                  className="w-full h-8 px-2 text-xs bg-background border border-input rounded-none font-mono"
                >
                  {HTTP_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-2 space-y-1.5">
                <label className="text-xs font-medium">Endpoint Path</label>
                <Input
                  value={monPath}
                  onChange={(e) => setMonPath(e.target.value)}
                  className="text-xs font-mono rounded-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1.5">
                <label className="text-xs font-medium">Interval (s)</label>
                <Input
                  type="number"
                  value={monInterval}
                  onChange={(e) => setMonInterval(e.target.value)}
                  className="text-xs font-mono rounded-none"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium">Timeout (ms)</label>
                <Input
                  type="number"
                  value={monTimeoutMs}
                  onChange={(e) => setMonTimeoutMs(e.target.value)}
                  className="text-xs font-mono rounded-none"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium">Expected Status</label>
                <Input
                  type="number"
                  value={monExpectedStatus}
                  onChange={(e) => setMonExpectedStatus(e.target.value)}
                  className="text-xs font-mono rounded-none"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium">Authentication Type</label>
              <select
                value={monAuthType}
                onChange={(e) => setMonAuthType(e.target.value as any)}
                className="w-full h-8 px-2.5 text-xs bg-background border border-input rounded-none font-mono"
              >
                <option value="NONE">None</option>
                <option value="BEARER">Bearer Token</option>
                <option value="API_KEY">API Key Header</option>
                <option value="BASIC">Basic Auth (Base64)</option>
                <option value="CUSTOM">Custom Headers Only</option>
              </select>
            </div>

            {monAuthType === "BEARER" && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium">Bearer Token</label>
                <Input
                  value={monBearerToken}
                  onChange={(e) => setMonBearerToken(e.target.value)}
                  placeholder="eyJ..."
                  className="text-xs font-mono rounded-none"
                />
              </div>
            )}

            {monAuthType === "API_KEY" && (
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">Header Name</label>
                  <Input
                    value={monApiKeyHeader}
                    onChange={(e) => setMonApiKeyHeader(e.target.value)}
                    className="text-xs font-mono rounded-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">API Key Value</label>
                  <Input
                    value={monApiKeyValue}
                    onChange={(e) => setMonApiKeyValue(e.target.value)}
                    className="text-xs font-mono rounded-none"
                  />
                </div>
              </div>
            )}

            {monAuthType === "BASIC" && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium">Basic Auth Token (base64)</label>
                <Input
                  value={monBasicCreds}
                  onChange={(e) => setMonBasicCreds(e.target.value)}
                  placeholder="dXNlcjpwYXNz"
                  className="text-xs font-mono rounded-none"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-medium">Additional Request Headers (JSON)</label>
              <Textarea
                value={monHeadersJson}
                onChange={(e) => setMonHeadersJson(e.target.value)}
                rows={4}
                className="text-xs font-mono rounded-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium">Request Body</label>
              <Textarea
                value={monBody}
                onChange={(e) => setMonBody(e.target.value)}
                rows={3}
                placeholder='{"key": "value"}'
                className="text-xs font-mono rounded-none"
              />
            </div>

            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={monEnabled}
                onChange={(e) => setMonEnabled(e.target.checked)}
              />
              <span>Monitoring Schedule Enabled</span>
            </label>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setMonDrawerOpen(false)}
                className="rounded-none"
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={isSavingMon} className="rounded-none">
                {isSavingMon ? "Saving..." : "Save Request Settings"}
              </Button>
            </div>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  )
}
