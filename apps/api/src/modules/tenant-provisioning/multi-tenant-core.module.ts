import { Global, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Tenant, TenantSchema } from '../tenant-registry/schemas/tenant.schema';
import {
  TenantDatabase,
  TenantDatabaseSchema,
} from '../tenant-registry/schemas/tenant-database.schema';
import {
  TenantDomain,
  TenantDomainSchema,
} from '../tenant-registry/schemas/tenant-domain.schema';
import {
  ProvisioningJob,
  ProvisioningJobSchema,
} from './schemas/provisioning-job.schema';
import { TenantContextService } from '../../infrastructure/tenant-context/tenant-context.service';
import { TenantDatabaseService } from '../../infrastructure/database/tenant-database.service';
import { SsoWorkspaceSwitcherService } from '../../infrastructure/sso-switcher/sso-workspace-switcher.service';
import { CacheInvalidationService } from '../../infrastructure/cache/cache-invalidation.service';
import { TenantRegistryService } from '../tenant-registry/tenant-registry.service';
import { TenantResolutionInterceptor } from '../tenant-resolution/tenant-resolution.interceptor';
import { TenantProvisioningService } from './tenant-provisioning.service';
import { TenantPlatformController } from './tenant-platform.controller';

@Global()
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Tenant.name, schema: TenantSchema },
      { name: TenantDatabase.name, schema: TenantDatabaseSchema },
      { name: TenantDomain.name, schema: TenantDomainSchema },
      { name: ProvisioningJob.name, schema: ProvisioningJobSchema },
    ]),
  ],
  controllers: [TenantPlatformController],
  providers: [
    TenantContextService,
    TenantDatabaseService,
    SsoWorkspaceSwitcherService,
    CacheInvalidationService,
    TenantRegistryService,
    TenantResolutionInterceptor,
    TenantProvisioningService,
  ],
  exports: [
    TenantContextService,
    TenantDatabaseService,
    SsoWorkspaceSwitcherService,
    CacheInvalidationService,
    TenantRegistryService,
    TenantResolutionInterceptor,
    TenantProvisioningService,
  ],
})
export class MultiTenantCoreModule {}
