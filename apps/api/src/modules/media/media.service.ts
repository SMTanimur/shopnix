import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { TenantContextService } from '../../infrastructure/tenant-context/tenant-context.service';
import { TenantDatabaseService } from '../../infrastructure/database/tenant-database.service';
import { EntitlementsService } from '../entitlements/entitlements.service';
import {
  MediaAssetSchema,
  type MediaAssetRecord,
  type MediaStorageProvider,
} from './schemas/media-asset.schema';
import {
  AwsS3MediaAdapter,
  CloudflareR2MediaAdapter,
  CloudinaryMediaAdapter,
  assertTenantOwnedStorageKey,
  type IMediaStorageAdapter,
  type SignedUploadIntent,
} from './media-storage.adapters';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
  'application/pdf',
]);
const MAX_SINGLE_FILE_BYTES = 25 * 1024 * 1024; // 25 MB

@Injectable()
export class MediaService {
  private readonly adapters: Readonly<Record<MediaStorageProvider, IMediaStorageAdapter>> = {
    aws_s3: new AwsS3MediaAdapter(),
    cloudflare_r2: new CloudflareR2MediaAdapter(),
    cloudinary: new CloudinaryMediaAdapter(),
  };

  constructor(
    private readonly tenantContext: TenantContextService,
    private readonly tenantDb: TenantDatabaseService,
    private readonly entitlementsService: EntitlementsService
  ) {}

  async createUploadIntent(input: {
    file_name: string;
    mime_type: string;
    size_bytes: number;
    folder?: string;
    provider?: MediaStorageProvider;
  }): Promise<SignedUploadIntent> {
    if (!ALLOWED_MIME_TYPES.has(input.mime_type)) {
      throw new BadRequestException({
        error_code: 'UNSUPPORTED_MEDIA_TYPE',
        message: `MIME type "${input.mime_type}" is not permitted.`,
      });
    }

    if (input.size_bytes <= 0 || input.size_bytes > MAX_SINGLE_FILE_BYTES) {
      throw new BadRequestException({
        error_code: 'INVALID_FILE_SIZE',
        message: 'File size must be between 1 byte and 25 MB.',
      });
    }

    const ctx = this.tenantContext.getRequiredContext();

    // Atomic storage quota enforcement before issuing any signed upload URL
    await this.entitlementsService.assertQuotaAvailable(
      ctx.tenant_id,
      'max_storage_bytes',
      'storage_bytes',
      input.size_bytes
    );

    const provider: MediaStorageProvider =
      input.provider ??
      ((process.env.DEFAULT_MEDIA_PROVIDER as MediaStorageProvider | undefined) || 'aws_s3');

    return this.adapters[provider].createUploadIntent({
      tenant_id: ctx.tenant_id,
      file_name: input.file_name,
      mime_type: input.mime_type,
      size_bytes: input.size_bytes,
      folder: input.folder || 'general',
    });
  }

  async confirmUpload(input: {
    storage_provider: MediaStorageProvider;
    storage_key: string;
    public_url: string;
    file_name: string;
    mime_type: string;
    size_bytes: number;
    width?: number | null;
    height?: number | null;
    alt_text?: string;
    folder?: string;
  }) {
    const ctx = this.tenantContext.getRequiredContext();
    assertTenantOwnedStorageKey(ctx.tenant_id, input.storage_key);

    const model = this.tenantDb.getModelForCurrentTenant<MediaAssetRecord>(
      'MediaAsset',
      MediaAssetSchema
    );

    const created = await model.create({
      storage_provider: input.storage_provider,
      storage_key: input.storage_key,
      public_url: input.public_url,
      file_name: input.file_name,
      mime_type: input.mime_type,
      size_bytes: input.size_bytes,
      width: input.width ?? null,
      height: input.height ?? null,
      alt_text: input.alt_text ?? '',
      folder: input.folder ?? 'general',
      uploaded_by: ctx.actor_id ?? null,
    });

    await this.entitlementsService.incrementUsage(ctx.tenant_id, 'storage_bytes', input.size_bytes);
    return created;
  }

  async listAssets(folder?: string) {
    const model = this.tenantDb.getModelForCurrentTenant<MediaAssetRecord>(
      'MediaAsset',
      MediaAssetSchema
    );
    const query: Record<string, unknown> = { deleted_at: null };
    if (folder) query.folder = folder;
    return model.find(query).sort({ created_at: -1 }).limit(100).exec();
  }

  async softDeleteAsset(assetId: string): Promise<void> {
    const ctx = this.tenantContext.getRequiredContext();
    const model = this.tenantDb.getModelForCurrentTenant<MediaAssetRecord>(
      'MediaAsset',
      MediaAssetSchema
    );
    const asset = await model.findOne({ _id: assetId, deleted_at: null }).exec();
    if (!asset) {
      throw new NotFoundException('Media asset not found');
    }
    assertTenantOwnedStorageKey(ctx.tenant_id, asset.storage_key);
    asset.deleted_at = new Date();
    await asset.save();
    await this.entitlementsService.incrementUsage(ctx.tenant_id, 'storage_bytes', -asset.size_bytes);
  }
}
