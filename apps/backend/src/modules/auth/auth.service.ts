import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { compare, hash } from 'bcryptjs';
import { createHash, randomUUID } from 'node:crypto';
import type { Prisma } from '../../generated/prisma/client.js';
import { DatabaseService } from '../prisma/database.service.js';
import type { LoginDto } from './dto/auth.dto.js';
import type { UserDto } from '../users/dto/user.dto.js';
import { publicUser, toUserDto } from '../users/user-public.js';

import type { TokenIdentity } from './types/token-payload.js';
import {
  ACCESS_TOKEN_TTL_SECONDS,
  REFRESH_SESSION_TTL_SECONDS,
} from './auth.config.js';

function tokenHash(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

const activeUser = {
  ...publicUser,
  mustChangePassword: true,
  deletedAt: true,
} as const;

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
    if (user.deletedAt) throw new UnauthorizedException();
    if (user.blocked) {
      throw new ForbiddenException({
        statusCode: 403,
        code: 'ACCOUNT_BLOCKED',
        message: 'Учётная запись заблокирована',
      });
    }
    const pair = await this.issue(user.id);
    const mustChangePassword = await this.db.$transaction(async (tx) => {
      const locked = await this.lockActiveUser(tx, user.id);
      if (locked.passwordHash !== user.passwordHash)
        throw new UnauthorizedException();
      await tx.refreshSession.create({ data: pair.session });
      return locked.mustChangePassword;
    });
    return { ...pair.tokens, mustChangePassword };
  }

  private async lockActiveUser(tx: Prisma.TransactionClient, userId: number) {
    // Serialize session issuance with blocking, which updates the same user row.
    const users = await tx.$queryRaw<
      {
        blocked: boolean;
        mustChangePassword: boolean;
        deletedAt: Date | null;
        passwordHash: string;
      }[]
    >`
      SELECT "blocked", "mustChangePassword", "deletedAt", "passwordHash" FROM "User" WHERE "id" = ${userId} FOR UPDATE
    `;
    if (!users.length || users[0].blocked || users[0].deletedAt)
      throw new UnauthorizedException();
    return users[0];
  }

  private async issue(userId: number, id: string = randomUUID()) {
    const [accessToken, refreshToken] = await Promise.all([
      this.jwt.signAsync(
        { sub: String(userId), type: 'access', sid: id },
        { expiresIn: ACCESS_TOKEN_TTL_SECONDS },
      ),
      this.jwt.signAsync(
        { sub: String(userId), type: 'refresh', jti: id, nonce: randomUUID() },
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
        ignoreExpiration: type === 'refresh',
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
  async refresh(token: string, active = false) {
    const identity = await this.verify(token, 'refresh');
    const userId = Number(identity.sub);
    const pair = await this.issue(userId, identity.jti);
    const mustChangePassword = await this.db.$transaction(async (tx) => {
      const user = await this.lockActiveUser(tx, userId);
      const session = await tx.refreshSession.findUnique({
        where: { id: identity.jti },
      });
      if (
        !session ||
        session.userId !== userId ||
        session.tokenHash !== tokenHash(token)
      )
        throw new UnauthorizedException();
      this.checkInactivity(session.lastActivityAt);
      if (session.expiresAt <= new Date()) throw new UnauthorizedException();
      await tx.refreshSession.update({
        where: { id: session.id },
        data: {
          tokenHash: pair.session.tokenHash,
          expiresAt: pair.session.expiresAt,
          ...(active ? { lastActivityAt: new Date() } : {}),
        },
      });
      return user.mustChangePassword;
    });
    return { ...pair.tokens, mustChangePassword };
  }

  async changePassword(
    userId: number,
    sessionId: string,
    password: string,
  ): Promise<void> {
    const passwordHash = await hash(password, 10);
    await this.db.$transaction(async (tx) => {
      const user = await this.lockActiveUser(tx, userId);
      const session = await tx.refreshSession.findUnique({
        where: { id: sessionId },
      });
      if (
        !user.mustChangePassword ||
        !session ||
        session.userId !== userId ||
        session.expiresAt <= new Date()
      )
        throw new UnauthorizedException();
      this.checkInactivity(session.lastActivityAt);
      if (await compare(password, user.passwordHash)) {
        throw new BadRequestException({
          statusCode: 400,
          code: 'PASSWORD_UNCHANGED',
          message: 'Новый пароль должен отличаться от временного',
        });
      }
      await tx.user.update({
        where: { id: userId },
        data: { passwordHash, mustChangePassword: false },
      });
      await tx.refreshSession.deleteMany({ where: { userId } });
    });
  }

  private checkInactivity(lastActivityAt: Date) {
    if (Date.now() - lastActivityAt.getTime() >= 60 * 60 * 1000) {
      throw new UnauthorizedException({
        statusCode: 401,
        code: 'SESSION_INACTIVE',
        message: 'Session expired due to inactivity',
      });
    }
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
  async findActiveUser(
    userId: number,
    sessionId?: string,
  ): Promise<UserDto & { mustChangePassword: boolean; sessionId?: string }> {
    if (sessionId) {
      const session = await this.db.refreshSession.findUnique({
        where: { id: sessionId },
      });
      if (
        !session ||
        session.userId !== userId ||
        session.expiresAt <= new Date()
      )
        throw new UnauthorizedException();
      this.checkInactivity(session.lastActivityAt);
    }
    const user = await this.db.user.findUnique({
      where: { id: userId },
      select: activeUser,
    });
    if (!user || user.blocked || user.deletedAt)
      throw new UnauthorizedException();
    return {
      ...toUserDto(user),
      mustChangePassword: user.mustChangePassword,
      sessionId,
    };
  }
}
