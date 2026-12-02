import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { snakeCaseSchemaPlugin } from '@shopnix/database';

export type TenantDatabaseDocument = TenantDatabase & Document;

export type TenantDatabaseStatus =
  | 'creating'
  | 'ready'
  | 'migrating'
  | 'degraded'
  | 'archived'
  | 'dropped';

@Schema({
  collection: 'tenant_databases',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class TenantDatabase {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Tenant', required: true, unique: true })
  tenant_id!: MongooseSchema.Types.ObjectId;

  @Prop({ required: true, default: 'cluster_default_01', index: true })
  cluster_id!: string;

  @Prop({ required: true, unique: true, lowercase: true })
  database_name!: string;

  @Prop({ required: true, default: 0 })
  schema_version!: number;

  @Prop({
    required: true,
    enum: ['creating', 'ready', 'migrating', 'degraded', 'archived', 'dropped'],
    default: 'creating',
    index: true,
  })
  status!: TenantDatabaseStatus;

  @Prop({ default: 0 })
  storage_size_bytes!: number;

  @Prop({ type: Date, default: null })
  last_health_check_at!: Date | null;

  @Prop({ type: Date, default: null })
  last_backup_at!: Date | null;

  @Prop({ enum: ['healthy', 'pending', 'failed'], default: 'pending' })
  backup_status!: 'healthy' | 'pending' | 'failed';
}

export const TenantDatabaseSchema = SchemaFactory.createForClass(TenantDatabase);
snakeCaseSchemaPlugin(TenantDatabaseSchema, { softDelete: false });
TenantDatabaseSchema.index({ cluster_id: 1, status: 1 });
