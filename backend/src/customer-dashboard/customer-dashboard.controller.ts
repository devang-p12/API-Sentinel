import { Controller, Get, Query } from '@nestjs/common';
import { CustomerDashboardService } from './customer-dashboard.service';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

@Controller('customer-dashboard')
export class CustomerDashboardController {
  constructor(private readonly dashboardService: CustomerDashboardService) {}

  @Get('summary')
  getSummary(@CurrentUser() user: any) {
    return this.dashboardService.getDashboardSummary(user.organizationId);
  }

  @Get('health-overview')
  getHealthOverview(
    @CurrentUser() user: any,
    @Query('search') search?: string,
    @Query('environment') environment?: string,
    @Query('method') method?: string,
    @Query('status') status?: string,
    @Query('view') view?: 'endpoints' | 'services',
    @Query('sortBy') sortBy?: 'responseTime' | 'lastChecked' | 'apiName' | 'status',
    @Query('sortOrder') sortOrder?: 'asc' | 'desc',
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.dashboardService.getHealthOverview(user.organizationId, {
      search,
      environment,
      method,
      status,
      view,
      sortBy,
      sortOrder,
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
    });
  }

  @Get()
  getDashboard(@CurrentUser() user: any) {
    return this.dashboardService.getDashboardSummary(user.organizationId);
  }
}
