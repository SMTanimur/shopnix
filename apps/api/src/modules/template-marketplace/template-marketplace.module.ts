import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  MarketplaceTemplate,
  MarketplaceTemplateSchema,
  TemplateVersion,
  TemplateVersionSchema,
} from './schemas/template.schemas';
import { TemplateMarketplaceService } from './template-marketplace.service';
import { TemplateMarketplaceController } from './template-marketplace.controller';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: MarketplaceTemplate.name, schema: MarketplaceTemplateSchema },
      { name: TemplateVersion.name, schema: TemplateVersionSchema },
    ]),
  ],
  controllers: [TemplateMarketplaceController],
  providers: [TemplateMarketplaceService],
  exports: [TemplateMarketplaceService],
})
export class TemplateMarketplaceModule {}
