import { Global, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  TenantCreditWallet,
  TenantCreditWalletSchema,
  CreditLedger,
  CreditLedgerSchema,
} from './schemas/credit-wallet.schema';
import { CreditsService } from './credits.service';
import { CreditsController } from './credits.controller';

@Global()
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: TenantCreditWallet.name, schema: TenantCreditWalletSchema },
      { name: CreditLedger.name, schema: CreditLedgerSchema },
    ]),
  ],
  controllers: [CreditsController],
  providers: [CreditsService],
  exports: [CreditsService],
})
export class CreditsModule {}
