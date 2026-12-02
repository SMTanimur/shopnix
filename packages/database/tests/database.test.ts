import { describe, expect, it } from 'bun:test';
import { Schema, type Connection } from 'mongoose';
import {
  snakeCaseSchemaPlugin,
  buildTenantDatabaseName,
  assertValidTenantDatabaseName,
  TenantContextStore,
  TenantConnectionManager,
} from '../src';

describe('@shopnix/database — Multi-Tenant Engine & Strict snake_case', () => {
  it('accepts strictly snake_case Mongoose schemas and attaches timestamps + deleted_at', () => {
    const productSchema = new Schema({
      product_name: { type: String, required: true },
      regular_price: { type: Number, required: true },
      stock_quantity: { type: Number, default: 0 },
    });

    expect(() => snakeCaseSchemaPlugin(productSchema)).not.toThrow();
    expect(productSchema.path('deleted_at')).toBeDefined();
  });

  it('rejects camelCase field names when strict snake_case enforcement is enabled', () => {
    const badSchema = new Schema({
      productName: { type: String, required: true },
    });

    expect(() => snakeCaseSchemaPlugin(badSchema)).toThrow('snake_case Violation');
  });

  it('generates and validates safe tenant database names', () => {
    const dbName = buildTenantDatabaseName('674a9f12bc01', 'Acme-Fashion-BD!');
    expect(dbName).toBe('tenant_674a9f12bc01_acme_fashion_bd');
    expect(() => assertValidTenantDatabaseName(dbName)).not.toThrow();
    expect(() => assertValidTenantDatabaseName('admin')).toThrow('Security Violation');
    expect(() => assertValidTenantDatabaseName('platform_main')).toThrow('Security Violation');
  });

  it('isolates concurrent AsyncLocalStorage TenantContext between Tenant A and Tenant B', async () => {
    const store = new TenantContextStore();

    const [resA, resB] = await Promise.all([
      store.run(
        {
          tenant_id: 'tnt_a',
          tenant_slug: 'tenant_a',
          database_name: 'tenant_aaaaaa11_store_a',
          cluster_id: 'cluster_01',
          website_type: 'ecommerce_only',
          status: 'active',
          actor_type: 'merchant_user',
          request_id: 'req_a',
        },
        async () => {
          await new Promise((r) => setTimeout(r, 15));
          return store.getRequiredContext().database_name;
        }
      ),
      store.run(
        {
          tenant_id: 'tnt_b',
          tenant_slug: 'tenant_b',
          database_name: 'tenant_bbbbbb22_blog_b',
          cluster_id: 'cluster_02',
          website_type: 'blog_only',
          status: 'active',
          actor_type: 'merchant_user',
          request_id: 'req_b',
        },
        async () => {
          await new Promise((r) => setTimeout(r, 5));
          return store.getRequiredContext().database_name;
        }
      ),
    ]);

    expect(resA).toBe('tenant_aaaaaa11_store_a');
    expect(resB).toBe('tenant_bbbbbb22_blog_b');
    expect(() => store.getRequiredContext()).toThrow('TENANT_CONTEXT_MISSING');
  });

  it('evicts least-recently-used tenant DB handles while preserving cluster pool', () => {
    const manager = new TenantConnectionManager({ max_cached_tenants: 2 });
    const fakeCluster = {
      useDb: (name: string) => ({ name, models: {} }) as unknown as Connection,
    } as unknown as Connection;

    manager.registerExistingClusterConnection('cluster_01', fakeCluster);
    manager.getTenantConnection('cluster_01', 'tenant_111111_alpha');
    manager.getTenantConnection('cluster_01', 'tenant_222222_beta');
    manager.getTenantConnection('cluster_01', 'tenant_333333_gamma');

    const metrics = manager.getMetrics();
    expect(metrics.registered_clusters).toEqual(['cluster_01']);
    expect(metrics.cached_tenant_handles).toBe(2);
  });
});
