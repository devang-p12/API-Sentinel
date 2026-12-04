import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateDashboardDto } from './dto/create-dashboard.dto';
import { UpdateDashboardDto } from './dto/update-dashboard.dto';
import { CreateWidgetDto } from './dto/create-widget.dto';
import { UpdateWidgetDto } from './dto/update-widget.dto';
import { WidgetLayoutItemDto } from './dto/update-layout.dto';
import { PreviewQueryDto } from './dto/preview-query.dto';
import { MetricQueryService } from './services/metric-query.service';
import { getMetricCatalog, getMetricDefinition } from './metric-registry';

@Injectable()
export class DashboardsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly metricQueryService: MetricQueryService,
  ) {}

  getCatalog() {
    return getMetricCatalog();
  }

  async create(dto: CreateDashboardDto, organizationId?: string) {
    if (!dto.name || !dto.name.trim()) {
      throw new BadRequestException('Dashboard name is required');
    }

    let projectId = dto.projectId;
    let project: any;
    if (!projectId) {
      project = await this.prisma.project.findFirst({
        where: organizationId ? { organizationId } : undefined,
      });
      if (!project) {
        throw new NotFoundException('No active project found to associate with the dashboard');
      }
      projectId = project.id;
    } else {
      project = await this.prisma.project.findFirst({
        where: {
          id: projectId,
          ...(organizationId ? { organizationId } : {}),
        },
      });
      if (!project) {
        throw new NotFoundException(`Project with ID ${projectId} not found`);
      }
    }

    return this.prisma.dashboard.create({
      data: {
        name: dto.name.trim(),
        description: dto.description?.trim(),
        projectId,
        organizationId: project.organizationId,
        layout: [],
      },
      include: {
        widgets: true,
        project: true,
      },
    });
  }

  async findAll(projectId?: string, organizationId?: string) {
    return this.prisma.dashboard.findMany({
      where: {
        ...(projectId ? { projectId } : {}),
        ...(organizationId ? { organizationId } : {}),
      },
      include: {
        project: {
          select: { id: true, name: true },
        },
        widgets: {
          select: { id: true, title: true, metric: true, visualizationType: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string, organizationId?: string) {
    const dashboard = await this.prisma.dashboard.findFirst({
      where: {
        id,
        ...(organizationId ? { organizationId } : {}),
      },
      include: {
        project: true,
        widgets: {
          orderBy: [{ y: 'asc' }, { x: 'asc' }],
        },
      },
    });

    if (!dashboard) {
      throw new NotFoundException(`Dashboard with ID ${id} not found`);
    }

    return dashboard;
  }

  async update(id: string, dto: UpdateDashboardDto, organizationId?: string) {
    await this.findOne(id, organizationId);

    return this.prisma.dashboard.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description?.trim() } : {}),
        ...(dto.layout !== undefined ? { layout: dto.layout } : {}),
      },
      include: {
        widgets: {
          orderBy: [{ y: 'asc' }, { x: 'asc' }],
        },
        project: true,
      },
    });
  }

  async delete(id: string, organizationId?: string) {
    await this.findOne(id, organizationId);
    return this.prisma.dashboard.delete({
      where: { id },
    });
  }

  // -------------------------------------------------------------
  // WIDGET OPERATIONS
  // -------------------------------------------------------------

  async addWidget(dashboardId: string, dto: CreateWidgetDto, organizationId?: string) {
    await this.findOne(dashboardId, organizationId);

    const metricDef = getMetricDefinition(dto.metric);
    if (!metricDef) {
      throw new BadRequestException(`Invalid metric: "${dto.metric}". Choose from metric catalog.`);
    }

    if (!metricDef.supportedVisualizations.includes(dto.visualizationType as any)) {
      throw new BadRequestException(
        `Visualization "${dto.visualizationType}" is not supported for metric "${dto.metric}". Supported forms: ${metricDef.supportedVisualizations.join(', ')}`,
      );
    }

    return this.prisma.dashboardWidget.create({
      data: {
        dashboardId,
        title: dto.title.trim(),
        metric: dto.metric,
        visualizationType: dto.visualizationType,
        configuration: dto.configuration || {},
        x: dto.x ?? 0,
        y: dto.y ?? 0,
        width: dto.width ?? 6,
        height: dto.height ?? 3,
      },
    });
  }

  async updateWidget(
    dashboardId: string,
    widgetId: string,
    dto: UpdateWidgetDto,
    organizationId?: string,
  ) {
    await this.findOne(dashboardId, organizationId);

    const widget = await this.prisma.dashboardWidget.findFirst({
      where: { id: widgetId, dashboardId },
    });

    if (!widget) {
      throw new NotFoundException(`Widget with ID ${widgetId} not found in this dashboard`);
    }

    const effectiveMetric = dto.metric || widget.metric;
    const effectiveViz = dto.visualizationType || widget.visualizationType;
    const metricDef = getMetricDefinition(effectiveMetric);
    if (!metricDef) {
      throw new BadRequestException(`Invalid metric: "${effectiveMetric}"`);
    }

    if (!metricDef.supportedVisualizations.includes(effectiveViz as any)) {
      throw new BadRequestException(
        `Visualization "${effectiveViz}" is not supported for metric "${effectiveMetric}". Supported forms: ${metricDef.supportedVisualizations.join(', ')}`,
      );
    }

    return this.prisma.dashboardWidget.update({
      where: { id: widgetId },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.metric !== undefined ? { metric: dto.metric } : {}),
        ...(dto.visualizationType !== undefined ? { visualizationType: dto.visualizationType } : {}),
        ...(dto.configuration !== undefined ? { configuration: dto.configuration } : {}),
        ...(dto.x !== undefined ? { x: dto.x } : {}),
        ...(dto.y !== undefined ? { y: dto.y } : {}),
        ...(dto.width !== undefined ? { width: dto.width } : {}),
        ...(dto.height !== undefined ? { height: dto.height } : {}),
      },
    });
  }

  async deleteWidget(dashboardId: string, widgetId: string, organizationId?: string) {
    await this.findOne(dashboardId, organizationId);

    const widget = await this.prisma.dashboardWidget.findFirst({
      where: { id: widgetId, dashboardId },
    });

    if (!widget) {
      throw new NotFoundException(`Widget with ID ${widgetId} not found in this dashboard`);
    }

    return this.prisma.dashboardWidget.delete({
      where: { id: widgetId },
    });
  }

  async updateLayout(
    dashboardId: string,
    layout: WidgetLayoutItemDto[],
    organizationId?: string,
  ) {
    await this.findOne(dashboardId, organizationId);

    // Update positions in a transaction
    await this.prisma.$transaction(
      layout.map((item) =>
        this.prisma.dashboardWidget.update({
          where: { id: item.id },
          data: {
            x: item.x,
            y: item.y,
            width: item.width,
            height: item.height,
          },
        }),
      ),
    );

    // Also persist snapshot to dashboard.layout
    await this.prisma.dashboard.update({
      where: { id: dashboardId },
      data: { layout: layout as any },
    });

    return { success: true, count: layout.length };
  }

  // -------------------------------------------------------------
  // DASHBOARD DATA & PREVIEW RESOLUTION
  // -------------------------------------------------------------

  async getDashboardData(
    dashboardId: string,
    timeRange?: string,
    fromStr?: string,
    toStr?: string,
    organizationId?: string,
    globalApiId?: string,
    globalEnvironmentId?: string,
    globalMonitorId?: string,
  ) {
    const dashboard = await this.findOne(dashboardId, organizationId);
    const { from, to, label } = this.resolveTimeWindow(timeRange, fromStr, toStr);

    const widgetsWithData = await Promise.all(
      dashboard.widgets.map(async (w) => {
        const config = (w.configuration as any) || {};

        // Global header filters govern the dashboard widgets universally
        const effectiveApiId = globalApiId || undefined;
        const effectiveEnvironmentId = globalEnvironmentId || undefined;
        const effectiveMonitorId = globalMonitorId || undefined;

        const widgetFrom = from;
        const widgetTo = to;

        const queryFilters = {
          organizationId,
          projectId: dashboard.projectId,
          apiId: effectiveApiId,
          environmentId: effectiveEnvironmentId,
          monitorId: effectiveMonitorId,
        };

        const metricData = await this.metricQueryService.query({
          metric: w.metric,
          filters: queryFilters,
          from: widgetFrom,
          to: widgetTo,
        });

        return {
          id: w.id,
          title: w.title,
          metric: w.metric,
          visualizationType: w.visualizationType,
          x: w.x,
          y: w.y,
          width: w.width,
          height: w.height,
          configuration: w.configuration,
          data: metricData,
          telemetry: metricData.summary,
        };
      }),
    );

    return {
      dashboard: {
        id: dashboard.id,
        name: dashboard.name,
        description: dashboard.description,
        projectId: dashboard.projectId,
        projectName: dashboard.project.name,
        layout: dashboard.layout,
      },
      timeRange: {
        from: from.toISOString(),
        to: to.toISOString(),
        preset: label,
      },
      widgets: widgetsWithData,
    };
  }

  async previewQuery(
    dto: PreviewQueryDto & { apiId?: string; environmentId?: string; monitorId?: string },
    organizationId?: string,
  ) {
    const { from, to } = this.resolveTimeWindow(dto.timeRange, dto.from, dto.to);

    return this.metricQueryService.query({
      metric: dto.metric,
      organizationId,
      filters: {
        ...(dto.filters || {}),
        ...(organizationId ? { organizationId } : {}),
      },
      apiId: dto.apiId || dto.filters?.apiId,
      environmentId: dto.environmentId || dto.filters?.environmentId,
      monitorId: dto.monitorId || dto.filters?.monitorId,
      from,
      to,
      groupBy: dto.groupBy || 'time',
    });
  }

  /**
   * Returns individual time-series graphs for each registered API (indexed by apiId)
   * rather than averaging all APIs into a single combined graph.
   */
  async getPerApiGraphs(
    organizationId: string,
    params?: {
      projectId?: string;
      environmentId?: string;
      timeRange?: string;
      metric?: string;
    },
  ) {
    const { from, to, label } = this.resolveTimeWindow(params?.timeRange || '24h');
    const metric = params?.metric || 'average_latency';

    const apis = await this.prisma.api.findMany({
      where: {
        organizationId,
        ...(params?.projectId ? { projectId: params.projectId } : {}),
      },
      select: { id: true, name: true, service: true },
      orderBy: { name: 'asc' },
    });

    const seriesList = await Promise.all(
      apis.map(async (apiItem) => {
        const data = await this.metricQueryService.query({
          metric,
          organizationId,
          apiId: apiItem.id,
          environmentId: params?.environmentId || undefined,
          from,
          to,
          groupBy: 'time',
        });
        return {
          apiId: apiItem.id,
          apiName: apiItem.name,
          service: apiItem.service,
          data,
        };
      }),
    );

    return {
      metric,
      timeRange: { from: from.toISOString(), to: to.toISOString(), preset: label },
      apis: seriesList,
    };
  }

  /**
   * Returns individual time-series graphs for each monitor (indexed by monitorId)
   * scoped by organizationId, projectId, apiId, and environmentId.
   */
  async getPerMonitorGraphs(
    organizationId: string,
    params?: {
      projectId?: string;
      apiId?: string;
      environmentId?: string;
      timeRange?: string;
      metric?: string;
    },
  ) {
    const { from, to, label } = this.resolveTimeWindow(params?.timeRange || '24h');
    const metric = params?.metric || 'average_latency';

    const andConditions: any[] = [{ organizationId }];
    if (params?.projectId) {
      andConditions.push({ environment: { api: { projectId: params.projectId } } });
    }
    if (params?.apiId) {
      andConditions.push({
        OR: [{ apiId: params.apiId }, { environment: { apiId: params.apiId } }],
      });
    }
    if (params?.environmentId) {
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        params.environmentId,
      );
      if (isUuid) {
        andConditions.push({ environmentId: params.environmentId });
      } else {
        andConditions.push({
          environment: { name: { equals: params.environmentId, mode: 'insensitive' } },
        });
      }
    }

    const monitors = await this.prisma.monitor.findMany({
      where: { AND: andConditions },
      include: {
        environment: {
          select: {
            id: true,
            name: true,
            apiId: true,
            api: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: [{ name: 'asc' }],
    });

    const seriesList = await Promise.all(
      monitors.map(async (mon) => {
        const data = await this.metricQueryService.query({
          metric,
          organizationId,
          monitorId: mon.id,
          from,
          to,
          groupBy: 'time',
        });
        return {
          monitorId: mon.id,
          monitorName: mon.name,
          method: mon.method,
          url: mon.url,
          isActive: mon.isActive,
          apiId: mon.apiId || mon.environment?.apiId || null,
          apiName: mon.environment?.api?.name || null,
          environmentId: mon.environmentId,
          environmentName: mon.environment?.name || null,
          data,
        };
      }),
    );

    return {
      metric,
      timeRange: { from: from.toISOString(), to: to.toISOString(), preset: label },
      monitors: seriesList,
    };
  }

  private resolveTimeWindow(preset?: string, fromStr?: string, toStr?: string) {
    if (fromStr && toStr) {
      return {
        from: new Date(fromStr),
        to: new Date(toStr),
        label: 'custom',
      };
    }

    const now = new Date();
    const p = preset || '24h';
    let durationMs = 24 * 60 * 60 * 1000;

    switch (p) {
      case '5m':
        durationMs = 5 * 60 * 1000;
        break;
      case '15m':
        durationMs = 15 * 60 * 1000;
        break;
      case '30m':
        durationMs = 30 * 60 * 1000;
        break;
      case '1h':
        durationMs = 60 * 60 * 1000;
        break;
      case '6h':
        durationMs = 6 * 60 * 60 * 1000;
        break;
      case '12h':
        durationMs = 12 * 60 * 60 * 1000;
        break;
      case '24h':
        durationMs = 24 * 60 * 60 * 1000;
        break;
      case '7d':
        durationMs = 7 * 24 * 60 * 60 * 1000;
        break;
      case '30d':
        durationMs = 30 * 24 * 60 * 60 * 1000;
        break;
      default:
        durationMs = 24 * 60 * 60 * 1000;
    }

    return {
      from: new Date(now.getTime() - durationMs),
      to: now,
      label: p,
    };
  }
}
