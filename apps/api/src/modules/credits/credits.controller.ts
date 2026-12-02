import { Controller, Get, Post, Param, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CreditsService } from './credits.service';

@ApiTags('Prepaid Credits Wallet')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('platform/tenants/:tenant_id/credits')
export class CreditsController {
  constructor(private readonly creditsService: CreditsService) {}

  @Get()
  @ApiOperation({ summary: 'Get tenant credit wallet balance and recent ledger entries' })
  async getWalletAndLedger(@Param('tenant_id') tenantId: string) {
    const [wallet, ledger] = await Promise.all([
      this.creditsService.getOrCreateWallet(tenantId),
      this.creditsService.getLedger(tenantId, 30),
    ]);
    return { success: true, data: { wallet, ledger } };
  }

  @Post('grant')
  @ApiOperation({ summary: 'Grant or top up tenant prepaid credits (idempotent)' })
  async grantCredits(
    @Param('tenant_id') tenantId: string,
    @Body()
    body: {
      amount_credits: number;
      transaction_type?: 'topup' | 'plan_grant' | 'refund';
      idempotency_key: string;
      reference_id?: string;
    }
  ) {
    const data = await this.creditsService.grantCredits({
      tenant_id: tenantId,
      amount_credits: body.amount_credits,
      transaction_type: body.transaction_type ?? 'topup',
      idempotency_key: body.idempotency_key,
      reference_id: body.reference_id,
    });
    return { success: true, data };
  }
}
