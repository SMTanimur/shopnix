import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema, Types } from 'mongoose';
import { snakeCaseSchemaPlugin } from '@shopnix/database';

export type ProvisioningJobDocument = ProvisioningJob & Document;

export type ProvisioningStepStatus = 'pending' | 'running' | 'completed' | 'failed' | 'skipped';

@Schema({ _id: false })
export class ProvisioningStepRecord {
  @Prop({ required: true })
  step_number!: number;

  @Prop({ required: true })
  step_key!: string;

  @Prop({ required: true, enum: ['pending', 'running', 'completed', 'failed', 'skipped'], default: 'pending' })
  status!: ProvisioningStepStatus;

  @Prop({ type: Date, default: null })
  started_at!: Date | null;

  @Prop({ type: Date, default: null })
  completed_at!: Date | null;

  @Prop({ type: String, default: null })
  error_message!: string | null;
}

@Schema({
  collection: 'provisioning_jobs',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class ProvisioningJob {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Tenant', default: null, index: true })
  tenant_id!: Types.ObjectId | null;

  @Prop({ required: true, unique: true, index: true })
  idempotency_key!: string;

  @Prop({
    required: true,
    enum: ['queued', 'running', 'completed', 'failed', 'rolled_back'],
    default: 'queued',
    index: true,
  })
  status!: 'queued' | 'running' | 'completed' | 'failed' | 'rolled_back';

  @Prop({ default: 0 })
  current_step!: number;

  @Prop({ default: 23 })
  total_steps!: number;

  @Prop({ type: [ProvisioningStepRecord], default: [] })
  steps!: ProvisioningStepRecord[];

  @Prop({ default: 0 })
  retry_count!: number;

  @Prop({ type: String, default: null })
  last_error!: string | null;

  @Prop({ type: Date, default: null })
  completed_at!: Date | null;
}

export const ProvisioningJobSchema = SchemaFactory.createForClass(ProvisioningJob);
snakeCaseSchemaPlugin(ProvisioningJobSchema, { softDelete: false });
