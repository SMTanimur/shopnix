import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import * as bcrypt from 'bcrypt';
import Redis from 'ioredis';
import { User, type UserDocument } from '../users/user.schema';
import { UsersService } from '../users/users.service';
import type { LoginInput, RegisterInput } from '@shopnix/schemas';
import type { AuthTokens, JwtPayload } from '@shopnix/types';

export interface PlatformAuthResult {
  user: {
    id: string;
    first_name: string;
    last_name: string;
    email: string;
    phone_number: string;
    role: string;
    tenant_id: string;
  };
  tokens: AuthTokens;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private redisClient: Redis | null = null;
  private tokenStoreFallback = new Map<string, { userId: string; expiresAt: number }>();

  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService
  ) {
    this.initRedis();
  }

  private initRedis(): void {
    try {
      const host = this.configService.get<string>('redis.host', 'localhost');
      const port = this.configService.get<number>('redis.port', 6379);
      const password = this.configService.get<string>('redis.password');

      this.redisClient = new Redis({
        host,
        port,
        password,
        lazyConnect: true,
        maxRetriesPerRequest: 1,
      });

      this.redisClient.connect().catch(() => {
        this.logger.warn('Redis connection unavailable; using in-memory fallback for refresh tokens.');
        this.redisClient = null;
      });
    } catch {
      this.redisClient = null;
    }
  }

  async register(input: RegisterInput): Promise<PlatformAuthResult> {
    const existingUser = await this.usersService.findByEmail(input.email);
    if (existingUser) {
      throw new ConflictException('An account with this email address already exists');
    }

    const salt = await bcrypt.genSalt(12);
    const passwordHash = await bcrypt.hash(input.password, salt);

    const tenantId = new Types.ObjectId();
    const userId = new Types.ObjectId();

    const createdUser = await this.userModel.create({
      _id: userId,
      first_name: input.first_name,
      last_name: input.last_name,
      email: input.email.toLowerCase(),
      password_hash: passwordHash,
      phone_number: input.phone_number,
      role: 'owner',
      organization_id: tenantId,
      is_active: true,
    });

    const tokens = await this.generateTokens({
      sub: String(createdUser._id),
      email: createdUser.email,
      role: createdUser.role,
      org_id: String(createdUser.organization_id),
      first_name: createdUser.first_name,
      last_name: createdUser.last_name,
    });

    return {
      user: {
        id: String(createdUser._id),
        first_name: createdUser.first_name,
        last_name: createdUser.last_name,
        email: createdUser.email,
        phone_number: createdUser.phone_number,
        role: createdUser.role,
        tenant_id: String(createdUser.organization_id),
      },
      tokens,
    };
  }

  async login(input: LoginInput): Promise<PlatformAuthResult> {
    const user = await this.usersService.findByEmail(input.email);
    if (!user || !user.is_active) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const isPasswordValid = await bcrypt.compare(input.password, user.password_hash);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    user.last_login_at = new Date();
    await user.save();

    const tokens = await this.generateTokens({
      sub: String(user._id),
      email: user.email,
      role: user.role,
      org_id: String(user.organization_id),
      first_name: user.first_name,
      last_name: user.last_name,
    });

    return {
      user: {
        id: String(user._id),
        first_name: user.first_name,
        last_name: user.last_name,
        email: user.email,
        phone_number: user.phone_number,
        role: user.role,
        tenant_id: String(user.organization_id),
      },
      tokens,
    };
  }

  async refreshTokens(refreshToken: string): Promise<AuthTokens> {
    try {
      const refreshSecret = this.configService.get<string>(
        'jwt.refreshSecret',
        'dev-refresh-secret-key-shopnix-development-min-32-chars-long'
      );
      const payload = this.jwtService.verify<JwtPayload>(refreshToken, {
        secret: refreshSecret,
      });

      const isStored = await this.verifyRefreshTokenStore(payload.sub, refreshToken);
      if (!isStored) {
        throw new UnauthorizedException('Refresh token has been revoked');
      }

      const user = await this.usersService.findById(payload.sub);
      if (!user || !user.is_active) {
        throw new UnauthorizedException('User account is inactive');
      }

      return this.generateTokens({
        sub: String(user._id),
        email: user.email,
        role: user.role,
        org_id: String(user.organization_id),
        first_name: user.first_name,
        last_name: user.last_name,
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }
  }

  async revokeRefreshToken(userId: string): Promise<void> {
    const key = `platform:refresh_token:${userId}`;
    if (this.redisClient) {
      await this.redisClient.del(key).catch(() => undefined);
    }
    this.tokenStoreFallback.delete(key);
  }

  private async generateTokens(payload: JwtPayload): Promise<AuthTokens> {
    const accessSecret = this.configService.get<string>(
      'jwt.secret',
      'dev-secret-key-shopnix-development-min-32-chars-long'
    );
    const refreshSecret = this.configService.get<string>(
      'jwt.refreshSecret',
      'dev-refresh-secret-key-shopnix-development-min-32-chars-long'
    );

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload, { secret: accessSecret, expiresIn: 900 }),
      this.jwtService.signAsync(payload, { secret: refreshSecret, expiresIn: 604800 }),
    ]);

    const key = `platform:refresh_token:${payload.sub}`;
    if (this.redisClient) {
      await this.redisClient.set(key, refreshToken, 'EX', 604800).catch(() => undefined);
    }
    this.tokenStoreFallback.set(key, {
      userId: payload.sub,
      expiresAt: Date.now() + 604800 * 1000,
    });

    return {
      access_token: accessToken,
      refresh_token: refreshToken,
      token_type: 'Bearer',
      expires_in: 900,
    };
  }

  private async verifyRefreshTokenStore(userId: string, token: string): Promise<boolean> {
    const key = `platform:refresh_token:${userId}`;
    if (this.redisClient) {
      const stored = await this.redisClient.get(key).catch(() => null);
      if (stored) return stored === token;
    }
    const fallback = this.tokenStoreFallback.get(key);
    return Boolean(fallback && fallback.expiresAt > Date.now());
  }
}
