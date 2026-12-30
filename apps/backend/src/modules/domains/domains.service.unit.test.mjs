import 'reflect-metadata';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DomainsService,
  normalizeDomain,
} from '../../../dist/modules/domains/domains.service.js';

const system = { id: 1, name: 'Не определено' };

function makeService({
  domains = [],
  categories = [system],
  transaction,
} = {}) {
  const created = [];
  const txCalls = [];
  const runTransaction = async (fn, options) => {
    txCalls.push(options);
    const tx = {
      resourceDomain: {
        findMany: async ({ where }) =>
          domains
            .filter(
              (d) => where.name.in.includes(d.name) && d.deletedAt === null,
            )
            .map((d) => ({
              ...d,
              category: d.category && { ...d.category },
            })),
        createMany: async ({ data }) => {
          for (const item of data) {
            if (!domains.some((d) => d.name === item.name && !d.deletedAt)) {
              domains.push({ ...item, deletedAt: null, category: system });
              created.push(item);
            }
          }
          return { count: 1 };
        },
        findFirst: async ({ where }) => {
          const found = domains.find(
            (d) => d.name === where.name && d.deletedAt === null,
          );
          return found ? { category: { ...found.category } } : null;
        },
      },
    };
    if (transaction) return transaction(fn, tx, txCalls.length);
    return fn(tx);
  };
  const db = {
    resourceCategory: {
      findFirstOrThrow: async () =>
        categories.find((c) => c.isSystem) ?? system,
    },
    resourceDomain: {
      findMany: async () => {
        throw new Error(
          'classify must not query domains outside its transaction',
        );
      },
    },
    $transaction: runTransaction,
  };
  return { service: new DomainsService(db), domains, created, txCalls };
}

describe('normalizeDomain', () => {
  it('accepts hostnames and HTTP/HTTPS URLs and normalizes them', () => {
    assert.equal(
      normalizeDomain('HTTPS://WWW.Example.com:8443/a?b=1#c'),
      'example.com',
    );
    assert.equal(normalizeDomain('example.com'), 'example.com');
    assert.equal(
      normalizeDomain('http://www.пример.рф/путь'),
      'xn--e1afmkfd.xn--p1ai',
    );
    assert.equal(
      normalizeDomain('Example.com:8080/path?x=1#frag'),
      'example.com',
    );
  });

  it('rejects protocol-relative and leading path/query/fragment garbage, credentials, IPs and other schemes', () => {
    for (const input of [
      '//example.com',
      '/path',
      '?x=1',
      '#frag',
      'ftp://example.com',
      'mailto:user@example.com',
      'https://user:pass@example.com',
      'http:example.com',
      'https:///example.com',
      'https:\\\\example.com',
      'localhost',
      'com',
      '127.0.0.1',
      'bad host.example',
      `${'a'.repeat(250)}.com`,
    ]) {
      assert.throws(() => normalizeDomain(input), undefined, input);
    }
  });
});

describe('DomainsService.classify', () => {
  it('normalizes URLs like manual creation and picks the most specific label-boundary match inside Serializable transaction', async () => {
    const { service, txCalls } = makeService({
      domains: [
        {
          name: 'example.com',
          deletedAt: null,
          category: { id: 2, name: 'Родитель' },
        },
        {
          name: 'sub.example.com',
          deletedAt: null,
          category: { id: 3, name: 'Поддомен' },
        },
        {
          name: 'notexample.com',
          deletedAt: null,
          category: { id: 4, name: 'Чужой' },
        },
      ],
    });
    assert.deepEqual(
      await service.classify('HTTPS://WWW.Sub.Example.com:8443/a?b=1#c'),
      {
        id: 3,
        name: 'Поддомен',
      },
    );
    assert.deepEqual(await service.classify('other.sub.example.com'), {
      id: 3,
      name: 'Поддомен',
    });
    assert.deepEqual(await service.classify('deep.notexample.com'), {
      id: 4,
      name: 'Чужой',
    });
    assert.ok(
      txCalls.every((options) => options?.isolationLevel === 'Serializable'),
    );
  });

  it('does not treat a bare TLD label as a registrable domain candidate', async () => {
    const { service, created } = makeService({
      domains: [
        { name: 'com', deletedAt: null, category: { id: 9, name: 'TLD' } },
      ],
    });
    assert.deepEqual(await service.classify('example.com'), system);
    assert.equal(created.length, 1);
    assert.equal(created[0].name, 'example.com');
  });

  it('prefers a registered subdomain in the undefined category over its parent and creates nothing', async () => {
    const { service, created } = makeService({
      domains: [
        {
          name: 'example.com',
          deletedAt: null,
          category: { id: 2, name: 'Родитель' },
        },
        { name: 'sub.example.com', deletedAt: null, category: system },
      ],
    });
    assert.deepEqual(await service.classify('a.sub.example.com'), system);
    assert.deepEqual(created, []);
  });

  it('returns the undefined category for invalid addresses without starting a transaction', async () => {
    const { service, created, txCalls } = makeService();
    for (const address of [
      'not a domain',
      'http://localhost:3000',
      'ftp://example.com',
      '127.0.0.1',
      '//example.com',
      '/path',
      '?q=1',
      '#frag',
      'https://user:pass@example.com',
    ]) {
      assert.deepEqual(await service.classify(address), system);
    }
    assert.deepEqual(created, []);
    assert.deepEqual(txCalls, []);
  });

  it('creates an unknown domain in the undefined category once and returns a stable snapshot', async () => {
    const { service, domains } = makeService();
    const first = await Promise.all([
      service.classify('https://www.New-Unknown.example/path'),
      service.classify('new-unknown.example'),
    ]);
    assert.deepEqual(first, [system, system]);
    assert.equal(
      domains.filter((d) => d.name === 'new-unknown.example' && !d.deletedAt)
        .length,
      1,
    );

    const known = makeService({
      domains: [
        {
          name: 'known.example',
          deletedAt: null,
          category: { id: 5, name: 'Старое имя' },
        },
      ],
    });
    const snapshot = await known.service.classify('known.example');
    known.domains[0].category.name = 'Новое имя';
    assert.deepEqual(snapshot, { id: 5, name: 'Старое имя' });
  });

  it('ignores soft-deleted matches and recreates a soft-deleted domain when no parent applies', async () => {
    const { service, domains } = makeService({
      domains: [
        {
          name: 'gone.example',
          displayName: 'gone.example',
          categoryId: 1,
          deletedAt: new Date(),
        },
        { name: 'parent.example', deletedAt: new Date(), category: system },
      ],
    });
    assert.deepEqual(await service.classify('gone.example'), system);
    assert.equal(domains.filter((d) => d.name === 'gone.example').length, 2);
    assert.ok(
      domains.some((d) => d.name === 'gone.example' && d.deletedAt === null),
    );
  });

  it('retries P2034 serialization conflicts and finds a parent committed after the first snapshot', async () => {
    const parentCategory = { id: 7, name: 'Зарегистрированный родитель' };
    const domains = [];
    let attempts = 0;
    const retrying = makeService({
      domains,
      transaction: async (fn, tx, attempt) => {
        attempts = attempt;
        if (attempt === 1) {
          tx.resourceDomain.createMany = async () => {
            domains.push({
              name: 'retry-parent.example',
              displayName: 'retry-parent.example',
              deletedAt: null,
              category: parentCategory,
            });
            throw { code: 'P2034' };
          };
          return fn(tx);
        }
        return fn(tx);
      },
    });
    assert.deepEqual(
      await retrying.service.classify('sub.retry-parent.example'),
      parentCategory,
    );
    assert.equal(attempts, 2);
    assert.equal(retrying.txCalls.length, 2);
    assert.deepEqual(retrying.created, []);
    assert.ok(
      retrying.domains.every((d) => d.name !== 'sub.retry-parent.example'),
    );

    const alwaysConflict = makeService({
      transaction: async () => {
        throw { code: 'P2034' };
      },
    });
    await assert.rejects(
      alwaysConflict.service.classify('unknown.example'),
      (error) => error.code === 'P2034',
    );
    assert.equal(alwaysConflict.txCalls.length, 12);

    const driverConflict = makeService({
      transaction: async (fn, tx, attempt) => {
        if (attempt === 1)
          throw {
            name: 'DriverAdapterError',
            cause: { kind: 'TransactionWriteConflict', originalCode: '40001' },
          };
        return fn(tx);
      },
    });
    assert.deepEqual(
      await driverConflict.service.classify('driver.example'),
      system,
    );
    assert.equal(driverConflict.txCalls.length, 2);

    const p2010Conflict = makeService({
      transaction: async (fn, tx, attempt) => {
        if (attempt === 1)
          throw {
            code: 'P2010',
            meta: { driverAdapterError: { cause: { originalCode: '40001' } } },
          };
        return fn(tx);
      },
    });
    assert.deepEqual(
      await p2010Conflict.service.classify('p2010.example'),
      system,
    );
    assert.equal(p2010Conflict.txCalls.length, 2);

    for (const failure of [
      new Error('database unavailable'),
      { code: 'P2002' },
      { name: 'DriverAdapterError', cause: { originalCode: '23505' } },
    ]) {
      const nonRetryable = makeService({
        transaction: async () => {
          throw failure;
        },
      });
      await assert.rejects(
        nonRetryable.service.classify('unknown.example'),
        (error) => error === failure,
      );
      assert.equal(nonRetryable.txCalls.length, 1);
    }
  });
});
