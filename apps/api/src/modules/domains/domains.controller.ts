import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  Query,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { TenantContextService } from '../../infrastructure/tenant-context/tenant-context.service';
import { TenantResolutionInterceptor } from '../tenant-resolution/tenant-resolution.interceptor';
import { DomainsService } from './domains.service';

@ApiTags('3-Tier Domain Management (Subdomain, Purchase & BYOD)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@UseInterceptors(TenantResolutionInterceptor)
@Controller('merchant/domains')
export class DomainsController {
  constructor(
    private readonly domainsService: DomainsService,
    private readonly tenantContext: TenantContextService
  ) {}

  @Get()
  @ApiOperation({ summary: 'List tenant default subdomain, purchased domains & BYOD domains' })
  async listDomains() {
    const ctx = this.tenantContext.getRequiredContext();
    const data = await this.domainsService.listTenantDomains(ctx.tenant_id);
    return { success: true, data };
  }

  @Get('search')
  @ApiOperation({ summary: 'Search purchasable custom domain availability & pricing' })
  async searchDomains(@Query('q') query: string) {
    const data = await this.domainsService.searchPurchasableDomain(query || '');
    return { success: true, data };
  }

  @Post('purchase')
  @ApiOperation({ summary: 'Purchase & auto-configure a custom domain inside Shopnix' })
  async purchaseDomain(
    @Body()
    body: {
      hostname: string;
      blog_routing_mode?: 'subpath' | 'subdomain';
      routing_target?: 'combined_edge' | 'ecommerce_storefront' | 'blog_frontend';
    }
  ) {
    const ctx = this.tenantContext.getRequiredContext();
    const data = await this.domainsService.purchaseDomain(ctx.tenant_id, body);
    return { success: true, data };
  }

  @Post('connect-byod')
  @ApiOperation({ summary: 'Connect an existing custom domain (generates DNS TXT verification token)' })
  async connectByod(
    @Body()
    body: {
      hostname: string;
      blog_routing_mode?: 'subpath' | 'subdomain';
      routing_target?: 'combined_edge' | 'ecommerce_storefront' | 'blog_frontend';
    }
  ) {
    const ctx = this.tenantContext.getRequiredContext();
    const data = await this.domainsService.connectByodDomain(ctx.tenant_id, body);
    return { success: true, data };
  }

  @Post(':id/verify')
  @ApiOperation({ summary: 'Verify DNS TXT ownership record & activate SSL for BYOD domain' })
  async verifyDomain(@Param('id') id: string) {
    const ctx = this.tenantContext.getRequiredContext();
    const data = await this.domainsService.verifyByodDomainDns(ctx.tenant_id, id);
    return { success: true, data };
  }

  @Patch(':id/primary')
  @ApiOperation({ summary: 'Promote verified domain to canonical primary domain' })
  async setPrimary(@Param('id') id: string) {
    const ctx = this.tenantContext.getRequiredContext();
    const data = await this.domainsService.setPrimaryDomain(ctx.tenant_id, id);
    return { success: true, data };
  }
}
