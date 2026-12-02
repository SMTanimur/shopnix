import { Injectable, UnauthorizedException, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { createHash } from 'node:crypto';
import { verifyHmacPayload } from '@shopnix/auth';
import {
  TenantSubscription,
  WebhookEvent,
  type TenantSubscriptionDocument,
  type WebhookEventDocument,
  type BillingProviderType,
} from './schemas/billing.schemas';
import { EntitlementsService } from '../entitlements/entitlements.service';

export interface CheckoutSessionInput {
  tenant_id: string;
  plan_code: string;
  billing_interval: 'monthly' | 'annual';
  add_on_codes?: string[];
  provider?: BillingProviderType;
}

export interface BillingWebhookInput {
  provider: BillingProviderType;
  external_event_id: string;
  event_type:
    | 'subscription.activated'
    | 'subscription.upgraded'
    | 'subscription.payment_failed'
    | 'subscription.cancelled';
  tenant_id: string;
  plan_code?: string;
  add_on_codes?: string[];
}

@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);
  private readonly webhookSecret =
    process.env.BILLING_WEBHOOK_SECRET || 'shopnix_dev_billing_webhook_secret';

  constructor(
    @InjectModel(TenantSubscription.name)
    private readonly subscriptionModel: Model<TenantSubscriptionDocument>,
    @InjectModel(WebhookEvent.name)
    private readonly webhookEventModel: Model<WebhookEventDocument>,
    private readonly entitlementsService: EntitlementsService
  ) {}

  async createOrUpgradeSubscription(
    input: CheckoutSessionInput
  ): Promise<TenantSubscriptionDocument> {
    const now = new Date();
    const periodDays = input.billing_interval === 'annual' ? 365 : 30;
    const periodEnd = new Date(now.getTime() + periodDays * 24 * 60 * 60 * 1000);

    const sub = await this.subscriptionModel
      .findOneAndUpdate(
        { tenant_id: new Types.ObjectId(input.tenant_id) },
        {
          $set: {
            plan_code: input.plan_code.toLowerCase(),
            billing_interval: input.billing_interval,
            active_add_on_codes: input.add_on_codes ?? [],
            provider: input.provider ?? 'sandbox',
            status: 'active',
            current_period_start: now,
            current_period_end: periodEnd,
            cancel_at_period_end: false,
          },
        },
        { upsert: true, new: true }
      )
      .exec();

    // Immediately reconcile authoritative tenant entitlements
    await this.entitlementsService.recomputeTenantEntitlements(
      input.tenant_id,
      sub.plan_code,
      sub.active_add_on_codes
    );

    return sub;
  }

  /**
   * Processes signed billing webhooks with strict HMAC-SHA256 verification and
   * unique `{ provider, external_event_id }` idempotency lock.
   */
  async handleSignedWebhook(
    rawPayload: string,
    signatureHex: string,
    timestampSec: number,
    event: BillingWebhookInput
  ): Promise<{ deduplicated: boolean; status: string }> {
    const isValid = verifyHmacPayload(rawPayload, signatureHex, this.webhookSecret, timestampSec);
    if (!isValid) {
      throw new UnauthorizedException({
        error_code: 'INVALID_WEBHOOK_SIGNATURE',
        message: 'Billing webhook HMAC signature or timestamp is invalid.',
      });
    }

    const existing = await this.webhookEventModel
      .findOne({ provider: event.provider, external_event_id: event.external_event_id })
      .lean()
      .exec();

    if (existing) {
      return { deduplicated: true, status: existing.processing_status };
    }

    const payloadHash = createHash('sha256').update(rawPayload).digest('hex');
    const record = await this.webhookEventModel.create({
      provider: event.provider,
      external_event_id: event.external_event_id,
      event_type: event.event_type,
      signature_valid: true,
      processing_status: 'received',
      payload_hash: payloadHash,
      processed_at: null,
    });

    try {
      if (event.event_type === 'subscription.payment_failed') {
        await this.subscriptionModel.updateOne(
          { tenant_id: new Types.ObjectId(event.tenant_id) },
          { $set: { status: 'grace_period' } }
        );
      } else if (event.event_type === 'subscription.cancelled') {
        await this.subscriptionModel.updateOne(
          { tenant_id: new Types.ObjectId(event.tenant_id) },
          { $set: { status: 'cancelled', cancelled_at: new Date() } }
        );
      } else if (
        (event.event_type === 'subscription.activated' ||
          event.event_type === 'subscription.upgraded') &&
        event.plan_code
      ) {
        await this.entitlementsService.recomputeTenantEntitlements(
          event.tenant_id,
          event.plan_code,
          event.add_on_codes ?? []
        );
      }

      record.processing_status = 'processed';
      record.processed_at = new Date();
      await record.save();
      this.logger.log(
        `[BillingWebhook] Processed ${event.provider}:${event.event_type} (${event.external_event_id})`
      );
      return { deduplicated: false, status: 'processed' };
    } catch (err: unknown) {
      record.processing_status = 'failed';
      await record.save();
      throw err;
    }
  }
}
