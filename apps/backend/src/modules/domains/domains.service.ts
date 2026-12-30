import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { isIP } from 'node:net';
import { domainToASCII, domainToUnicode } from 'node:url';
import { DatabaseService } from '../prisma/database.service.js';
import { DomainQueryDto, SaveDomainDto } from './dto/domain.dto.js';

function normalize(input: string): string {
  const value = input.trim();
  if (!value || /\s/.test(value) || /\\/.test(value))
    throw new BadRequestException('Недопустимый адрес домена');
  let url: URL;
  try {
    url = new URL(
      /^[a-z][a-z\d+.-]*:\/\//i.test(value) ? value : `https://${value}`,
    );
  } catch {
    throw new BadRequestException('Недопустимый адрес домена');
  }
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password
  )
    throw new BadRequestException('Недопустимый адрес домена');
  const name = domainToASCII(url.hostname)
    .toLowerCase()
    .replace(/^www\./, '')
    .replace(/\.$/, '');
  const labels = name.split('.');
  if (
    name.length > 253 ||
    labels.length < 2 ||
    isIP(name) ||
    labels.some((label) => !/^(?!-)[a-z0-9-]{1,63}(?<!-)$/.test(label))
  )
    throw new BadRequestException('Недопустимый адрес домена');
  return name;
}
const select = {
  id: true,
  name: true,
  category: { select: { id: true, name: true, isSystem: true } },
} as const;
function display<T extends { name: string }>(domain: T): T {
  return { ...domain, name: domainToUnicode(domain.name) };
}
@Injectable()
export class DomainsService {
  constructor(private readonly db: DatabaseService) {}
  async list(query: DomainQueryDto) {
    const {
      search = '',
      categoryId,
      sort = 'name',
      direction = 'asc',
      page = 1,
      limit = 10,
    } = query;
    const ascii = domainToASCII(search.trim()) || search.trim();
    const where = {
      deletedAt: null,
      ...(categoryId ? { categoryId } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: ascii, mode: 'insensitive' as const } },
              {
                displayName: {
                  contains: search.trim(),
                  mode: 'insensitive' as const,
                },
              },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.db.resourceDomain.findMany({
        where,
        select,
        orderBy:
          sort === 'category'
            ? [{ category: { name: direction } }, { id: 'asc' }]
            : [{ displayName: direction }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.db.resourceDomain.count({ where }),
    ]);
    return { items: items.map(display), total };
  }
  async save(dto: SaveDomainDto, id?: number) {
    const name = normalize(dto.name);
    const category = await this.db.resourceCategory.findFirst({
      where: dto.categoryId
        ? { id: dto.categoryId, deletedAt: null }
        : { isSystem: true, deletedAt: null },
      select: { id: true },
    });
    if (!category) throw new BadRequestException('Категория не найдена');
    try {
      if (id) {
        const changed = await this.db.resourceDomain.updateMany({
          where: { id, deletedAt: null },
          data: {
            name,
            displayName: domainToUnicode(name),
            categoryId: category.id,
          },
        });
        if (!changed.count) throw new NotFoundException('Домен не найден');
        return display(
          await this.db.resourceDomain.findUniqueOrThrow({
            where: { id },
            select,
          }),
        );
      }
      return display(
        await this.db.resourceDomain.create({
          data: {
            name,
            displayName: domainToUnicode(name),
            categoryId: category.id,
          },
          select,
        }),
      );
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        const existing = await this.db.resourceDomain.findFirst({
          where: { name, deletedAt: null },
          select,
        });
        throw new ConflictException(
          `Домен уже существует. Категория: ${existing?.category.name ?? 'Не определено'}`,
        );
      }
      throw error;
    }
  }
  async remove(id: number) {
    const result = await this.db.resourceDomain.updateMany({
      where: { id, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    if (!result.count) throw new NotFoundException('Домен не найден');
  }
}
