import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema, Types } from 'mongoose';
import { snakeCaseSchemaPlugin, type TenantWebsiteType } from '@shopnix/database';

export type MarketplaceTemplateDocument = MarketplaceTemplate & Document;
export type TemplateVersionDocument = TemplateVersion & Document;

@Schema({
  collection: 'templates',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class MarketplaceTemplate {
  @Prop({ required: true, unique: true })
  template_uid!: string;

  @Prop({ required: true, trim: true })
  name!: string;

  @Prop({ required: true, unique: true, lowercase: true, trim: true })
  slug!: string;

  @Prop({ default: '' })
  description!: string;

  @Prop({ required: true, lowercase: true })
  category!: string;

  @Prop({ type: [String], default: [] })
  tags!: string[];

  @Prop({
    required: true,
    enum: ['ecommerce', 'blog', 'combined', 'business', 'landing'],
    default: 'ecommerce',
  })
  template_type!: 'ecommerce' | 'blog' | 'combined' | 'business' | 'landing';

  @Prop({ type: [String], default: ['ecommerce_only', 'ecommerce_and_blog'] })
  supported_website_types!: TenantWebsiteType[];

  @Prop({
    required: true,
    enum: ['free', 'paid', 'subscription_exclusive'],
    default: 'free',
    index: true,
  })
  pricing_tier!: 'free' | 'paid' | 'subscription_exclusive';

  @Prop({ default: 0, min: 0 })
  price_amount!: number;

  @Prop({ default: 'USD', uppercase: true })
  currency!: string;

  @Prop({ required: true })
  renderer_key!: string;

  @Prop({ required: true, default: '1.0.0' })
  latest_version!: string;

  @Prop({ type: [String], default: [] })
  preview_images!: string[];

  @Prop({ type: [String], default: [] })
  required_entitlements!: string[];

  @Prop({ required: true, enum: ['draft', 'published', 'deprecated'], default: 'published' })
  status!: 'draft' | 'published' | 'deprecated';
}

export const MarketplaceTemplateSchema = SchemaFactory.createForClass(MarketplaceTemplate);
snakeCaseSchemaPlugin(MarketplaceTemplateSchema, { softDelete: false });
MarketplaceTemplateSchema.index({ template_type: 1, pricing_tier: 1, status: 1 });

@Schema({
  collection: 'template_versions',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class TemplateVersion {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'MarketplaceTemplate', required: true })
  template_id!: Types.ObjectId;

  @Prop({ required: true })
  version!: string;

  @Prop({ default: '' })
  changelog!: string;

  @Prop({ type: Object, required: true, default: {} })
  config_json_schema!: Record<string, unknown>;

  @Prop({ type: Object, required: true, default: {} })
  default_theme_config!: Record<string, unknown>;

  @Prop({ type: [String], default: [] })
  supported_sections!: string[];
}

export const TemplateVersionSchema = SchemaFactory.createForClass(TemplateVersion);
snakeCaseSchemaPlugin(TemplateVersionSchema, { softDelete: false });
TemplateVersionSchema.index({ template_id: 1, version: 1 }, { unique: true });
