import {
  SetMetadata,
  Injectable,
  CanActivate,
  ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { TenantContextService } from '../../infrastructure/tenant-context/tenant-context.service';
import { EntitlementsService } from './entitlements.service';

export const REQUIRED_ENTITLEMENT_KEY = 'shopnix_required_entitlement';

/**
 * Route decorator enforcing authoritative server-side feature entitlements.
 * Example: `@RequireEntitlement('ecommerce')` or `@RequireEntitlement('blog')`
 */
export const RequireEntitlement = (featureKey: string) =>
  SetMetadata(REQUIRED_ENTITLEMENT_KEY, featureKey);

@Injectable()
export class EntitlementGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tenantContext: TenantContextService,
    private readonly entitlementsService: EntitlementsService
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredFeature = this.reflector.getAllAndOverride<string | undefined>(
      REQUIRED_ENTITLEMENT_KEY,
      [context.getHandler(), context.getClass()]
    );

    if (!requiredFeature) {
      return true;
    }

    const tenantCtx = this.tenantContext.getRequiredContext();
    await this.entitlementsService.assertFeatureEnabled(tenantCtx.tenant_id, requiredFeature);
    return true;
  }
}
