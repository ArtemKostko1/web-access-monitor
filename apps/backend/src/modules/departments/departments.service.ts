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

  /** Deletes an unused department. */
  async delete(id: number): Promise<void> {
    await this.db.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<
        { id: number }[]
      >`SELECT id FROM departments WHERE id = ${id} AND "deletedAt" IS NULL FOR UPDATE`;
      if (!rows.length) throw new NotFoundException('Подразделение не найдено');
      if (await tx.user.count({ where: { departmentId: id } })) {
        throw new ConflictException('В подразделении есть сотрудники');
      }
      await tx.department.update({
        where: { id },
        data: { deletedAt: new Date() },
      });
    });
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
