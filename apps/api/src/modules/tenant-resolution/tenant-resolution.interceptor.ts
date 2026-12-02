import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  ForbiddenException,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { randomUUID } from 'node:crypto';
import type { Request } from 'express';
import { TenantContextService } from '../../infrastructure/tenant-context/tenant-context.service';
import { TenantRegistryService } from '../tenant-registry/tenant-registry.service';

interface RequestWithAuthUser extends Request {
  user?: {
    userId?: string;
    tenantId?: string;
    organizationId?: string;
    actorType?: 'merchant_user' | 'platform_staff';
  };
}

/**
 * Super-Pro NestJS Tenant Resolution Interceptor.
 * Resolves verified tenant identity strictly from trusted Host headers (Storefront/Blog)
 * or authenticated JWT claims (Merchant Admin) — NEVER trusting client-supplied body/query tenant_id.
 * Wraps the entire RxJS handler stream inside AsyncLocalStorage (`TenantContextService.run`).
 */
@Injectable()
export class TenantResolutionInterceptor implements NestInterceptor {
  constructor(
    private readonly tenantRegistry: TenantRegistryService,
    private readonly tenantContext: TenantContextService
  ) {}

  async intercept(
    context: ExecutionContext,
    next: CallHandler
  ): Promise<Observable<unknown>> {
    const req = context.switchToHttp().getRequest<RequestWithAuthUser>();
    const requestId = String(req.headers['x-request-id'] || `req_${randomUUID()}`);

    const forwardedHost = req.headers['x-forwarded-host'];
    const rawHost =
      (Array.isArray(forwardedHost) ? forwardedHost[0] : forwardedHost) ||
      req.headers.host ||
      '';

    const authTenantId = req.user?.tenantId;
    const resolvedContext = authTenantId
      ? await this.tenantRegistry.resolveByAuthenticatedTenantId(
          authTenantId,
          req.user?.userId || 'unknown',
          req.user?.actorType || 'merchant_user',
          requestId
        )
      : await this.tenantRegistry.resolveByVerifiedHostname(rawHost, requestId);

    if (!resolvedContext) {
      throw new ForbiddenException({
        error_code: 'TENANT_RESOLUTION_FAILED',
        message: 'Could not resolve a verified tenant boundary.',
      });
    }

    return new Observable((subscriber) => {
      this.tenantContext.run(resolvedContext, () => {
        next.handle().subscribe({
          next: (val) => subscriber.next(val),
          error: (err) => subscriber.error(err),
          complete: () => subscriber.complete(),
        });
      });
    });
  }
}
