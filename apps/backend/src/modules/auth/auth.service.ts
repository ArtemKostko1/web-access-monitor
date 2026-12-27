import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { compare } from 'bcryptjs';
import { createHash, randomUUID } from 'node:crypto';
import type { Prisma } from '../../generated/prisma/client.js';
import { DatabaseService } from '../prisma/database.service.js';
import type { LoginDto } from './dto/auth.dto.js';
import type { UserDto } from '../users/dto/user.dto.js';

import type { TokenIdentity } from './types/token-payload.js';
import {
  ACCESS_TOKEN_TTL_SECONDS,
  REFRESH_SESSION_TTL_SECONDS,
} from './auth.config.js';

function tokenHash(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

const publicUser = {
  id: true,
  username: true,
  role: { select: { code: true } },
  blocked: true,
} as const;

function toUserDto(user: {
  id: number;
  username: string;
  role: { code: UserDto['role'] };
  blocked: boolean;
}): UserDto {
  return { ...user, role: user.role.code };
}

@Injectable()
export class AuthService {
  constructor(
    private readonly db: DatabaseService,
    private readonly jwt: JwtService,
  ) {}

  /** Issues a token pair for an active account with valid credentials. */
  async login(dto: LoginDto) {
    const user = await this.db.user.findUnique({
      where: { username: dto.username },
    });
    if (
      !user ||
      Buffer.byteLength(dto.password) > 72 ||
      !(await compare(dto.password, user.passwordHash))
    ) {
      throw new UnauthorizedException('Неверные данные пользователя');
    }
    if (user.blocked) {
      throw new ForbiddenException({
        statusCode: 403,
        code: 'ACCOUNT_BLOCKED',
        message: 'Учётная запись заблокирована',
      });
    }
    const pair = await this.issue(user.id);
    await this.db.$transaction(async (tx) => {
      await this.lockActiveUser(tx, user.id);
      await tx.refreshSession.create({ data: pair.session });
    });
    return pair.tokens;
  }

  private async lockActiveUser(tx: Prisma.TransactionClient, userId: number) {
    // Serialize session issuance with blocking, which updates the same user row.
    const users = await tx.$queryRaw<{ blocked: boolean }[]>`
      SELECT "blocked" FROM "User" WHERE "id" = ${userId} FOR UPDATE
    `;
    if (!users.length || users[0].blocked) throw new UnauthorizedException();
  }

  private async issue(userId: number) {
    const id = randomUUID();
    const [accessToken, refreshToken] = await Promise.all([
      this.jwt.signAsync(
        { sub: String(userId), type: 'access' },
        { expiresIn: ACCESS_TOKEN_TTL_SECONDS },
      ),
      this.jwt.signAsync(
        { sub: String(userId), type: 'refresh', jti: id },
        { expiresIn: REFRESH_SESSION_TTL_SECONDS },
      ),
    ]);
    return {
      tokens: { accessToken, refreshToken },
      session: {
        id,
        userId,
        tokenHash: tokenHash(refreshToken),
        expiresAt: new Date(Date.now() + REFRESH_SESSION_TTL_SECONDS * 1000),
      },
    };
  }

  private async verify(
    token: string,
    type: TokenIdentity['type'],
  ): Promise<TokenIdentity> {
    try {
      const identity = await this.jwt.verifyAsync<TokenIdentity>(token, {
        algorithms: ['HS256'],
      });
      if (
        identity.type !== type ||
        typeof identity.sub !== 'string' ||
        !/^[1-9]\d{0,9}$/.test(identity.sub) ||
        Number(identity.sub) > 2147483647 ||
        (type === 'refresh' && !identity.jti)
      )
        throw new Error();
      return identity;
    } catch {
      throw new UnauthorizedException('Недействительный токен');
    }
  }

  /** Consumes a refresh token and issues its replacement once. */
  async refresh(token: string) {
    const identity = await this.verify(token, 'refresh');
    const userId = Number(identity.sub);
    const pair = await this.issue(userId);
    await this.db.$transaction(async (tx) => {
      await this.lockActiveUser(tx, userId);
      const consumed = await tx.refreshSession.deleteMany({
        where: {
          id: identity.jti,
          userId,
          tokenHash: tokenHash(token),
          expiresAt: { gt: new Date() },
        },
      });
      if (consumed.count !== 1) throw new UnauthorizedException();
      await tx.refreshSession.create({ data: pair.session });
    });
    return pair.tokens;
  }

  /** Revokes the supplied refresh token. */
  async logout(token: string): Promise<void> {
    const identity = await this.verify(token, 'refresh');
    await this.db.refreshSession.deleteMany({
      where: {
        id: identity.jti,
        userId: Number(identity.sub),
        tokenHash: tokenHash(token),
      },
    });
  }

  /** Returns the current account or rejects access when it is blocked or missing. */
  async findActiveUser(userId: number): Promise<UserDto> {
    const user = await this.db.user.findUnique({
      where: { id: userId },
      select: publicUser,
    });
    if (!user || user.blocked) throw new UnauthorizedException();
    return toUserDto(user);
  }
}
