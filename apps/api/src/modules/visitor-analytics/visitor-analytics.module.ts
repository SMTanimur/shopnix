import { Module } from '@nestjs/common';
import { VisitorAnalyticsService } from './visitor-analytics.service';
import { VisitorAnalyticsController } from './visitor-analytics.controller';

@Module({
  controllers: [VisitorAnalyticsController],
  providers: [VisitorAnalyticsService],
  exports: [VisitorAnalyticsService],
})
export class VisitorAnalyticsModule {}
