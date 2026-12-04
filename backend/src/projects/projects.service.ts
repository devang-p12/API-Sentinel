import { Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateProjectDto } from './dto/create-project.dto';
import { MonitorSchedulerService } from '../monitors/scheduler/monitor-scheduler.service';

@Injectable()
export class ProjectsService {
  private readonly logger = new Logger(ProjectsService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly schedulerService?: MonitorSchedulerService,
  ) {}

  async create(dto: CreateProjectDto, organizationId: string) {
    return this.prisma.project.create({
      data: {
        name: dto.name,
        description: dto.description,
        organizationId,
      },
      include: {
        apis: true,
      },
    });
  }

  async findAll(organizationId: string) {
    return this.prisma.project.findMany({
      where: { organizationId },
      include: {
        apis: {
          include: {
            environments: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string, organizationId: string) {
    const project = await this.prisma.project.findFirst({
      where: { id, organizationId },
      include: {
        apis: {
          include: {
            environments: {
              include: {
                monitors: true,
              },
            },
          },
        },
      },
    });

    if (!project) {
      throw new NotFoundException(`Project with ID ${id} not found`);
    }

    return project;
  }

  async remove(id: string, organizationId: string) {
    const project = await this.findOne(id, organizationId);

    // Unschedule any BullMQ repeatable jobs for monitors under this project's APIs
    if (this.schedulerService) {
      const monitorIds = (project.apis || []).flatMap((api) =>
        (api.environments || []).flatMap((env) =>
          (env.monitors || []).map((m) => m.id),
        ),
      );
      for (const monitorId of monitorIds) {
        try {
          await this.schedulerService.unscheduleMonitor(monitorId);
        } catch (err: any) {
          this.logger.warn(
            `Could not unschedule monitor ${monitorId} during project deletion: ${err?.message}`,
          );
        }
      }
    }

    return this.prisma.project.delete({
      where: { id },
    });
  }
}
