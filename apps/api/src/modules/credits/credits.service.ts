import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  TenantCreditWallet,
  CreditLedger,
  type TenantCreditWalletDocument,
  type CreditLedgerDocument,
  type MeteredCreditFeatureKey,
} from './schemas/credit-wallet.schema';

@Injectable()
export class CreditsService {
  constructor(
    @InjectModel(TenantCreditWallet.name)
    private readonly walletModel: Model<TenantCreditWalletDocument>,
    @InjectModel(CreditLedger.name)
    private readonly ledgerModel: Model<CreditLedgerDocument>
  ) {}

  async getOrCreateWallet(tenantId: string): Promise<TenantCreditWalletDocument> {
    return this.walletModel
      .findOneAndUpdate(
        { tenant_id: new Types.ObjectId(tenantId) },
        { $setOnInsert: { tenant_id: new Types.ObjectId(tenantId), balance_credits: 0 } },
        { upsert: true, new: true }
      )
      .exec();
  }

  async grantCredits(input: {
    tenant_id: string;
    amount_credits: number;
    transaction_type: 'topup' | 'plan_grant' | 'refund';
    idempotency_key: string;
    reference_id?: string;
  }): Promise<{ wallet: TenantCreditWalletDocument; deduplicated: boolean }> {
    const existing = await this.ledgerModel
      .findOne({ idempotency_key: input.idempotency_key })
      .lean()
      .exec();
    if (existing) {
      const wallet = await this.getOrCreateWallet(input.tenant_id);
      return { wallet, deduplicated: true };
    }

    const wallet = await this.walletModel
      .findOneAndUpdate(
        { tenant_id: new Types.ObjectId(input.tenant_id) },
        {
          $inc: {
            balance_credits: input.amount_credits,
            ...(input.transaction_type === 'topup'
              ? { lifetime_purchased: input.amount_credits }
              : {}),
          },
        },
        { upsert: true, new: true }
      )
      .exec();

    await this.ledgerModel.create({
      tenant_id: new Types.ObjectId(input.tenant_id),
      transaction_type: input.transaction_type,
      feature_key: null,
      amount_credits: input.amount_credits,
      balance_after: wallet.balance_credits,
      idempotency_key: input.idempotency_key,
      reference_id: input.reference_id ?? null,
    });

    return { wallet, deduplicated: false };
  }

  /**
   * Atomically deducts credits for metered AI / IVR / SMS / Fraud features.
   * Prevents negative balances under concurrent requests and enforces idempotency.
   */
  async deductCredits(input: {
    tenant_id: string;
    feature_key: MeteredCreditFeatureKey;
    cost_credits: number;
    idempotency_key: string;
    reference_id?: string;
  }): Promise<{ wallet: TenantCreditWalletDocument; deduplicated: boolean }> {
    const existing = await this.ledgerModel
      .findOne({ idempotency_key: input.idempotency_key })
      .lean()
      .exec();
    if (existing) {
      const wallet = await this.getOrCreateWallet(input.tenant_id);
      return { wallet, deduplicated: true };
    }

    const updatedWallet = await this.walletModel
      .findOneAndUpdate(
        {
          tenant_id: new Types.ObjectId(input.tenant_id),
          balance_credits: { $gte: input.cost_credits },
        },
        {
          $inc: {
            balance_credits: -input.cost_credits,
            lifetime_consumed: input.cost_credits,
          },
        },
        { new: true }
      )
      .exec();

    if (!updatedWallet) {
      throw new HttpException(
        {
          error_code: 'INSUFFICIENT_CREDITS',
          message: `Insufficient credits for "${input.feature_key}". Please top up your Credits Wallet.`,
        },
        HttpStatus.PAYMENT_REQUIRED
      );
    }

    await this.ledgerModel.create({
      tenant_id: new Types.ObjectId(input.tenant_id),
      transaction_type: 'deduction',
      feature_key: input.feature_key,
      amount_credits: -input.cost_credits,
      balance_after: updatedWallet.balance_credits,
      idempotency_key: input.idempotency_key,
      reference_id: input.reference_id ?? null,
    });

    return { wallet: updatedWallet, deduplicated: false };
  }

  async getLedger(tenantId: string, limit = 50): Promise<CreditLedgerDocument[]> {
    return this.ledgerModel
      .find({ tenant_id: new Types.ObjectId(tenantId) })
      .sort({ created_at: -1 })
      .limit(limit)
      .exec();
  }
}
