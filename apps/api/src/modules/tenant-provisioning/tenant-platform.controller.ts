import { Controller, Get, Post, Param, Body, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '@shopnix/types';
import type { TenantWebsiteType } from '@shopnix/database';
import { TenantProvisioningService } from './tenant-provisioning.service';
import { TenantRegistryService } from '../tenant-registry/tenant-registry.service';
import {
  SsoWorkspaceSwitcherService,
  type SwitchTargetApp,
} from '../../infrastructure/sso-switcher/sso-workspace-switcher.service';
import { TenantDatabaseService } from '../../infrastructure/database/tenant-database.service';

@ApiTags('Platform Multi-Tenant Control Plane')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('platform/tenants')
export class TenantPlatformController {
  constructor(
    private readonly provisioningService: TenantProvisioningService,
    private readonly tenantRegistry: TenantRegistryService,
    private readonly ssoSwitcher: SsoWorkspaceSwitcherService,
    private readonly tenantDbService: TenantDatabaseService
  ) {}

  @Get()
  @ApiOperation({ summary: 'List all provisioned tenants in platform_main' })
  async listTenants(@Query('status') status?: string, @Query('search') search?: string) {
    const data = await this.tenantRegistry.listTenants({ status, search });
    return { success: true, data };
  }

  @Post('provision')
  @ApiOperation({ summary: 'Enqueue idempotent 23-step dedicated-DB tenant provisioning job' })
  async provisionTenant(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      idempotency_key: string;
      tenant_name: string;
      slug: string;
      website_type: TenantWebsiteType;
      plan_code?: string;
      template_slug?: string;
    }
  ) {
    const job = await this.provisioningService.enqueueProvisioning({
      idempotency_key: body.idempotency_key,
      tenant_name: body.tenant_name,
      slug: body.slug,
      owner_user_id: user.userId,
      website_type: body.website_type || 'ecommerce_and_blog',
      plan_code: body.plan_code || 'starter',
      template_slug: body.template_slug,
    });
    return { success: true, data: job };
  }

  @Get('provisioning-jobs')
  @ApiOperation({ summary: 'List recent 23-step tenant provisioning jobs' })
  async listJobs(@Query('status') status?: string) {
    const data = await this.provisioningService.listJobs(status);
    return { success: true, data };
  }

  @Get('provisioning-jobs/:job_id')
  @ApiOperation({ summary: 'Inspect step-by-step progress of a tenant provisioning job' })
  async getJob(@Param('job_id') jobId: string) {
    const data = await this.provisioningService.getJobById(jobId);
    return { success: true, data };
  }

  @Post(':tenant_id/switch-session')
  @ApiOperation({
    summary:
      'Issue single-use 60s SSO switch code for Platform Owner/Staff to switch into Ecommerce Admin or Blog Admin',
  })
  async switchTenantWorkspace(
    @CurrentUser() user: AuthenticatedUser,
    @Param('tenant_id') tenantId: string,
    @Body() body: { target_app: SwitchTargetApp }
  ) {
    const token = this.ssoSwitcher.issueSwitchCode({
      actor_id: user.userId,
      actor_type: user.role === 'owner' ? 'platform_owner' : 'platform_staff',
      tenant_id: tenantId,
      target_app: body.target_app,
      impersonation: true,
    });
    return { success: true, data: token };
  }

  @Get('infrastructure/pool-metrics')
  @ApiOperation({ summary: 'Inspect Multi-Cluster TenantConnectionManager LRU pool metrics' })
  async getPoolMetrics() {
    return { success: true, data: this.tenantDbService.getPoolMetrics() };
  }
}
