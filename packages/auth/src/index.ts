import { createHmac, timingSafeEqual } from 'node:crypto';

export type PlatformAdminRole =
  | 'platform_owner'
  | 'platform_super_admin'
  | 'platform_support_staff'
  | 'platform_finance_staff'
  | 'platform_template_curator';

export type TenantMemberRole = 'owner' | 'admin' | 'editor' | 'staff' | 'custom';

export const PLATFORM_ROLE_PERMISSIONS: Readonly<Record<PlatformAdminRole, readonly string[]>> = {
  platform_owner: ['*'],
  platform_super_admin: [
    'tenants:*',
    'plans:*',
    'templates:*',
    'domains:*',
    'billing:read',
    'billing:refund',
    'provisioning:*',
    'audit:read',
    'workspace:switch',
  ],
  platform_support_staff: [
    'tenants:read',
    'tenants:suspend',
    'provisioning:read',
    'provisioning:retry',
    'domains:read',
    'workspace:switch',
  ],
  platform_finance_staff: ['tenants:read', 'plans:read', 'billing:*', 'invoices:*'],
  platform_template_curator: ['templates:*'],
};

export function hasPlatformPermission(
  role: PlatformAdminRole,
  explicitPermissions: readonly string[],
  requiredPermission: string
): boolean {
  const rolePerms = PLATFORM_ROLE_PERMISSIONS[role] ?? [];
  const allPerms = new Set<string>([...rolePerms, ...explicitPermissions]);

  if (allPerms.has('*') || allPerms.has(requiredPermission)) {
    return true;
  }

  const [domain] = requiredPermission.split(':');
  return Boolean(domain && allPerms.has(`${domain}:*`));
}

/**
 * Signs outbound ISR revalidation or webhook payloads with HMAC-SHA256.
 */
export function signHmacPayload(payload: string, secret: string, timestampSec: number): string {
  const signedContent = `${timestampSec}.${payload}`;
  return createHmac('sha256', secret).update(signedContent).digest('hex');
}

/**
 * Constant-time HMAC-SHA256 verification with replay window enforcement.
 */
export function verifyHmacPayload(
  payload: string,
  signatureHex: string,
  secret: string,
  timestampSec: number,
  toleranceSeconds = 300
): boolean {
  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - timestampSec) > toleranceSeconds) {
    return false;
  }

  const expectedHex = signHmacPayload(payload, secret, timestampSec);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const providedBuf = Buffer.from(signatureHex, 'hex');

  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return timingSafeEqual(expectedBuf, providedBuf);
}
