import { Injectable, Logger } from '@nestjs/common';
import { signHmacPayload } from '@shopnix/auth';

export interface RevalidationEvent {
  tenant_id: string;
  target_apps: Array<'ecommerce_storefront' | 'blog_frontend'>;
  tags: string[];
  paths?: string[];
}

/**
 * Signed On-Demand ISR Cache Invalidation Bus.
 * Dispatches HMAC-SHA256 signed POST /api/revalidate requests to Repo 3 & Repo 4
 * whenever products, blog posts, themes, or domains mutate.
 */
@Injectable()
export class CacheInvalidationService {
  private readonly logger = new Logger(CacheInvalidationService.name);
  private readonly secret =
    process.env.REVALIDATION_SECRET || 'shopnix_dev_revalidation_hmac_secret';

  async triggerRevalidation(event: RevalidationEvent): Promise<{
    dispatched_targets: string[];
    signature_header: string;
    timestamp: number;
  }> {
    const timestamp = Math.floor(Date.now() / 1000);
    const body = JSON.stringify({
      tenant_id: event.tenant_id,
      tags: event.tags,
      paths: event.paths ?? [],
    });
    const signature = signHmacPayload(body, this.secret, timestamp);

    const targets: string[] = [];
    if (event.target_apps.includes('ecommerce_storefront') && process.env.STOREFRONT_REVALIDATE_URL) {
      targets.push(process.env.STOREFRONT_REVALIDATE_URL);
    }
    if (event.target_apps.includes('blog_frontend') && process.env.BLOG_REVALIDATE_URL) {
      targets.push(process.env.BLOG_REVALIDATE_URL);
    }

    await Promise.allSettled(
      targets.map(async (url) => {
        try {
          await fetch(url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Shopnix-Signature': signature,
              'X-Shopnix-Timestamp': String(timestamp),
            },
            body,
          });
        } catch (err: unknown) {
          this.logger.warn(
            `ISR revalidation webhook failed for ${url}: ${err instanceof Error ? err.message : String(err)}`
          );
        }
      })
    );

    return {
      dispatched_targets: targets,
      signature_header: signature,
      timestamp,
    };
  }
}
