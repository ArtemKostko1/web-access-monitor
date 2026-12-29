import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../prisma/database.service.js';

@Injectable()
export class DepartmentsService {
  constructor(private readonly db: DatabaseService) {}

  /** Lists departments in identifier order. */
  list() {
    return this.db.department.findMany({
      select: { id: true, name: true },
      where: { deletedAt: null },
      orderBy: { id: 'asc' },
    });
  }

  /** Creates a department with the supplied name. */
  async create(name: string) {
    try {
      return await this.db.department.create({
        data: { name: name.trim() },
        select: { id: true, name: true },
      });
    } catch (error) {
      if (this.hasCode(error, 'P2002'))
        throw new ConflictException(
          'Подразделение с таким названием уже существует',
        );
      throw error;
    }
  }

  /** Renames an existing department. */
  async update(id: number, name: string) {
    try {
      return await this.db.department.update({
        where: { id, deletedAt: null },
        data: { name: name.trim() },
        select: { id: true, name: true },
      });
    } catch (error) {
      if (this.hasCode(error, 'P2002'))
        throw new ConflictException(
          'Подразделение с таким названием уже существует',
        );
      if (this.hasCode(error, 'P2025'))
        throw new NotFoundException('Подразделение не найдено');
      throw error;
    }
  }

  /** Lists all active employees, including blocked accounts. */
  async employees(id: number) {
    if (
      !(await this.db.department.findFirst({ where: { id, deletedAt: null } }))
    )
      throw new NotFoundException('Подразделение не найдено');
    const employees = await this.db.user.findMany({
      where: { departmentId: id, deletedAt: null },
      select: {
        id: true,
        fullName: true,
        username: true,
        blocked: true,
        role: { select: { title: true } },
      },
      orderBy: { id: 'asc' },
    });
    return employees.map(({ role, ...employee }) => ({
      ...employee,
      roleTitle: role.title,
    }));
  }

  /** Returns transfer history, including records associated with deleted entities. */
  transferHistory() {
    const person = { id: true, fullName: true, username: true } as const;
    const department = { id: true, name: true } as const;
    return this.db.departmentTransfer.findMany({
      select: {
        id: true,
        employee: { select: person },
        fromDepartment: { select: department },
        toDepartment: { select: department },
        actor: { select: person },
        transferredAt: true,
      },
      orderBy: [{ transferredAt: 'desc' }, { id: 'desc' }],
    });
  }

  /** Immediately transfers selected active employees and records their history atomically. */
  async transfer(
    id: number,
    employeeIds: number[],
    departmentId: number,
    actorId: number,
  ): Promise<void> {
    try {
      await this.db.$transaction(
        async (tx) => {
          const ids = [...new Set([id, departmentId])].sort((a, b) => a - b);
          const locked = await tx.$queryRaw<
            { id: number }[]
          >`SELECT id FROM departments WHERE id = ANY(${ids}::int[]) AND "deletedAt" IS NULL ORDER BY id FOR UPDATE`;
          if (!locked.some((row) => row.id === id))
            throw new NotFoundException('Подразделение не найдено');
          if (departmentId === id || locked.length !== 2)
            throw new ConflictException('Целевое подразделение недоступно');
          const employees = await tx.$queryRaw<
            { id: number }[]
          >`SELECT id FROM "User" WHERE id = ANY(${employeeIds}::int[]) AND "departmentId" = ${id} AND "deletedAt" IS NULL ORDER BY id FOR UPDATE`;
          if (employees.length !== employeeIds.length)
            throw new ConflictException('Состав подразделения изменился');
          for (const employee of employees) {
            await tx.user.update({
              where: { id: employee.id },
              data: { departmentId },
            });
            await tx.departmentTransfer.create({
              data: {
                employeeId: employee.id,
                fromDepartmentId: id,
                toDepartmentId: departmentId,
                actorId,
              },
            });
          }
        },
        { isolationLevel: 'Serializable' },
      );
    } catch (error) {
      if (this.hasCode(error, 'P2034'))
        throw new ConflictException('Состав подразделения изменился');
      throw error;
    }
  }

  /** Transfers the current employees and soft-deletes the department atomically. */
  async delete(
    id: number,
    transfers: { employeeId: number; departmentId: number }[],
    actorId: number,
  ): Promise<void> {
    try {
      await this.db.$transaction(
        async (tx) => {
          const targetIds = [
            ...new Set(transfers.map((transfer) => transfer.departmentId)),
          ];
          const ids = [...new Set([id, ...targetIds])].sort((a, b) => a - b);
          const locked = await tx.$queryRaw<
            { id: number }[]
          >`SELECT id FROM departments WHERE id = ANY(${ids}::int[]) AND "deletedAt" IS NULL ORDER BY id FOR UPDATE`;
          if (!locked.some((row) => row.id === id))
            throw new NotFoundException('Подразделение не найдено');
          if (targetIds.includes(id) || locked.length !== ids.length)
            throw new ConflictException('Целевое подразделение недоступно');
          const current = await tx.$queryRaw<
            { id: number }[]
          >`SELECT id FROM "User" WHERE "departmentId" = ${id} AND "deletedAt" IS NULL ORDER BY id FOR UPDATE`;
          const requested = new Set(
            transfers.map((transfer) => transfer.employeeId),
          );
          if (
            requested.size !== transfers.length ||
            current.length !== requested.size ||
            current.some((user) => !requested.has(user.id))
          )
            throw new ConflictException('Состав подразделения изменился');
          for (const transfer of transfers) {
            await tx.user.update({
              where: { id: transfer.employeeId },
              data: { departmentId: transfer.departmentId },
            });
            await tx.departmentTransfer.create({
              data: {
                employeeId: transfer.employeeId,
                fromDepartmentId: id,
                toDepartmentId: transfer.departmentId,
                actorId,
              },
            });
          }
          await tx.department.update({
            where: { id },
            data: { deletedAt: new Date() },
          });
        },
        { isolationLevel: 'Serializable' },
      );
    } catch (error) {
      if (this.hasCode(error, 'P2034'))
        throw new ConflictException('Состав подразделения изменился');
      throw error;
    }
  }
  private hasCode(error: unknown, code: string): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === code
    );
  }
}
