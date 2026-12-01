import { Injectable, OnModuleDestroy, Logger } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import type { Connection, Model, Schema } from 'mongoose';
import {
  TenantConnectionManager,
  type ClusterPoolConfig,
} from '../../../../packages/database/src';
import { TenantContextService } from '../tenant-context/tenant-context.service';

@Injectable()
export class TenantDatabaseService implements OnModuleDestroy {
  private readonly logger = new Logger(TenantDatabaseService.name);
  private readonly manager: TenantConnectionManager;

  constructor(
    @InjectConnection() private readonly defaultClusterConnection: Connection,
    private readonly tenantContext: TenantContextService
  ) {
    this.manager = new TenantConnectionManager({
      max_cached_tenants: Number(process.env.MAX_CACHED_TENANT_DBS || 500),
    });
    this.manager.registerExistingClusterConnection('cluster_default_01', this.defaultClusterConnection);
  }

  async registerShardCluster(config: ClusterPoolConfig): Promise<void> {
    await this.manager.registerCluster(config);
    this.logger.log(`Registered MongoDB tenant shard cluster: ${config.cluster_id}`);
  }

  getModelForCurrentTenant<T>(modelName: string, schema: Schema): Model<T> {
    const ctx = this.tenantContext.getRequiredContext();
    return this.manager.getTenantModel<T>(
      ctx.cluster_id || 'cluster_default_01',
      ctx.database_name,
      modelName,
      schema
    );
  }

  getModelForTenant<T>(
    clusterId: string,
    databaseName: string,
    modelName: string,
    schema: Schema
  ): Model<T> {
    return this.manager.getTenantModel<T>(clusterId, databaseName, modelName, schema);
  }

  getPoolMetrics() {
    return this.manager.getMetrics();
  }

  async pingCluster(clusterId = 'cluster_default_01'): Promise<boolean> {
    return this.manager.pingCluster(clusterId);
  }

  async onModuleDestroy(): Promise<void> {
    await this.manager.closeAll();
  }
}
