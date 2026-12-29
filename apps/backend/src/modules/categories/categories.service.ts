import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../prisma/database.service.js';

@Injectable()
export class CategoriesService {
  constructor(private readonly db: DatabaseService) {}
  /** Returns active categories, including the system category, ordered by identifier. */
  list() {
    return this.db.resourceCategory.findMany({
      where: { deletedAt: null },
      select: { id: true, name: true, isSystem: true },
      orderBy: { id: 'asc' },
    });
  }
  /** Creates a category with a trimmed name; duplicate active names cause a conflict. */
  async create(name: string) {
    try {
      return await this.db.resourceCategory.create({
        data: { name: name.trim() },
        select: { id: true, name: true, isSystem: true },
      });
    } catch (error) {
      this.handleError(error);
    }
  }
  /** Renames an active ordinary category; rejects missing or system categories and duplicate names. */
  async update(id: number, name: string) {
    try {
      const result = await this.db.resourceCategory.updateMany({
        where: { id, deletedAt: null, isSystem: false },
        data: { name: name.trim() },
      });
      if (!result.count) {
        const category = await this.db.resourceCategory.findFirst({
          where: { id, deletedAt: null },
        });
        if (category?.isSystem)
          throw new ConflictException('Системную категорию нельзя изменить');
        throw new NotFoundException('Категория не найдена');
      }
      return await this.db.resourceCategory.findUniqueOrThrow({
        where: { id },
        select: { id: true, name: true, isSystem: true },
      });
    } catch (error) {
      this.handleError(error);
    }
  }
  private handleError(error: unknown): never {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2002'
    )
      throw new ConflictException('Категория с таким названием уже существует');
    throw error;
  }
}
