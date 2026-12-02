import type { Connection } from 'mongoose';
import type { TenantMigrationDefinition } from '@shopnix/database';

/**
 * Initial per-tenant database migrations (v1) executed during Step 6 of Tenant Provisioning.
 * Creates core strict snake_case collections and indexes inside `tenant_{id}_{slug}`.
 */
export const TENANT_INITIAL_MIGRATIONS: ReadonlyArray<TenantMigrationDefinition> = [
  {
    version: 1,
    name: '001_init_ecommerce_and_blog_collections',
    checksum: 'sha256_v1_init_ecom_blog_snake_case',
    up: async (tenantDb: Connection): Promise<void> => {
      const db = tenantDb.db;
      if (!db) {
        throw new Error('TENANT_DB_HANDLE_UNAVAILABLE');
      }

      const collections = [
        'products',
        'product_categories',
        'product_variants',
        'inventories',
        'orders',
        'customers',
        'coupons',
        'blog_posts',
        'blog_categories',
        'blog_tags',
        'pages',
        'media_assets',
        'themes',
        'navigations',
        'store_settings',
        'analytics_events',
      ];

      const existingInfos = await db.listCollections({}, { nameOnly: true }).toArray();
      const existingNames = new Set(existingInfos.map((c) => c.name));

      for (const coll of collections) {
        if (!existingNames.has(coll)) {
          await db.createCollection(coll);
        }
      }

      // Core unique & compound indexes (all strictly snake_case)
      await Promise.all([
        db.collection('products').createIndex({ slug: 1 }, { unique: true, sparse: true }),
        db.collection('products').createIndex({ sku: 1 }, { unique: true, sparse: true }),
        db.collection('orders').createIndex({ order_number: 1 }, { unique: true, sparse: true }),
        db.collection('orders').createIndex({ idempotency_key: 1 }, { unique: true, sparse: true }),
        db.collection('blog_posts').createIndex({ slug: 1 }, { unique: true, sparse: true }),
        db.collection('blog_posts').createIndex({ status: 1, published_at: -1 }),
        db.collection('pages').createIndex({ slug: 1 }, { unique: true, sparse: true }),
        db.collection('store_settings').createIndex({ key: 1 }, { unique: true }),
        db.collection('navigations').createIndex({ location: 1 }, { unique: true }),
        db.collection('media_assets').createIndex({ storage_key: 1 }, { unique: true, sparse: true }),
      ]);
    },
  },
];
