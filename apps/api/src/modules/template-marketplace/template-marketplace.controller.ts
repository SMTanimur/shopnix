import { Controller, Get, Post, Body, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { TemplateMarketplaceService } from './template-marketplace.service';

@ApiTags('Template Marketplace')
@Controller()
export class TemplateMarketplaceController {
  constructor(private readonly marketplaceService: TemplateMarketplaceService) {}

  @Get('public/templates')
  @ApiOperation({ summary: 'Browse and filter published Free, Paid & Plan-Exclusive templates' })
  async listPublicTemplates(
    @Query('template_type') template_type?: string,
    @Query('pricing_tier') pricing_tier?: string,
    @Query('category') category?: string
  ) {
    const data = await this.marketplaceService.listPublishedTemplates({
      template_type,
      pricing_tier,
      category,
    });
    return { success: true, data };
  }

  @Post('platform/templates')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Create or publish a versioned Marketplace template (Platform Admin)' })
  async publishTemplate(
    @Body()
    body: {
      name: string;
      slug: string;
      description?: string;
      category: string;
      template_type: 'ecommerce' | 'blog' | 'combined' | 'business' | 'landing';
      pricing_tier: 'free' | 'paid' | 'subscription_exclusive';
      price_amount?: number;
      renderer_key: string;
      required_entitlements?: string[];
      default_theme_config?: Record<string, unknown>;
    }
  ) {
    const data = await this.marketplaceService.publishTemplate(body);
    return { success: true, data };
  }
}
