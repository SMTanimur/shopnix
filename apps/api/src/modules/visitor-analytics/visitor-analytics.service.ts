import { Injectable } from '@nestjs/common';
import { TenantDatabaseService } from '../../infrastructure/database/tenant-database.service';
import {
  VisitorEventSchema,
  type VisitorEventRecord,
} from './schemas/visitor-event.schema';

export interface VisitorAnalyticsSummary {
  live_active_visitors_5m: number;
  unique_visitors: number;
  total_sessions: number;
  total_page_views: number;
  conversion_funnel: {
    store_visits: number;
    product_views: number;
    add_to_cart: number;
    checkout_started: number;
    orders_completed: number;
    conversion_rate_pct: number;
  };
  blog_engagement: {
    article_views: number;
    avg_scroll_depth_pct: number;
    embedded_product_clicks: number;
  };
  top_traffic_sources: Array<{ source: string; visits: number }>;
  device_breakdown: Array<{ device_type: string; count: number }>;
}

/**
 * Pure funnel conversion rate helper for deterministic unit testing.
 */
export function calculateConversionRatePct(visits: number, ordersCompleted: number): number {
  if (visits <= 0) return 0;
  return Number(((ordersCompleted / visits) * 100).toFixed(2));
}

@Injectable()
export class VisitorAnalyticsService {
  constructor(private readonly tenantDb: TenantDatabaseService) {}

  async recordEvent(input: VisitorEventRecord): Promise<{ recorded: boolean }> {
    const model = this.tenantDb.getModelForCurrentTenant<VisitorEventRecord>(
      'VisitorEvent',
      VisitorEventSchema
    );
    await model.create(input);
    return { recorded: true };
  }

  async getSummary(days = 30): Promise<VisitorAnalyticsSummary> {
    const model = this.tenantDb.getModelForCurrentTenant<VisitorEventRecord>(
      'VisitorEvent',
      VisitorEventSchema
    );

    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000);

    const [
      liveVisitors,
      uniqueVisitors,
      uniqueSessions,
      eventCounts,
      blogStats,
      trafficSources,
      devices,
    ] = await Promise.all([
      model.distinct('visitor_hash', { created_at: { $gte: fiveMinAgo } }).exec(),
      model.distinct('visitor_hash', { created_at: { $gte: since } }).exec(),
      model.distinct('session_hash', { created_at: { $gte: since } }).exec(),
      model
        .aggregate<{ _id: string; count: number }>([
          { $match: { created_at: { $gte: since } } },
          { $group: { _id: '$event_type', count: { $sum: 1 } } },
        ])
        .exec(),
      model
        .aggregate<{ avg_scroll: number }>([
          { $match: { created_at: { $gte: since }, event_type: 'article_scroll' } },
          { $group: { _id: null, avg_scroll: { $avg: '$scroll_depth_pct' } } },
        ])
        .exec(),
      model
        .aggregate<{ _id: string; visits: number }>([
          { $match: { created_at: { $gte: since }, event_type: 'page_view' } },
          {
            $group: {
              _id: { $ifNull: ['$utm_source', { $ifNull: ['$referrer_domain', 'direct'] }] },
              visits: { $sum: 1 },
            },
          },
          { $sort: { visits: -1 } },
          { $limit: 10 },
        ])
        .exec(),
      model
        .aggregate<{ _id: string; count: number }>([
          { $match: { created_at: { $gte: since }, event_type: 'page_view' } },
          { $group: { _id: '$device_type', count: { $sum: 1 } } },
        ])
        .exec(),
    ]);

    const countMap = new Map<string, number>(eventCounts.map((e) => [e._id, e.count]));
    const pageViews = countMap.get('page_view') ?? 0;
    const productViews = countMap.get('product_view') ?? 0;
    const addToCart = countMap.get('add_to_cart') ?? 0;
    const checkoutStarted = countMap.get('checkout_start') ?? 0;
    const ordersCompleted = countMap.get('order_completed') ?? 0;

    return {
      live_active_visitors_5m: liveVisitors.length,
      unique_visitors: uniqueVisitors.length,
      total_sessions: uniqueSessions.length,
      total_page_views: pageViews,
      conversion_funnel: {
        store_visits: uniqueSessions.length,
        product_views: productViews,
        add_to_cart: addToCart,
        checkout_started: checkoutStarted,
        orders_completed: ordersCompleted,
        conversion_rate_pct: calculateConversionRatePct(uniqueSessions.length, ordersCompleted),
      },
      blog_engagement: {
        article_views: countMap.get('article_view') ?? 0,
        avg_scroll_depth_pct: Math.round(blogStats[0]?.avg_scroll ?? 0),
        embedded_product_clicks: countMap.get('embedded_product_click') ?? 0,
      },
      top_traffic_sources: trafficSources.map((t) => ({ source: t._id, visits: t.visits })),
      device_breakdown: devices.map((d) => ({ device_type: d._id, count: d.count })),
    };
  }
}
