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
        await this.lockActiveDepartment(tx, dto.departmentId);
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

  /** Locks an active (not soft-deleted) target user row FOR UPDATE and returns its role/blocked state, or throws 404 when absent. */
  private async lockTargetUser(
    tx: Prisma.TransactionClient,
    id: number,
  ): Promise<{
    id: number;
    departmentId: number;
    roleCode: RoleCode;
    blocked: boolean;
  }> {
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
    return target;
  }

  /** Locks an active department row FOR UPDATE or throws 400 when missing or soft-deleted. */
  private async lockActiveDepartment(
    tx: Prisma.TransactionClient,
    departmentId: number,
  ): Promise<void> {
    const departments = await tx.$queryRaw<
      { id: number }[]
    >`SELECT id FROM departments WHERE id = ${departmentId} AND "deletedAt" IS NULL FOR UPDATE`;
    if (!departments.length)
      throw new BadRequestException('Подразделение не найдено');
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
      const target = await this.lockTargetUser(tx, id);
      await this.lockActiveDepartment(tx, dto.departmentId);
      if (activeAdmins) this.assertNotLastActiveAdmin(activeAdmins, target);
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
      const activeAdmins = blocked ? await this.lockActiveAdmins(tx) : null;
      const target = await this.lockTargetUser(tx, id);
      if (blocked && id === actorId)
        throw new ConflictException(
          'Нельзя заблокировать собственную учётную запись',
        );
      if (blocked && activeAdmins)
        this.assertNotLastActiveAdmin(activeAdmins, target);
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

  /** Soft-deletes an active employee, guarding self-delete and the last active admin, and revoking refresh sessions. */
  async deleteUser(id: number, actorId: number): Promise<void> {
    await this.db.$transaction(async (tx) => {
      const activeAdmins = await this.lockActiveAdmins(tx);
      const target = await this.lockTargetUser(tx, id);
      if (id === actorId)
        throw new ConflictException(
          'Нельзя удалить собственную учётную запись',
        );
      this.assertNotLastActiveAdmin(activeAdmins, target);
      await tx.user.update({
        where: { id },
        data: { deletedAt: new Date() },
        select: { id: true },
      });
      await tx.refreshSession.deleteMany({ where: { userId: id } });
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
   * Lists active employees with server-side filtering and pagination. When `pageSize >= 2` and the actor's
   * own row matches the filters, it is pinned first on every existing page and `total` counts it once while
   * other rows fill up to `pageSize - 1` slots. Otherwise normal pagination over all matches applies.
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
      const pinSelf = self !== null && pageSize > 1;
      const othersWhere: Prisma.UserWhereInput = pinSelf
        ? { AND: [where, { id: { not: actorId } }] }
        : where;
      const othersPageSize = pinSelf ? pageSize - 1 : pageSize;
      const others = await tx.user.findMany({
        where: othersWhere,
        select,
        orderBy: [orderBy, { id: 'asc' }],
        skip: (page - 1) * othersPageSize,
        take: othersPageSize,
      });
      const othersTotal = await tx.user.count({ where: othersWhere });
      const pages = Math.max(1, Math.ceil(othersTotal / othersPageSize));
      return {
        users:
          pinSelf && self ? (page <= pages ? [self, ...others] : []) : others,
        total: othersTotal + (pinSelf ? 1 : 0),
        pages,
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
