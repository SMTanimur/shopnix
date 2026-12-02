import { describe, expect, it } from 'bun:test';
import {
  AwsS3MediaAdapter,
  CloudflareR2MediaAdapter,
  CloudinaryMediaAdapter,
  assertTenantOwnedStorageKey,
} from '../src/modules/media/media-storage.adapters';

describe('Pluggable Media Storage Adapters & Cross-Tenant Key Isolation', () => {
  it('generates tenant-prefixed upload intents for AWS S3, Cloudflare R2, and Cloudinary', () => {
    const req = {
      tenant_id: 'tnt_alpha_01',
      file_name: 'hero-banner.webp',
      mime_type: 'image/webp',
      size_bytes: 245_000,
      folder: 'banners',
    };

    const s3 = new AwsS3MediaAdapter().createUploadIntent(req);
    const r2 = new CloudflareR2MediaAdapter().createUploadIntent(req);
    const cld = new CloudinaryMediaAdapter().createUploadIntent(req);

    expect(s3.provider).toBe('aws_s3');
    expect(s3.storage_key.startsWith('tenants/tnt_alpha_01/media/banners/')).toBe(true);
    expect(r2.provider).toBe('cloudflare_r2');
    expect(r2.storage_key.startsWith('tenants/tnt_alpha_01/media/banners/')).toBe(true);
    expect(cld.provider).toBe('cloudinary');
    expect(cld.upload_fields.signature).toBeDefined();
  });

  it('blocks cross-tenant media deletion or confirmation via strict storage key prefix check', () => {
    expect(() =>
      assertTenantOwnedStorageKey('tnt_alpha_01', 'tenants/tnt_alpha_01/media/general/img.webp')
    ).not.toThrow();

    expect(() =>
      assertTenantOwnedStorageKey('tnt_alpha_01', 'tenants/tnt_beta_02/media/general/img.webp')
    ).toThrow('Security Violation');
  });
});
