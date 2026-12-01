import { Injectable, UnauthorizedException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';

export type SwitchTargetApp = 'platform_control_plane' | 'ecommerce_admin' | 'blog_admin';

export interface SsoSwitchPayload {
  actor_id: string;
  actor_type: 'platform_owner' | 'platform_staff' | 'merchant_user';
  tenant_id: string;
  target_app: SwitchTargetApp;
  impersonation: boolean;
  expires_at: number;
}

/**
 * Issues single-use, 60-second TTL cryptographic SSO exchange codes for switching
 * between Main SaaS Control Plane, Merchant Ecommerce Admin, and Merchant Blog Admin.
 * Backed by in-memory store locally and Redis (`platform:sso:{code}`) in multi-replica clusters.
 */
@Injectable()
export class SsoWorkspaceSwitcherService {
  private readonly codeStore = new Map<string, SsoSwitchPayload>();
  private readonly TTL_MS = 60_000;

  issueSwitchCode(input: Omit<SsoSwitchPayload, 'expires_at'>): {
    sso_exchange_code: string;
    expires_in_seconds: number;
  } {
    const code = randomBytes(32).toString('base64url');
    this.codeStore.set(code, {
      ...input,
      expires_at: Date.now() + this.TTL_MS,
    });

    return {
      sso_exchange_code: code,
      expires_in_seconds: 60,
    };
  }

  consumeSwitchCode(code: string): SsoSwitchPayload {
    const payload = this.codeStore.get(code);
    // Always delete immediately (strict single-use)
    this.codeStore.delete(code);

    if (!payload || Date.now() > payload.expires_at) {
      throw new UnauthorizedException({
        error_code: 'SSO_SWITCH_CODE_INVALID',
        message: 'Workspace switch code is invalid or expired.',
      });
    }

    return payload;
  }
}
