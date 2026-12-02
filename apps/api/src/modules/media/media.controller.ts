import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { TenantResolutionInterceptor } from '../tenant-resolution/tenant-resolution.interceptor';
import { MediaService } from './media.service';
import type { MediaStorageProvider } from './schemas/media-asset.schema';

@ApiTags('Merchant Media Library (AWS S3 / R2 / Cloudinary)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@UseInterceptors(TenantResolutionInterceptor)
@Controller('merchant/media')
export class MediaController {
  constructor(private readonly mediaService: MediaService) {}

  @Post('upload-intent')
  @ApiOperation({
    summary: 'Verify tenant storage quota & generate pre-signed AWS S3 / R2 / Cloudinary upload URL',
  })
  async createUploadIntent(
    @Body()
    body: {
      file_name: string;
      mime_type: string;
      size_bytes: number;
      folder?: string;
      provider?: MediaStorageProvider;
    }
  ) {
    const data = await this.mediaService.createUploadIntent(body);
    return { success: true, data };
  }

  @Post('confirm')
  @ApiOperation({ summary: 'Confirm completed direct upload & record media metadata in tenant DB' })
  async confirmUpload(
    @Body()
    body: {
      storage_provider: MediaStorageProvider;
      storage_key: string;
      public_url: string;
      file_name: string;
      mime_type: string;
      size_bytes: number;
      width?: number | null;
      height?: number | null;
      alt_text?: string;
      folder?: string;
    }
  ) {
    const data = await this.mediaService.confirmUpload(body);
    return { success: true, data };
  }

  @Get()
  @ApiOperation({ summary: 'List tenant media assets' })
  async listAssets(@Query('folder') folder?: string) {
    const data = await this.mediaService.listAssets(folder);
    return { success: true, data };
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Soft-delete tenant media asset & reclaim storage quota' })
  async deleteAsset(@Param('id') id: string) {
    await this.mediaService.softDeleteAsset(id);
    return { success: true, message: 'Media asset deleted' };
  }
}
