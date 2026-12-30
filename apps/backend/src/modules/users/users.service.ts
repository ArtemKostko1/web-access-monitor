import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { hash } from 'bcryptjs';
import { DatabaseService } from '../prisma/database.service.js';
import type { CreateUserDto, UpdateUserDto, UserDto } from './dto/user.dto.js';

import type { ListUsersQuery, UsersPageDto } from './dto/list-users.dto.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { RoleCode } from '../../generated/prisma/enums.js';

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

  /**
   * Locks active administrator rows in identifier order and returns their ids.
   * Callers must acquire these locks before locking individual target users so concurrent
   * demotions serialize on the same row set without deadlocks.
   */
  private async lockActiveAdmins(
    tx: Prisma.TransactionClient,
  ): Promise<{ id: number }[]> {
    return tx.$queryRaw<
      { id: number }[]
    >`SELECT u.id FROM "User" u JOIN "Role" r ON r.id = u."roleId" WHERE r.code = 'ADMIN' AND u.blocked = false AND u."deletedAt" IS NULL ORDER BY u.id FOR UPDATE OF u`;
  }

  /**
   * Rejects demoting `target` when it is currently an active admin and `activeAdmins`
   * (already locked in the transaction) contains no other active admin.
   */
  private assertNotLastActiveAdmin(
    activeAdmins: { id: number }[],
    target: { id: number; roleCode: RoleCode; blocked: boolean },
  ): void {
    if (
      target.roleCode === RoleCode.ADMIN &&
      !target.blocked &&
      !activeAdmins.some((admin) => admin.id !== target.id)
    ) {
      throw new ConflictException(
        'Нельзя удалить, заблокировать или понизить роль последнего активного администратора',
      );
    }
  }

  /** Updates employee full name, department and role, recording a transfer when the department changes. */
  async updateUser(
    id: number,
    dto: UpdateUserDto,
    actorId: number,
  ): Promise<UserDto> {
    return this.db.$transaction(async (tx) => {
      const activeAdmins =
        dto.role === RoleCode.ADMIN ? null : await this.lockActiveAdmins(tx);
      const targets = await tx.$queryRaw<
        {
          id: number;
          departmentId: number;
          roleCode: RoleCode;
          blocked: boolean;
        }[]
      >`SELECT u.id, u."departmentId", r.code AS "roleCode", u.blocked FROM "User" u JOIN "Role" r ON r.id = u."roleId" WHERE u.id = ${id} AND u."deletedAt" IS NULL FOR UPDATE OF u`;
      const target = targets[0];
      if (!target) throw new NotFoundException('Сотрудник не найден');
      const departments = await tx.$queryRaw<
        { id: number }[]
      >`SELECT id FROM departments WHERE id = ${dto.departmentId} AND "deletedAt" IS NULL FOR UPDATE`;
      if (!departments.length)
        throw new BadRequestException('Подразделение не найдено');
      if (activeAdmins)
        this.assertNotLastActiveAdmin(activeAdmins, {
          id: target.id,
          roleCode: target.roleCode,
          blocked: target.blocked,
        });
      const updated = await tx.user.update({
        where: { id },
        data: {
          fullName: dto.fullName.trim(),
          department: { connect: { id: dto.departmentId } },
          role: { connect: { code: dto.role } },
        },
        select: publicUser,
      });
      if (target.departmentId !== dto.departmentId)
        await tx.departmentTransfer.create({
          data: {
            employeeId: id,
            fromDepartmentId: target.departmentId,
            toDepartmentId: dto.departmentId,
            actorId,
          },
        });
      return toUserDto(updated);
    });
  }

  /** Changes access status of an active account, guarding self-block and the last active admin, and revokes refresh sessions when blocking. */
  async setBlocked(
    id: number,
    blocked: boolean,
    actorId: number,
  ): Promise<UserDto> {
    return this.db.$transaction(async (tx) => {
      const activeAdmins = blocked
        ? await this.lockActiveAdmins(tx)
        : null;
      const targets = await tx.$queryRaw<
        {
          id: number;
          roleCode: RoleCode;
          blocked: boolean;
        }[]
      >`SELECT u.id, r.code AS "roleCode", u.blocked FROM "User" u JOIN "Role" r ON r.id = u."roleId" WHERE u.id = ${id} AND u."deletedAt" IS NULL FOR UPDATE OF u`;
      const target = targets[0];
      if (!target) throw new NotFoundException('Сотрудник не найден');
      if (blocked && id === actorId)
        throw new ConflictException(
          'Нельзя заблокировать собственную учётную запись',
        );
      if (blocked && activeAdmins)
        this.assertNotLastActiveAdmin(activeAdmins, {
          id: target.id,
          roleCode: target.roleCode,
          blocked: target.blocked,
        });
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

  /** Lists available role codes with their display names. */
  listRoles() {
    return this.db.role.findMany({
      select: { code: true, title: true },
      orderBy: { id: 'asc' },
    });
  }

  /**
   * Lists active employees with server-side filtering and pagination, pinning the actor's own row first
   * on every page when it matches the filters. `total` counts all matching employees once, while pinned
   * pages hold up to `pageSize - 1` other employees so each page stays within `pageSize`.
   */
  async listUsers(
    query: ListUsersQuery,
    actorId: number,
  ): Promise<UsersPageDto> {
    const {
      page,
      pageSize,
      fullName,
      username,
      usernameExact,
      departmentId,
      department,
      role,
      blocked,
      sortBy,
      order,
    } = query;
    const where: Prisma.UserWhereInput = {
      deletedAt: null,
      ...(fullName
        ? { fullName: { contains: fullName, mode: 'insensitive' } }
        : {}),
      ...(username
        ? { username: { contains: username, mode: 'insensitive' } }
        : {}),
      ...(usernameExact !== undefined
        ? { AND: [{ username: { equals: usernameExact } }] }
        : {}),
      ...(departmentId !== undefined ? { departmentId } : {}),
      ...(department
        ? {
            department: { name: { contains: department, mode: 'insensitive' } },
          }
        : {}),
      ...(role ? { role: { code: role } } : {}),
      ...(blocked !== undefined ? { blocked } : {}),
    };
    const orderBy: Prisma.UserOrderByWithRelationInput = !sortBy
      ? { id: 'asc' }
      : sortBy === 'department'
        ? { department: { name: order } }
        : sortBy === 'role'
          ? { role: { title: order } }
          : { [sortBy]: order };
    const select = {
      ...publicUser,
      role: { select: { code: true, title: true } },
      departmentId: true,
      department: { select: { name: true } },
      createdAt: true,
    } as const;
    const { users, total, pages } = await this.db.$transaction(async (tx) => {
      const self = await tx.user.findFirst({
        where: { AND: [where, { id: actorId }] },
        select,
      });
      const othersWhere: Prisma.UserWhereInput = self
        ? { AND: [where, { id: { not: actorId } }] }
        : where;
      const othersPageSize = self ? Math.max(1, pageSize - 1) : pageSize;
      const others = await tx.user.findMany({
        where: othersWhere,
        select,
        orderBy: [orderBy, { id: 'asc' }],
        skip: (page - 1) * othersPageSize,
        take: othersPageSize,
      });
      const othersTotal = await tx.user.count({ where: othersWhere });
      return {
        users: self ? [self, ...others] : others,
        total: othersTotal + (self ? 1 : 0),
        pages: Math.max(1, Math.ceil(othersTotal / othersPageSize)),
      };
    });
    return {
      items: users.map((user) => ({
        ...toUserDto(user),
        roleTitle: user.role.title,
        departmentId: user.departmentId,
        department: user.department.name,
        createdAt: user.createdAt,
      })),
      total,
      page,
      pageSize,
      pages,
    };
  }
}
