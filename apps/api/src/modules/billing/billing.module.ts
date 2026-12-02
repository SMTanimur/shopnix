import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  TenantSubscription,
  TenantSubscriptionSchema,
  WebhookEvent,
  WebhookEventSchema,
} from './schemas/billing.schemas';
import { BillingService } from './billing.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: TenantSubscription.name, schema: TenantSubscriptionSchema },
      { name: WebhookEvent.name, schema: WebhookEventSchema },
    ]),
  ],
  providers: [BillingService],
  exports: [BillingService],
})
export class BillingModule {}
