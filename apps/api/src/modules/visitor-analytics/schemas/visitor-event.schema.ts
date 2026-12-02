import { Schema, type Document } from 'mongoose';
import { snakeCaseSchemaPlugin } from '@shopnix/database';

export type VisitorEventType =
  | 'page_view'
  | 'product_view'
  | 'add_to_cart'
  | 'checkout_start'
  | 'order_completed'
  | 'article_view'
  | 'article_scroll'
  | 'embedded_product_click';

export interface VisitorEventRecord {
  event_type: VisitorEventType;
  session_hash: string;
  visitor_hash: string;
  path: string;
  entity_type: 'store' | 'product' | 'category' | 'blog_post' | 'page' | null;
  entity_id: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  referrer_domain: string | null;
  device_type: 'desktop' | 'mobile' | 'tablet';
  country_code: string | null;
  scroll_depth_pct: number;
  duration_seconds: number;
  created_at?: Date;
}

export type VisitorEventDocument = VisitorEventRecord & Document;

export const VisitorEventSchema = new Schema<VisitorEventRecord>(
  {
    event_type: {
      type: String,
      required: true,
      enum: [
        'page_view',
        'product_view',
        'add_to_cart',
        'checkout_start',
        'order_completed',
        'article_view',
        'article_scroll',
        'embedded_product_click',
      ],
      index: true,
    },
    session_hash: { type: String, required: true, index: true },
    visitor_hash: { type: String, required: true, index: true },
    path: { type: String, required: true },
    entity_type: {
      type: String,
      enum: ['store', 'product', 'category', 'blog_post', 'page', null],
      default: null,
    },
    entity_id: { type: String, default: null },
    utm_source: { type: String, default: null, index: true },
    utm_medium: { type: String, default: null },
    utm_campaign: { type: String, default: null },
    referrer_domain: { type: String, default: null },
    device_type: { type: String, enum: ['desktop', 'mobile', 'tablet'], default: 'desktop' },
    country_code: { type: String, default: null },
    scroll_depth_pct: { type: Number, default: 0, min: 0, max: 100 },
    duration_seconds: { type: Number, default: 0, min: 0 },
  },
  { collection: 'analytics_events' }
);

snakeCaseSchemaPlugin(VisitorEventSchema, { softDelete: false });
VisitorEventSchema.index({ event_type: 1, created_at: -1 });
VisitorEventSchema.index({ created_at: -1 });
