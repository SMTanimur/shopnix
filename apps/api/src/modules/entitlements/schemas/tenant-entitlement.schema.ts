import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema, Types } from 'mongoose';
import { snakeCaseSchemaPlugin } from '@shopnix/database';
import type { EntitlementValue } from './add-on.schema';

export type TenantEntitlementDocument = TenantEntitlement & Document;

@Schema({
  collection: 'entitlements',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class TenantEntitlement {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Tenant', required: true, unique: true })
  tenant_id!: Types.ObjectId;

  @Prop({ required: true, lowercase: true })
  plan_code!: string;

  @Prop({ type: Object, required: true, default: {} })
  effective_features!: Record<string, EntitlementValue>;

  @Prop({ type: Object, default: {} })
  add_on_grants!: Record<string, EntitlementValue>;

  @Prop({ type: Object, default: {} })
  admin_overrides!: Record<string, EntitlementValue>;

  @Prop({ type: Date, default: () => new Date() })
  recomputed_at!: Date;
}

export const TenantEntitlementSchema = SchemaFactory.createForClass(TenantEntitlement);
snakeCaseSchemaPlugin(TenantEntitlementSchema, { softDelete: false });
