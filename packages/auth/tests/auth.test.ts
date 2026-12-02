import { describe, expect, it } from 'bun:test';
import { hasPlatformPermission, signHmacPayload, verifyHmacPayload } from '../src';

describe('@shopnix/auth — Platform RBAC & HMAC Verification', () => {
  it('evaluates platform_owner wildcard and scoped staff permissions accurately', () => {
    expect(hasPlatformPermission('platform_owner', [], 'billing:refund')).toBe(true);
    expect(hasPlatformPermission('platform_support_staff', [], 'workspace:switch')).toBe(true);
    expect(hasPlatformPermission('platform_support_staff', [], 'billing:refund')).toBe(false);
    expect(hasPlatformPermission('platform_finance_staff', [], 'billing:refund')).toBe(true);
  });

  it('signs and verifies HMAC-SHA256 payloads and rejects tampered or expired timestamps', () => {
    const secret = 'super_secret_revalidation_key';
    const payload = JSON.stringify({ tenant_id: 'tnt_01', tags: ['products'] });
    const nowSec = Math.floor(Date.now() / 1000);

    const sig = signHmacPayload(payload, secret, nowSec);
    expect(verifyHmacPayload(payload, sig, secret, nowSec)).toBe(true);
    expect(verifyHmacPayload(`${payload} `, sig, secret, nowSec)).toBe(false);
    expect(verifyHmacPayload(payload, sig, secret, nowSec - 600, 300)).toBe(false);
  });
});
