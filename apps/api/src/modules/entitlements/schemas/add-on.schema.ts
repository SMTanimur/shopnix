import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { snakeCaseSchemaPlugin } from '@shopnix/database';

export type AddOnDocument = AddOn & Document;

export type EntitlementValue = boolean | number;

@Schema({
  collection: 'add_ons',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class AddOn {
  @Prop({ required: true, unique: true, lowercase: true, trim: true })
  code!: string;

  @Prop({ required: true, trim: true })
  name!: string;

  @Prop({ default: '' })
  description!: string;

  @Prop({ required: true, enum: ['module', 'quota', 'feature'], default: 'feature' })
  category!: 'module' | 'quota' | 'feature';

  @Prop({ required: true, default: 'USD', uppercase: true })
  currency!: string;

  @Prop({ required: true, min: 0 })
  monthly_price!: number;

  @Prop({ required: true, min: 0 })
  annual_price!: number;

  @Prop({ type: Object, required: true })
  entitlement_delta!: Record<string, EntitlementValue>;

  @Prop({ default: true, index: true })
  is_active!: boolean;
}

export const AddOnSchema = SchemaFactory.createForClass(AddOn);
snakeCaseSchemaPlugin(AddOnSchema, { softDelete: false });
