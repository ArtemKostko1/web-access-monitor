import 'reflect-metadata';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseService } from '../../../dist/modules/prisma/database.service.js';

describe('database startup', () => {
  it('retries while PostgreSQL is recovering and completes startup when it is ready', async () => {
    const db = new DatabaseService();
    let queries = 0;
    db.$connect = async () => {};
    db.$disconnect = async () => {};
    db.$queryRaw = async () => {
      if (++queries === 1)
        throw {
          code: 'P2010',
          meta: { driverAdapterError: { cause: { originalCode: '57P03' } } },
        };
      return [{ '?column?': 1 }];
    };
    await db.onModuleInit();
    assert.equal(queries, 2);
  });

  it('stops retrying a prolonged recovery and releases the connection', async (t) => {
    t.mock.method(globalThis, 'setTimeout', (callback) => {
      queueMicrotask(callback);
      return { unref() {} };
    });
    const db = new DatabaseService();
    let queries = 0;
    let disconnected = false;
    const failure = {
      code: 'P2010',
      meta: { driverAdapterError: { cause: { originalCode: '57P03' } } },
    };
    db.$connect = async () => {};
    db.$disconnect = async () => {
      disconnected = true;
    };
    db.$queryRaw = async () => {
      queries++;
      throw failure;
    };
    await assert.rejects(db.onModuleInit(), (error) => error === failure);
    assert.equal(queries, 30);
    assert.equal(disconnected, true);
  });

  it('does not retry unrelated database errors and releases the connection', async () => {
    const db = new DatabaseService();
    for (const failure of [
      new Error('invalid credentials'),
      {
        code: 'P2010',
        meta: { driverAdapterError: { cause: { originalCode: '23505' } } },
      },
      { code: 'P2010', meta: { driverAdapterError: {} } },
      { code: 'P2010', meta: null },
    ]) {
      let queries = 0;
      let disconnected = false;
      db.$connect = async () => {};
      db.$disconnect = async () => {
        disconnected = true;
      };
      db.$queryRaw = async () => {
        queries++;
        throw failure;
      };
      await assert.rejects(db.onModuleInit(), (error) => error === failure);
      assert.equal(queries, 1);
      assert.equal(disconnected, true);
    }
  });
});
