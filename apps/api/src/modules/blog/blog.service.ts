import { Injectable, NotFoundException } from '@nestjs/common';
import { TenantContextService } from '../../infrastructure/tenant-context/tenant-context.service';
import { TenantDatabaseService } from '../../infrastructure/database/tenant-database.service';
import { EntitlementsService } from '../entitlements/entitlements.service';
import { CacheInvalidationService } from '../../infrastructure/cache/cache-invalidation.service';
import {
  BlogPostSchema,
  type BlogPostRecord,
  type BlogPostStatus,
} from './schemas/blog-post.schema';

@Injectable()
export class BlogService {
  constructor(
    private readonly tenantContext: TenantContextService,
    private readonly tenantDb: TenantDatabaseService,
    private readonly entitlementsService: EntitlementsService,
    private readonly cacheInvalidation: CacheInvalidationService
  ) {}

  async listPosts(filters: { status?: BlogPostStatus; category?: string; search?: string } = {}) {
    const model = this.tenantDb.getModelForCurrentTenant<BlogPostRecord>(
      'BlogPost',
      BlogPostSchema
    );
    const query: Record<string, unknown> = { deleted_at: null };
    if (filters.status) query.status = filters.status;
    if (filters.category) query.category_slugs = filters.category.toLowerCase();
    if (filters.search) {
      query.$or = [
        { title: { $regex: filters.search, $options: 'i' } },
        { excerpt: { $regex: filters.search, $options: 'i' } },
      ];
    }
    return model.find(query).sort({ published_at: -1, created_at: -1 }).limit(50).exec();
  }

  async createPost(input: {
    title: string;
    slug?: string;
    excerpt?: string;
    content_blocks?: Array<Record<string, unknown>>;
    status?: BlogPostStatus;
    category_slugs?: string[];
    tag_slugs?: string[];
    featured_image_url?: string | null;
    seo_title?: string | null;
    seo_description?: string | null;
  }) {
    const ctx = this.tenantContext.getRequiredContext();
    await this.entitlementsService.assertQuotaAvailable(
      ctx.tenant_id,
      'max_blog_posts',
      'blog_post_count',
      1
    );

    const model = this.tenantDb.getModelForCurrentTenant<BlogPostRecord>(
      'BlogPost',
      BlogPostSchema
    );

    const slug = (input.slug || input.title)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');

    const status = input.status ?? 'draft';
    const created = await model.create({
      title: input.title,
      slug,
      excerpt: input.excerpt ?? '',
      content_blocks: input.content_blocks ?? [],
      status,
      author_id: ctx.actor_id ?? null,
      category_slugs: input.category_slugs ?? ['general'],
      tag_slugs: input.tag_slugs ?? [],
      featured_image_url: input.featured_image_url ?? null,
      reading_time_minutes: Math.max(1, Math.ceil((input.content_blocks?.length ?? 1) / 3)),
      published_at: status === 'published' ? new Date() : null,
      scheduled_for: null,
      seo_title: input.seo_title ?? input.title,
      seo_description: input.seo_description ?? input.excerpt ?? null,
      og_image_url: input.featured_image_url ?? null,
      canonical_url: null,
      view_count: 0,
    });

    await this.entitlementsService.incrementUsage(ctx.tenant_id, 'blog_post_count', 1);

    if (status === 'published') {
      await this.cacheInvalidation.triggerRevalidation({
        tenant_id: ctx.tenant_id,
        target_apps: ['blog_frontend'],
        tags: [`tenant:${ctx.tenant_id}:blog`, `tenant:${ctx.tenant_id}:blog:${slug}`],
        paths: [`/${slug}`, '/'],
      });
    }

    return created;
  }

  async publishPost(postId: string) {
    const ctx = this.tenantContext.getRequiredContext();
    const model = this.tenantDb.getModelForCurrentTenant<BlogPostRecord>(
      'BlogPost',
      BlogPostSchema
    );
    const post = await model.findOne({ _id: postId, deleted_at: null }).exec();
    if (!post) throw new NotFoundException('Blog post not found');

    post.status = 'published';
    post.published_at = new Date();
    await post.save();

    await this.cacheInvalidation.triggerRevalidation({
      tenant_id: ctx.tenant_id,
      target_apps: ['blog_frontend'],
      tags: [`tenant:${ctx.tenant_id}:blog`, `tenant:${ctx.tenant_id}:blog:${post.slug}`],
      paths: [`/${post.slug}`, '/'],
    });

    return post;
  }

  async getPublishedPostBySlug(slug: string) {
    const model = this.tenantDb.getModelForCurrentTenant<BlogPostRecord>(
      'BlogPost',
      BlogPostSchema
    );
    const post = await model
      .findOne({ slug: slug.toLowerCase(), status: 'published', deleted_at: null })
      .exec();
    if (!post) throw new NotFoundException('Article not found');
    return post;
  }
}
