import 'reflect-metadata';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { hashSync } from 'bcryptjs';
import { validate } from 'class-validator';
import { ChangePasswordDto } from '../../../dist/modules/auth/dto/auth.dto.js';
import { AuthService } from '../../../dist/modules/auth/auth.service.js';

const passwordHash = hashSync('validPassword123', 4);

describe('AuthService', () => {
  it('rejects unknown, blocked and invalid credentials', async () => {
    let account = null;
    const db = { user: { findUnique: async () => account } };
    const service = new AuthService(db, new JwtService());
    const login = (password) => service.login({ username: 'test', password });

    await assert.rejects(login('validPassword123'), UnauthorizedException);
    account = { id: 1, passwordHash, blocked: false };
    await assert.rejects(login('wrongPassword'), UnauthorizedException);
    account.blocked = true;
    await assert.rejects(login('wrongPassword'), UnauthorizedException);
    await assert.rejects(login('validPassword123'), ForbiddenException);
  });

  it('returns a public account and rejects blocked or missing accounts', async () => {
    let account = {
      id: 1,
      fullName: 'Test User',
      username: 'test',
      role: { code: 'EMPLOYEE' },
      blocked: false,
      mustChangePassword: false,
    };
    const service = new AuthService(
      { user: { findUnique: async () => account } },
      new JwtService(),
    );
    assert.deepEqual(await service.findActiveUser(1), {
      id: 1,
      fullName: 'Test User',
      username: 'test',
      role: 'EMPLOYEE',
      blocked: false,
      mustChangePassword: false,
      sessionId: undefined,
    });
    account.blocked = true;
    await assert.rejects(service.findActiveUser(1), UnauthorizedException);
    account = null;
    await assert.rejects(service.findActiveUser(1), UnauthorizedException);
  });
});

describe('ChangePasswordDto', () => {
  it('accepts 8 through 72 Latin letters and digits only', async () => {
    for (const [password, valid] of [
      ['a'.repeat(7), false],
      ['a'.repeat(8), true],
      ['Z'.repeat(72), true],
      ['a'.repeat(73), false],
      ['password!', false],
      ['пароль123', false],
    ]) {
      const dto = Object.assign(new ChangePasswordDto(), { password });
      assert.equal((await validate(dto)).length === 0, valid);
    }
  });
});
