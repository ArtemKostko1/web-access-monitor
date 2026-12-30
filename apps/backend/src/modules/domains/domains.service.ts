import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { isIP } from 'node:net';
import { domainToASCII, domainToUnicode } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { DatabaseService } from '../prisma/database.service.js';
import { DomainDto, DomainQueryDto, SaveDomainDto } from './dto/domain.dto.js';

/** Normalizes a domain or HTTP/HTTPS URL to its ASCII name without www, or throws 400 for invalid input. */
export function normalizeDomain(input: string): string {
  const value = input.trim();
  const hasHttpScheme = /^https?:\/\//i.test(value);
  if (
    !value ||
    /\s/.test(value) ||
    /\\/.test(value) ||
    value.startsWith('//') ||
    (!hasHttpScheme && /[/?#]/.test(value))
  )
    throw new BadRequestException('Недопустимый адрес домена');
  if (/^https?:/i.test(value) && !/^https?:\/\/[^/?#]/i.test(value))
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
const maxClassifyAttempts = 8;

function hasErrorCode(error: unknown, code: string): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === code
  );
}

function causeOriginalCode(value: unknown): unknown {
  if (
    typeof value === 'object' &&
    value !== null &&
    'cause' in value &&
    typeof value.cause === 'object' &&
    value.cause !== null &&
    'originalCode' in value.cause
  )
    return value.cause.originalCode;
  return undefined;
}

function isSerializationConflict(error: unknown): boolean {
  if (hasErrorCode(error, 'P2034') || causeOriginalCode(error) === '40001')
    return true;
  if (
    typeof error !== 'object' ||
    error === null ||
    !('meta' in error) ||
    typeof error.meta !== 'object' ||
    error.meta === null ||
    !('driverAdapterError' in error.meta)
  )
    return false;
  return causeOriginalCode(error.meta.driverAdapterError) === '40001';
}

/** Returns a shallow copy of a domain with its name converted to readable Unicode. */
function toReadableDomain<T extends { name: string }>(domain: T): T {
  return { ...domain, name: domainToUnicode(domain.name) };
}
@Injectable()
export class DomainsService {
  constructor(private readonly db: DatabaseService) {}
  /** Returns a filtered page of active domains with readable names and their categories. */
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
    return { items: items.map(toReadableDomain), total };
  }
  /** Resolves an address for activity processing in a retried Serializable transaction, auto-registering unknown domains. */
  async classify(address: string): Promise<{ id: number; name: string }> {
    const system = await this.db.resourceCategory.findFirstOrThrow({
      where: { isSystem: true, deletedAt: null },
      select: { id: true, name: true },
    });
    let name: string;
    try {
      name = normalizeDomain(address);
    } catch (error) {
      if (error instanceof BadRequestException) return system;
      throw error;
    }
    const labels = name.split('.');
    const candidates = labels
      .slice(0, -1)
      .map((_, index) => labels.slice(index).join('.'));
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.db.$transaction(
          async (tx) => {
            const domains = await tx.resourceDomain.findMany({
              where: { name: { in: candidates }, deletedAt: null },
              select: {
                name: true,
                category: { select: { id: true, name: true } },
              },
            });
            for (const candidate of candidates) {
              const match = domains.find((domain) => domain.name === candidate);
              if (match) return match.category;
            }
            await tx.resourceDomain.createMany({
              data: [
                {
                  name,
                  displayName: domainToUnicode(name),
                  categoryId: system.id,
                },
              ],
              skipDuplicates: true,
            });
            const created = await tx.resourceDomain.findFirst({
              where: { name, deletedAt: null },
              select: { category: { select: { id: true, name: true } } },
            });
            return created?.category ?? system;
          },
          { isolationLevel: 'Serializable' },
        );
      } catch (error) {
        if (
          !isSerializationConflict(error) ||
          attempt >= maxClassifyAttempts
        )
          throw error;
        await delay(10 * attempt + Math.floor(Math.random() * 20));
      }
    }
  }
  /** Creates or updates an active domain; rejects invalid names, categories and duplicates. */
  save(dto: SaveDomainDto, id?: number): Promise<DomainDto> {
    return this.saveAttempt(dto, id, false);
  }
  private async saveAttempt(
    dto: SaveDomainDto,
    id: number | undefined,
    retried: boolean,
  ): Promise<DomainDto> {
    const name = normalizeDomain(dto.name);
    try {
      return await this.db.$transaction(async (tx) => {
        const category = await tx.resourceCategory.findFirst({
          where: dto.categoryId
            ? { id: dto.categoryId, deletedAt: null }
            : { isSystem: true, deletedAt: null },
          select: { id: true },
        });
        if (!category) throw new BadRequestException('Категория не найдена');
        await tx.$queryRaw`SELECT id FROM resource_categories WHERE id = ${category.id} FOR UPDATE`;
        if (
          !(await tx.resourceCategory.findFirst({
            where: { id: category.id, deletedAt: null },
          }))
        )
          throw new BadRequestException('Категория не найдена');
        if (id) {
          const changed = await tx.resourceDomain.updateMany({
            where: { id, deletedAt: null },
            data: {
              name,
              displayName: domainToUnicode(name),
              categoryId: category.id,
            },
          });
          if (!changed.count) throw new NotFoundException('Домен не найден');
          return toReadableDomain(
            await tx.resourceDomain.findUniqueOrThrow({
              where: { id },
              select,
            }),
          );
        }
        return toReadableDomain(
          await tx.resourceDomain.create({
            data: {
              name,
              displayName: domainToUnicode(name),
              categoryId: category.id,
            },
            select,
          }),
        );
      });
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
        if (!existing) {
          if (!retried) return this.saveAttempt(dto, id, true);
          throw new ConflictException('Домен изменился. Повторите операцию');
        }
        throw new ConflictException(
          `Домен уже существует. Категория: ${existing.category.name}`,
        );
      }
      throw error;
    }
  }
  /** Soft-deletes an active domain or rejects a missing identifier. */
  async remove(id: number) {
    const result = await this.db.resourceDomain.updateMany({
      where: { id, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    if (!result.count) throw new NotFoundException('Домен не найден');
  }
}
