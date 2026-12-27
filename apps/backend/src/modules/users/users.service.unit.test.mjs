import 'reflect-metadata';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { UsersService } from '../../../dist/modules/users/users.service.js';

describe('UsersService', () => {
  it('revokes refresh sessions when a user is blocked', async () => {
    let revokedFor;
    const tx = {
      user: {
        findUnique: async () => ({ id: 7 }),
        update: async () => ({
          id: 7,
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
    const user = await service.setBlocked(7, true);
    assert.equal(revokedFor, 7);
    assert.equal(user.role, 'EMPLOYEE');
    assert.equal(user.blocked, true);
  });
});
