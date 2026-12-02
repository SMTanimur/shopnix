import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { snakeCaseSchemaPlugin } from '@shopnix/database';

export type TenantDomainDocument = TenantDomain & Document;

@Schema({
  collection: 'tenant_domains',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class TenantDomain {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Tenant', required: true, index: true })
  tenant_id!: MongooseSchema.Types.ObjectId;

  @Prop({ required: true, lowercase: true, trim: true })
  hostname!: string;

  @Prop({
    required: true,
    enum: ['platform_subdomain', 'purchased_domain', 'custom_byod'],
    default: 'platform_subdomain',
  })
  domain_type!: 'platform_subdomain' | 'purchased_domain' | 'custom_byod';

  @Prop({
    required: true,
    enum: ['combined_edge', 'ecommerce_storefront', 'blog_frontend'],
    default: 'combined_edge',
  })
  routing_target!: 'combined_edge' | 'ecommerce_storefront' | 'blog_frontend';

  @Prop({ required: true, enum: ['subpath', 'subdomain'], default: 'subpath' })
  blog_routing_mode!: 'subpath' | 'subdomain';

  @Prop({ default: false })
  is_primary!: boolean;

  @Prop({ required: true, enum: ['pending', 'verified', 'failed'], default: 'pending' })
  verification_status!: 'pending' | 'verified' | 'failed';

  @Prop({ required: true })
  verification_txt_token!: string;

  @Prop({ required: true, enum: ['pending', 'issuing', 'active', 'expired', 'failed'], default: 'pending' })
  ssl_status!: 'pending' | 'issuing' | 'active' | 'expired' | 'failed';

  @Prop({ type: String, enum: ['namecheap', 'cloudflare', 'godaddy', 'sandbox', null], default: null })
  registrar_provider!: 'namecheap' | 'cloudflare' | 'godaddy' | 'sandbox' | null;

  @Prop({ type: String, default: null })
  registrar_order_id!: string | null;

  @Prop({ type: Date, default: null })
  registered_at!: Date | null;

  @Prop({ type: Date, default: null })
  expires_at!: Date | null;

  @Prop({ default: true })
  auto_renew!: boolean;

  @Prop({ type: Date, default: null })
  verified_at!: Date | null;

  @Prop({ type: Date, default: null })
  deleted_at!: Date | null;
}

export const TenantDomainSchema = SchemaFactory.createForClass(TenantDomain);
snakeCaseSchemaPlugin(TenantDomainSchema);
TenantDomainSchema.index(
  { hostname: 1 },
  { unique: true, partialFilterExpression: { deleted_at: null } }
);
TenantDomainSchema.index({ tenant_id: 1, is_primary: 1 });
