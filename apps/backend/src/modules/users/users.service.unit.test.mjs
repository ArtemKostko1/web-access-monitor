import 'reflect-metadata';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { UsersService } from '../../../dist/modules/users/users.service.js';

describe('UsersService', () => {
  it('revokes refresh sessions when a user is blocked', async () => {
    let revokedFor;
    let rawCalls = 0;
    const tx = {
      $queryRaw: async () => {
        rawCalls += 1;
        return rawCalls === 1
          ? [{ id: 1 }]
          : [{ id: 7, roleCode: 'EMPLOYEE', blocked: false }];
      },
      user: {
        update: async () => ({
          id: 7,
          fullName: 'Test User',
          username: 'test',
          role: { code: 'EMPLOYEE' },
          blocked: true,
        }),
      },
      refreshSession: {
        deleteMany: async ({ where }) => {
          revokedFor = where.userId;
        },
      },
    };
    const service = new UsersService({ $transaction: (fn) => fn(tx) });
    const user = await service.setBlocked(7, true, 1);
    assert.equal(revokedFor, 7);
    assert.equal(user.role, 'EMPLOYEE');
    assert.equal(user.blocked, true);
  });
});
