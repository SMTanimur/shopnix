import { AsyncLocalStorage } from 'node:async_hooks';

export type TenantWebsiteType =
  | 'ecommerce_only'
  | 'blog_only'
  | 'ecommerce_and_blog'
  | 'business_with_ecommerce'
  | 'business_with_blog';

export type TenantLifecycleStatus =
  | 'pending'
  | 'provisioning'
  | 'active'
  | 'grace_period'
  | 'suspended'
  | 'cancelled'
  | 'failed'
  | 'archived';

export interface ResolvedTenantContext {
  tenant_id: string;
  tenant_slug: string;
  database_name: string;
  cluster_id: string;
  website_type: TenantWebsiteType;
  status: TenantLifecycleStatus;
  actor_id?: string;
  actor_type: 'merchant_user' | 'platform_staff' | 'storefront_visitor' | 'system_worker';
  request_id: string;
  impersonation_session_id?: string;
}

/**
 * Zero-overhead AsyncLocalStorage store enabling 100% Scope.DEFAULT singleton services
 * in NestJS HTTP handlers AND BullMQ background workers without Scope.REQUEST bubbling.
 */
export class TenantContextStore {
  private readonly als = new AsyncLocalStorage<ResolvedTenantContext>();

  run<T>(context: ResolvedTenantContext, callback: () => T): T {
    return this.als.run(context, callback);
  }

  getContext(): ResolvedTenantContext | undefined {
    return this.als.getStore();
  }

  getRequiredContext(): ResolvedTenantContext {
    const ctx = this.als.getStore();
    if (!ctx) {
      throw new Error('TENANT_CONTEXT_MISSING: Attempted tenant database access outside a verified tenant context.');
    }
    return ctx;
  }
}
