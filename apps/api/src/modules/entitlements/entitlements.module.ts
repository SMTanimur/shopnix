import { Global, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { SaasPlan, SaasPlanSchema } from './schemas/plan.schema';
import { AddOn, AddOnSchema } from './schemas/add-on.schema';
import {
  TenantEntitlement,
  TenantEntitlementSchema,
} from './schemas/tenant-entitlement.schema';
import { UsageRecord, UsageRecordSchema } from './schemas/usage-record.schema';
import { EntitlementsService } from './entitlements.service';
import { EntitlementGuard } from './entitlement.guard';
import { EntitlementsController } from './entitlements.controller';

@Global()
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: SaasPlan.name, schema: SaasPlanSchema },
      { name: AddOn.name, schema: AddOnSchema },
      { name: TenantEntitlement.name, schema: TenantEntitlementSchema },
      { name: UsageRecord.name, schema: UsageRecordSchema },
    ]),
  ],
  controllers: [EntitlementsController],
  providers: [EntitlementsService, EntitlementGuard],
  exports: [EntitlementsService, EntitlementGuard],
})
export class EntitlementsModule {}
