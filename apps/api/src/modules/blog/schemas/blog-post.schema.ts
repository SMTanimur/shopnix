import { Schema, type Document } from 'mongoose';
import { snakeCaseSchemaPlugin } from '@shopnix/database';

export type BlogPostStatus = 'draft' | 'scheduled' | 'published' | 'archived';

export interface BlogPostRecord {
  title: string;
  slug: string;
  excerpt: string;
  content_blocks: Array<Record<string, unknown>>;
  status: BlogPostStatus;
  author_id: string | null;
  category_slugs: string[];
  tag_slugs: string[];
  featured_image_url: string | null;
  reading_time_minutes: number;
  published_at: Date | null;
  scheduled_for: Date | null;
  seo_title: string | null;
  seo_description: string | null;
  og_image_url: string | null;
  canonical_url: string | null;
  view_count: number;
  created_at?: Date;
  updated_at?: Date;
  deleted_at?: Date | null;
}

export type BlogPostDocument = BlogPostRecord & Document;

export const BlogPostSchema = new Schema<BlogPostRecord>(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    excerpt: { type: String, default: '' },
    content_blocks: { type: [Schema.Types.Mixed], default: [] },
    status: {
      type: String,
      required: true,
      enum: ['draft', 'scheduled', 'published', 'archived'],
      default: 'draft',
      index: true,
    },
    author_id: { type: String, default: null },
    category_slugs: { type: [String], default: [], index: true },
    tag_slugs: { type: [String], default: [], index: true },
    featured_image_url: { type: String, default: null },
    reading_time_minutes: { type: Number, default: 1, min: 1 },
    published_at: { type: Date, default: null, index: true },
    scheduled_for: { type: Date, default: null },
    seo_title: { type: String, default: null },
    seo_description: { type: String, default: null },
    og_image_url: { type: String, default: null },
    canonical_url: { type: String, default: null },
    view_count: { type: Number, default: 0, min: 0 },
  },
  { collection: 'blog_posts' }
);

snakeCaseSchemaPlugin(BlogPostSchema);
BlogPostSchema.index({ status: 1, published_at: -1 });
BlogPostSchema.index({ title: 'text', excerpt: 'text' });
