import { describe, expect, it } from 'bun:test';
import { FEATURE_CATALOG } from '../src/modules/entitlements/feature-catalog';
import { calculateConversionRatePct } from '../src/modules/visitor-analytics/visitor-analytics.service';

const SNAKE_CASE_KEY = /^[a-z][a-z0-9_]*$/;

describe('Feature Catalog & Visitor Analytics Core', () => {
  it('ensures every FEATURE_CATALOG key is unique and strict snake_case', () => {
    const keys = FEATURE_CATALOG.map((f) => f.key);
    const uniqueKeys = new Set(keys);

    expect(uniqueKeys.size).toBe(keys.length);
    for (const entry of FEATURE_CATALOG) {
      expect(SNAKE_CASE_KEY.test(entry.key)).toBe(true);
    }

    // Core required modules present
    expect(uniqueKeys.has('module_pos')).toBe(true);
    expect(uniqueKeys.has('module_blog')).toBe(true);
    expect(uniqueKeys.has('module_ai_assistant')).toBe(true);
    expect(uniqueKeys.has('module_automations')).toBe(true);
    expect(uniqueKeys.has('module_visitor_analytics')).toBe(true);
    expect(uniqueKeys.has('module_accounting')).toBe(true);
    expect(uniqueKeys.has('module_hr_payroll')).toBe(true);
    expect(uniqueKeys.has('included_monthly_credits')).toBe(true);
  });

  it('computes visitor-to-order conversion funnel rate safely', () => {
    expect(calculateConversionRatePct(0, 0)).toBe(0);
    expect(calculateConversionRatePct(1000, 35)).toBe(3.5);
    expect(calculateConversionRatePct(240, 12)).toBe(5);
  });
});
