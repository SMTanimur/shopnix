import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import {
  snakeCaseSchemaPlugin,
  type TenantLifecycleStatus,
  type TenantWebsiteType,
} from '@shopnix/database';

export type TenantDocument = Tenant & Document;

@Schema({
  collection: 'tenants',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class Tenant {
  @Prop({ required: true, unique: true, index: true })
  tenant_uid!: string;

  @Prop({ required: true, trim: true })
  name!: string;

  @Prop({ required: true, unique: true, lowercase: true, trim: true, index: true })
  slug!: string;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: true, index: true })
  owner_user_id!: MongooseSchema.Types.ObjectId;

  @Prop({
    required: true,
    enum: [
      'ecommerce_only',
      'blog_only',
      'ecommerce_and_blog',
      'business_with_ecommerce',
      'business_with_blog',
    ],
    default: 'ecommerce_only',
  })
  website_type!: TenantWebsiteType;

  @Prop({
    required: true,
    enum: [
      'pending',
      'provisioning',
      'active',
      'grace_period',
      'suspended',
      'cancelled',
      'failed',
      'archived',
    ],
    default: 'pending',
    index: true,
  })
  status!: TenantLifecycleStatus;

  @Prop({ type: MongooseSchema.Types.ObjectId, default: null })
  active_subscription_id!: MongooseSchema.Types.ObjectId | null;

  @Prop({ type: MongooseSchema.Types.ObjectId, default: null })
  active_template_id!: MongooseSchema.Types.ObjectId | null;

  @Prop({ type: String, default: null })
  active_template_version!: string | null;

  @Prop({ required: true, lowercase: true, trim: true })
  primary_domain!: string;

  @Prop({ type: Date, default: null })
  grace_period_ends_at!: Date | null;

  @Prop({ type: String, default: null })
  suspended_reason!: string | null;

  @Prop({ type: Date, default: null })
  retention_expires_at!: Date | null;

  @Prop({ type: Date, default: null })
  deleted_at!: Date | null;
}

export const TenantSchema = SchemaFactory.createForClass(Tenant);
snakeCaseSchemaPlugin(TenantSchema);
TenantSchema.index({ status: 1, created_at: -1 });
