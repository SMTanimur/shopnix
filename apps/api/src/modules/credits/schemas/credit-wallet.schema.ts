import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema, Types } from 'mongoose';
import { snakeCaseSchemaPlugin } from '@shopnix/database';

export type TenantCreditWalletDocument = TenantCreditWallet & Document;
export type CreditLedgerDocument = CreditLedger & Document;

export type MeteredCreditFeatureKey =
  | 'ai_assistant'
  | 'ivr_call'
  | 'sms_campaign'
  | 'fraud_check'
  | 'email_campaign';

@Schema({
  collection: 'tenant_credit_wallets',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class TenantCreditWallet {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Tenant', required: true, unique: true })
  tenant_id!: Types.ObjectId;

  @Prop({ required: true, default: 0, min: 0 })
  balance_credits!: number;

  @Prop({ default: 0, min: 0 })
  lifetime_purchased!: number;

  @Prop({ default: 0, min: 0 })
  lifetime_consumed!: number;

  @Prop({ default: false })
  auto_topup_enabled!: boolean;

  @Prop({ default: 50, min: 0 })
  low_balance_threshold!: number;
}

export const TenantCreditWalletSchema = SchemaFactory.createForClass(TenantCreditWallet);
snakeCaseSchemaPlugin(TenantCreditWalletSchema, { softDelete: false });

@Schema({
  collection: 'credit_ledger',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class CreditLedger {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Tenant', required: true, index: true })
  tenant_id!: Types.ObjectId;

  @Prop({ required: true, enum: ['topup', 'plan_grant', 'deduction', 'refund'] })
  transaction_type!: 'topup' | 'plan_grant' | 'deduction' | 'refund';

  @Prop({ type: String, default: null })
  feature_key!: MeteredCreditFeatureKey | null;

  @Prop({ required: true })
  amount_credits!: number;

  @Prop({ required: true })
  balance_after!: number;

  @Prop({ required: true, unique: true, index: true })
  idempotency_key!: string;

  @Prop({ type: String, default: null })
  reference_id!: string | null;
}

export const CreditLedgerSchema = SchemaFactory.createForClass(CreditLedger);
snakeCaseSchemaPlugin(CreditLedgerSchema, { softDelete: false });
CreditLedgerSchema.index({ tenant_id: 1, created_at: -1 });
