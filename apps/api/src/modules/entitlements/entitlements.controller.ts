import { Controller, Get, Post, Param, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { EntitlementsService } from './entitlements.service';
import { FEATURE_CATALOG } from './feature-catalog';
import type { PlanEntitlementMatrix } from './schemas/plan.schema';
import type { EntitlementValue } from './schemas/add-on.schema';

@ApiTags('Plans & Entitlements')
@Controller()
export class EntitlementsController {
  constructor(private readonly entitlementsService: EntitlementsService) {}

  @Get('platform/feature-catalog')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary: 'List all toggleable SaaS module flags & numeric quotas for the Platform Plan Customizer',
  })
  getFeatureCatalog() {
    return { success: true, data: FEATURE_CATALOG };
  }

  @Get('public/plans')
  @ApiOperation({ summary: 'List active dynamic SaaS subscription plans' })
  async listPublicPlans() {
    const data = await this.entitlementsService.listActivePlans();
    return { success: true, data };
  }

  @Post('platform/plans')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Create or update a dynamic subscription plan (Platform Admin)' })
  async upsertPlan(
    @Body()
    body: {
      code: string;
      name: string;
      description?: string;
      currency?: string;
      monthly_price: number;
      annual_price: number;
      trial_days?: number;
      commission_rate_bps?: number;
      entitlements: PlanEntitlementMatrix;
      sort_order?: number;
    }
  ) {
    const data = await this.entitlementsService.upsertPlan(body);
    return { success: true, data };
  }

  @Post('platform/tenants/:tenant_id/entitlement-overrides')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Apply admin entitlement overrides & recompute tenant features' })
  async setOverrides(
    @Param('tenant_id') tenantId: string,
    @Body()
    body: {
      plan_code: string;
      active_add_on_codes?: string[];
      admin_overrides: Record<string, EntitlementValue>;
    }
  ) {
    const data = await this.entitlementsService.recomputeTenantEntitlements(
      tenantId,
      body.plan_code,
      body.active_add_on_codes ?? [],
      body.admin_overrides
    );
    return { success: true, data };
  }
}
