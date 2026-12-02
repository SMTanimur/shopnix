import {
  Injectable,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { SaasPlan, type SaasPlanDocument, type PlanEntitlementMatrix } from './schemas/plan.schema';
import { AddOn, type AddOnDocument, type EntitlementValue } from './schemas/add-on.schema';
import {
  TenantEntitlement,
  type TenantEntitlementDocument,
} from './schemas/tenant-entitlement.schema';
import { UsageRecord, type UsageRecordDocument } from './schemas/usage-record.schema';
import { mergeEntitlements, isWithinQuota } from './entitlement-evaluator';

export type UsageMetricKey =
  | 'product_count'
  | 'blog_post_count'
  | 'team_member_count'
  | 'domain_count'
  | 'storage_bytes'
  | 'monthly_order_count'
  | 'api_requests_count';

@Injectable()
export class EntitlementsService {
  constructor(
    @InjectModel(SaasPlan.name) private readonly planModel: Model<SaasPlanDocument>,
    @InjectModel(AddOn.name) private readonly addOnModel: Model<AddOnDocument>,
    @InjectModel(TenantEntitlement.name)
    private readonly entitlementModel: Model<TenantEntitlementDocument>,
    @InjectModel(UsageRecord.name) private readonly usageModel: Model<UsageRecordDocument>
  ) {}

  async listActivePlans(): Promise<SaasPlanDocument[]> {
    return this.planModel.find({ status: 'active' }).sort({ sort_order: 1 }).exec();
  }

  async upsertPlan(input: {
    code: string;
    name: string;
    description?: string;
    currency?: string;
    monthly_price: number;
    annual_price: number;
    trial_days?: number;
    commission_rate_bps?: number;
    entitlements: PlanEntitlementMatrix;
    sort_order?: number;
  }): Promise<SaasPlanDocument> {
    return this.planModel
      .findOneAndUpdate(
        { code: input.code.toLowerCase() },
        { $set: { ...input, code: input.code.toLowerCase(), status: 'active' } },
        { upsert: true, new: true }
      )
      .exec();
  }

  async recomputeTenantEntitlements(
    tenantId: string,
    planCode: string,
    activeAddOnCodes: string[] = [],
    adminOverrides?: Record<string, EntitlementValue>
  ): Promise<TenantEntitlementDocument> {
    const plan = await this.planModel.findOne({ code: planCode.toLowerCase() }).lean().exec();
    if (!plan) {
      throw new NotFoundException(`Subscription plan "${planCode}" not found`);
    }

    const addOns =
      activeAddOnCodes.length > 0
        ? await this.addOnModel
            .find({ code: { $in: activeAddOnCodes }, is_active: true })
            .lean()
            .exec()
        : [];

    const existing = await this.entitlementModel
      .findOne({ tenant_id: new Types.ObjectId(tenantId) })
      .lean()
      .exec();

    const effectiveOverrides = adminOverrides ?? existing?.admin_overrides ?? {};
    const addOnDeltas = addOns.map((a) => a.entitlement_delta);

    const planBase: Record<string, EntitlementValue> = { ...plan.entitlements };
    const effectiveFeatures = mergeEntitlements(planBase, addOnDeltas, effectiveOverrides);

    const mergedAddOnGrants = mergeEntitlements({}, addOnDeltas, {});

    return this.entitlementModel
      .findOneAndUpdate(
        { tenant_id: new Types.ObjectId(tenantId) },
        {
          $set: {
            plan_code: plan.code,
            effective_features: effectiveFeatures,
            add_on_grants: mergedAddOnGrants,
            admin_overrides: effectiveOverrides,
            recomputed_at: new Date(),
          },
        },
        { upsert: true, new: true }
      )
      .exec();
  }

  async getTenantEntitlements(tenantId: string): Promise<Record<string, EntitlementValue>> {
    const doc = await this.entitlementModel
      .findOne({ tenant_id: new Types.ObjectId(tenantId) })
      .lean()
      .exec();

    if (!doc) {
      throw new ForbiddenException({
        error_code: 'ENTITLEMENTS_NOT_INITIALIZED',
        message: 'Tenant entitlements have not been initialized.',
      });
    }

    return doc.effective_features;
  }

  async assertFeatureEnabled(tenantId: string, featureKey: string): Promise<void> {
    const features = await this.getTenantEntitlements(tenantId);
    if (features[featureKey] !== true) {
      throw new ForbiddenException({
        error_code: 'ENTITLEMENT_REQUIRED',
        message: `Feature "${featureKey}" is not enabled on your current plan. Upgrade or attach the required add-on.`,
      });
    }
  }

  async assertQuotaAvailable(
    tenantId: string,
    limitKey: string,
    usageMetric: UsageMetricKey,
    incrementBy = 1
  ): Promise<void> {
    const features = await this.getTenantEntitlements(tenantId);
    const limit = features[limitKey];
    const usage = await this.getOrCreateCurrentUsage(tenantId);
    const currentValue = usage[usageMetric] ?? 0;

    if (!isWithinQuota(limit, currentValue + incrementBy)) {
      throw new ForbiddenException({
        error_code: 'QUOTA_LIMIT_EXCEEDED',
        message: `Plan limit reached for "${limitKey}" (${currentValue}/${String(limit)}). Upgrade your plan or purchase a quota add-on.`,
      });
    }
  }

  async incrementUsage(
    tenantId: string,
    usageMetric: UsageMetricKey,
    delta = 1
  ): Promise<UsageRecordDocument> {
    const billingPeriod = this.currentBillingPeriod();
    return this.usageModel
      .findOneAndUpdate(
        { tenant_id: new Types.ObjectId(tenantId), billing_period: billingPeriod },
        { $inc: { [usageMetric]: delta } },
        { upsert: true, new: true }
      )
      .exec();
  }

  async getOrCreateCurrentUsage(tenantId: string): Promise<UsageRecordDocument> {
    const billingPeriod = this.currentBillingPeriod();
    return this.usageModel
      .findOneAndUpdate(
        { tenant_id: new Types.ObjectId(tenantId), billing_period: billingPeriod },
        { $setOnInsert: { tenant_id: new Types.ObjectId(tenantId), billing_period: billingPeriod } },
        { upsert: true, new: true }
      )
      .exec();
  }

  private currentBillingPeriod(): string {
    const now = new Date();
    const month = String(now.getUTCMonth() + 1).padStart(2, '0');
    return `${now.getUTCFullYear()}-${month}`;
  }
}
