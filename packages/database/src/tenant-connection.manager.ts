import mongoose, { type Connection, type Model, type Schema } from 'mongoose';
import { assertValidTenantDatabaseName } from './snake-case.plugin';

export interface ClusterPoolConfig {
  cluster_id: string;
  uri: string;
  max_pool_size?: number;
  min_pool_size?: number;
}

interface CachedTenantHandle {
  cluster_id: string;
  database_name: string;
  db: Connection;
  last_accessed_at: number;
}

/**
 * Multi-Cluster Pooled TenantConnectionManager.
 * Maintains ONE pooled Mongoose Connection per MongoDB cluster and switches logical
 * tenant databases via `useDb(dbName, { useCache: true })` with LRU handle eviction.
 */
export class TenantConnectionManager {
  private readonly clusterPools = new Map<string, Connection>();
  private readonly tenantHandles = new Map<string, CachedTenantHandle>();
  private readonly maxCachedTenants: number;

  constructor(options: { max_cached_tenants?: number } = {}) {
    this.maxCachedTenants = options.max_cached_tenants ?? 500;
  }

  async registerCluster(config: ClusterPoolConfig): Promise<Connection> {
    const existing = this.clusterPools.get(config.cluster_id);
    if (existing) return existing;

    const conn = await mongoose
      .createConnection(config.uri, {
        maxPoolSize: config.max_pool_size ?? 50,
        minPoolSize: config.min_pool_size ?? 5,
        serverSelectionTimeoutMS: 5000,
      })
      .asPromise();

    this.clusterPools.set(config.cluster_id, conn);
    return conn;
  }

  registerExistingClusterConnection(clusterId: string, connection: Connection): void {
    this.clusterPools.set(clusterId, connection);
  }

  getTenantConnection(clusterId: string, databaseName: string): Connection {
    assertValidTenantDatabaseName(databaseName);

    const cacheKey = `${clusterId}::${databaseName}`;
    const cached = this.tenantHandles.get(cacheKey);
    if (cached) {
      cached.last_accessed_at = Date.now();
      return cached.db;
    }

    const clusterConn = this.clusterPools.get(clusterId);
    if (!clusterConn) {
      throw new Error(`CLUSTER_NOT_REGISTERED: MongoDB cluster "${clusterId}" is not registered.`);
    }

    if (this.tenantHandles.size >= this.maxCachedTenants) {
      this.evictLeastRecentlyUsed();
    }

    const tenantDb = clusterConn.useDb(databaseName, { useCache: true });
    this.tenantHandles.set(cacheKey, {
      cluster_id: clusterId,
      database_name: databaseName,
      db: tenantDb,
      last_accessed_at: Date.now(),
    });

    return tenantDb;
  }

  getTenantModel<T>(
    clusterId: string,
    databaseName: string,
    modelName: string,
    schema: Schema<T>
  ): Model<T> {
    const tenantDb = this.getTenantConnection(clusterId, databaseName);
    const existing = tenantDb.models[modelName];
    if (existing) {
      return existing as unknown as Model<T>;
    }
    return tenantDb.model(modelName, schema) as unknown as Model<T>;
  }

  evictTenantHandle(clusterId: string, databaseName: string): boolean {
    return this.tenantHandles.delete(`${clusterId}::${databaseName}`);
  }

  getMetrics(): {
    registered_clusters: string[];
    cached_tenant_handles: number;
    max_cached_tenants: number;
  } {
    return {
      registered_clusters: Array.from(this.clusterPools.keys()),
      cached_tenant_handles: this.tenantHandles.size,
      max_cached_tenants: this.maxCachedTenants,
    };
  }

  async pingCluster(clusterId: string): Promise<boolean> {
    const conn = this.clusterPools.get(clusterId);
    if (!conn || !conn.db) return false;
    try {
      await conn.db.admin().ping();
      return true;
    } catch {
      return false;
    }
  }

  async closeAll(): Promise<void> {
    this.tenantHandles.clear();
    const closes = Array.from(this.clusterPools.values()).map((c) => c.close());
    await Promise.allSettled(closes);
    this.clusterPools.clear();
  }

  private evictLeastRecentlyUsed(): void {
    let oldestKey: string | null = null;
    let oldestTs = Number.POSITIVE_INFINITY;

    for (const [key, entry] of this.tenantHandles.entries()) {
      if (entry.last_accessed_at < oldestTs) {
        oldestTs = entry.last_accessed_at;
        oldestKey = key;
      }
    }

    if (oldestKey) {
      this.tenantHandles.delete(oldestKey);
    }
  }
}
