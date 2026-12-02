import { describe, expect, it } from 'bun:test';
import {
  mergeEntitlements,
  isWithinQuota,
} from '../src/modules/entitlements/entitlement-evaluator';

describe('Entitlements Merge Engine & Quota Enforcement', () => {
  it('merges plan base, modular add-ons, and highest-precedence admin overrides accurately', () => {
    const planBase = {
      ecommerce: true,
      blog: false,
      custom_domain: false,
      max_products: 250,
      max_storage_bytes: 2_000_000_000,
    };

    const addOns = [
      { blog: true, max_blog_posts: 500 },
      { max_products: 500, max_storage_bytes: 10_000_000_000 },
    ];

    const adminOverrides = {
      custom_domain: true,
      max_products: -1, // Unlimited granted by Platform Admin
    };

    const effective = mergeEntitlements(planBase, addOns, adminOverrides);

    expect(effective.ecommerce).toBe(true);
    expect(effective.blog).toBe(true);
    expect(effective.custom_domain).toBe(true);
    expect(effective.max_products).toBe(-1);
    expect(effective.max_blog_posts).toBe(500);
    expect(effective.max_storage_bytes).toBe(12_000_000_000);
  });

  it('enforces numeric quotas and treats -1 as unlimited', () => {
    expect(isWithinQuota(250, 250)).toBe(true);
    expect(isWithinQuota(250, 251)).toBe(false);
    expect(isWithinQuota(-1, 999_999)).toBe(true);
    expect(isWithinQuota(undefined, 1)).toBe(false);
  });
});
