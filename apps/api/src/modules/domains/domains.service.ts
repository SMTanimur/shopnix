import {
  Injectable,
  ConflictException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { randomBytes, randomUUID } from 'node:crypto';
import { resolveTxt } from 'node:dns/promises';
import {
  TenantDomain,
  type TenantDomainDocument,
} from '../tenant-registry/schemas/tenant-domain.schema';
import { Tenant, type TenantDocument } from '../tenant-registry/schemas/tenant.schema';
import { EntitlementsService } from '../entitlements/entitlements.service';
import { CacheInvalidationService } from '../../infrastructure/cache/cache-invalidation.service';

export interface DomainSearchAvailability {
  hostname: string;
  available: boolean;
  annual_price_usd: number;
  registrar_provider: 'namecheap' | 'cloudflare' | 'sandbox';
}

const HOSTNAME_REGEX = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;

@Injectable()
export class DomainsService {
  constructor(
    @InjectModel(TenantDomain.name)
    private readonly domainModel: Model<TenantDomainDocument>,
    @InjectModel(Tenant.name) private readonly tenantModel: Model<TenantDocument>,
    private readonly entitlementsService: EntitlementsService,
    private readonly cacheInvalidation: CacheInvalidationService
  ) {}

  async listTenantDomains(tenantId: string): Promise<TenantDomainDocument[]> {
    return this.domainModel
      .find({ tenant_id: new Types.ObjectId(tenantId), deleted_at: null })
      .sort({ is_primary: -1, created_at: -1 })
      .exec();
  }

  /**
   * Tier 2: Search domain availability for direct In-Platform Domain Purchasing.
   */
  async searchPurchasableDomain(rawQuery: string): Promise<DomainSearchAvailability[]> {
    const base = rawQuery
      .toLowerCase()
      .trim()
      .replace(/^https?:\/\//, '')
      .replace(/\/.*$/, '')
      .replace(/[^a-z0-9.-]/g, '');

    if (!base) {
      throw new BadRequestException('Domain search query is required');
    }

    const rootName = base.includes('.') ? base.split('.')[0] ?? base : base;
    const candidates = base.includes('.')
      ? [base, `${rootName}.shop`, `${rootName}.store`]
      : [`${rootName}.com`, `${rootName}.shop`, `${rootName}.store`, `${rootName}.blog`];

    const existing = await this.domainModel
      .find({ hostname: { $in: candidates }, deleted_at: null })
      .lean()
      .exec();
    const taken = new Set(existing.map((d) => d.hostname));

    return candidates.map((hostname) => ({
      hostname,
      available: !taken.has(hostname) && HOSTNAME_REGEX.test(hostname),
      annual_price_usd: hostname.endsWith('.com') ? 12.99 : hostname.endsWith('.blog') ? 19.99 : 9.99,
      registrar_provider: 'sandbox',
    }));
  }

  /**
   * Tier 2: Purchase & auto-verify a custom domain inside Shopnix via DomainRegistrarAdapter.
   */
  async purchaseDomain(
    tenantId: string,
    input: {
      hostname: string;
      blog_routing_mode?: 'subpath' | 'subdomain';
      routing_target?: 'combined_edge' | 'ecommerce_storefront' | 'blog_frontend';
    }
  ): Promise<TenantDomainDocument> {
    await this.entitlementsService.assertFeatureEnabled(tenantId, 'domain_purchase_enabled');
    await this.entitlementsService.assertQuotaAvailable(tenantId, 'max_domains', 'domain_count', 1);

    const hostname = this.normalizeAndValidateHostname(input.hostname);
    await this.assertHostnameAvailable(hostname);

    const now = new Date();
    const expiresAt = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);

    const domain = await this.domainModel.create({
      tenant_id: new Types.ObjectId(tenantId),
      hostname,
      domain_type: 'purchased_domain',
      routing_target: input.routing_target ?? 'combined_edge',
      blog_routing_mode: input.blog_routing_mode ?? 'subpath',
      is_primary: false,
      verification_status: 'verified',
      verification_txt_token: `shopnix-verify=${randomBytes(16).toString('hex')}`,
      ssl_status: 'active',
      registrar_provider: 'sandbox',
      registrar_order_id: `reg_${randomUUID().replace(/-/g, '').slice(0, 12)}`,
      registered_at: now,
      expires_at: expiresAt,
      auto_renew: true,
      verified_at: now,
    });

    await this.entitlementsService.incrementUsage(tenantId, 'domain_count', 1);
    return domain;
  }

  /**
   * Tier 3: Connect an existing BYOD Custom Domain with anti-hijack DNS TXT challenge.
   */
  async connectByodDomain(
    tenantId: string,
    input: {
      hostname: string;
      blog_routing_mode?: 'subpath' | 'subdomain';
      routing_target?: 'combined_edge' | 'ecommerce_storefront' | 'blog_frontend';
    }
  ): Promise<TenantDomainDocument> {
    await this.entitlementsService.assertFeatureEnabled(tenantId, 'custom_domain');
    await this.entitlementsService.assertQuotaAvailable(tenantId, 'max_domains', 'domain_count', 1);

    const hostname = this.normalizeAndValidateHostname(input.hostname);
    await this.assertHostnameAvailable(hostname);

    const domain = await this.domainModel.create({
      tenant_id: new Types.ObjectId(tenantId),
      hostname,
      domain_type: 'custom_byod',
      routing_target: input.routing_target ?? 'combined_edge',
      blog_routing_mode: input.blog_routing_mode ?? 'subpath',
      is_primary: false,
      verification_status: 'pending',
      verification_txt_token: `shopnix-verify=${randomBytes(16).toString('hex')}`,
      ssl_status: 'pending',
      auto_renew: false,
    });

    await this.entitlementsService.incrementUsage(tenantId, 'domain_count', 1);
    return domain;
  }

  async verifyByodDomainDns(tenantId: string, domainId: string): Promise<TenantDomainDocument> {
    const domain = await this.domainModel
      .findOne({ _id: domainId, tenant_id: new Types.ObjectId(tenantId), deleted_at: null })
      .exec();
    if (!domain) {
      throw new NotFoundException('Domain not found');
    }

    if (domain.verification_status === 'verified') {
      return domain;
    }

    let matched = false;
    try {
      const txtRecords = await resolveTxt(`_shopnix-verify.${domain.hostname}`);
      matched = txtRecords.flat().includes(domain.verification_txt_token);
    } catch {
      matched = false;
    }

    if (!matched) {
      domain.verification_status = 'failed';
      await domain.save();
      throw new BadRequestException({
        error_code: 'DNS_TXT_VERIFICATION_FAILED',
        message: `Expected TXT record "${domain.verification_txt_token}" at "_shopnix-verify.${domain.hostname}" not found.`,
      });
    }

    domain.verification_status = 'verified';
    domain.ssl_status = 'active';
    domain.verified_at = new Date();
    await domain.save();
    return domain;
  }

  async setPrimaryDomain(tenantId: string, domainId: string): Promise<TenantDomainDocument> {
    const domain = await this.domainModel
      .findOne({
        _id: domainId,
        tenant_id: new Types.ObjectId(tenantId),
        verification_status: 'verified',
        deleted_at: null,
      })
      .exec();
    if (!domain) {
      throw new NotFoundException('Verified domain not found');
    }

    await this.domainModel.updateMany(
      { tenant_id: new Types.ObjectId(tenantId) },
      { $set: { is_primary: false } }
    );
    domain.is_primary = true;
    await domain.save();

    await this.tenantModel.updateOne(
      { _id: new Types.ObjectId(tenantId) },
      { $set: { primary_domain: domain.hostname } }
    );

    await this.cacheInvalidation.triggerRevalidation({
      tenant_id: tenantId,
      target_apps: ['ecommerce_storefront', 'blog_frontend'],
      tags: [`tenant:${tenantId}:bootstrap`, `tenant:${tenantId}:domains`],
    });

    return domain;
  }

  private normalizeAndValidateHostname(raw: string): string {
    const clean = raw.toLowerCase().trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    if (!HOSTNAME_REGEX.test(clean)) {
      throw new BadRequestException(`Invalid hostname "${raw}"`);
    }
    return clean;
  }

  private async assertHostnameAvailable(hostname: string): Promise<void> {
    const existing = await this.domainModel
      .findOne({ hostname, deleted_at: null })
      .lean()
      .exec();
    if (existing) {
      throw new ConflictException({
        error_code: 'DOMAIN_ALREADY_CLAIMED',
        message: `Hostname "${hostname}" is already associated with a tenant.`,
      });
    }
  }
}
