import { Schema, type Document } from 'mongoose';
import { snakeCaseSchemaPlugin } from '@shopnix/database';

export type MediaStorageProvider = 'aws_s3' | 'cloudinary' | 'cloudflare_r2';

export interface MediaAssetRecord {
  storage_provider: MediaStorageProvider;
  storage_key: string;
  public_url: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  width: number | null;
  height: number | null;
  alt_text: string;
  folder: string;
  uploaded_by: string | null;
  created_at?: Date;
  updated_at?: Date;
  deleted_at?: Date | null;
}

export type MediaAssetDocument = MediaAssetRecord & Document;

export const MediaAssetSchema = new Schema<MediaAssetRecord>(
  {
    storage_provider: {
      type: String,
      required: true,
      enum: ['aws_s3', 'cloudinary', 'cloudflare_r2'],
      default: 'aws_s3',
    },
    storage_key: { type: String, required: true, unique: true },
    public_url: { type: String, required: true },
    file_name: { type: String, required: true, trim: true },
    mime_type: { type: String, required: true },
    size_bytes: { type: Number, required: true, min: 1 },
    width: { type: Number, default: null },
    height: { type: Number, default: null },
    alt_text: { type: String, default: '' },
    folder: { type: String, default: 'general', index: true },
    uploaded_by: { type: String, default: null },
  },
  { collection: 'media_assets' }
);

snakeCaseSchemaPlugin(MediaAssetSchema);
MediaAssetSchema.index({ folder: 1, created_at: -1 });
