import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import configuration from './config/configuration';
import { DatabaseModule } from './database/database.module';
import { LoggerModule } from './common/logger/logger.module';
import { HealthModule } from './modules/health/health.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { MultiTenantCoreModule } from './modules/tenant-provisioning/multi-tenant-core.module';
import { EntitlementsModule } from './modules/entitlements/entitlements.module';
import { BillingModule } from './modules/billing/billing.module';
import { TemplateMarketplaceModule } from './modules/template-marketplace/template-marketplace.module';
import { CreditsModule } from './modules/credits/credits.module';
import { VisitorAnalyticsModule } from './modules/visitor-analytics/visitor-analytics.module';
import { MediaModule } from './modules/media/media.module';
import { DomainsModule } from './modules/domains/domains.module';
import { BlogModule } from './modules/blog/blog.module';
import { AIModule } from './modules/ai/ai.module';
import { AutomationModule } from './modules/automation/automation.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
    }),
    LoggerModule,
    DatabaseModule,
    MultiTenantCoreModule,
    EntitlementsModule,
    CreditsModule,
    BillingModule,
    TemplateMarketplaceModule,
    VisitorAnalyticsModule,
    MediaModule,
    DomainsModule,
    BlogModule,
    HealthModule,
    AuthModule,
    UsersModule,
    AIModule,
    AutomationModule,
  ],
})
export class AppModule {}
