import 'reflect-metadata';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DomainsService } from '../../../dist/modules/domains/domains.service.js';

const system = { id: 1, name: 'Не определено' };

function makeService({ domains = [], categories = [system] } = {}) {
  const created = [];
  const db = {
    resourceCategory: {
      findFirstOrThrow: async () => categories.find((c) => c.isSystem) ?? system,
    },
    resourceDomain: {
      findMany: async ({ where }) =>
        domains
          .filter((d) => where.name.in.includes(d.name) && d.deletedAt === null)
          .map((d) => ({ ...d, category: d.category && { ...d.category } })),
      createMany: async ({ data }) => {
        created.push(...data);
      },
    },
    $transaction: async (fn) =>
      fn({
        $queryRaw: async () => [],
        resourceDomain: {
          createMany: async ({ data }) => {
            for (const item of data) {
              if (!domains.some((d) => d.name === item.name && !d.deletedAt)) {
                domains.push({ ...item, deletedAt: null, category: system });
                created.push(item);
              }
            }
          },
        },
      }),
  };
  return { service: new DomainsService(db), domains, created };
}

describe('DomainsService.classify', () => {
  it('normalizes URLs like manual creation and picks the most specific label-boundary match', async () => {
    const { service } = makeService({
      domains: [
        { name: 'example.com', deletedAt: null, category: { id: 2, name: 'Родитель' } },
        { name: 'sub.example.com', deletedAt: null, category: { id: 3, name: 'Поддомен' } },
        { name: 'notexample.com', deletedAt: null, category: { id: 4, name: 'Чужой' } },
      ],
    });
    assert.deepEqual(await service.classify('HTTPS://WWW.Sub.Example.com:8443/a?b=1#c'), {
      id: 3,
      name: 'Поддомен',
    });
    assert.deepEqual(await service.classify('other.sub.example.com'), {
      id: 3,
      name: 'Поддомен',
    });
    assert.deepEqual(await service.classify('deep.notexample.com'), {
      id: 4,
      name: 'Чужой',
    });
  });

  it('prefers a registered subdomain in the undefined category over its parent and creates nothing', async () => {
    const { service, created } = makeService({
      domains: [
        { name: 'example.com', deletedAt: null, category: { id: 2, name: 'Родитель' } },
        { name: 'sub.example.com', deletedAt: null, category: system },
      ],
    });
    assert.deepEqual(await service.classify('a.sub.example.com'), system);
    assert.deepEqual(created, []);
  });

  it('returns the undefined category for invalid addresses without creating a domain', async () => {
    const { service, created } = makeService();
    for (const address of ['not a domain', 'http://localhost:3000', 'ftp://example.com', '127.0.0.1']) {
      assert.deepEqual(await service.classify(address), system);
    }
    assert.deepEqual(created, []);
  });

  it('creates an unknown domain in the undefined category once and returns a stable snapshot', async () => {
    const { service, domains } = makeService();
    const first = await Promise.all([
      service.classify('https://www.New-Unknown.example/path'),
      service.classify('new-unknown.example'),
    ]);
    assert.deepEqual(first, [system, system]);
    assert.equal(domains.filter((d) => d.name === 'new-unknown.example').length, 1);

    const known = makeService({
      domains: [{ name: 'known.example', deletedAt: null, category: { id: 5, name: 'Старое имя' } }],
    });
    const snapshot = await known.service.classify('known.example');
    known.domains[0].category.name = 'Новое имя';
    assert.deepEqual(snapshot, { id: 5, name: 'Старое имя' });
  });

  it('ignores soft-deleted matches and recreates a soft-deleted domain when no parent applies', async () => {
    const { service, domains } = makeService({
      domains: [
        { name: 'gone.example', displayName: 'gone.example', categoryId: 1, deletedAt: new Date() },
        { name: 'parent.example', deletedAt: new Date(), category: system },
      ],
    });
    assert.deepEqual(await service.classify('gone.example'), system);
    assert.equal(domains.filter((d) => d.name === 'gone.example').length, 2);
    assert.ok(domains.some((d) => d.name === 'gone.example' && d.deletedAt === null));
  });
});
