import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  Query,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { TenantResolutionInterceptor } from '../tenant-resolution/tenant-resolution.interceptor';
import { EntitlementGuard, RequireEntitlement } from '../entitlements/entitlement.guard';
import { BlogService } from './blog.service';
import type { BlogPostStatus } from './schemas/blog-post.schema';

@ApiTags('Editorial Blog & CMS (Repo 2 Admin + Repo 4 Blog Frontend)')
@Controller()
@UseInterceptors(TenantResolutionInterceptor)
export class BlogController {
  constructor(private readonly blogService: BlogService) {}

  @Get('merchant/blog/posts')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, EntitlementGuard)
  @RequireEntitlement('module_blog')
  @ApiOperation({ summary: 'List tenant blog posts (draft, scheduled, published)' })
  async listMerchantPosts(
    @Query('status') status?: BlogPostStatus,
    @Query('category') category?: string,
    @Query('search') search?: string
  ) {
    const data = await this.blogService.listPosts({ status, category, search });
    return { success: true, data };
  }

  @Post('merchant/blog/posts')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, EntitlementGuard)
  @RequireEntitlement('module_blog')
  @ApiOperation({ summary: 'Create a blog post in tenant dedicated DB (enforces max_blog_posts quota)' })
  async createPost(
    @Body()
    body: {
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
    }
  ) {
    const data = await this.blogService.createPost(body);
    return { success: true, data };
  }

  @Post('merchant/blog/posts/:id/publish')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, EntitlementGuard)
  @RequireEntitlement('module_blog')
  @ApiOperation({ summary: 'Publish blog post & trigger Signed ISR Cache Invalidation to Repo 4' })
  async publishPost(@Param('id') id: string) {
    const data = await this.blogService.publishPost(id);
    return { success: true, data };
  }

  @Get('storefront/blog/posts')
  @ApiOperation({ summary: 'Public hostname-resolved published blog feed for Repo 4' })
  async listPublicPosts(@Query('category') category?: string, @Query('search') search?: string) {
    const data = await this.blogService.listPosts({ status: 'published', category, search });
    return { success: true, data };
  }

  @Get('storefront/blog/posts/:slug')
  @ApiOperation({ summary: 'Public hostname-resolved published blog article for Repo 4' })
  async getPublicPost(@Param('slug') slug: string) {
    const data = await this.blogService.getPublishedPostBySlug(slug);
    return { success: true, data };
  }
}
