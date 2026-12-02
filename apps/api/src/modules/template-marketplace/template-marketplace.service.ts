import { Injectable, ForbiddenException, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { randomUUID } from 'node:crypto';
import {
  MarketplaceTemplate,
  TemplateVersion,
  type MarketplaceTemplateDocument,
  type TemplateVersionDocument,
} from './schemas/template.schemas';
import { EntitlementsService } from '../entitlements/entitlements.service';

@Injectable()
export class TemplateMarketplaceService {
  constructor(
    @InjectModel(MarketplaceTemplate.name)
    private readonly templateModel: Model<MarketplaceTemplateDocument>,
    @InjectModel(TemplateVersion.name)
    private readonly versionModel: Model<TemplateVersionDocument>,
    private readonly entitlementsService: EntitlementsService
  ) {}

  async listPublishedTemplates(filters: {
    template_type?: string;
    pricing_tier?: string;
    category?: string;
  } = {}): Promise<MarketplaceTemplateDocument[]> {
    const query: Record<string, unknown> = { status: 'published' };
    if (filters.template_type) query.template_type = filters.template_type;
    if (filters.pricing_tier) query.pricing_tier = filters.pricing_tier;
    if (filters.category) query.category = filters.category.toLowerCase();
    return this.templateModel.find(query).sort({ created_at: -1 }).exec();
  }

  async publishTemplate(input: {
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
  }): Promise<MarketplaceTemplateDocument> {
    const template = await this.templateModel
      .findOneAndUpdate(
        { slug: input.slug.toLowerCase() },
        {
          $setOnInsert: { template_uid: `tpl_${randomUUID().replace(/-/g, '').slice(0, 12)}` },
          $set: {
            name: input.name,
            slug: input.slug.toLowerCase(),
            description: input.description ?? '',
            category: input.category.toLowerCase(),
            template_type: input.template_type,
            pricing_tier: input.pricing_tier,
            price_amount: input.price_amount ?? 0,
            renderer_key: input.renderer_key,
            required_entitlements: input.required_entitlements ?? [],
            status: 'published',
          },
        },
        { upsert: true, new: true }
      )
      .exec();

    await this.versionModel.findOneAndUpdate(
      { template_id: template._id, version: template.latest_version },
      {
        $setOnInsert: {
          template_id: template._id,
          version: template.latest_version,
          default_theme_config: input.default_theme_config ?? {},
          config_json_schema: {},
        },
      },
      { upsert: true }
    );

    return template;
  }

  /**
   * Authoritative server-side template access verification.
   * Prevents tenants from activating paid or subscription-exclusive templates by forging IDs.
   */
  async assertTenantCanInstallTemplate(
    tenantId: string,
    templateSlug: string,
    hasPurchasedLicense = false
  ): Promise<MarketplaceTemplateDocument> {
    const template = await this.templateModel
      .findOne({ slug: templateSlug.toLowerCase(), status: 'published' })
      .exec();

    if (!template) {
      throw new NotFoundException(`Template "${templateSlug}" not found`);
    }

    const entitlements = await this.entitlementsService.getTenantEntitlements(tenantId);

    for (const reqKey of template.required_entitlements) {
      if (entitlements[reqKey] !== true) {
        throw new ForbiddenException({
          error_code: 'TEMPLATE_ENTITLEMENT_REQUIRED',
          message: `Template "${template.name}" requires entitlement "${reqKey}".`,
        });
      }
    }

    if (
      template.pricing_tier === 'subscription_exclusive' &&
      entitlements.paid_templates !== true
    ) {
      throw new ForbiddenException({
        error_code: 'PAID_TEMPLATES_PLAN_REQUIRED',
        message: `Template "${template.name}" is exclusive to plans with paid_templates enabled.`,
      });
    }

    if (
      template.pricing_tier === 'paid' &&
      entitlements.paid_templates !== true &&
      !hasPurchasedLicense
    ) {
      throw new ForbiddenException({
        error_code: 'TEMPLATE_PURCHASE_REQUIRED',
        message: `Template "${template.name}" requires a one-time license purchase or Pro+ subscription.`,
      });
    }

    return template;
  }
}
