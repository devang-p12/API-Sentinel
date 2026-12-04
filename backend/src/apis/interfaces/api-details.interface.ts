export type ApiHealthStatusValue = 'HEALTHY' | 'DEGRADED' | 'DOWN' | 'UNKNOWN';

export interface ApiOverviewMetrics {
  health: ApiHealthStatusValue;
  healthReason: string;
  reliabilityScore: number;
  reliabilityGrade: string;
  availabilityPct: number;
  requestSuccessRatePct?: number;
  errorRatePct: number;
  averageLatencyMs: number;
  p50LatencyMs?: number;
  p95LatencyMs: number;
  p99LatencyMs?: number;
  totalChecks?: number;
  consecutiveFailures: number;
  lastSuccessfulCheck: string | null;
  lastFailedCheck: string | null;
  baseUrl?: string | null;
  currentEnvironment?: {
    id: string;
    name: string;
    type: string;
    baseUrl: string | null;
  } | null;
  monitoringConfig?: {
    totalMonitors: number;
    activeMonitors: number;
    minIntervalSeconds: number | null;
    maxTimeoutMs: number | null;
    authTypes: string[];
  };
}

export interface ApiPerformanceGraphs {
  latencyGraph: Array<{
    timestamp: string;
    p95Ms: number;
    avgMs: number;
    maxMs: number;
  }>;
  errorGraph: Array<{
    timestamp: string;
    errorRatePct: number;
    failureCount: number;
    totalChecks: number;
  }>;
  availabilityGraph: Array<{
    timestamp: string;
    availabilityPct: number;
  }>;
}

export interface ApiRecentCheckItem {
  id: string;
  timestamp: string;
  statusCode: number | null;
  latencyMs: number;
  success: boolean;
  timeout: boolean;
  errorType: string | null;
  errorMessage: string | null;
  environmentId: string | null;
  environmentName: string | null;
}

export interface ApiResponseTimeStats {
  minMs: number;
  maxMs: number;
  avgMs: number;
  p50Ms: number;
  p90Ms: number;
  p95Ms: number;
  p99Ms: number;
}

export interface ApiMonitoringSection {
  recentChecks: ApiRecentCheckItem[];
  failures: ApiRecentCheckItem[];
  responseTimes: ApiResponseTimeStats;
  totalChecksEvaluated: number;
}

export interface ApiContractSection {
  schemas: Array<{
    id: string;
    endpoint: string;
    method: string;
    activeBaselineVersionId: string | null;
    createdAt: string;
    currentSchema: any | null;
    versions: Array<{
      id: string;
      versionNumber: number;
      isBaseline: boolean;
      checksum: string | null;
      createdAt: string;
    }>;
    changes: Array<{
      id: string;
      fieldPath: string;
      changeType: string;
      severity: string;
      description: string;
      isBreaking: boolean;
      detectedAt: string;
      isAcknowledged: boolean;
    }>;
  }>;
  totalChanges: number;
  breakingChangesCount: number;
}

export interface ApiIncidentsSection {
  activeIncidents: Array<{
    id: string;
    title: string;
    severity: string;
    status: string;
    reason: string | null;
    startedAt: string;
    environmentName: string | null;
  }>;
  historicalIncidents: Array<{
    id: string;
    title: string;
    severity: string;
    status: string;
    reason: string | null;
    startedAt: string;
    resolvedAt: string | null;
    durationSeconds: number | null;
    environmentName: string | null;
  }>;
}

export interface ApiAlertsSection {
  configuredAlerts: Array<{
    id: string;
    name: string;
    metric: string;
    operator: string | null;
    threshold: number;
    duration: number;
    severity: string;
    enabled: boolean;
    notificationChannels: any;
    cooldownSeconds: number;
    environmentName: string | null;
  }>;
  recentEvents?: Array<{
    id: string;
    alertRuleId: string;
    alertRuleName: string;
    type: string;
    severity: string;
    message: string;
    metricValue: number | null;
    threshold: number | null;
    createdAt: string;
  }>;
  firingInstances?: Array<{
    id: string;
    alertRuleId: string;
    alertRuleName: string;
    status: string;
    severity: string;
    currentValue: number | null;
    threshold: number;
    startedAt: string | null;
    lastEvaluatedAt: string;
  }>;
}

export interface ApiEndpointHealthItem {
  id: string;
  name: string;
  description: string | null;
  method: string;
  path: string;
  fullUrl: string;
  environmentId: string;
  environmentName: string;
  environmentType: string;
  status: ApiHealthStatusValue;
  statusReason: string;
  responseTimeMs: number | null;
  averageLatencyMs: number;
  availabilityPct: number;
  lastExecutionAt: string | null;
  lastStatusCode: number | null;
  errorMessage: string | null;
  isActive: boolean;
  intervalSeconds: number;
  timeoutMs: number;
  expectedStatus: number;
  authType: 'NONE' | 'BEARER' | 'API_KEY' | 'BASIC' | 'CUSTOM';
  headers: Record<string, any>;
  body: string | null;
  nextExecutionAt: string | null;
  recentExecutions: Array<{
    id: string;
    status: string;
    statusCode: number | null;
    responseTimeMs: number;
    errorMessage: string | null;
    executedAt: string;
  }>;
}

export interface ApiEnvironmentComparisonItem {
  environmentId: string;
  environmentName: string;
  environmentType: string;
  baseUrl: string | null;
  maskedBaseUrl: string | null;
  availability: number;
  latency: number;
  p95: number;
  errors: number;
  reliability: number;
  health: ApiHealthStatusValue;
  consecutiveFailures: number;
}

export interface ApiDetailsResponse {
  api: {
    id: string;
    name: string;
    service: string | null;
    description: string | null;
    organizationId: string;
    projectId: string | null;
    projectName: string | null;
    createdAt: string;
    updatedAt: string;
  };
  overview: ApiOverviewMetrics;
  performance: ApiPerformanceGraphs;
  monitoring: ApiMonitoringSection;
  contract: ApiContractSection;
  incidents: ApiIncidentsSection;
  alerts: ApiAlertsSection;
  environments: ApiEnvironmentComparisonItem[];
  endpoints?: ApiEndpointHealthItem[];
}
