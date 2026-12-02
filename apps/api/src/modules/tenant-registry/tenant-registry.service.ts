import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type { ResolvedTenantContext } from '@shopnix/database';
import { Tenant, type TenantDocument } from './schemas/tenant.schema';
import { TenantDatabase, type TenantDatabaseDocument } from './schemas/tenant-database.schema';
import { TenantDomain, type TenantDomainDocument } from './schemas/tenant-domain.schema';

@Injectable()
export class TenantRegistryService {
  constructor(
    @InjectModel(Tenant.name) private readonly tenantModel: Model<TenantDocument>,
    @InjectModel(TenantDatabase.name) private readonly tenantDbModel: Model<TenantDatabaseDocument>,
    @InjectModel(TenantDomain.name) private readonly tenantDomainModel: Model<TenantDomainDocument>
  ) {}

  async resolveByVerifiedHostname(
    rawHostname: string,
    requestId: string
  ): Promise<ResolvedTenantContext> {
    const hostname = rawHostname.toLowerCase().split(':')[0]?.trim() ?? '';
    if (!hostname) {
      throw new NotFoundException({
        error_code: 'TENANT_DOMAIN_NOT_FOUND',
        message: 'Hostname is required to resolve tenant.',
      });
    }

    const domain = await this.tenantDomainModel
      .findOne({
        hostname,
        verification_status: 'verified',
        deleted_at: null,
      })
      .lean()
      .exec();

    if (!domain) {
      throw new NotFoundException({
        error_code: 'TENANT_DOMAIN_NOT_FOUND',
        message: `No verified tenant domain matches "${hostname}".`,
      });
    }

    return this.buildContextForTenantId(String(domain.tenant_id), 'storefront_visitor', requestId);
  }

  async resolveByAuthenticatedTenantId(
    tenantId: string,
    actorId: string,
    actorType: 'merchant_user' | 'platform_staff' | 'system_worker',
    requestId: string
  ): Promise<ResolvedTenantContext> {
    if (!Types.ObjectId.isValid(tenantId)) {
      throw new ForbiddenException({
        error_code: 'INVALID_TENANT_IDENTIFIER',
        message: 'Authenticated tenant identifier is invalid.',
      });
    }
    return this.buildContextForTenantId(tenantId, actorType, requestId, actorId);
  }

  async listTenants(filters: { status?: string; search?: string } = {}): Promise<TenantDocument[]> {
    const query: Record<string, unknown> = { deleted_at: null };
    if (filters.status) query.status = filters.status;
    if (filters.search) {
      query.$or = [
        { name: { $regex: filters.search, $options: 'i' } },
        { slug: { $regex: filters.search, $options: 'i' } },
        { primary_domain: { $regex: filters.search, $options: 'i' } },
      ];
    }
    return this.tenantModel.find(query).sort({ created_at: -1 }).limit(100).exec();
  }

  private async buildContextForTenantId(
    tenantId: string,
    actorType: ResolvedTenantContext['actor_type'],
    requestId: string,
    actorId?: string
  ): Promise<ResolvedTenantContext> {
    const objectId = new Types.ObjectId(tenantId);
    const [tenant, tenantDb] = await Promise.all([
      this.tenantModel.findOne({ _id: objectId, deleted_at: null }).lean().exec(),
      this.tenantDbModel.findOne({ tenant_id: objectId }).lean().exec(),
    ]);

    if (!tenant || !tenantDb) {
      throw new NotFoundException({
        error_code: 'TENANT_NOT_FOUND',
        message: 'Tenant or tenant database registration not found.',
      });
    }

    if (
      actorType === 'storefront_visitor' &&
      tenant.status !== 'active' &&
      tenant.status !== 'grace_period'
    ) {
      throw new ForbiddenException({
        error_code: 'TENANT_UNAVAILABLE',
        message: `Tenant "${tenant.slug}" is currently ${tenant.status}.`,
      });
    }

    return {
      tenant_id: String(tenant._id),
      tenant_slug: tenant.slug,
      database_name: tenantDb.database_name,
      cluster_id: tenantDb.cluster_id,
      website_type: tenant.website_type,
      status: tenant.status,
      actor_id: actorId,
      actor_type: actorType,
      request_id: requestId,
    };
  }
}
