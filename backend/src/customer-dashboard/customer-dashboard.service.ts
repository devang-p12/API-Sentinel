import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { HealthEvaluationService } from '../health-evaluation/health-evaluation.service';
import { ReliabilityScoreService } from '../reliability-score/reliability-score.service';
import {
  HealthCheckRecord,
  HealthEvaluationResult,
  HealthState,
} from '../health-evaluation/interfaces/health-evaluation.interface';
import { sanitizeUrl } from '../common/url-utils';
import {
  ActiveAlertSummary,
  ApiHealthTableRow,
  CustomerDashboardKpis,
  CustomerDashboardSummary,
  DashboardTrends,
  ErrorRateTrendPoint,
  HealthOverviewResponse,
  HealthOverviewRow,
  HealthStatusValue,
  LatencyTrendPoint,
  RecentIncidentSummary,
  RecentSchemaChangeSummary,
  ReliabilityTrendPoint,
} from './interfaces/customer-dashboard.interface';

@Injectable()
export class CustomerDashboardService {
  private readonly logger = new Logger(CustomerDashboardService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly healthService: HealthEvaluationService,
    private readonly reliabilityService: ReliabilityScoreService,
  ) {}

  /**
   * Generates a complete, organization-scoped customer dashboard summary.
   * All metrics and aggregations are performed entirely server-side.
   */
  async getDashboardSummary(organizationId: string): Promise<CustomerDashboardSummary> {
    // 1. Fetch all APIs belonging to the organization
    const apis = await this.prisma.api.findMany({
      where: { organizationId },
      include: {
        environments: true,
        monitorConfigs: {
          where: { enabled: true },
          take: 5,
        },
      },
      orderBy: { name: 'asc' },
    });

    // 2. Fetch Active Incidents count
    const activeIncidentsCount = await this.prisma.incident.count({
      where: {
        organizationId,
        status: { in: ['OPEN', 'ACKNOWLEDGED'] },
      },
    });

    // 3. Evaluate each API's Health, Reliability, Latency, and Error Rate
    let healthyCount = 0;
    let degradedCount = 0;
    let downCount = 0;
    let unknownCount = 0;
    let totalReliabilitySum = 0;

    const apiHealthTable: ApiHealthTableRow[] = [];

    for (const api of apis) {
      // Evaluate Health
      const healthEval = await this.healthService.evaluateApi(api.id, organizationId);
      if (healthEval.currentState === HealthState.HEALTHY) healthyCount++;
      else if (healthEval.currentState === HealthState.DEGRADED) degradedCount++;
      else if (healthEval.currentState === HealthState.DOWN) downCount++;
      else unknownCount++;

      // Evaluate Reliability Score
      let reliabilityScoreVal = 100;
      try {
        const scoreBreakdown = await this.reliabilityService.calculateForApi(
          api.id,
          organizationId,
          { limit: 50, persist: false },
        );
        reliabilityScoreVal = scoreBreakdown.overallScore;
      } catch {
        reliabilityScoreVal = 100;
      }
      totalReliabilitySum += reliabilityScoreVal;

      // Query recent results for P95 latency and error rate
      const recentResults = await this.prisma.monitorResult.findMany({
        where: { apiId: api.id, organizationId },
        orderBy: { timestamp: 'desc' },
        take: 50,
        select: {
          latencyMs: true,
          success: true,
          timestamp: true,
        },
      });

      let p95Latency = 0;
      let errorRate = 0;
      let lastCheckedAt: string | null = null;

      if (recentResults.length > 0) {
        lastCheckedAt = recentResults[0].timestamp.toISOString();

        // Calculate P95 latency
        const latencies = recentResults
          .map((r) => r.latencyMs)
          .filter((l): l is number => typeof l === 'number' && l >= 0)
          .sort((a, b) => a - b);

        if (latencies.length > 0) {
          const p95Idx = Math.min(
            Math.ceil(latencies.length * 0.95) - 1,
            latencies.length - 1,
          );
          p95Latency = latencies[Math.max(0, p95Idx)];
        }

        // Calculate error rate percentage
        const failures = recentResults.filter((r) => !r.success).length;
        errorRate = parseFloat(((failures / recentResults.length) * 100).toFixed(1));
      }

      // Primary environment
      const primaryEnv = api.environments[0] || null;

      apiHealthTable.push({
        apiId: api.id,
        apiName: api.name,
        service: api.service,
        environmentId: primaryEnv ? primaryEnv.id : null,
        environmentName: primaryEnv ? primaryEnv.name : 'default',
        health: healthEval.currentState as HealthStatusValue,
        healthReason: healthEval.reason,
        reliability: reliabilityScoreVal,
        availability: healthEval.availabilityPercentage,
        p95LatencyMs: p95Latency,
        errorRate,
        consecutiveFailures: healthEval.consecutiveFailures,
        lastCheckedAt,
      });
    }

    const totalApis = apis.length;
    const avgReliability =
      totalApis > 0 ? parseFloat((totalReliabilitySum / totalApis).toFixed(1)) : 100;

    const kpis: CustomerDashboardKpis = {
      totalApis,
      healthy: healthyCount,
      degraded: degradedCount,
      down: downCount,
      unknown: unknownCount,
      activeIncidents: activeIncidentsCount,
      averageReliability: avgReliability,
    };

    // 4. Generate Trends over 24-hour window
    const trends = await this.generateTrends(organizationId, avgReliability);

    // 5. Fetch Recent Incidents
    const recentIncidentsRaw = await this.prisma.incident.findMany({
      where: { organizationId },
      include: {
        api: { select: { name: true } },
        environment: { select: { name: true } },
      },
      orderBy: { startedAt: 'desc' },
      take: 5,
    });

    const recentIncidents: RecentIncidentSummary[] = recentIncidentsRaw.map((inc) => ({
      id: inc.id,
      apiName: inc.api?.name ?? 'Global',
      environmentName: inc.environment?.name ?? 'production',
      severity: inc.severity,
      status: inc.status,
      reason: inc.reason,
      startedAt: inc.startedAt.toISOString(),
      resolvedAt: inc.resolvedAt ? inc.resolvedAt.toISOString() : null,
      durationSeconds: inc.durationSeconds ?? null,
    }));

    // 6. Fetch Recent Schema Changes
    const recentChangesRaw = await this.prisma.schemaChange.findMany({
      where: {
        schema: {
          organizationId,
        },
      },
      include: {
        schema: {
          select: {
            endpoint: true,
            api: { select: { name: true } },
          },
        },
      },
      orderBy: { detectedAt: 'desc' },
      take: 5,
    });

    const recentSchemaChanges: RecentSchemaChangeSummary[] = recentChangesRaw.map(
      (change) => ({
        id: change.id,
        apiName: change.schema?.api?.name ?? 'API',
        endpoint: change.schema?.endpoint ?? '/api',
        changeType: change.changeType,
        severity: change.severity,
        fieldPath: change.fieldPath,
        description: change.description,
        detectedAt: change.detectedAt.toISOString(),
      }),
    );

    // 7. Fetch Active Alerts (Firing Alert Events)
    const activeAlertsRaw = await this.prisma.alertEvent.findMany({
      where: {
        organizationId,
        type: 'FIRING',
      },
      include: {
        alertRule: {
          select: {
            name: true,
            metric: true,
            api: { select: { name: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 5,
    });

    const activeAlerts: ActiveAlertSummary[] = activeAlertsRaw.map((evt) => ({
      id: evt.id,
      alertRuleId: evt.alertRuleId,
      alertRuleName: evt.alertRule?.name ?? 'Alert Rule',
      apiName: evt.alertRule?.api?.name ?? null,
      metric: evt.alertRule?.metric ?? 'Unknown',
      severity: evt.severity,
      message: evt.message,
      metricValue: evt.metricValue,
      threshold: evt.threshold,
      triggeredAt: evt.createdAt.toISOString(),
    }));

    return {
      organizationId,
      generatedAt: new Date().toISOString(),
      kpis,
      apiHealthTable,
      trends,
      recentIncidents,
      recentSchemaChanges,
      activeAlerts,
    };
  }

  /**
   * Builds deterministic trend points for reliability, latency, and error rate.
   */
  private async generateTrends(
    organizationId: string,
    currentReliability: number,
  ): Promise<DashboardTrends> {
    const now = new Date();
    const twentyFourHoursAgo = new Date(now.getTime() - 24 * 3600 * 1000);

    // Fetch monitor results in the last 24h
    const results = await this.prisma.monitorResult.findMany({
      where: {
        organizationId,
        timestamp: { gte: twentyFourHoursAgo },
      },
      select: {
        timestamp: true,
        latencyMs: true,
        success: true,
      },
      orderBy: { timestamp: 'asc' },
    });

    const bucketCount = 12; // 2-hour buckets across 24 hours
    const bucketIntervalMs = (24 * 3600 * 1000) / bucketCount;

    const reliabilityTrend: ReliabilityTrendPoint[] = [];
    const latencyTrend: LatencyTrendPoint[] = [];
    const errorRateTrend: ErrorRateTrendPoint[] = [];

    for (let i = 0; i < bucketCount; i++) {
      const bucketStart = new Date(twentyFourHoursAgo.getTime() + i * bucketIntervalMs);
      const bucketEnd = new Date(bucketStart.getTime() + bucketIntervalMs);
      const isoTime = bucketStart.toISOString();

      const inBucket = results.filter(
        (r) => r.timestamp >= bucketStart && r.timestamp < bucketEnd,
      );

      if (inBucket.length > 0) {
        const latencies = inBucket
          .map((r) => r.latencyMs)
          .filter((l): l is number => typeof l === 'number' && l >= 0)
          .sort((a, b) => a - b);

        const avgMs =
          latencies.length > 0
            ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)
            : 0;

        const p95Idx = Math.min(
          Math.ceil(latencies.length * 0.95) - 1,
          latencies.length - 1,
        );
        const p95Ms = latencies.length > 0 ? latencies[Math.max(0, p95Idx)] : 0;

        const failures = inBucket.filter((r) => !r.success).length;
        const errPct = parseFloat(((failures / inBucket.length) * 100).toFixed(1));

        // Score approximation from success rate and latency
        const score = Math.max(0, Math.min(100, Math.round(100 - errPct)));

        reliabilityTrend.push({ timestamp: isoTime, score });
        latencyTrend.push({ timestamp: isoTime, p95Ms, avgMs });
        errorRateTrend.push({ timestamp: isoTime, errorRatePct: errPct });
      } else {
        // Fallback smooth trend point matching current state
        reliabilityTrend.push({ timestamp: isoTime, score: currentReliability });
        latencyTrend.push({ timestamp: isoTime, p95Ms: 0, avgMs: 0 });
        errorRateTrend.push({ timestamp: isoTime, errorRatePct: 0 });
      }
    }

    return {
      reliabilityTrend,
      latencyTrend,
      errorRateTrend,
    };
  }

  /**
   * High-performance, organization-scoped Application Health Overview.
   * Evaluates endpoint-level health from actual monitor executions and aggregates
   * service-level health explicitly via HealthEvaluationService.
   */
  async getHealthOverview(
    organizationId: string,
    query?: {
      search?: string;
      environment?: string;
      method?: string;
      status?: string;
      view?: 'endpoints' | 'services';
      sortBy?: 'responseTime' | 'lastChecked' | 'apiName' | 'status';
      sortOrder?: 'asc' | 'desc';
      page?: number;
      limit?: number;
    },
  ): Promise<HealthOverviewResponse> {
    const [apis, monitors, activeIncidentsByApi, totalActiveIncidents] = await Promise.all([
      this.prisma.api.findMany({
        where: { organizationId },
        include: {
          environments: {
            orderBy: { createdAt: 'asc' },
          },
        },
        orderBy: { name: 'asc' },
      }),
      this.prisma.monitor.findMany({
        where: { organizationId },
        include: {
          environment: {
            select: {
              id: true,
              name: true,
              type: true,
              baseUrl: true,
              apiId: true,
            },
          },
        },
        orderBy: [{ name: 'asc' }],
      }),
      this.prisma.incident.groupBy({
        by: ['apiId'],
        where: {
          organizationId,
          status: { in: ['OPEN', 'ACKNOWLEDGED'] },
          apiId: { not: null },
        },
        _count: { _all: true },
      }),
      this.prisma.incident.count({
        where: {
          organizationId,
          status: { in: ['OPEN', 'ACKNOWLEDGED'] },
        },
      }),
    ]);

    const incidentCountByApi = new Map<string, number>();
    for (const row of activeIncidentsByApi) {
      if (row.apiId) {
        incidentCountByApi.set(row.apiId, row._count._all);
      }
    }

    const monitorIds = monitors.map((m) => m.id);
    const apiIds = apis.map((a) => a.id);

    // Batch fetch latest 20 MonitorExecution records per monitor
    const execsByMonitor = new Map<string, HealthCheckRecord[]>();
    if (monitorIds.length > 0) {
      const recentExecs = await this.prisma.$queryRaw<
        Array<{
          id: string;
          monitorId: string;
          status: string;
          statusCode: number | null;
          responseTimeMs: number;
          errorMessage: string | null;
          executedAt: Date;
        }>
      >(Prisma.sql`
        SELECT id, monitor_id AS "monitorId", status, status_code AS "statusCode",
               response_time_ms AS "responseTimeMs", error_message AS "errorMessage",
               executed_at AS "executedAt"
        FROM (
          SELECT id, monitor_id, status, status_code, response_time_ms, error_message, executed_at,
                 ROW_NUMBER() OVER (PARTITION BY monitor_id ORDER BY executed_at DESC) AS rn
          FROM monitor_executions
          WHERE monitor_id IN (${Prisma.join(monitorIds)})
        ) ranked
        WHERE rn <= 20
        ORDER BY executed_at DESC
      `);

      for (const e of recentExecs) {
        const list = execsByMonitor.get(e.monitorId) || [];
        list.push({
          id: e.id,
          timestamp: e.executedAt,
          statusCode: e.statusCode,
          latencyMs: e.responseTimeMs,
          success: e.status === 'SUCCESS',
          timeout: e.status === 'TIMEOUT',
          errorMessage: e.errorMessage,
          schemaValid: !e.errorMessage?.includes('Schema contract violation'),
          hasBreakingSchemaChange: !!e.errorMessage?.includes('Schema contract violation'),
        });
        execsByMonitor.set(e.monitorId, list);
      }
    }

    // Batch fetch latest 20 MonitorResult records per API (fallback for APIs without monitor executions)
    const resultsByApi = new Map<string, HealthCheckRecord[]>();
    if (apiIds.length > 0) {
      const recentResults = await this.prisma.$queryRaw<
        Array<{
          id: string;
          apiId: string;
          statusCode: number | null;
          latencyMs: number;
          success: boolean;
          timeout: boolean;
          errorType: string | null;
          errorMessage: string | null;
          schemaValid: boolean | null;
          timestamp: Date;
        }>
      >(Prisma.sql`
        SELECT id, api_id AS "apiId", status_code AS "statusCode", latency_ms AS "latencyMs",
               success, timeout, error_type AS "errorType", error_message AS "errorMessage",
               schema_valid AS "schemaValid", timestamp
        FROM (
          SELECT id, api_id, status_code, latency_ms, success, timeout, error_type, error_message, schema_valid, timestamp,
                 ROW_NUMBER() OVER (PARTITION BY api_id ORDER BY timestamp DESC) AS rn
          FROM monitor_results
          WHERE api_id IN (${Prisma.join(apiIds)})
        ) ranked
        WHERE rn <= 20
        ORDER BY timestamp DESC
      `);

      for (const r of recentResults) {
        const list = resultsByApi.get(r.apiId) || [];
        list.push({
          id: r.id,
          timestamp: r.timestamp,
          statusCode: r.statusCode,
          latencyMs: r.latencyMs,
          success: r.success,
          timeout: r.timeout,
          errorType: r.errorType,
          errorMessage: r.errorMessage,
          schemaValid: r.schemaValid,
          hasBreakingSchemaChange: r.schemaValid === false,
        });
        resultsByApi.set(r.apiId, list);
      }
    }

    // Group monitors by API and evaluate each endpoint
    const monitorsByApi = new Map<string, typeof monitors>();
    const monitorEvalMap = new Map<string, HealthEvaluationResult>();
    const monitorLatestCheckMap = new Map<string, HealthCheckRecord | null>();
    let healthyEndpoints = 0;
    let degradedEndpoints = 0;
    let downEndpoints = 0;
    let unknownEndpoints = 0;

    for (const mon of monitors) {
      const resolvedApiId = mon.apiId || mon.environment?.apiId;
      if (!resolvedApiId) continue;

      const list = monitorsByApi.get(resolvedApiId) || [];
      list.push(mon);
      monitorsByApi.set(resolvedApiId, list);

      const checks = execsByMonitor.get(mon.id) || [];
      const expectedStatus = this.healthService.extractExpectedStatus(mon.assertions);
      const evalResult = this.healthService.evaluate(
        checks,
        expectedStatus ? { expectedStatus } : undefined,
        { treatEmptyAsUnknown: true },
      );
      monitorEvalMap.set(mon.id, evalResult);
      monitorLatestCheckMap.set(mon.id, checks.length > 0 ? checks[0] : null);

      if (evalResult.currentState === HealthState.HEALTHY) healthyEndpoints++;
      else if (evalResult.currentState === HealthState.DEGRADED) degradedEndpoints++;
      else if (evalResult.currentState === HealthState.DOWN) downEndpoints++;
      else unknownEndpoints++;
    }

    // Evaluate service-level health per API using explicit aggregation rules
    const apiEvalMap = new Map<string, HealthEvaluationResult>();
    let healthyApis = 0;
    let degradedApis = 0;
    let downApis = 0;
    let unknownApis = 0;

    for (const api of apis) {
      const apiMonitors = monitorsByApi.get(api.id) || [];
      let apiEval: HealthEvaluationResult;

      if (apiMonitors.length > 0) {
        const endpointEvals = apiMonitors
          .map((m) => monitorEvalMap.get(m.id))
          .filter((e): e is HealthEvaluationResult => Boolean(e));
        const aggregated = this.healthService.aggregateEndpointHealths(endpointEvals);
        if (aggregated.checksEvaluated > 0) {
          apiEval = aggregated;
        } else {
          const fallbackChecks = resultsByApi.get(api.id) || [];
          apiEval = this.healthService.evaluate(fallbackChecks, undefined, {
            treatEmptyAsUnknown: true,
          });
        }
      } else {
        const fallbackChecks = resultsByApi.get(api.id) || [];
        apiEval = this.healthService.evaluate(fallbackChecks, undefined, {
          treatEmptyAsUnknown: true,
        });
      }

      apiEvalMap.set(api.id, apiEval);
      if (apiEval.currentState === HealthState.HEALTHY) healthyApis++;
      else if (apiEval.currentState === HealthState.DEGRADED) degradedApis++;
      else if (apiEval.currentState === HealthState.DOWN) downApis++;
      else unknownApis++;
    }

    const apiMap = new Map(apis.map((a) => [a.id, a]));
    const envFacetSet = new Set<string>();
    const methodFacetSet = new Set<string>();

    for (const api of apis) {
      for (const env of api.environments) {
        if (env.name) envFacetSet.add(env.name);
      }
    }
    for (const mon of monitors) {
      if (mon.environment?.name) envFacetSet.add(mon.environment.name);
      if (mon.method) methodFacetSet.add(mon.method);
    }

    const view = query?.view === 'services' ? 'services' : 'endpoints';
    const allRows: HealthOverviewRow[] = [];

    if (view === 'services') {
      for (const api of apis) {
        const apiEval = apiEvalMap.get(api.id)!;
        const apiMonitors = monitorsByApi.get(api.id) || [];
        const primaryEnv = api.environments[0] || null;
        const latestApiCheck = (resultsByApi.get(api.id) || [])[0] || null;

        let latestMonCheck: HealthCheckRecord | null = null;
        for (const m of apiMonitors) {
          const c = monitorLatestCheckMap.get(m.id);
          if (
            c &&
            (!latestMonCheck ||
              new Date(c.timestamp).getTime() > new Date(latestMonCheck.timestamp).getTime())
          ) {
            latestMonCheck = c;
          }
        }
        const effectiveLatest = latestMonCheck || latestApiCheck;

        allRows.push({
          id: `api:${api.id}`,
          rowType: 'SERVICE',
          apiId: api.id,
          apiName: api.name,
          service: api.service,
          apiHealth: apiEval.currentState as HealthStatusValue,
          serviceEndpointCount: apiMonitors.length,
          environmentId: primaryEnv?.id ?? null,
          environmentName: primaryEnv?.name ?? null,
          environmentType: primaryEnv?.type ?? null,
          baseUrl: primaryEnv?.baseUrl ? sanitizeUrl(primaryEnv.baseUrl) : null,
          monitorId: null,
          monitorName: null,
          isActive: apiMonitors.some((m) => m.isActive),
          method: apiMonitors.length === 1 ? apiMonitors[0].method : null,
          endpoint:
            apiMonitors.length > 0
              ? `${apiMonitors.length} monitored endpoint${apiMonitors.length === 1 ? '' : 's'}`
              : 'No endpoints configured',
          status: apiEval.currentState as HealthStatusValue,
          statusReason: apiEval.reason,
          responseTimeMs:
            apiEval.checksEvaluated > 0
              ? (effectiveLatest?.latencyMs ?? apiEval.averageLatencyMs ?? null)
              : null,
          lastCheckedAt: effectiveLatest
            ? new Date(effectiveLatest.timestamp).toISOString()
            : null,
          activeIncidents: incidentCountByApi.get(api.id) || 0,
        });
      }
    } else {
      for (const mon of monitors) {
        const resolvedApiId = mon.apiId || mon.environment?.apiId;
        if (!resolvedApiId) continue;
        const parentApi = apiMap.get(resolvedApiId);
        if (!parentApi) continue;

        const apiEval = apiEvalMap.get(resolvedApiId)!;
        const monEval = monitorEvalMap.get(mon.id)!;
        const latestCheck = monitorLatestCheckMap.get(mon.id);
        const siblingCount = (monitorsByApi.get(resolvedApiId) || []).length;

        allRows.push({
          id: mon.id,
          rowType: 'ENDPOINT',
          apiId: parentApi.id,
          apiName: parentApi.name,
          service: parentApi.service,
          apiHealth: apiEval.currentState as HealthStatusValue,
          serviceEndpointCount: siblingCount,
          environmentId: mon.environment?.id ?? mon.environmentId,
          environmentName: mon.environment?.name ?? null,
          environmentType: mon.environment?.type ?? null,
          baseUrl: mon.environment?.baseUrl ? sanitizeUrl(mon.environment.baseUrl) : null,
          monitorId: mon.id,
          monitorName: mon.name,
          isActive: mon.isActive,
          method: mon.method,
          endpoint: mon.url,
          status: monEval.currentState as HealthStatusValue,
          statusReason: monEval.reason,
          responseTimeMs: latestCheck ? latestCheck.latencyMs : null,
          lastCheckedAt: latestCheck ? new Date(latestCheck.timestamp).toISOString() : null,
          activeIncidents: incidentCountByApi.get(parentApi.id) || 0,
        });
      }

      // Include registered API services that have 0 monitors so unmonitored APIs are visible
      for (const api of apis) {
        const apiMonitors = monitorsByApi.get(api.id) || [];
        if (apiMonitors.length > 0) continue;

        const apiEval = apiEvalMap.get(api.id)!;
        const primaryEnv = api.environments[0] || null;
        const latestApiCheck = (resultsByApi.get(api.id) || [])[0] || null;

        allRows.push({
          id: `api:${api.id}`,
          rowType: 'SERVICE_UNMONITORED',
          apiId: api.id,
          apiName: api.name,
          service: api.service,
          apiHealth: apiEval.currentState as HealthStatusValue,
          serviceEndpointCount: 0,
          environmentId: primaryEnv?.id ?? null,
          environmentName: primaryEnv?.name ?? null,
          environmentType: primaryEnv?.type ?? null,
          baseUrl: primaryEnv?.baseUrl ? sanitizeUrl(primaryEnv.baseUrl) : null,
          monitorId: null,
          monitorName: null,
          isActive: false,
          method: null,
          endpoint: null,
          status: apiEval.currentState as HealthStatusValue,
          statusReason: apiEval.reason,
          responseTimeMs: latestApiCheck ? latestApiCheck.latencyMs : null,
          lastCheckedAt: latestApiCheck ? new Date(latestApiCheck.timestamp).toISOString() : null,
          activeIncidents: incidentCountByApi.get(api.id) || 0,
        });
      }
    }

    // Apply filters
    const searchLower = query?.search?.trim().toLowerCase() || '';
    const envFilter = query?.environment?.trim().toLowerCase() || '';
    const methodFilter = query?.method?.trim().toUpperCase() || '';
    const statusFilterSet = new Set(
      (query?.status || '')
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean),
    );

    const filtered = allRows.filter((row) => {
      if (searchLower) {
        const matches =
          row.apiName.toLowerCase().includes(searchLower) ||
          (row.service && row.service.toLowerCase().includes(searchLower)) ||
          (row.monitorName && row.monitorName.toLowerCase().includes(searchLower)) ||
          (row.endpoint && row.endpoint.toLowerCase().includes(searchLower));
        if (!matches) return false;
      }

      if (envFilter && envFilter !== 'all') {
        const matchesEnv =
          (row.environmentName && row.environmentName.toLowerCase() === envFilter) ||
          (row.environmentId && row.environmentId.toLowerCase() === envFilter);
        if (!matchesEnv) return false;
      }

      if (methodFilter && methodFilter !== 'ALL') {
        if ((row.method || '').toUpperCase() !== methodFilter) return false;
      }

      if (statusFilterSet.size > 0 && !statusFilterSet.has('ALL')) {
        if (!statusFilterSet.has(row.status)) return false;
      }

      return true;
    });

    // Apply sorting
    const sortBy = query?.sortBy || 'lastChecked';
    const sortOrder = query?.sortOrder === 'asc' ? 1 : -1;
    const statusWeight: Record<HealthStatusValue, number> = {
      DOWN: 0,
      DEGRADED: 1,
      UNKNOWN: 2,
      HEALTHY: 3,
    };

    filtered.sort((a, b) => {
      if (sortBy === 'responseTime') {
        if (a.responseTimeMs === null && b.responseTimeMs === null) {
          return a.apiName.localeCompare(b.apiName);
        }
        if (a.responseTimeMs === null) return 1;
        if (b.responseTimeMs === null) return -1;
        return (a.responseTimeMs - b.responseTimeMs) * sortOrder;
      }
      if (sortBy === 'lastChecked') {
        const aTime = a.lastCheckedAt ? new Date(a.lastCheckedAt).getTime() : null;
        const bTime = b.lastCheckedAt ? new Date(b.lastCheckedAt).getTime() : null;
        if (aTime === null && bTime === null) {
          return a.apiName.localeCompare(b.apiName);
        }
        if (aTime === null) return 1;
        if (bTime === null) return -1;
        return (aTime - bTime) * sortOrder;
      }
      if (sortBy === 'status') {
        const diff = (statusWeight[a.status] - statusWeight[b.status]) * sortOrder;
        return diff !== 0 ? diff : a.apiName.localeCompare(b.apiName);
      }
      return a.apiName.localeCompare(b.apiName) * sortOrder;
    });

    // Pagination
    const page = Math.max(1, Number(query?.page) || 1);
    const limit = Math.min(200, Math.max(1, Number(query?.limit) || 25));
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * limit;
    const items = filtered.slice(start, start + limit);

    return {
      summary: {
        totalApis: apis.length,
        healthyApis,
        degradedApis,
        downApis,
        unknownApis,
        activeIncidents: totalActiveIncidents,
        totalEndpoints: monitors.length,
        healthyEndpoints,
        degradedEndpoints,
        downEndpoints,
        unknownEndpoints,
      },
      facets: {
        environments: Array.from(envFacetSet).sort((a, b) => a.localeCompare(b)),
        methods: Array.from(methodFacetSet).sort((a, b) => a.localeCompare(b)),
      },
      items,
      pagination: {
        page: safePage,
        limit,
        total,
        totalPages,
      },
    };
  }
}
