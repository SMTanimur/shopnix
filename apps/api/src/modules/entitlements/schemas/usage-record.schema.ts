import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema, Types } from 'mongoose';
import { snakeCaseSchemaPlugin } from '@shopnix/database';

export type UsageRecordDocument = UsageRecord & Document;

@Schema({
  collection: 'usage_records',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class UsageRecord {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Tenant', required: true })
  tenant_id!: Types.ObjectId;

  @Prop({ required: true })
  billing_period!: string; // YYYY-MM

  @Prop({ default: 0, min: 0 })
  product_count!: number;

  @Prop({ default: 0, min: 0 })
  blog_post_count!: number;

  @Prop({ default: 1, min: 0 })
  team_member_count!: number;

  @Prop({ default: 1, min: 0 })
  domain_count!: number;

  @Prop({ default: 0, min: 0 })
  storage_bytes!: number;

  @Prop({ default: 0, min: 0 })
  monthly_order_count!: number;

  @Prop({ default: 0, min: 0 })
  api_requests_count!: number;
}

export const UsageRecordSchema = SchemaFactory.createForClass(UsageRecord);
snakeCaseSchemaPlugin(UsageRecordSchema, { softDelete: false });
UsageRecordSchema.index({ tenant_id: 1, billing_period: 1 }, { unique: true });
