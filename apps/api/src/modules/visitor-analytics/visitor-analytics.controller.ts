import { Controller, Get, Post, Body, Query, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { TenantResolutionInterceptor } from '../tenant-resolution/tenant-resolution.interceptor';
import {
  EntitlementGuard,
  RequireEntitlement,
} from '../entitlements/entitlement.guard';
import { VisitorAnalyticsService } from './visitor-analytics.service';
import type { VisitorEventRecord } from './schemas/visitor-event.schema';

@ApiTags('Visitor & Behavioral Analytics')
@Controller()
@UseInterceptors(TenantResolutionInterceptor)
export class VisitorAnalyticsController {
  constructor(private readonly analyticsService: VisitorAnalyticsService) {}

  @Post('storefront/analytics/collect')
  @ApiOperation({
    summary: 'Ingest storefront & blog visitor telemetry event into verified tenant DB',
  })
  async collectEvent(@Body() body: VisitorEventRecord) {
    const data = await this.analyticsService.recordEvent(body);
    return { success: true, data };
  }

  @Get('merchant/analytics/visitors')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, EntitlementGuard)
  @RequireEntitlement('module_visitor_analytics')
  @ApiOperation({
    summary:
      'Get tenant-isolated real-time visitors, traffic sources, ecommerce conversion funnel & blog engagement',
  })
  async getVisitorSummary(@Query('days') days?: string) {
    const windowDays = Math.min(Math.max(Number(days) || 30, 1), 365);
    const data = await this.analyticsService.getSummary(windowDays);
    return { success: true, data };
  }
}
