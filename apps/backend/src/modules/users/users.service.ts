import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { hash } from 'bcryptjs';
import { DatabaseService } from '../prisma/database.service.js';
import type { CreateUserDto, UserDto } from './dto/user.dto.js';

import { publicUser, toUserDto } from './user-public.js';

@Injectable()
export class UsersService {
  constructor(private readonly db: DatabaseService) {}

  /** Creates an account with a unique username and a temporary password. */
  async createUser(dto: CreateUserDto): Promise<UserDto> {
    const passwordHash = await hash('Temp1234', 12);
    try {
      const user = await this.db.$transaction(async (tx) => {
        const departments = await tx.$queryRaw<
          { id: number }[]
        >`SELECT id FROM departments WHERE id = ${dto.departmentId} AND "deletedAt" IS NULL FOR UPDATE`;
        if (!departments.length)
          throw new BadRequestException('Подразделение не найдено');
        return tx.user.create({
          data: {
            fullName: dto.fullName.trim(),
            mustChangePassword: true,
            username: dto.username,
            department: { connect: { id: dto.departmentId } },
            passwordHash,
            role: { connect: { code: dto.role } },
          },
          select: publicUser,
        });
      });
      return toUserDto(user);
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Username уже занят');
      }
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2025'
      ) {
        throw new BadRequestException('Подразделение не найдено');
      }
      throw error;
    }
  }

  /** Changes access status and revokes refresh sessions when blocking. */
  async setBlocked(id: number, blocked: boolean): Promise<UserDto> {
    return this.db.$transaction(async (tx) => {
      const user = await tx.user.findUnique({ where: { id } });
      if (!user) throw new NotFoundException('Пользователь не найден');
      const updated = await tx.user.update({
        where: { id },
        data: { blocked },
        select: publicUser,
      });
      if (blocked)
        await tx.refreshSession.deleteMany({ where: { userId: id } });
      return toUserDto(updated);
    });
  }

  /** Lists accounts without password hashes. */
  async listUsers(): Promise<UserDto[]> {
    const users = await this.db.user.findMany({
      select: publicUser,
      orderBy: { username: 'asc' },
    });
    return users.map(toUserDto);
  }
}
