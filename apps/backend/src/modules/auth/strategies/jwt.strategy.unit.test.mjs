import 'reflect-metadata';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { UnauthorizedException } from '@nestjs/common';
import { JwtStrategy } from '../../../../dist/modules/auth/strategies/jwt.strategy.js';

describe('JwtStrategy', () => {
  it('accepts a valid subject and rejects non-access or invalid subjects', async () => {
    process.env.JWT_SECRET = 'unit-test-secret-with-at-least-32-characters';
    const strategy = new JwtStrategy({
      findActiveUser: async (id) => ({ id }),
    });
    assert.deepEqual(
      await strategy.validate({ type: 'access', sub: '42', sid: 'session' }),
      {
        id: 42,
      },
    );
    for (const payload of [
      { type: 'refresh', sub: '42' },
      { type: 'access', sub: '0' },
      { type: 'access', sub: 'abc' },
      { type: 'access', sub: '2147483648' },
    ]) {
      await assert.rejects(strategy.validate(payload), UnauthorizedException);
    }
  });
});
