import { Injectable, ForbiddenException } from '@nestjs/common';
import {
  TenantContextStore,
  type ResolvedTenantContext,
} from '../../../../packages/database/src';

/**
 * NestJS Singleton Provider wrapping AsyncLocalStorage (CLS).
 * Zero Scope.REQUEST overhead; works seamlessly in HTTP guards & BullMQ workers.
 */
@Injectable()
export class TenantContextService {
  private readonly store = new TenantContextStore();

  run<T>(context: ResolvedTenantContext, callback: () => T): T {
    return this.store.run(context, callback);
  }

  getContext(): ResolvedTenantContext | undefined {
    return this.store.getContext();
  }

  getRequiredContext(): ResolvedTenantContext {
    try {
      return this.store.getRequiredContext();
    } catch {
      throw new ForbiddenException({
        error_code: 'TENANT_CONTEXT_MISSING',
        message: 'Verified tenant context is required for this operation.',
      });
    }
  }
}
