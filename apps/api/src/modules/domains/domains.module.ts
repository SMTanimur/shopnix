import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  TenantDomain,
  TenantDomainSchema,
} from '../tenant-registry/schemas/tenant-domain.schema';
import { Tenant, TenantSchema } from '../tenant-registry/schemas/tenant.schema';
import { DomainsService } from './domains.service';
import { DomainsController } from './domains.controller';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: TenantDomain.name, schema: TenantDomainSchema },
      { name: Tenant.name, schema: TenantSchema },
    ]),
  ],
  controllers: [DomainsController],
  providers: [DomainsService],
  exports: [DomainsService],
})
export class DomainsModule {}
