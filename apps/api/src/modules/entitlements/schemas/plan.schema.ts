import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { snakeCaseSchemaPlugin, type TenantWebsiteType } from '@shopnix/database';

export type SaasPlanDocument = SaasPlan & Document;

export interface PlanEntitlementMatrix {
  ecommerce: boolean;
  blog: boolean;
  custom_domain: boolean;
  domain_purchase_enabled: boolean;
  free_templates: boolean;
  paid_templates: boolean;
  advanced_analytics: boolean;
  advanced_seo: boolean;
  api_access: boolean;
  max_products: number; // -1 = unlimited
  max_blog_posts: number; // -1 = unlimited
  max_team_members: number;
  max_domains: number;
  max_storage_bytes: number;
  max_monthly_orders: number;
}

@Schema({
  collection: 'plans',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class SaasPlan {
  @Prop({ required: true, unique: true, lowercase: true, trim: true, index: true })
  code!: string;

  @Prop({ required: true, trim: true })
  name!: string;

  @Prop({ default: '' })
  description!: string;

  @Prop({ required: true, default: 'USD', uppercase: true })
  currency!: string;

  @Prop({ required: true, min: 0 })
  monthly_price!: number;

  @Prop({ required: true, min: 0 })
  annual_price!: number;

  @Prop({ default: 14, min: 0 })
  trial_days!: number;

  @Prop({ default: 0, min: 0 })
  commission_rate_bps!: number;

  @Prop({ required: true, enum: ['draft', 'active', 'archived'], default: 'active', index: true })
  status!: 'draft' | 'active' | 'archived';

  @Prop({ type: [String], default: ['ecommerce_only', 'blog_only', 'ecommerce_and_blog'] })
  supported_website_types!: TenantWebsiteType[];

  @Prop({ type: Object, required: true })
  entitlements!: PlanEntitlementMatrix;

  @Prop({ default: 0 })
  sort_order!: number;
}

export const SaasPlanSchema = SchemaFactory.createForClass(SaasPlan);
snakeCaseSchemaPlugin(SaasPlanSchema, { softDelete: false });
SaasPlanSchema.index({ status: 1, sort_order: 1 });
