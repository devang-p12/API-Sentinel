export interface CustomerDashboardKpis {
  totalApis: number;
  healthy: number;
  degraded: number;
  down: number;
  unknown: number;
  activeIncidents: number;
  averageReliability: number;
}

export type HealthStatusValue = 'HEALTHY' | 'DEGRADED' | 'DOWN' | 'UNKNOWN';

export interface ApiHealthTableRow {
  apiId: string;
  apiName: string;
  service?: string | null;
  environmentId?: string | null;
  environmentName?: string | null;
  health: HealthStatusValue;
  healthReason?: string;
  reliability: number;
  availability: number;
  p95LatencyMs: number;
  errorRate: number;
  consecutiveFailures: number;
  lastCheckedAt: string | null;
}

export interface HealthOverviewRow {
  id: string;
  rowType: 'ENDPOINT' | 'SERVICE' | 'SERVICE_UNMONITORED';
  apiId: string;
  apiName: string;
  service: string | null;
  apiHealth: HealthStatusValue;
  serviceEndpointCount: number;
  environmentId: string | null;
  environmentName: string | null;
  environmentType: string | null;
  baseUrl: string | null;
  monitorId: string | null;
  monitorName: string | null;
  isActive: boolean;
  method: string | null;
  endpoint: string | null;
  status: HealthStatusValue;
  statusReason: string;
  responseTimeMs: number | null;
  lastCheckedAt: string | null;
  activeIncidents: number;
}

export interface HealthOverviewResponse {
  summary: {
    totalApis: number;
    healthyApis: number;
    degradedApis: number;
    downApis: number;
    unknownApis: number;
    activeIncidents: number;
    totalEndpoints: number;
    healthyEndpoints: number;
    degradedEndpoints: number;
    downEndpoints: number;
    unknownEndpoints: number;
  };
  facets: {
    environments: string[];
    methods: string[];
  };
  items: HealthOverviewRow[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface ReliabilityTrendPoint {
  timestamp: string;
  score: number;
}

export interface LatencyTrendPoint {
  timestamp: string;
  p95Ms: number;
  avgMs: number;
}

export interface ErrorRateTrendPoint {
  timestamp: string;
  errorRatePct: number;
}

export interface DashboardTrends {
  reliabilityTrend: ReliabilityTrendPoint[];
  latencyTrend: LatencyTrendPoint[];
  errorRateTrend: ErrorRateTrendPoint[];
}

export interface RecentIncidentSummary {
  id: string;
  apiName?: string | null;
  environmentName?: string | null;
  severity: string;
  status: string;
  reason: string;
  startedAt: string;
  resolvedAt?: string | null;
  durationSeconds?: number | null;
}

export interface RecentSchemaChangeSummary {
  id: string;
  apiName?: string | null;
  endpoint?: string | null;
  changeType: string;
  severity: string;
  fieldPath: string;
  description: string;
  detectedAt: string;
}

export interface ActiveAlertSummary {
  id: string;
  alertRuleId: string;
  alertRuleName: string;
  apiName?: string | null;
  metric: string;
  severity: string;
  message: string;
  metricValue?: number | null;
  threshold?: number | null;
  triggeredAt: string;
}

export interface CustomerDashboardSummary {
  organizationId: string;
  generatedAt: string;
  kpis: CustomerDashboardKpis;
  apiHealthTable: ApiHealthTableRow[];
  trends: DashboardTrends;
  recentIncidents: RecentIncidentSummary[];
  recentSchemaChanges: RecentSchemaChangeSummary[];
  activeAlerts: ActiveAlertSummary[];
}
