import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateApiDto } from './dto/create-api.dto';
import { UpdateApiDto } from './dto/update-api.dto';
import {
  validateAndNormalizeUrl,
  sanitizeUrl,
  maskUrl,
  inferEnvironmentType,
} from '../common/url-utils';
import { HealthEvaluationService } from '../health-evaluation/health-evaluation.service';
import {
  HealthCheckRecord,
  HealthState,
} from '../health-evaluation/interfaces/health-evaluation.interface';
import { ReliabilityScoreService } from '../reliability-score/reliability-score.service';
import { MetricQueryService } from '../dashboards/services/metric-query.service';
import {
  ApiAlertsSection,
  ApiContractSection,
  ApiDetailsResponse,
  ApiEndpointHealthItem,
  ApiEnvironmentComparisonItem,
  ApiHealthStatusValue,
  ApiIncidentsSection,
  ApiMonitoringSection,
  ApiOverviewMetrics,
  ApiPerformanceGraphs,
  ApiResponseTimeStats,
} from './interfaces/api-details.interface';

@Injectable()
export class ApisService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly healthService: HealthEvaluationService,
    private readonly reliabilityService: ReliabilityScoreService,
    @Optional() private readonly metricQueryService?: MetricQueryService,
  ) {}

  /**
   * Helper to format environment for safe exposure (Requirement 3).
   */
  private formatEnvironment(env: any) {
    return {
      ...env,
      baseUrl: sanitizeUrl(env.baseUrl),
      maskedBaseUrl: maskUrl(env.baseUrl),
    };
  }

  /**
   * Helper to format API with safe environment representations.
   */
  private formatApi(api: any) {
    return {
      ...api,
      environments: (api.environments || []).map((e: any) =>
        this.formatEnvironment(e),
      ),
    };
  }

  async create(dto: CreateApiDto, organizationId: string) {
    if (!dto.name || !dto.name.trim()) {
      throw new BadRequestException('API name is required');
    }

    if (dto.projectId) {
      const project = await this.prisma.project.findFirst({
        where: { id: dto.projectId, organizationId },
      });
      if (!project) {
        throw new NotFoundException(`Project with ID ${dto.projectId} not found`);
      }
    }

    // Auto-generate service identifier from name if not provided
    const serviceTag =
      dto.service?.trim() ||
      dto.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');

    // Check for duplicate API name within the organization
    const existing = await this.prisma.api.findFirst({
      where: {
        organizationId,
        name: { equals: dto.name.trim(), mode: 'insensitive' },
      },
    });

    if (existing) {
      throw new ConflictException(
        `An API with the name "${dto.name.trim()}" already exists in this organization`,
      );
    }

    // Parse & validate optional initial environments
    let initialEnvData: any = undefined;
    if (dto.environments && dto.environments.length > 0) {
      initialEnvData = {
        create: dto.environments.map((env) => {
          const validatedUrl = env.baseUrl ? validateAndNormalizeUrl(env.baseUrl) : null;
          return {
            name: env.name.trim(),
            baseUrl: validatedUrl,
            type: env.type || (validatedUrl ? inferEnvironmentType(validatedUrl) : 'DEVELOPMENT'),
            organizationId,
          };
        }),
      };
    }

    const api = await this.prisma.api.create({
      data: {
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        service: serviceTag,
        projectId: dto.projectId || null,
        organizationId,
        ...(initialEnvData ? { environments: initialEnvData } : {}),
      },
      include: {
        project: { select: { id: true, name: true } },
        environments: true,
      },
    });

    return this.formatApi(api);
  }

  async findAll(
    organizationId: string,
    filter?: { projectId?: string; service?: string; search?: string },
  ) {
    const where: any = { organizationId };

    if (filter?.projectId) {
      where.projectId = filter.projectId;
    }
    if (filter?.service) {
      where.service = { contains: filter.service, mode: 'insensitive' };
    }
    if (filter?.search) {
      where.OR = [
        { name: { contains: filter.search, mode: 'insensitive' } },
        { description: { contains: filter.search, mode: 'insensitive' } },
        { service: { contains: filter.search, mode: 'insensitive' } },
      ];
    }

    const apis = await this.prisma.api.findMany({
      where,
      include: {
        project: {
          select: { id: true, name: true },
        },
        environments: {
          include: {
            _count: {
              select: {
                monitors: true,
              },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
        _count: {
          select: {
            environments: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return apis.map((a) => this.formatApi(a));
  }

  async findOne(id: string, organizationId: string) {
    const api = await this.prisma.api.findFirst({
      where: { id, organizationId },
      include: {
        project: {
          select: { id: true, name: true },
        },
        environments: {
          include: {
            monitors: {
              select: {
                id: true,
                name: true,
                url: true,
                method: true,
                isActive: true,
                intervalSeconds: true,
              },
            },
            _count: {
              select: {
                monitors: true,
              },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
        _count: {
          select: {
            environments: true,
          },
        },
      },
    });

    if (!api) {
      throw new NotFoundException(`API with ID ${id} not found in this organization`);
    }

    return this.formatApi(api);
  }

  async update(id: string, dto: UpdateApiDto, organizationId: string) {
    await this.findOne(id, organizationId);

    if (dto.projectId) {
      const project = await this.prisma.project.findFirst({
        where: { id: dto.projectId, organizationId },
      });
      if (!project) {
        throw new NotFoundException(`Project with ID ${dto.projectId} not found`);
      }
    }

    const updated = await this.prisma.api.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description?.trim() || null } : {}),
        ...(dto.service !== undefined ? { service: dto.service.trim() } : {}),
        ...(dto.projectId !== undefined ? { projectId: dto.projectId || null } : {}),
      },
      include: {
        project: { select: { id: true, name: true } },
        environments: true,
      },
    });

    return this.formatApi(updated);
  }

  async delete(id: string, organizationId: string) {
    await this.findOne(id, organizationId);

    await this.prisma.api.delete({
      where: { id },
    });

    return { message: 'API deleted successfully', id };
  }

  /**
   * Infers authentication type from monitor headers and environment variables.
   */
  private inferAuthType(
    headers?: Record<string, any> | null,
    envVars?: Record<string, any> | null,
  ): 'NONE' | 'BEARER' | 'API_KEY' | 'BASIC' | 'CUSTOM' {
    const merged = { ...(envVars || {}), ...(headers || {}) };
    const keys = Object.keys(merged);
    if (keys.length === 0) return 'NONE';

    for (const k of keys) {
      const lower = k.toLowerCase();
      const val = String(merged[k] ?? '');
      if (lower === 'authorization') {
        if (val.toLowerCase().startsWith('bearer ')) return 'BEARER';
        if (val.toLowerCase().startsWith('basic ')) return 'BASIC';
        return 'CUSTOM';
      }
      if (
        lower === 'x-api-key' ||
        lower === 'api-key' ||
        lower === 'apikey'
      ) {
        return 'API_KEY';
      }
    }
    return 'CUSTOM';
  }

  /**
   * Resolves all monitored endpoints for an API with live health & recent executions.
   */
  async getApiEndpoints(
    apiId: string,
    organizationId: string,
    environmentId?: string,
  ): Promise<ApiEndpointHealthItem[]> {
    const apiRecord = await this.prisma.api.findFirst({
      where: { id: apiId, organizationId },
      select: { id: true },
    });
    if (!apiRecord) {
      throw new NotFoundException(
        `API with ID ${apiId} not found in this organization`,
      );
    }

    const monitors = await this.prisma.monitor.findMany({
      where: {
        organizationId,
        OR: [{ apiId }, { environment: { apiId } }],
        ...(environmentId ? { environmentId } : {}),
      },
      include: {
        environment: {
          select: {
            id: true,
            name: true,
            type: true,
            baseUrl: true,
            variables: true,
          },
        },
      },
      orderBy: [{ createdAt: 'asc' }],
    });

    if (monitors.length === 0) {
      return [];
    }

    const monitorIds = monitors.map((m) => m.id);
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

    const execsByMonitor = new Map<string, typeof recentExecs>();
    for (const e of recentExecs) {
      const list = execsByMonitor.get(e.monitorId) || [];
      list.push(e);
      execsByMonitor.set(e.monitorId, list);
    }

    return monitors.map((mon) => {
      const execs = execsByMonitor.get(mon.id) || [];
      const checks: HealthCheckRecord[] = execs.map((e) => ({
        id: e.id,
        timestamp: e.executedAt,
        statusCode: e.statusCode,
        latencyMs: e.responseTimeMs,
        success: e.status === 'SUCCESS',
        timeout: e.status === 'TIMEOUT',
        errorMessage: e.errorMessage,
        schemaValid: !e.errorMessage?.includes('Schema contract violation'),
        hasBreakingSchemaChange: !!e.errorMessage?.includes('Schema contract violation'),
      }));

      const expectedStatus =
        this.healthService.extractExpectedStatus(mon.assertions, 200) ?? 200;
      const evalRes = this.healthService.evaluate(
        checks,
        { expectedStatus },
        { treatEmptyAsUnknown: true },
      );

      const latest = execs[0] || null;
      const baseUrl = sanitizeUrl(mon.environment?.baseUrl) || '';
      const path = mon.url;
      const fullUrl =
        path.startsWith('http://') || path.startsWith('https://')
          ? path
          : baseUrl
            ? `${baseUrl.replace(/\/+$/, '')}${path.startsWith('/') ? path : `/${path}`}`
            : path;

      let nextExecutionAt: string | null = null;
      if (mon.isActive) {
        const anchorMs = latest
          ? new Date(latest.executedAt).getTime()
          : new Date(mon.updatedAt).getTime();
        const intervalMs = Math.max(5000, mon.intervalSeconds * 1000);
        let nextMs = anchorMs + intervalMs;
        const nowMs = Date.now();
        if (nextMs < nowMs) {
          const steps = Math.ceil((nowMs - nextMs) / intervalMs);
          nextMs += steps * intervalMs;
        }
        nextExecutionAt = new Date(nextMs).toISOString();
      }

      return {
        id: mon.id,
        name: mon.name,
        description: mon.description,
        method: mon.method,
        path,
        fullUrl,
        environmentId: mon.environmentId,
        environmentName: mon.environment?.name || 'default',
        environmentType: mon.environment?.type || 'DEVELOPMENT',
        status: evalRes.currentState as ApiHealthStatusValue,
        statusReason: evalRes.reason,
        responseTimeMs: latest ? latest.responseTimeMs : null,
        averageLatencyMs: evalRes.averageLatencyMs,
        availabilityPct: evalRes.availabilityPercentage,
        lastExecutionAt: latest ? new Date(latest.executedAt).toISOString() : null,
        lastStatusCode: latest ? latest.statusCode : null,
        errorMessage: latest?.errorMessage || null,
        isActive: mon.isActive,
        intervalSeconds: mon.intervalSeconds,
        timeoutMs: mon.timeoutMs,
        expectedStatus,
        authType: this.inferAuthType(
          mon.headers as Record<string, any>,
          mon.environment?.variables as Record<string, any>,
        ),
        headers: (mon.headers as Record<string, any>) || {},
        body: mon.body || null,
        nextExecutionAt,
        recentExecutions: execs.slice(0, 15).map((e) => ({
          id: e.id,
          status: e.status,
          statusCode: e.statusCode,
          responseTimeMs: e.responseTimeMs,
          errorMessage: e.errorMessage,
          executedAt: new Date(e.executedAt).toISOString(),
        })),
      };
    });
  }

  /**
   * Queries API-specific historical metrics using MetricQueryService for supported time ranges.
   */
  async getApiMetrics(
    apiId: string,
    organizationId: string,
    params?: { range?: string; environmentId?: string; monitorId?: string },
  ) {
    const apiRecord = await this.prisma.api.findFirst({
      where: { id: apiId, organizationId },
      select: { id: true, name: true },
    });
    if (!apiRecord) {
      throw new NotFoundException(
        `API with ID ${apiId} not found in this organization`,
      );
    }

    const range = params?.range || '24h';
    const rangeHoursMap: Record<string, number> = {
      '1h': 1,
      '6h': 6,
      '24h': 24,
      '7d': 24 * 7,
      '30d': 24 * 30,
    };
    const hours = rangeHoursMap[range] ?? 24;
    const to = new Date();
    const from = new Date(to.getTime() - hours * 3600 * 1000);

    const queryService =
      this.metricQueryService || new MetricQueryService(this.prisma);

    const baseOpts = {
      organizationId,
      apiId,
      environmentId: params?.environmentId || undefined,
      monitorId: params?.monitorId || undefined,
      from,
      to,
      groupBy: 'time',
    };

    const [
      requestCount,
      successRate,
      errorRate,
      averageLatency,
      p50Latency,
      p95Latency,
      p99Latency,
    ] = await Promise.all([
      queryService.query({ ...baseOpts, metric: 'request_count' }),
      queryService.query({ ...baseOpts, metric: 'success_rate' }),
      queryService.query({ ...baseOpts, metric: 'error_rate' }),
      queryService.query({ ...baseOpts, metric: 'average_latency' }),
      queryService.query({ ...baseOpts, metric: 'p50_latency' }),
      queryService.query({ ...baseOpts, metric: 'p95_latency' }),
      queryService.query({ ...baseOpts, metric: 'p99_latency' }),
    ]);

    return {
      apiId: apiRecord.id,
      apiName: apiRecord.name,
      range,
      timeRange: {
        from: from.toISOString(),
        to: to.toISOString(),
      },
      environmentId: params?.environmentId || null,
      monitorId: params?.monitorId || null,
      metrics: {
        requestCount,
        successRate,
        errorRate,
        averageLatency,
        p50Latency,
        p95Latency,
        p99Latency,
      },
    };
  }

  /**
   * Retrieves incidents, alert rules, firing alert instances, and alert events for an API.
   */
  async getApiIncidents(
    apiId: string,
    organizationId: string,
    environmentId?: string,
  ) {
    const apiRecord = await this.prisma.api.findFirst({
      where: { id: apiId, organizationId },
      select: { id: true, name: true },
    });
    if (!apiRecord) {
      throw new NotFoundException(
        `API with ID ${apiId} not found in this organization`,
      );
    }

    const [incidents, alertRules] = await Promise.all([
      this.prisma.incident.findMany({
        where: {
          apiId,
          organizationId,
          ...(environmentId ? { environmentId } : {}),
        },
        include: {
          environment: { select: { id: true, name: true } },
          _count: { select: { alerts: true, events: true } },
        },
        orderBy: { startedAt: 'desc' },
        take: 50,
      }),
      this.prisma.alertRule.findMany({
        where: {
          apiId,
          organizationId,
          ...(environmentId ? { environmentId } : {}),
        },
        include: {
          environment: { select: { id: true, name: true } },
          instances: {
            orderBy: { lastEvaluatedAt: 'desc' },
            take: 10,
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const ruleIds = alertRules.map((r) => r.id);
    const alertEvents =
      ruleIds.length > 0
        ? await this.prisma.alertEvent.findMany({
            where: { organizationId, alertRuleId: { in: ruleIds } },
            include: { alertRule: { select: { name: true, metric: true } } },
            orderBy: { createdAt: 'desc' },
            take: 30,
          })
        : [];

    return {
      apiId: apiRecord.id,
      incidents,
      alertRules,
      alertEvents,
    };
  }

  /**
   * Phase 11 + Application Health Dashboard: Comprehensive API Details endpoint aggregation.
   * Compiles Overview, Performance, Monitoring, Endpoints, Contract, Incidents, Alerts,
   * and Environment Comparison for a specific API strictly scoped to organizationId.
   */
  async getApiDetails(
    apiId: string,
    organizationId: string,
    environmentId?: string,
  ): Promise<ApiDetailsResponse> {
    const api = await this.prisma.api.findFirst({
      where: { id: apiId, organizationId },
      include: {
        project: { select: { id: true, name: true } },
        environments: {
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!api) {
      throw new NotFoundException(`API with ID ${apiId} not found in this organization`);
    }

    const activeEnv = environmentId
      ? api.environments.find((e) => e.id === environmentId) || null
      : api.environments[0] || null;

    // 1. Overview Health & Reliability (scoped to environmentId if provided)
    const healthEval = environmentId
      ? await this.healthService.evaluateEnvironment(environmentId, organizationId)
      : await this.healthService.evaluateApi(apiId, organizationId);

    let reliabilityScoreVal = 100;
    let reliabilityGrade = 'EXCELLENT';
    try {
      const breakdown = await this.reliabilityService.calculateForApi(
        apiId,
        organizationId,
        {
          ...(environmentId ? { environmentId } : {}),
          limit: 50,
          persist: false,
        },
      );
      reliabilityScoreVal = breakdown.overallScore;
      reliabilityGrade = breakdown.grade;
    } catch {
      reliabilityScoreVal = 100;
      reliabilityGrade = 'EXCELLENT';
    }

    // 2. Monitoring Results (last 100 checks, scoped if environmentId provided)
    const recentResults = await this.prisma.monitorResult.findMany({
      where: {
        apiId,
        organizationId,
        ...(environmentId ? { environmentId } : {}),
      },
      orderBy: { timestamp: 'desc' },
      take: 100,
    });

    const envMap = new Map<string, string>();
    for (const env of api.environments) {
      envMap.set(env.id, env.name);
    }

    let avgLatency = 0;
    let p50Latency = 0;
    let p95Latency = 0;
    let p99Latency = 0;
    let errorRate = 0;

    const latencies = recentResults
      .map((r) => r.latencyMs)
      .filter((l): l is number => typeof l === 'number' && l >= 0)
      .sort((a, b) => a - b);

    if (latencies.length > 0) {
      avgLatency = Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length);
      const p50Idx = Math.min(Math.ceil(latencies.length * 0.5) - 1, latencies.length - 1);
      const p95Idx = Math.min(Math.ceil(latencies.length * 0.95) - 1, latencies.length - 1);
      const p99Idx = Math.min(Math.ceil(latencies.length * 0.99) - 1, latencies.length - 1);
      p50Latency = latencies[Math.max(0, p50Idx)];
      p95Latency = latencies[Math.max(0, p95Idx)];
      p99Latency = latencies[Math.max(0, p99Idx)];
    }

    if (recentResults.length > 0) {
      const failures = recentResults.filter((r) => !r.success || r.timeout).length;
      errorRate = parseFloat(((failures / recentResults.length) * 100).toFixed(1));
    }

    const requestSuccessRatePct =
      recentResults.length > 0
        ? parseFloat((100 - errorRate).toFixed(1))
        : healthEval.checksEvaluated > 0
          ? healthEval.availabilityPercentage
          : 0;

    const endpoints = await this.getApiEndpoints(apiId, organizationId, environmentId);
    const activeMonitorsCount = endpoints.filter((e) => e.isActive).length;
    const minIntervalSeconds =
      endpoints.length > 0
        ? Math.min(...endpoints.map((e) => e.intervalSeconds))
        : null;
    const maxTimeoutMs =
      endpoints.length > 0
        ? Math.max(...endpoints.map((e) => e.timeoutMs))
        : null;
    const authTypes = Array.from(new Set(endpoints.map((e) => e.authType)));

    const overview: ApiOverviewMetrics = {
      health: healthEval.currentState as ApiHealthStatusValue,
      healthReason: healthEval.reason,
      reliabilityScore: reliabilityScoreVal,
      reliabilityGrade,
      availabilityPct: healthEval.availabilityPercentage,
      requestSuccessRatePct,
      errorRatePct: errorRate,
      averageLatencyMs: avgLatency || healthEval.averageLatencyMs,
      p50LatencyMs: p50Latency,
      p95LatencyMs: p95Latency,
      p99LatencyMs: p99Latency,
      totalChecks: Math.max(recentResults.length, healthEval.checksEvaluated),
      consecutiveFailures: healthEval.consecutiveFailures,
      lastSuccessfulCheck: healthEval.lastSuccessfulCheck
        ? new Date(healthEval.lastSuccessfulCheck).toISOString()
        : null,
      lastFailedCheck: healthEval.lastFailedCheck
        ? new Date(healthEval.lastFailedCheck).toISOString()
        : null,
      baseUrl: activeEnv?.baseUrl ? sanitizeUrl(activeEnv.baseUrl) : null,
      currentEnvironment: activeEnv
        ? {
            id: activeEnv.id,
            name: activeEnv.name,
            type: activeEnv.type,
            baseUrl: sanitizeUrl(activeEnv.baseUrl),
          }
        : null,
      monitoringConfig: {
        totalMonitors: endpoints.length,
        activeMonitors: activeMonitorsCount,
        minIntervalSeconds,
        maxTimeoutMs,
        authTypes,
      },
    };

    // 3. Performance Graphs (24h time buckets)
    const performance = this.generateApiPerformanceGraphs(recentResults);

    // 4. Monitoring Telemetry & Response Time Stats
    const recentChecks = recentResults.slice(0, 30).map((r) => ({
      id: r.id,
      timestamp: r.timestamp.toISOString(),
      statusCode: r.statusCode,
      latencyMs: r.latencyMs,
      success: r.success,
      timeout: r.timeout,
      errorType: r.errorType,
      errorMessage: r.errorMessage,
      environmentId: r.environmentId,
      environmentName: r.environmentId ? envMap.get(r.environmentId) || null : null,
    }));

    const failures = recentResults
      .filter((r) => !r.success || r.timeout || (r.statusCode && r.statusCode >= 400))
      .slice(0, 20)
      .map((r) => ({
        id: r.id,
        timestamp: r.timestamp.toISOString(),
        statusCode: r.statusCode,
        latencyMs: r.latencyMs,
        success: r.success,
        timeout: r.timeout,
        errorType: r.errorType,
        errorMessage: r.errorMessage,
        environmentId: r.environmentId,
        environmentName: r.environmentId ? envMap.get(r.environmentId) || null : null,
      }));

    const responseTimes: ApiResponseTimeStats = {
      minMs: latencies.length > 0 ? latencies[0] : 0,
      maxMs: latencies.length > 0 ? latencies[latencies.length - 1] : 0,
      avgMs: avgLatency,
      p50Ms: latencies.length > 0 ? latencies[Math.floor(latencies.length * 0.5)] : 0,
      p90Ms: latencies.length > 0 ? latencies[Math.floor(latencies.length * 0.9)] : 0,
      p95Ms: p95Latency,
      p99Ms: latencies.length > 0 ? latencies[Math.floor(latencies.length * 0.99)] : 0,
    };

    const monitoring: ApiMonitoringSection = {
      recentChecks,
      failures,
      responseTimes,
      totalChecksEvaluated: recentResults.length,
    };

    // 5. Contract (Schema Monitoring)
    const schemasRaw = await this.prisma.apiSchema.findMany({
      where: { apiId, organizationId },
      include: {
        versions: {
          orderBy: { versionNumber: 'desc' },
          take: 10,
        },
        changes: {
          orderBy: { detectedAt: 'desc' },
          take: 20,
        },
      },
    });

    let totalChanges = 0;
    let breakingChangesCount = 0;

    const schemas = schemasRaw.map((s) => {
      totalChanges += s.changes.length;
      breakingChangesCount += s.changes.filter((c) => c.isBreaking).length;
      const baselineVersion = s.versions.find((v) => v.isBaseline) || s.versions[0];

      return {
        id: s.id,
        endpoint: s.endpoint,
        method: s.method,
        activeBaselineVersionId: s.activeBaselineVersionId,
        createdAt: s.createdAt.toISOString(),
        currentSchema: baselineVersion?.normalizedSchema || null,
        versions: s.versions.map((v) => ({
          id: v.id,
          versionNumber: v.versionNumber,
          isBaseline: v.isBaseline,
          checksum: v.checksum,
          createdAt: v.createdAt.toISOString(),
        })),
        changes: s.changes.map((c) => ({
          id: c.id,
          fieldPath: c.fieldPath,
          changeType: c.changeType,
          severity: c.severity,
          description: c.description,
          isBreaking: c.isBreaking,
          detectedAt: c.detectedAt.toISOString(),
          isAcknowledged: c.isAcknowledged,
        })),
      };
    });

    const contract: ApiContractSection = {
      schemas,
      totalChanges,
      breakingChangesCount,
    };

    // 6. Incidents
    const activeIncidentsRaw = await this.prisma.incident.findMany({
      where: {
        apiId,
        organizationId,
        status: { in: ['OPEN', 'ACKNOWLEDGED'] },
      },
      include: { environment: { select: { name: true } } },
      orderBy: { startedAt: 'desc' },
    });

    const historicalIncidentsRaw = await this.prisma.incident.findMany({
      where: {
        apiId,
        organizationId,
        status: 'RESOLVED',
      },
      include: { environment: { select: { name: true } } },
      orderBy: { startedAt: 'desc' },
      take: 10,
    });

    const incidents: ApiIncidentsSection = {
      activeIncidents: activeIncidentsRaw.map((inc) => ({
        id: inc.id,
        title: inc.title,
        severity: inc.severity,
        status: inc.status,
        reason: inc.reason,
        startedAt: inc.startedAt.toISOString(),
        environmentName: inc.environment?.name ?? 'production',
      })),
      historicalIncidents: historicalIncidentsRaw.map((inc) => ({
        id: inc.id,
        title: inc.title,
        severity: inc.severity,
        status: inc.status,
        reason: inc.reason,
        startedAt: inc.startedAt.toISOString(),
        resolvedAt: inc.resolvedAt ? inc.resolvedAt.toISOString() : null,
        durationSeconds: inc.durationSeconds,
        environmentName: inc.environment?.name ?? 'production',
      })),
    };

    // 7. Alerts
    const alertsRaw = await this.prisma.alertRule.findMany({
      where: { apiId, organizationId },
      include: {
        environment: { select: { name: true } },
        instances: {
          where: { status: { in: ['FIRING', 'PENDING'] } },
          orderBy: { lastEvaluatedAt: 'desc' },
          take: 10,
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const alertRuleIds = alertsRaw.map((a) => a.id);
    const alertEventsRaw =
      alertRuleIds.length > 0
        ? await this.prisma.alertEvent.findMany({
            where: { organizationId, alertRuleId: { in: alertRuleIds } },
            include: { alertRule: { select: { name: true } } },
            orderBy: { createdAt: 'desc' },
            take: 25,
          })
        : [];

    const alerts: ApiAlertsSection = {
      configuredAlerts: alertsRaw.map((a) => ({
        id: a.id,
        name: a.name,
        metric: a.metric,
        operator: a.operator,
        threshold: a.threshold,
        duration: a.duration,
        severity: a.severity,
        enabled: a.enabled,
        notificationChannels: a.notificationChannels,
        cooldownSeconds: a.cooldownSeconds,
        environmentName: a.environment?.name ?? null,
      })),
      recentEvents: alertEventsRaw.map((evt) => ({
        id: evt.id,
        alertRuleId: evt.alertRuleId,
        alertRuleName: evt.alertRule?.name ?? 'Alert Rule',
        type: evt.type,
        severity: evt.severity,
        message: evt.message,
        metricValue: evt.metricValue,
        threshold: evt.threshold,
        createdAt: evt.createdAt.toISOString(),
      })),
      firingInstances: alertsRaw.flatMap((a) =>
        (a.instances || []).map((inst) => ({
          id: inst.id,
          alertRuleId: a.id,
          alertRuleName: a.name,
          status: inst.status,
          severity: a.severity,
          currentValue: inst.currentValue,
          threshold: inst.threshold,
          startedAt: inst.startedAt ? inst.startedAt.toISOString() : null,
          lastEvaluatedAt: inst.lastEvaluatedAt.toISOString(),
        })),
      ),
    };

    // 8. Environments & Environment Comparison
    const environmentsComparison: ApiEnvironmentComparisonItem[] = [];

    for (const env of api.environments) {
      const envHealth = await this.healthService.evaluateEnvironment(env.id, organizationId);

      const envResults = recentResults.filter((r) => r.environmentId === env.id);

      const envLatencies = envResults
        .map((r) => r.latencyMs)
        .filter((l): l is number => typeof l === 'number' && l >= 0)
        .sort((a, b) => a - b);

      const envAvgLatency =
        envLatencies.length > 0
          ? Math.round(envLatencies.reduce((a, b) => a + b, 0) / envLatencies.length)
          : 0;

      const envP95Idx = Math.min(
        Math.ceil(envLatencies.length * 0.95) - 1,
        envLatencies.length - 1,
      );
      const envP95 = envLatencies.length > 0 ? envLatencies[Math.max(0, envP95Idx)] : 0;

      const envFailures = envResults.filter((r) => !r.success || r.timeout).length;
      const envErrorRate =
        envResults.length > 0
          ? parseFloat(((envFailures / envResults.length) * 100).toFixed(1))
          : 0;

      let envReliability = 100;
      try {
        const envScore = await this.reliabilityService.calculateForApi(
          apiId,
          organizationId,
          { environmentId: env.id, limit: 30, persist: false },
        );
        envReliability = envScore.overallScore;
      } catch {
        envReliability = Math.max(0, Math.round(100 - envErrorRate));
      }

      environmentsComparison.push({
        environmentId: env.id,
        environmentName: env.name,
        environmentType: env.type,
        baseUrl: sanitizeUrl(env.baseUrl),
        maskedBaseUrl: maskUrl(env.baseUrl),
        availability: envHealth.availabilityPercentage,
        latency: envAvgLatency,
        p95: envP95,
        errors: envErrorRate,
        reliability: envReliability,
        health: envHealth.currentState as ApiHealthStatusValue,
        consecutiveFailures: envHealth.consecutiveFailures,
      });
    }

    return {
      api: {
        id: api.id,
        name: api.name,
        service: api.service,
        description: api.description,
        organizationId: api.organizationId,
        projectId: api.projectId,
        projectName: api.project?.name ?? null,
        createdAt: api.createdAt.toISOString(),
        updatedAt: api.updatedAt.toISOString(),
      },
      overview,
      performance,
      monitoring,
      contract,
      incidents,
      alerts,
      environments: environmentsComparison,
      endpoints,
    };
  }

  /**
   * Helper to compute performance trend buckets from recent monitor results.
   */
  private generateApiPerformanceGraphs(results: any[]): ApiPerformanceGraphs {
    const bucketCount = 12;
    const now = new Date();
    const twentyFourHoursAgo = new Date(now.getTime() - 24 * 3600 * 1000);
    const bucketIntervalMs = (24 * 3600 * 1000) / bucketCount;

    const latencyGraph: any[] = [];
    const errorGraph: any[] = [];
    const availabilityGraph: any[] = [];

    for (let i = 0; i < bucketCount; i++) {
      const bucketStart = new Date(twentyFourHoursAgo.getTime() + i * bucketIntervalMs);
      const bucketEnd = new Date(bucketStart.getTime() + bucketIntervalMs);
      const isoTime = bucketStart.toISOString();

      const inBucket = results.filter(
        (r) => r.timestamp >= bucketStart && r.timestamp < bucketEnd,
      );

      if (inBucket.length > 0) {
        const lats = inBucket
          .map((r) => r.latencyMs)
          .filter((l): l is number => typeof l === 'number' && l >= 0)
          .sort((a, b) => a - b);

        const avgMs =
          lats.length > 0 ? Math.round(lats.reduce((a, b) => a + b, 0) / lats.length) : 0;
        const maxMs = lats.length > 0 ? lats[lats.length - 1] : 0;
        const p95Idx = Math.min(Math.ceil(lats.length * 0.95) - 1, lats.length - 1);
        const p95Ms = lats.length > 0 ? lats[Math.max(0, p95Idx)] : 0;

        const fails = inBucket.filter((r) => !r.success || r.timeout).length;
        const errPct = parseFloat(((fails / inBucket.length) * 100).toFixed(1));
        const availPct = parseFloat((((inBucket.length - fails) / inBucket.length) * 100).toFixed(1));

        latencyGraph.push({ timestamp: isoTime, p95Ms, avgMs, maxMs });
        errorGraph.push({ timestamp: isoTime, errorRatePct: errPct, failureCount: fails, totalChecks: inBucket.length });
        availabilityGraph.push({ timestamp: isoTime, availabilityPct: availPct });
      } else {
        latencyGraph.push({ timestamp: isoTime, p95Ms: 0, avgMs: 0, maxMs: 0 });
        errorGraph.push({ timestamp: isoTime, errorRatePct: 0, failureCount: 0, totalChecks: 0 });
        availabilityGraph.push({ timestamp: isoTime, availabilityPct: 100 });
      }
    }

    return {
      latencyGraph,
      errorGraph,
      availabilityGraph,
    };
  }
}
