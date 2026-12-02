import { createHash, randomUUID } from 'node:crypto';
import type { MediaStorageProvider } from './schemas/media-asset.schema';

export interface UploadIntentRequest {
  tenant_id: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  folder: string;
}

export interface SignedUploadIntent {
  provider: MediaStorageProvider;
  storage_key: string;
  upload_url: string;
  public_url: string;
  upload_method: 'PUT' | 'POST';
  upload_fields: Record<string, string>;
  expires_in_seconds: number;
}

export interface IMediaStorageAdapter {
  readonly provider: MediaStorageProvider;
  createUploadIntent(req: UploadIntentRequest): SignedUploadIntent;
}

export function buildTenantStorageKey(tenantId: string, folder: string, fileName: string): string {
  const now = new Date();
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const safeFolder = folder.toLowerCase().replace(/[^a-z0-9_-]/g, '') || 'general';
  const ext = (fileName.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '');
  return `tenants/${tenantId}/media/${safeFolder}/${yyyy}/${mm}/${randomUUID()}.${ext}`;
}

export function assertTenantOwnedStorageKey(tenantId: string, storageKey: string): void {
  const requiredPrefix = `tenants/${tenantId}/`;
  if (!storageKey.startsWith(requiredPrefix)) {
    throw new Error(
      `[Security Violation] Storage key "${storageKey}" does not belong to tenant "${tenantId}".`
    );
  }
}

export class AwsS3MediaAdapter implements IMediaStorageAdapter {
  readonly provider: MediaStorageProvider = 'aws_s3';

  createUploadIntent(req: UploadIntentRequest): SignedUploadIntent {
    const bucket = process.env.AWS_S3_BUCKET || 'shopnix-media-bucket';
    const region = process.env.AWS_S3_REGION || 'ap-south-1';
    const cdnHost = process.env.AWS_CLOUDFRONT_DOMAIN || `${bucket}.s3.${region}.amazonaws.com`;
    const storageKey = buildTenantStorageKey(req.tenant_id, req.folder, req.file_name);

    return {
      provider: this.provider,
      storage_key: storageKey,
      upload_url: `https://${bucket}.s3.${region}.amazonaws.com/${storageKey}?X-Amz-Expires=300`,
      public_url: `https://${cdnHost}/${storageKey}`,
      upload_method: 'PUT',
      upload_fields: { 'Content-Type': req.mime_type },
      expires_in_seconds: 300,
    };
  }
}

export class CloudflareR2MediaAdapter implements IMediaStorageAdapter {
  readonly provider: MediaStorageProvider = 'cloudflare_r2';

  createUploadIntent(req: UploadIntentRequest): SignedUploadIntent {
    const accountId = process.env.CLOUDFLARE_R2_ACCOUNT_ID || 'demo-account';
    const bucket = process.env.CLOUDFLARE_R2_BUCKET || 'shopnix-r2-media';
    const cdnHost = process.env.CLOUDFLARE_R2_PUBLIC_DOMAIN || `cdn.shopnix.app`;
    const storageKey = buildTenantStorageKey(req.tenant_id, req.folder, req.file_name);

    return {
      provider: this.provider,
      storage_key: storageKey,
      upload_url: `https://${bucket}.${accountId}.r2.cloudflarestorage.com/${storageKey}?X-Amz-Expires=300`,
      public_url: `https://${cdnHost}/${storageKey}`,
      upload_method: 'PUT',
      upload_fields: { 'Content-Type': req.mime_type },
      expires_in_seconds: 300,
    };
  }
}

export class CloudinaryMediaAdapter implements IMediaStorageAdapter {
  readonly provider: MediaStorageProvider = 'cloudinary';

  createUploadIntent(req: UploadIntentRequest): SignedUploadIntent {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME || 'shopnix-cloud';
    const apiKey = process.env.CLOUDINARY_API_KEY || 'demo_key';
    const apiSecret = process.env.CLOUDINARY_API_SECRET || 'demo_secret';
    const storageKey = buildTenantStorageKey(req.tenant_id, req.folder, req.file_name);
    const timestamp = String(Math.floor(Date.now() / 1000));
    const publicId = storageKey.replace(/\.[^.]+$/, '');
    const signature = createHash('sha1')
      .update(`public_id=${publicId}&timestamp=${timestamp}${apiSecret}`)
      .digest('hex');

    return {
      provider: this.provider,
      storage_key: storageKey,
      upload_url: `https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`,
      public_url: `https://res.cloudinary.com/${cloudName}/image/upload/f_auto,q_auto/${publicId}`,
      upload_method: 'POST',
      upload_fields: {
        api_key: apiKey,
        timestamp,
        public_id: publicId,
        signature,
      },
      expires_in_seconds: 300,
    };
  }
}
