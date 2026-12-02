import type { EntitlementValue } from './schemas/add-on.schema';

/**
 * Pure, deterministic Entitlements Merge Engine.
 * Precedence: AdminOverride > ActiveAddOns > PlanBase.
 * - Booleans: Add-ons apply logical OR (`true` unlocks); Admin overrides replace explicitly.
 * - Numbers: `-1` represents Unlimited. Add-ons sum with plan base unless either is `-1`.
 */
export function mergeEntitlements(
  planBase: Record<string, EntitlementValue>,
  addOnDeltas: ReadonlyArray<Record<string, EntitlementValue>>,
  adminOverrides: Record<string, EntitlementValue> = {}
): Record<string, EntitlementValue> {
  const effective: Record<string, EntitlementValue> = { ...planBase };

  for (const delta of addOnDeltas) {
    for (const [key, val] of Object.entries(delta)) {
      const current = effective[key];
      if (typeof val === 'boolean') {
        effective[key] = Boolean(current) || val;
      } else if (typeof val === 'number') {
        if (current === -1 || val === -1) {
          effective[key] = -1;
        } else {
          effective[key] = (typeof current === 'number' ? current : 0) + val;
        }
      }
    }
  }

  for (const [key, overrideVal] of Object.entries(adminOverrides)) {
    effective[key] = overrideVal;
  }

  return effective;
}

export function isWithinQuota(limit: EntitlementValue | undefined, requestedTotal: number): boolean {
  if (typeof limit !== 'number') return false;
  if (limit === -1) return true; // Unlimited
  return requestedTotal <= limit;
}
