import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema, Types } from 'mongoose';
import { snakeCaseSchemaPlugin } from '@shopnix/database';

export type TenantSubscriptionDocument = TenantSubscription & Document;
export type WebhookEventDocument = WebhookEvent & Document;

export type BillingProviderType = 'stripe' | 'sslcommerz' | 'bkash' | 'manual' | 'sandbox';
export type SubscriptionLifecycleStatus =
  | 'trialing'
  | 'active'
  | 'past_due'
  | 'grace_period'
  | 'cancelled'
  | 'expired';

@Schema({
  collection: 'subscriptions',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class TenantSubscription {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Tenant', required: true, index: true })
  tenant_id!: Types.ObjectId;

  @Prop({ required: true, lowercase: true })
  plan_code!: string;

  @Prop({ required: true, enum: ['monthly', 'annual'], default: 'monthly' })
  billing_interval!: 'monthly' | 'annual';

  @Prop({
    required: true,
    enum: ['trialing', 'active', 'past_due', 'grace_period', 'cancelled', 'expired'],
    default: 'trialing',
    index: true,
  })
  status!: SubscriptionLifecycleStatus;

  @Prop({ type: [String], default: [] })
  active_add_on_codes!: string[];

  @Prop({
    required: true,
    enum: ['stripe', 'sslcommerz', 'bkash', 'manual', 'sandbox'],
    default: 'sandbox',
  })
  provider!: BillingProviderType;

  @Prop({ type: String, default: null })
  provider_customer_id!: string | null;

  @Prop({ type: String, default: null, index: true, sparse: true })
  provider_subscription_id!: string | null;

  @Prop({ type: Date, required: true, default: () => new Date() })
  current_period_start!: Date;

  @Prop({ type: Date, required: true })
  current_period_end!: Date;

  @Prop({ type: Date, default: null })
  trial_ends_at!: Date | null;

  @Prop({ default: false })
  cancel_at_period_end!: boolean;

  @Prop({ type: Date, default: null })
  cancelled_at!: Date | null;
}

export const TenantSubscriptionSchema = SchemaFactory.createForClass(TenantSubscription);
snakeCaseSchemaPlugin(TenantSubscriptionSchema, { softDelete: false });
TenantSubscriptionSchema.index({ tenant_id: 1, status: 1 });

@Schema({
  collection: 'webhook_events',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class WebhookEvent {
  @Prop({ required: true })
  provider!: string;

  @Prop({ required: true })
  external_event_id!: string;

  @Prop({ required: true })
  event_type!: string;

  @Prop({ default: true })
  signature_valid!: boolean;

  @Prop({ required: true, enum: ['received', 'processed', 'failed'], default: 'received' })
  processing_status!: 'received' | 'processed' | 'failed';

  @Prop({ required: true })
  payload_hash!: string;

  @Prop({ type: Date, default: null })
  processed_at!: Date | null;
}

export const WebhookEventSchema = SchemaFactory.createForClass(WebhookEvent);
snakeCaseSchemaPlugin(WebhookEventSchema, { softDelete: false });
WebhookEventSchema.index({ provider: 1, external_event_id: 1 }, { unique: true });
